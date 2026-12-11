// The preview gate is intentionally off unless explicitly enabled at build time.
// Staff authentication continues using its original Supabase client.
import { citizenCookieSessionsEnabled } from './portalSessionBoundary';
import { attachBotProof,type BotProof } from './botProof';
import { migrateLegacyCitizenSession } from './legacyCitizenSession';
import { createAuthInFlightRead } from './authInFlight';
export { citizenCookieSessionsEnabled };

export type CookieCitizen = { id:string;email:string;phone?:string;fullName?:string };
export type CitizenDevice = {device_id:string;device_label:string;created_at:number;last_seen_at:number;absolute_expires_at:number;remember_me:0|1;current:boolean};
export type CitizenSecurityEvent={event_id:number;kind:'sign_in'|'session_ended'|'password_changed';device_label:string;occurred_at:number};
export class CitizenApiError extends Error {
  readonly status:number;
  readonly code?:string;
  constructor(message:string,status:number,code?:string) { super(message);this.status=status;this.code=code; }
}
const BASE='/api/citizen';
const EVENT='awaaz:citizen-session-changed';

async function request<T>(path:string,init:RequestInit={}):Promise<T> {
  const headers=new Headers(init.headers);
  if (init.method && init.method!=='GET') headers.set('X-Awaaz-CSRF','1');
  const res=await fetch(BASE+path,{...init,headers,credentials:'same-origin',cache:'no-store',redirect:'error'});
  let body:unknown;
  try { body=await res.json(); } catch { throw new CitizenApiError('Secure citizen service unavailable',res.status); }
  if (!res.ok) {
    const details=body as {error?:string;code?:string}|null;
    if (res.status===401 && path.startsWith('/data/')) announceCitizenSession();
    throw new CitizenApiError(details?.error||'Citizen request failed',res.status,details?.code);
  }
  return body as T;
}
const post=<T>(path:string,body:unknown,botToken?:BotProof)=>request<T>(path,{method:'POST',headers:attachBotProof(new Headers({'Content-Type':'application/json'}),botToken),body:JSON.stringify(body)});
const currentRead=createAuthInFlightRead(async (_key:'citizen'):Promise<CookieCitizen|null>=>{
  try {
    const citizen=(await request<{citizen:CookieCitizen}>('/session')).citizen;
    if(citizen?.id)void migrateLegacyCitizenSession(citizen.id);
    return citizen;
  } catch(err) { if(err instanceof CitizenApiError&&err.status===401)return null;throw err; }
});
type CitizenSessionChange='changed'|'focus';
const subscribers=new Set<(reason:CitizenSessionChange)=>void>();
let sessionChannel:BroadcastChannel|undefined;
function notifySessionSubscribers(event?:Event){const reason=event?.type==='focus'?'focus':'changed';for(const callback of subscribers)callback(reason);}
function remoteSessionChanged(){currentRead.invalidate();notifySessionSubscribers();}
export function announceCitizenSession():void {
  currentRead.invalidate();
  window.dispatchEvent(new Event(EVENT));
  try { const channel=new BroadcastChannel(EVENT);channel.postMessage('changed');channel.close(); } catch { /* focus refresh remains available */ }
}
export function subscribeCitizenSession(callback:(reason:CitizenSessionChange)=>void):()=>void {
  if(!subscribers.size){
    window.addEventListener(EVENT,notifySessionSubscribers);
    window.addEventListener('focus',notifySessionSubscribers);
    try { sessionChannel=new BroadcastChannel(EVENT);sessionChannel.onmessage=remoteSessionChanged; } catch { /* optional browser feature */ }
  }
  subscribers.add(callback);
  return ()=>{
    subscribers.delete(callback);
    if(!subscribers.size){
      window.removeEventListener(EVENT,notifySessionSubscribers);
      window.removeEventListener('focus',notifySessionSubscribers);
      sessionChannel?.close();sessionChannel=undefined;
    }
  };
}
export const citizenSessionApi={
  current():Promise<CookieCitizen|null> { return currentRead.get('citizen'); },
  async login(email:string,password:string,remember:boolean,botToken?:BotProof) {
    currentRead.invalidate();
    const result=await post<{citizen:CookieCitizen}>('/session/login',{email,password,remember},botToken);
    void migrateLegacyCitizenSession(result.citizen.id);
    announceCitizenSession();
    return result.citizen;
  },
  register:(email:string,password:string,fullName:string,phone:string,botToken?:BotProof)=>post<{state:'verification'}>('/email/register',{email,password,fullName,phone},botToken),
  recover:(email:string,botToken?:BotProof)=>post<{state:'verification'}>('/email/recover',{email},botToken),
  async exchange(code:string,purpose:'signup'|'recovery') {
    currentRead.invalidate();
    const result=await post<{state:'authenticated'|'recovery';citizen?:CookieCitizen}>('/email/exchange',{code,purpose});
    if(result.state==='authenticated') {
      if(result.citizen?.id)void migrateLegacyCitizenSession(result.citizen.id);
      announceCitizenSession();
    }
    return result;
  },
  async confirmSignup(tokenHash:string,email?:string) {
    currentRead.invalidate();
    const result=await post<{state:'authenticated';citizen:CookieCitizen}>('/email/exchange',{tokenHash,purpose:'signup',...(email?{email}:{})});
    if(result.state!=='authenticated'||!result.citizen?.id)throw new CitizenApiError('Email confirmation did not establish a secure session',503);
    void migrateLegacyCitizenSession(result.citizen.id);
    announceCitizenSession();
    return result;
  },
  async updatePassword(password:string) {
    currentRead.invalidate();
    const result=await post<{state:'password_changed';revocationConfirmed:boolean}>('/email/password',{password});
    announceCitizenSession();
    return result;
  },
  async logout() { currentRead.invalidate();try{await post('/session/logout',{});}finally{announceCitizenSession();} },
  async activity() { await post('/session/activity',{}); },
  async securityEvents() { return (await request<{events:CitizenSecurityEvent[]}>('/session/security-events')).events; },
  async devices() { return (await request<{devices:CitizenDevice[]}>('/session/devices')).devices; },
  async revoke(deviceId:string) { currentRead.invalidate();await post('/session/devices/revoke',{deviceId});announceCitizenSession(); },
};

