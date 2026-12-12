import { captchaPayload } from '../citizen-session/provider-captcha';
import type { ProviderTokens } from '../citizen-session/security';
import { StaffSessionDenied,validScope,type StaffProvider,type StaffScope,type StaffIdentity } from './core';
import { fetchWithoutRedirects } from '../fetch-without-redirects';
const BACKEND='https://jvbulmmdwovtgaxojxhn.supabase.co';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Json=Record<string,unknown>;
function normalizeTotpQrCode(value:string):string{
 const raw=value.replace(/^\uFEFF/,'').trim();
 const isSvg=(source:string)=>{
  const clean=source.replace(/^\uFEFF/,'').trimStart();
  const svgIndex=clean.search(/<svg\b/i);
  if(svgIndex<0||svgIndex>8192)return false;
  const prefix=clean.slice(0,svgIndex)
   .replace(/^<\?xml\b[\s\S]*?\?>/i,'')
   .replace(/<!DOCTYPE[^>]*>/i,'')
   .replace(/<!--[\s\S]*?-->/g,'')
   .trim();
  return prefix==='';
 };
 const svgData=(svg:string)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 if(isSvg(raw))return svgData(raw);
 const comma=raw.indexOf(',');
 if(comma>0){
  const metadata=raw.slice(0,comma),payload=raw.slice(comma+1);
  if(/^data:image\/svg\+xml(?:;[^,]*)?$/i.test(metadata)){
   if(/;base64(?:;|$)/i.test(metadata)){
    const decoded=atob(payload);
    if(!isSvg(decoded))throw new StaffProviderUnavailable();
    return 'data:image/svg+xml;base64,'+payload;
   }
   let decoded=payload;
   try{decoded=decodeURIComponent(payload);}catch{/* Supabase may return unescaped SVG. */}
   const svg=decoded.replace(/^\uFEFF/,'').trim();
   if(!isSvg(svg))throw new StaffProviderUnavailable();
   return svgData(svg);
  }
  if(/^data:image\/(?:png|jpe?g|webp|gif);base64$/i.test(metadata))return raw;
 }
 // Some GoTrue builds return the QR image as bare base64 rather than a data URI.
 if(/^[A-Za-z0-9+/=\r\n]+$/.test(raw)&&raw.length>=16&&raw.length%4===0){
  let decoded='';
  try{decoded=atob(raw.replace(/\s/g,''));}catch{/* Not valid base64. */}
  const normalized=decoded.replace(/^\uFEFF/,'').trimStart();
  if(isSvg(normalized))return 'data:image/svg+xml;base64,'+raw.replace(/\s/g,'');
  const bytes=Array.from(normalized.slice(0,12),c=>c.charCodeAt(0));
  if(bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)return 'data:image/png;base64,'+raw.replace(/\s/g,'');
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'data:image/jpeg;base64,'+raw.replace(/\s/g,'');
  if(normalized.startsWith('RIFF')&&normalized.slice(8,12)==='WEBP')return 'data:image/webp;base64,'+raw.replace(/\s/g,'');
  if(normalized.startsWith('GIF87a')||normalized.startsWith('GIF89a'))return 'data:image/gif;base64,'+raw.replace(/\s/g,'');
 }
 throw new StaffProviderUnavailable();
}
function claims(jwt:string):Json{
 try{const part=jwt.split('.')[1];return JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')));}catch{throw new StaffSessionDenied();}
}
function tokens(data:Json):ProviderTokens{
 if(typeof data.access_token!=='string'||typeof data.refresh_token!=='string')throw new StaffSessionDenied();
 const expiry=claims(data.access_token).exp;
 if(typeof expiry!=='number'||!Number.isSafeInteger(expiry)||expiry*1000<=Date.now())throw new StaffSessionDenied();
 return {accessToken:data.access_token,refreshToken:data.refresh_token,expiresAt:expiry*1000};
}
export class StaffProviderUnavailable extends Error{}
export class StaffProviderRateLimited extends Error{}
export class SupabaseStaffProvider implements StaffProvider{
 constructor(private origin:string,private key:string,private fetcher:typeof fetch=fetch){
  if(origin!==BACKEND||!key||key.length>4096||(!key.startsWith('sb_publishable_')&&claims(key).role!=='anon'))throw Error('Invalid staff provider configuration');
 }
 async request(path:string,init:RequestInit={},accessToken?:string){
  if(!/^\/(auth|rest|functions|storage)\/v1\//.test(path)||path.includes('\\'))throw Error('Invalid provider path');
  const headers=new Headers(init.headers);headers.set('apikey',this.key);if(accessToken)headers.set('Authorization','Bearer '+accessToken);else if(!this.key.startsWith('sb_publishable_'))headers.set('Authorization','Bearer '+this.key);
  try{return await fetchWithoutRedirects(this.fetcher,this.origin+path,{...init,headers,cache:'no-store',signal:AbortSignal.timeout(12000)});}catch{throw new StaffProviderUnavailable();}
 }
 private async json(path:string,init:RequestInit={},accessToken?:string):Promise<unknown>{
  const r=await this.request(path,init,accessToken);
  if(r.status===429)throw new StaffProviderRateLimited();
  if(r.status>=500)throw new StaffProviderUnavailable();
  if(!r.ok)throw new StaffSessionDenied();
  if(r.status===204)return null;
  try{return await r.json();}catch{throw new StaffProviderUnavailable();}
 }
 private post(path:string,body:Json,accessToken?:string){return this.json(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},accessToken);}
 async login(scope:StaffScope,identifier:string,password:string,captchaToken?:string){
  if(!validScope(scope)||!identifier.trim()||identifier.length>120||!password||password.length>512)throw new StaffSessionDenied();
  const id=identifier.trim().toLowerCase();
  // Reuse the permanent staff credential exchange server-side, including its
  // account quotas. Raw provider tokens never reach the browser.
  const raw=scope.role==='admin'
   ? await this.post('/auth/v1/token?grant_type=password',{email:id,password,...captchaPayload(captchaToken)})
   : await this.post('/functions/v1/staff-credential-exchange',{identifier:id,password,department:scope.department,...(captchaToken?{captchaToken}:{})});
  return tokens(raw as Json);
 }
 async refresh(refreshToken:string){return tokens(await this.post('/auth/v1/token?grant_type=refresh_token',{refresh_token:refreshToken}) as Json);}
 async revoke(accessToken:string){const r=await this.request('/auth/v1/logout?scope=local',{method:'POST'},accessToken);if(!r.ok&&r.status!==401&&r.status!==403)throw new StaffProviderUnavailable();}
 async validate(t:ProviderTokens,scope:StaffScope):Promise<StaffIdentity|null>{
  if(!validScope(scope)||t.expiresAt<=Date.now())return null;
  try{
   // Auth verifies the signed token and returns the provider-confirmed email.
   // One authenticated RPC checks the live session, profile, scoped membership,
   // active department and existing role-specific access gate.
   const user=await this.json('/auth/v1/user',{},t.accessToken) as Json;
   const c=claims(t.accessToken);
   if(typeof user.id!=='string'||!UUID.test(user.id)||c.sub!==user.id||typeof user.email!=='string'||typeof user.email_confirmed_at!=='string'||!user.email_confirmed_at||(c.aal!=='aal1'&&c.aal!=='aal2'))return null;
   const projection=await this.post('/rest/v1/rpc/v57_staff_session_identity',{p_expected_role:scope.role,p_expected_department:scope.department},t.accessToken) as Json|null;
   if(!projection||projection.role!==scope.role||projection.department!==scope.department)return null;
   return {...scope,id:user.id,email:user.email,aal:c.aal,
    fullName:typeof projection.full_name==='string'?projection.full_name.slice(0,150):undefined,
    ...(scope.role==='admin'?{}:{
     username:typeof projection.username==='string'?projection.username.slice(0,120):undefined,
     mustChangePassword:projection.must_change_password===true,
    }),
   };
  }catch(e){if(e instanceof StaffSessionDenied)return null;throw e;}
 }
 async factors(accessToken:string){
  const u=await this.json('/auth/v1/user',{},accessToken) as Json;
  const factors=Array.isArray(u.factors)?u.factors:[];
  const all=factors.filter(f=>f&&typeof f==='object'&&f.factor_type==='totp'&&typeof f.id==='string'&&UUID.test(f.id)).map(f=>({id:f.id as string,factor_type:'totp',status:f.status==='verified'?'verified':'unverified',friendly_name:typeof f.friendly_name==='string'?f.friendly_name.slice(0,100):undefined}));
  return {all,totp:all.filter(f=>f.status==='verified'),phone:[],webauthn:[]};
 }
 async enroll(accessToken:string){
  const f=await this.factors(accessToken);
  if(f.totp.length)throw new StaffSessionDenied();

  // An abandoned setup leaves an unverified factor in Auth. It cannot be used
  // to sign in, but Auth will reject a second factor with the same friendly
  // name. Remove only those incomplete TOTP enrollments, never a verified one.
  for(const factor of f.all.filter(item=>item.status==='unverified')){
   const removed=await this.request('/auth/v1/factors/'+factor.id,{method:'DELETE'},accessToken);
   if(removed.status===404)continue;
   if(removed.status===429)throw new StaffProviderRateLimited();
   if(removed.status===401||removed.status===403)throw new StaffSessionDenied();
   if(!removed.ok)throw new StaffProviderUnavailable();
  }

  const response=await this.request('/auth/v1/factors',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({factor_type:'totp',issuer:'Awaaz-e-Awam',friendly_name:'Awaaz-e-Awam'}),
  },accessToken);
  if(response.status===429)throw new StaffProviderRateLimited();
  if(response.status===401||response.status===403)throw new StaffSessionDenied();
  // A factor-name conflict or other non-auth enrollment error is recoverable;
  // do not turn it into an invalid-credentials response or revoke the session.
  if(!response.ok)throw new StaffProviderUnavailable();

  let data:Json;
  try{data=await response.json() as Json;}catch{throw new StaffProviderUnavailable();}
  const t=data.totp as Json|undefined;
  if(typeof data.id!=='string'||!UUID.test(data.id)||typeof t?.qr_code!=='string'||typeof t.secret!=='string')throw new StaffProviderUnavailable();
  const qrCode=normalizeTotpQrCode(t.qr_code);
  return {id:data.id,type:'totp',totp:{qr_code:qrCode,secret:t.secret,uri:typeof t.uri==='string'?t.uri:''}};
 }
 async challenge(accessToken:string,factorId:string){
  if(!UUID.test(factorId))throw new StaffSessionDenied();
  const data=await this.post('/auth/v1/factors/'+factorId+'/challenge',{},accessToken) as Json;
  if(typeof data.id!=='string'||!UUID.test(data.id))throw new StaffProviderUnavailable();
  return {id:data.id,expires_at:data.expires_at};
 }
 async verify(accessToken:string,factorId:string,challengeId:string,code:string){
  if(!UUID.test(factorId)||!UUID.test(challengeId)||!/^\d{6}$/.test(code))throw new StaffSessionDenied();
  return tokens(await this.post('/auth/v1/factors/'+factorId+'/verify',{challenge_id:challengeId,code},accessToken) as Json);
 }
 async changePassword(accessToken:string,password:string){
  await this.json('/auth/v1/user',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})},accessToken);
 }
}
