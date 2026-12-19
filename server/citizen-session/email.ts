import { readProviderCaptcha } from './provider-captcha';
import { randomIdentifier, isSessionIdentifier, hashIdentifier, privateResponseHeaders, isTrustedMutation, readSessionCookie, sessionCookie, clearSessionCookie } from './security';
import { SessionDenied, type CitizenSessionService } from './service';
import { AuthRateLimited, type SupabaseCitizenProvider } from './provider';
import { describeDevice } from './device';
import type { CitizenBotVerifier } from './bot';
import type { PasswordScreen } from './password-screen';

const ROOT = '/api/citizen/email';
const FLOW_COOKIE = '__Host-awaaz-email-flow';
const RECOVERY_COOKIE = '__Host-awaaz-recovery';
const MAX_FLOW_SECONDS = 3600;
const MAX_RECOVERY_SECONDS = 600;
const FLOW_PATTERN = /^(signup|recovery)\.([a-f0-9]{64})$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cookie = (name:string,value:string,age:number) => name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const getCookie = (request:Request,name:string) => {
  const matches = (request.headers.get('Cookie') ?? '').split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
  return matches.length === 1 ? matches[0].slice(name.length+1) : '';
};

function json(body:unknown,status=200,cookies:string[]=[]):Response {
  const headers = privateResponseHeaders();
  headers.set('Content-Type','application/json; charset=utf-8');
  for (const value of cookies) headers.append('Set-Cookie',value);
  return new Response(JSON.stringify(body),{status,headers});
}

function redirect(origin:string,path:string,cookies:string[]=[]):Response {
  const headers = privateResponseHeaders();
  headers.set('Location',origin+path);
  for (const value of cookies) headers.append('Set-Cookie',value);
  return new Response(null,{status:303,headers});
}

async function objectBody(request:Request):Promise<Record<string,unknown>> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json' || !request.body) throw new Error('Invalid body');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let text='',size=0;
  try {
    while (true) {
      const chunk=await reader.read();
      if (chunk.done) break;
      size+=chunk.value.byteLength;
      if (size>8192) { await reader.cancel(); throw new Error('Body too large'); }
      text+=decoder.decode(chunk.value,{stream:true});
    }
    text+=decoder.decode();
  } finally { reader.releaseLock(); }
  const value:unknown=JSON.parse(text);
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new Error('Invalid request');
  return value as Record<string,unknown>;
}

export async function pkceChallenge(verifier:string):Promise<string> {
  if (!isSessionIdentifier(verifier)) throw new Error('Invalid PKCE verifier');
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

type RecoveryRow = { id_hash:string; user_id:string; encrypted_tokens:string; expires_at:number };
export interface RecoveryStore {
  create(row:RecoveryRow):Promise<void>;
  consume(idHash:string,now:number):Promise<RecoveryRow|null>;
}
type EmailProvider=Pick<SupabaseCitizenProvider,'register'|'requestRecovery'|'exchangeCode'|'validateCitizen'|'updatePassword'|'revokeAllProviderSessions'|'revoke'> & Partial<Pick<SupabaseCitizenProvider,'verifySignupToken'>>;
import { sealTokens, openTokens } from './security';
import type { CitizenEmailFlowStore } from './store';
async function emailHash(email:string):Promise<string> {
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email.trim().toLowerCase())));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

