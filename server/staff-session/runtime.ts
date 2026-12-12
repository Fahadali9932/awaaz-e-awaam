import { readProviderCaptcha } from '../citizen-session/provider-captcha';
import { importSessionKey,isTrustedMutation,privateResponseHeaders } from '../citizen-session/security';
import type { SessionDatabase } from '../citizen-session/store';
import { createBotVerifier } from '../citizen-session/bot';
import { screenNewPassword } from '../citizen-session/password-screen';
import { StaffSessionStore,StaffSessionService,StaffSessionDenied,StaffSessionBusy,readStaffCookie,staffCookie,clearStaffCookie,validScope,type StaffScope,type StaffRole } from './core';
import { SupabaseStaffProvider,StaffProviderRateLimited,StaffProviderUnavailable } from './provider';
import { allowStaffRequest } from './rate';
import { handleStaffProxy } from './proxy';
export type StaffRuntime={
 PROVIDER_CAPTCHA_REQUIRED?:string;STAFF_SESSIONS_ENABLED?:string;STAFF_ORIGIN?:string;STAFF_SESSION_KEY?:string;STAFF_DB?:SessionDatabase;STAFF_TURNSTILE_SECRET?:string;STAFF_SUPABASE_ANON_KEY?:string;CITIZEN_SUPABASE_ANON_KEY?:string;VITE_SUPABASE_URL?:string;VITE_SUPABASE_ANON_KEY?:string;
};
const ROOT='/api/staff/';
function response(body:unknown,status=200,cookie?:string){const headers=privateResponseHeaders();headers.set('Content-Type','application/json; charset=utf-8');if(cookie)headers.set('Set-Cookie',cookie);if(status===429)headers.set('Retry-After','300');return new Response(JSON.stringify(body),{status,headers});}
async function readBody(req:Request):Promise<Record<string,unknown>>{
 if(!req.body||Number(req.headers.get('Content-Length')||0)>8192)throw new StaffSessionDenied();
 const reader=req.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>8192){await reader.cancel();throw new StaffSessionDenied();}chunks.push(x.value);}}finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.byteLength;}
 try{const value=JSON.parse(new TextDecoder().decode(out));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{throw new StaffSessionDenied();}
}
export async function handleStaffRequest(req:Request,env:StaffRuntime,fetcher:typeof fetch=fetch):Promise<Response>{
 const anon=env.STAFF_SUPABASE_ANON_KEY||env.CITIZEN_SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY;
 if(env.STAFF_SESSIONS_ENABLED!=='true'||!env.STAFF_DB||!env.STAFF_SESSION_KEY||!env.STAFF_ORIGIN||!env.VITE_SUPABASE_URL||!anon)return response({error:'Secure staff sessions unavailable'},503);
 try{
  const url=new URL(req.url),origin=env.STAFF_ORIGIN;
  if(url.origin!==origin||new URL(origin).origin!==origin||!origin.startsWith('https://')||req.headers.get('X-Awaaz-CSRF')!=='1'||!url.pathname.startsWith(ROOT))return response({error:'Invalid request origin'},403);
  if(req.method!=='GET'&&req.method!=='HEAD'&&!isTrustedMutation(req,origin))return response({error:'Invalid request origin'},403);
  const [role,action,...rest]=url.pathname.slice(ROOT.length).split('/');
  if((rest.length&&action!=='proxy')||!['head','officer','admin'].includes(role))return response({error:'Not found'},404);
  const scope:StaffScope={role:role as StaffRole,department:role==='admin'?null:req.headers.get('X-Awaaz-Department')};
  const tab=req.headers.get('X-Awaaz-Tab')??'';
  if(!validScope(scope)||!/^[a-f0-9]{32}$/.test(tab))return response({error:'Invalid portal scope'},400);
  const method=req.method;
  if(action!=='proxy'&&!((method==='GET'&&['session','factors'].includes(action))||(method==='POST'&&['login','logout','enroll','challenge','verify','password'].includes(action))))return response({error:'Not found'},404);
  if(method==='POST'&&!await allowStaffRequest(env.STAFF_DB,req,env.STAFF_SESSION_KEY,action))return response({error:'Too many requests. Try again later.'},429);
  const provider=new SupabaseStaffProvider(env.VITE_SUPABASE_URL,anon,fetcher);
  const store=new StaffSessionStore(env.STAFF_DB);
  const service=new StaffSessionService(store,provider,await importSessionKey(env.STAFF_SESSION_KEY));
  const old=readStaffCookie(scope.role,req.headers.get('Cookie'),tab);
  if(action==='proxy')return await handleStaffProxy(req,scope,old,service,provider);
  if(action==='login'){
   // Department Head and Field Officer portals use the existing server-side
   // IP/account rate limits and strict scoped authorization without a
   // Cloudflare interaction challenge. Keep Turnstile mandatory for admins.
   let proof:string|undefined;
   if(scope.role==='admin'){
    if(!env.STAFF_TURNSTILE_SECRET)return response({error:'Administrator security verification unavailable'},503);
    const bot=createBotVerifier(env.STAFF_TURNSTILE_SECRET,new URL(origin).hostname,fetcher);
    if(!await bot(req,'login'))return response({error:'Security verification required'},403);
    try{proof=readProviderCaptcha(req,env.PROVIDER_CAPTCHA_REQUIRED==='true');}
    catch{return response({error:'Independent security verification required'},403);}
   }
   const b=await readBody(req);
   if(typeof b.identifier!=='string'||typeof b.password!=='string')return response({error:'Invalid credentials'},400);
   const t=await provider.login(scope,b.identifier,b.password,proof);
   let issued;try{issued=await service.issue(t,scope);}catch(e){try{await provider.revoke(t.accessToken);}catch{}throw e;}
   if(old){try{await service.logout(old,scope);}catch{/* newly issued session remains independently authorized */}}
   return response({session:issued.session},200,staffCookie(scope.role,issued.identifier,tab));
  }
  if(!old)return response({error:'Sign in required'},401);
  if(action==='logout'){try{await service.logout(old,scope);return response({success:true},200,clearStaffCookie(scope.role,tab));}catch{return response({error:'Local session ended; provider revocation unconfirmed'},503,clearStaffCookie(scope.role,tab));}}
  if(action==='session'){const s=await service.current(old,scope);return s?response({session:s}):response({error:'Sign in required'},401,clearStaffCookie(scope.role,tab));}
  if(action==='password'){
   const active=await service.authorize(old,scope);
   if(scope.role==='officer')return response({error:'Ask your department head to reset your access key'},403);
   const b=await readBody(req);if(typeof b.password!=='string'||b.password.length<12||b.password.length>512)return response({error:'Use a password of at least 12 characters'},400);
   const safe=await screenNewPassword(b.password,fetcher);if(safe!=='allowed')return response({error:safe==='compromised'?'Choose a password not found in known breaches.':'Password safety check unavailable'},safe==='compromised'?400:503);
   await provider.changePassword(active.accessToken,b.password);return response({success:true});
  }
  if(scope.role==='officer')return response({error:'Authenticator operations are not enabled for officers'},403);
  // rotateAfterMfa already performs fresh scoped authorization before it
  // claims and rotates the original session. Avoid a duplicate full check.
  if(action==='verify'){
   const b=await readBody(req);
   if(typeof b.factorId!=='string'||typeof b.challengeId!=='string'||typeof b.code!=='string')return response({error:'Invalid authenticator request'},400);
   const {factorId,challengeId,code}=b as {factorId:string;challengeId:string;code:string};
   const next=await service.rotateAfterMfa(old,scope,token=>provider.verify(token,factorId,challengeId,code));
   return response({session:next.session},200,staffCookie(scope.role,next.identifier,tab));
  }
  const pending=await service.authorizeMfa(old,scope);
  if(action==='factors')return response(await provider.factors(pending.accessToken));
  if(action==='enroll')return response(await provider.enroll(pending.accessToken));
  const b=await readBody(req);
  if(typeof b.factorId!=='string')return response({error:'Invalid authenticator request'},400);
  if(action==='challenge')return response(await provider.challenge(pending.accessToken,b.factorId));
  return response({error:'Not found'},404);
 }catch(e){
  const category=e instanceof StaffProviderRateLimited?'provider_rate_limited':e instanceof StaffProviderUnavailable?'provider_unavailable':e instanceof StaffSessionDenied?'session_denied':e instanceof StaffSessionBusy?'session_busy':'unexpected_error';
  console.error('staff_gateway_failure',{role:scope.role,action,category});
  if(e instanceof StaffProviderRateLimited)return response({error:'Too many requests. Try again later.'},429);
  if(e instanceof StaffSessionDenied)return response({error:'Authentication or authorization failed'},401);
  if(e instanceof StaffSessionBusy)return response({error:'Session renewal in progress. Retry shortly.'},503);
  return response({error:'Staff authentication unavailable'},503);
 }
}
