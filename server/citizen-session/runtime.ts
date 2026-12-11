import { createCitizenSessionHandler } from './http';
import { createCitizenDataHandler, createCitizenUpstream } from './data';
import { createCitizenProxyHandler } from './proxy';
import { createCitizenEmailHandler } from './email';
import { SupabaseCitizenProvider } from './provider';
import { CitizenSessionService } from './service';
import { CitizenRecoveryStore, CitizenSessionStore, CitizenEmailFlowStore, type SessionDatabase } from './store';
import { importSessionKey, privateResponseHeaders, isTrustedMutation } from './security';
import { allowCitizenRequest } from './rate-limit';
import { createBotVerifier } from './bot';
import { screenNewPassword } from './password-screen';

export type CitizenRuntime = {
  CITIZEN_SESSIONS_ENABLED?: string;
  PROVIDER_CAPTCHA_REQUIRED?:string;
  CITIZEN_TURNSTILE_REQUIRED?:string;
  CITIZEN_TURNSTILE_SECRET?:string;
  CITIZEN_ORIGIN?: string;
  CITIZEN_SESSION_KEY?: string;
  CITIZEN_DB?: SessionDatabase;
  CITIZEN_SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?:string;
};

function unavailable(): Response {
  const headers=privateResponseHeaders();
  headers.set('Content-Type','application/json; charset=utf-8');
  return new Response(JSON.stringify({error:'Secure citizen sessions unavailable'}),{status:503,headers});
}

// This function cannot activate itself. Both server and client flags and
// deployment-specific bindings must be explicitly configured.
export async function handleCitizenRequest(request:Request,env:CitizenRuntime,defer?:(work:Promise<unknown>)=>void):Promise<Response> {
  const anon=env.CITIZEN_SUPABASE_ANON_KEY||env.VITE_SUPABASE_ANON_KEY;
  if(env.CITIZEN_SESSIONS_ENABLED!=='true'||!env.CITIZEN_DB||!env.CITIZEN_ORIGIN||
     !env.CITIZEN_SESSION_KEY||!anon||!env.VITE_SUPABASE_URL) return unavailable();
  try {
    const origin=env.CITIZEN_ORIGIN;
    if(new URL(request.url).origin!==origin||new URL(origin).origin!==origin||!origin.startsWith('https://')) return unavailable();
    if(request.method!=='GET'&&request.method!=='HEAD'&&!isTrustedMutation(request,origin))return new Response(JSON.stringify({error:'Invalid origin'}),{status:403,headers:privateResponseHeaders()});
    const key=await importSessionKey(env.CITIZEN_SESSION_KEY);
    const verifyBot=env.CITIZEN_TURNSTILE_REQUIRED==='true'?createBotVerifier(env.CITIZEN_TURNSTILE_SECRET??'',new URL(origin).hostname):undefined;
    if(!await allowCitizenRequest(env.CITIZEN_DB,request,env.CITIZEN_SESSION_KEY)) {
      const headers=privateResponseHeaders();headers.set('Content-Type','application/json; charset=utf-8');headers.set('Retry-After','300');
      return new Response(JSON.stringify({error:'Too many requests. Please try again later.'}),{status:429,headers});
    }
    const path=new URL(request.url).pathname;
    const isExchange=request.method==='POST'&&path==='/api/citizen/email/exchange';
    const isLogin=request.method==='POST'&&path==='/api/citizen/session/login';
    const provider=new SupabaseCitizenProvider(env.VITE_SUPABASE_URL,anon,fetch,isExchange,isExchange||isLogin);
    const store=new CitizenSessionStore(env.CITIZEN_DB);
    const recovery=new CitizenRecoveryStore(env.CITIZEN_DB);
    const flows=new CitizenEmailFlowStore(env.CITIZEN_DB);
    const service=new CitizenSessionService(store,provider,key);
    const shouldClean=request.method==='POST'&&['/api/citizen/session/login','/api/citizen/email/register','/api/citizen/email/recover'].includes(path);
    const clean=()=>{
      const now=Date.now();
      // Only expired rows and old security history are collected. All live
      // session authorization and flow consumption still enforce their own TTL.
      return Promise.all([store.purgeExpired(now),recovery.purgeExpired(now),flows.purgeExpired(now),store.purgeSecurityHistory(now)])
        .catch(()=>{console.warn('Citizen auth housekeeping did not complete');});
    };
    let response:Response|undefined;
    const started=performance.now();
    if(path==='/api/citizen/session'||path.startsWith('/api/citizen/session/'))response=await createCitizenSessionHandler(service,provider,origin,verifyBot,env.PROVIDER_CAPTCHA_REQUIRED==='true')(request);
    else if(path.startsWith('/api/citizen/email/'))response=await createCitizenEmailHandler(service,provider,recovery,flows,key,origin,Date.now,verifyBot,screenNewPassword,env.PROVIDER_CAPTCHA_REQUIRED==='true')(request);
    if(response){
      if(response.ok&&request.method==='POST'&&['/api/citizen/session/login','/api/citizen/email/exchange'].includes(path)){
        response.headers.set('Server-Timing','auth-handler;dur='+Math.round(performance.now()-started));
      }
      if(shouldClean){
        if(defer){defer(clean());}else await clean();
      }
      return response;
    }
    if(path.startsWith('/api/citizen/proxy/'))return await createCitizenProxyHandler(service,createCitizenUpstream(anon),origin)(request);
    if(path.startsWith('/api/citizen/data/'))return await createCitizenDataHandler(service,createCitizenUpstream(anon),origin)(request);
    return new Response(null,{status:404,headers:privateResponseHeaders()});
  } catch { return unavailable(); }
}
