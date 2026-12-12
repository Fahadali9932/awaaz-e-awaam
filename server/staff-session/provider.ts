import { captchaPayload } from '../citizen-session/provider-captcha';
import type { ProviderTokens } from '../citizen-session/security';
import { StaffSessionDenied,validScope,type StaffProvider,type StaffScope,type StaffIdentity } from './core';
import { fetchWithoutRedirects } from '../fetch-without-redirects';
const BACKEND='https://jvbulmmdwovtgaxojxhn.supabase.co';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Json=Record<string,unknown>;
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
   // Provider validates the signed JWT before any decoded claims are trusted.
   const user=await this.json('/auth/v1/user',{},t.accessToken) as Json;
   const c=claims(t.accessToken);
   if(typeof user.id!=='string'||!UUID.test(user.id)||c.sub!==user.id||typeof user.email!=='string'||typeof user.email_confirmed_at!=='string'||!user.email_confirmed_at||(c.aal!=='aal1'&&c.aal!=='aal2'))return null;
   // HOD checks retain the provider-verified identity and fresh RLS/role
   // checks on every request, but use one database round trip.
   if(scope.role==='head'){
    const raw=await this.post('/rest/v1/rpc/v59_head_session_projection',{p_department:scope.department},t.accessToken);
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
    const projection=raw as Json;
    if(projection.id!==user.id||projection.department!==scope.department||projection.role!=='head'||projection.aal!==c.aal)return null;
    return {...scope,id:user.id,email:user.email,aal:c.aal,
     fullName:typeof projection.full_name==='string'?projection.full_name.slice(0,150):undefined,
     username:typeof projection.staff_username==='string'?projection.staff_username.slice(0,120):undefined,
     mustChangePassword:projection.must_change_password===true};
   }
   // The provider has authenticated the user and matched the JWT subject.
   // Run the independent server-side authorization checks concurrently,
   // but require every applicable result before issuing or using a session.
   const query=new URLSearchParams({select:'role,full_name',id:'eq.'+user.id,limit:'1'});
   const membershipQuery=new URLSearchParams({select:'staff_role,status,must_change_password,staff_username,department_id',user_id:'eq.'+user.id,department_id:'eq.'+scope.department,limit:'2'});
   const [active,rows,ms,allowed]=await Promise.all([
    this.post('/rest/v1/rpc/v56_session_active',{},t.accessToken),
    this.json('/rest/v1/profiles?'+query,{},t.accessToken) as Promise<Json[]>,
    scope.role==='admin'?Promise.resolve(null):this.json('/rest/v1/department_memberships?'+membershipQuery,{},t.accessToken) as Promise<Json[]>,
    scope.role==='admin'?(c.aal==='aal2'?this.post('/rest/v1/rpc/is_main_admin',{p_user_id:user.id},t.accessToken):Promise.resolve(true)):
     this.post('/rest/v1/rpc/v16_staff_operational_access',{p_user:user.id,p_department:scope.department,p_required_role:scope.role},t.accessToken),
   ]);
   if(active!==true||allowed!==true)return null;
   const profile=Array.isArray(rows)&&rows.length===1?rows[0]:null;
   if(!profile||profile.role!==(scope.role==='admin'?'main_admin':'department_staff'))return null;
   const identity:StaffIdentity={...scope,id:user.id,email:user.email,aal:c.aal,fullName:typeof profile.full_name==='string'?profile.full_name.slice(0,150):undefined};
   if(scope.role==='admin')return identity;
   const m=Array.isArray(ms)&&ms.length===1?ms[0]:null;
   if(!m||m.staff_role!==scope.role||m.status!=='active'||m.department_id!==scope.department)return null;
   identity.username=typeof m.staff_username==='string'?m.staff_username.slice(0,120):undefined;
   identity.mustChangePassword=m.must_change_password===true;
   return identity;
  }catch(e){if(e instanceof StaffSessionDenied)return null;throw e;}
 }
 async factors(accessToken:string){
  const u=await this.json('/auth/v1/user',{},accessToken) as Json;
  const factors=Array.isArray(u.factors)?u.factors:[];
  const all=factors.filter(f=>f&&typeof f==='object'&&f.factor_type==='totp'&&typeof f.id==='string'&&UUID.test(f.id)).map(f=>({id:f.id as string,factor_type:'totp',status:f.status==='verified'?'verified':'unverified',friendly_name:typeof f.friendly_name==='string'?f.friendly_name.slice(0,100):undefined}));
  return {all,totp:all.filter(f=>f.status==='verified'),phone:[],webauthn:[]};
 }
 async enroll(accessToken:string){
  const f=await this.factors(accessToken);if(f.totp.length)throw new StaffSessionDenied();
  const data=await this.post('/auth/v1/factors',{factor_type:'totp',issuer:'Awaaz-e-Awam',friendly_name:'Awaaz-e-Awam'},accessToken) as Json;
  const t=data.totp as Json|undefined;
  if(typeof data.id!=='string'||!UUID.test(data.id)||typeof t?.qr_code!=='string'||typeof t.secret!=='string')throw new StaffProviderUnavailable();
  // An enrollment QR and secret are needed by the owner for setup, unlike JWTs.
  return {id:data.id,type:'totp',totp:{qr_code:t.qr_code.startsWith('<svg')?'data:image/svg+xml;utf-8,'+encodeURIComponent(t.qr_code):t.qr_code,secret:t.secret,uri:typeof t.uri==='string'?t.uri:''}};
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