// PKCE callbacks must originate from the initiating browser. If the link is
// opened elsewhere, signup can be followed by normal sign-in, and recovery
// must be requested again on the intended device. Do not weaken PKCE.
export function createCitizenEmailHandler(service:CitizenSessionService,provider:EmailProvider,recovery:RecoveryStore,flows:CitizenEmailFlowStore,key:CryptoKey,origin:string,clock=Date.now,verifyBot?:CitizenBotVerifier,screenPassword?:PasswordScreen,providerCaptchaRequired=false) {
  return async (request:Request):Promise<Response> => {
    const url=new URL(request.url);
    const path=url.pathname;
    if (url.origin!==origin) return json({error:'Invalid origin'},403);
    if (request.method!=='GET' && !isTrustedMutation(request,origin)) return json({error:'Invalid request origin'},403);
    try {
      if (request.method==='POST' && (path===ROOT+'/register' || path===ROOT+'/recover')) {
        let body:Record<string,unknown>;
        try { body=await objectBody(request); } catch { return json({error:'Invalid request'},400); }
        const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
        if (!EMAIL.test(email)||email.length>254) return json({error:'Invalid email'},400);
        const verifier=randomIdentifier();
        const challenge=await pkceChallenge(verifier);
        const signup=path===ROOT+'/register';
        if(verifyBot&&!await verifyBot(request,signup?'register':'recover'))return json({error:'Security verification failed. Please try again.',code:'BOT_VERIFICATION_REQUIRED'},403);
        let proof:string|undefined;
        try{proof=readProviderCaptcha(request,providerCaptchaRequired);}catch{return json({error:'Independent security verification required',code:'BOT_VERIFICATION_REQUIRED'},403);}
        if (signup) {
          const {password,fullName,phone}=body;
          if (typeof password!=='string'||password.length<8||password.length>1024||!/[A-Z]/.test(password)||!/\d/.test(password)||!/[^A-Za-z0-9\s]/.test(password)||
              typeof fullName!=='string'||!fullName.trim()||fullName.length>200||typeof phone!=='string'||phone.length>40) return json({error:'Invalid registration details'},400);
          if(screenPassword){
            const result=await screenPassword(password);
            if(result==='compromised')return json({error:'Choose a password that has not appeared in known data breaches.',code:'COMPROMISED_PASSWORD'},400);
            if(result!=='allowed')return json({error:'Password safety check temporarily unavailable. Please try again.',code:'PASSWORD_SCREEN_UNAVAILABLE'},503);
          }
          // Report only the provider's duplicate result after bot and password checks.
          // Do not add an email-lookup endpoint or establish a verification flow for duplicates.
          const registration=await provider.register(email,password,fullName.trim(),phone.trim(),challenge,origin+'/dashboard',proof);
          if(registration==='duplicate')return json({error:'This email is already being used.',code:'EMAIL_ALREADY_IN_USE'},409);
        } else if(proof)await provider.requestRecovery(email,challenge,origin+'/reset-password',proof);
        else await provider.requestRecovery(email,challenge,origin+'/reset-password');
        const purpose=signup?'signup':'recovery';
        await flows.create({id_hash:await hashIdentifier(verifier),purpose,email_hash:await emailHash(email),expires_at:clock()+MAX_FLOW_SECONDS*1000});
        return json({state:'verification'},200,[cookie(FLOW_COOKIE,purpose+'.'+verifier,MAX_FLOW_SECONDS)]);
      }
      if (request.method==='POST' && path===ROOT+'/exchange') {
        let body:Record<string,unknown>;
        try { body=await objectBody(request); } catch { return json({error:'Invalid request'},400); }
        const flow=FLOW_PATTERN.exec(getCookie(request,FLOW_COOKIE));
        const code=body.code;
        const tokenHash=body.tokenHash;
        let purpose:'signup'|'recovery';
        let expectedEmailHash:string;
        let tokens:Awaited<ReturnType<EmailProvider['exchangeCode']>>;
        let clearFlow=true;
        if(tokenHash!==undefined) {
          // A signup token is an email possession factor, not a generic
          // sign-in or recovery credential. Bind automatic sign-in to the
          // initiating browser; elsewhere require an explicit email match.
          if(body.purpose!=='signup'||code!==undefined||typeof tokenHash!=='string'||!/^[A-Za-z0-9_-]{32,256}$/.test(tokenHash)||!provider.verifySignupToken) return json({error:'Invalid confirmation link'},400);
          purpose='signup';
          const recorded=flow?.[1]==='signup'?await flows.consume(await hashIdentifier(flow[2]),'signup',clock()):null;
          const entered=typeof body.email==='string'?body.email.trim().toLowerCase():'';
          if(!recorded&&(!EMAIL.test(entered)||entered.length>254)) return json({error:'Enter the email address you registered with to continue.',code:'EMAIL_CONTEXT_REQUIRED'},400);
          expectedEmailHash=recorded?.email_hash??await emailHash(entered);
          clearFlow=flow?.[1]==='signup';
          tokens=await provider.verifySignupToken(tokenHash);
        } else {
          if (!flow || typeof code!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(code) || body.purpose!==flow[1]) return json({error:'Open the email link in the browser where you requested it, or request a new link.'},400);
          purpose=flow[1] as 'signup'|'recovery';
          const recorded=await flows.consume(await hashIdentifier(flow[2]),purpose,clock());
          if(!recorded)return json({error:'Email verification expired. Request a new link.'},400,[cookie(FLOW_COOKIE,'',0)]);
          expectedEmailHash=recorded.email_hash;
          tokens=await provider.exchangeCode(code,flow[2]);
        }
        const flowCookies=clearFlow?[cookie(FLOW_COOKIE,'',0)]:[];
        const citizen=await provider.validateCitizen(tokens.accessToken);
        if (!citizen || await emailHash(citizen.email)!==expectedEmailHash) {
          try { await provider.revoke(tokens.accessToken); } catch { /* do not expose credentials */ }
          return json({error:'The confirmation link does not match this citizen account.'},403,flowCookies);
        }
        if (purpose==='recovery') {
          const identifier=randomIdentifier();
          const hash=await hashIdentifier(identifier);
          await recovery.create({id_hash:hash,user_id:citizen.id,encrypted_tokens:await sealTokens(key,hash,tokens),expires_at:clock()+MAX_RECOVERY_SECONDS*1000});
          return json({state:'recovery'},200,[cookie(FLOW_COOKIE,'',0),cookie(RECOVERY_COOKIE,identifier,MAX_RECOVERY_SECONDS)]);
        }
        const issued=await service.issue(tokens,false,describeDevice(request.headers.get('User-Agent')));
        const previous=readSessionCookie(request.headers.get('Cookie'));
        if (previous) {
          try { await service.logout(previous); }
          catch {
            try { await service.logout(issued.identifier); } catch { /* expires server-side */ }
            throw new Error('Previous session could not be closed');
          }
        }
        return json({state:'authenticated',citizen:issued.citizen},200,[...flowCookies,sessionCookie(issued.identifier,false)]);
      }
      if (request.method==='POST' && path===ROOT+'/password') {
        let body:Record<string,unknown>;
        try { body=await objectBody(request); } catch { return json({error:'Invalid request'},400); }
        const password=body.password;
        if (typeof password!=='string'||password.length<8||password.length>1024||!/[A-Z]/.test(password)||!/\d/.test(password)||!/[^A-Za-z0-9\s]/.test(password)) return json({error:'Use 8 characters, an uppercase letter, a number and a special symbol.'},400);
        const id=getCookie(request,RECOVERY_COOKIE);
        if (!isSessionIdentifier(id)) return json({error:'Request a new password-reset link'},401);
        if(screenPassword){
          const result=await screenPassword(password);
          if(result==='compromised')return json({error:'Choose a password that has not appeared in known data breaches.',code:'COMPROMISED_PASSWORD'},400);
          if(result!=='allowed')return json({error:'Password safety check temporarily unavailable. Please try again.',code:'PASSWORD_SCREEN_UNAVAILABLE'},503);
        }
        // Atomically consume the one-use recovery record before calling Auth.
        const hash=await hashIdentifier(id);
        const row=await recovery.consume(hash,clock());
        if (!row) return json({error:'Recovery link expired. Request another.'},401,[cookie(RECOVERY_COOKIE,'',0)]);
        const tokens=await openTokens(key,hash,row.encrypted_tokens);
        const citizen=await provider.validateCitizen(tokens.accessToken);
        if (!citizen||citizen.id!==row.user_id||tokens.expiresAt<=clock()) return json({error:'Recovery link expired'},401,[cookie(RECOVERY_COOKIE,'',0)]);
        try { await provider.updatePassword(tokens.accessToken,password); }
        catch { return json({error:'Password could not be changed. Request a new link.'},400,[cookie(RECOVERY_COOKIE,'',0)]); }
        // Local sessions must be revoked even if provider global logout fails.
        let revoked=true;
        try { await service.recordPasswordChange(citizen.id,describeDevice(request.headers.get('User-Agent'))); } catch { /* password already changed; do not misreport failure */ }
        try { await service.revokeCitizenSessions(citizen.id); } catch { revoked=false; }
        try { await provider.revokeAllProviderSessions(tokens.accessToken); } catch { revoked=false; }
        return json({state:'password_changed',revocationConfirmed:revoked},200,[cookie(RECOVERY_COOKIE,'',0),clearSessionCookie()]);
      }
      if (request.method==='GET' && path===ROOT+'/callback') {
        // A direct GET is never allowed to establish a session.
        return redirect(origin,'/login');
      }
      return json({error:'Not found'},404);
    } catch (err) {
      if (err instanceof AuthRateLimited) return json({error:'Too many email requests. Please try again later.'},429);
      if (err instanceof SessionDenied) return json({error:'The authentication request could not be completed.'},400);
      return json({error:'Authentication service temporarily unavailable'},503);
    }
  };
}