export const citizenDataApi={
  list:()=>request<unknown[]>('/data/complaints'),
  byReference:(reference:string)=>request<unknown[]>('/data/complaint?'+new URLSearchParams({reference})),
  submit:(body:FormData,expectedCitizenId?:string|null)=>request<any>('/data/submit',{method:'POST',body,headers:{'X-Awaaz-Expected-Citizen':expectedCitizenId??'guest'}}),
  track:(trackingHash:string)=>post<any>('/data/track',{trackingHash}),
  claim:(reference:string,claimHash:string)=>post<any>('/data/claim',{reference,claimHash}),
};

// React StrictMode may mount twice; exchange each one-use code only once per page.
let inFlightExchange: {code:string;purpose:'signup'|'recovery';promise:ReturnType<typeof citizenSessionApi.exchange>}|undefined;
export function exchangeCitizenLink(code:string,purpose:'signup'|'recovery') {
  if(inFlightExchange?.code===code&&inFlightExchange.purpose===purpose)return inFlightExchange.promise;
  const promise=citizenSessionApi.exchange(code,purpose);
  inFlightExchange={code,purpose,promise};
  return promise;
}

// Deduplicate StrictMode mounts without retaining a failed confirmation indefinitely.
let signupConfirmation:{tokenHash:string;email:string;promise:ReturnType<typeof citizenSessionApi.confirmSignup>}|undefined;
export function confirmCitizenSignup(tokenHash:string,email=''){
  if(signupConfirmation?.tokenHash===tokenHash&&signupConfirmation.email===email)return signupConfirmation.promise;
  const promise=citizenSessionApi.confirmSignup(tokenHash,email||undefined);
  signupConfirmation={tokenHash,email,promise};
  void promise.catch(()=>{if(signupConfirmation?.promise===promise)signupConfirmation=undefined;});
  return promise;
}

// No background polling is counted as user activity. Input events are
// coalesced to at most one authenticated activity call per minute.
export function startCitizenActivity():()=>void {
  if(!citizenCookieSessionsEnabled)return ()=>{};
  let active=true,authenticated=false,last=0,sequence=0;
  const check=()=>{
    const run=++sequence;
    void citizenSessionApi.current().then(user=>{if(active&&run===sequence)authenticated=Boolean(user);}).catch(()=>{if(active&&run===sequence)authenticated=false;});
  };
  const activity=(event:Event)=>{
    if(!event.isTrusted||!authenticated||document.visibilityState!=='visible'||Date.now()-last<60_000)return;
    last=Date.now();
    void citizenSessionApi.activity().catch(err=>{if(err instanceof CitizenApiError&&err.status===401){authenticated=false;announceCitizenSession();}});
  };
  check();
  const unsubscribe=subscribeCitizenSession(check);
  document.addEventListener('pointerdown',activity,{passive:true});
  document.addEventListener('keydown',activity);
  return ()=>{active=false;unsubscribe();document.removeEventListener('pointerdown',activity);document.removeEventListener('keydown',activity);};
}
