// @vitest-environment node
// Integration test exclusively against an ephemeral Supabase CLI stack.
// It intentionally refuses any hosted URL, and never sends real email.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { SupabaseCitizenProvider } from '../../server/citizen-session/provider';
import { CitizenSessionService } from '../../server/citizen-session/service';
import { CitizenSessionStore, CitizenRecoveryStore, CitizenEmailFlowStore, type SessionDatabase, type SessionStatement } from '../../server/citizen-session/store';
import { createCitizenSessionHandler } from '../../server/citizen-session/http';
import { createCitizenEmailHandler } from '../../server/citizen-session/email';
import { randomIdentifier, importSessionKey, COOKIE_NAME, readSessionCookie } from '../../server/citizen-session/security';

const enabled=process.env.CITIZEN_LOCAL_AUTH_TEST==='1';
const appOrigin='https://citizen.local.invalid';
const providerOrigin='https://jvbulmmdwovtgaxojxhn.supabase.co';
const localApi='http://127.0.0.1:54321';
const mailpit='http://127.0.0.1:54324';
const email='citizen-'+randomIdentifier().slice(0,12)+'@example.invalid';
const password='Qa1!'+randomIdentifier();
const newPassword='Qa2!'+randomIdentifier();
let db:DatabaseSync;
let service:CitizenSessionService;
let provider:SupabaseCitizenProvider;
let emailHandler:(request:Request)=>Promise<Response>;
let sessionHandler:(request:Request)=>Promise<Response>;

function request(path:string,method='GET',cookies:string[]=[],body?:object) {
  const headers=new Headers();
  if(cookies.length)headers.set('Cookie',cookies.join('; '));
  if(method!=='GET'){headers.set('Origin',appOrigin);headers.set('X-Awaaz-CSRF','1');}
  if(body)headers.set('Content-Type','application/json');
  return new Request(appOrigin+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
}
function cookies(res:Response){return res.headers.getSetCookie().map(c=>c.split(';')[0]);}
function asStore(database:DatabaseSync):SessionDatabase {
  return {prepare(sql:string){
    const statement=database.prepare(sql);
    const wrap=(values:(string|number|null)[]):SessionStatement=>({
      bind:(...args)=>wrap(args),
      first:async <T>()=>(statement.get(...values)??null) as T|null,
      all:async <T>()=>({results:statement.all(...values) as T[]}),
      run:async()=>({meta:{changes:Number(statement.run(...values).changes)}}),
    });
    return wrap([]);
  }};
}

async function getEmailCode(purpose:'signup'|'recovery'):Promise<string> {
  const deadline=Date.now()+30_000;
  while(Date.now()<deadline) {
    const list=await fetch(mailpit+'/api/v1/messages').then(r=>r.json()) as {messages?:Array<{ID:string;To?:Array<{Address:string}>;Subject:string}>};
    const match=list.messages?.find(m=>m.To?.some(t=>t.Address===email)&&
      (purpose==='signup'?/confirm/i.test(m.Subject):/reset/i.test(m.Subject)));
    if(match){
      const message=await fetch(mailpit+'/api/v1/message/'+encodeURIComponent(match.ID)).then(r=>r.json()) as {HTML?:string;Text?:string};
      const text=(message.HTML??'')+' '+(message.Text??'');
      const link=text.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/)?.[0]?.replace(/&amp;/g,'&');
      if(!link)throw new Error('Local email does not contain a verification URL');
      const url=new URL(link);
      // Never follow a live or third-party verification link.
      if(url.origin!==localApi||url.pathname!=='/auth/v1/verify')throw new Error('Non-local verification link rejected');
      const res=await fetch(url,{redirect:'manual'});
      const location=res.headers.get('Location');
      if(!location)throw new Error('Local provider did not redirect after verification');
      const redirected=new URL(location);
      if(redirected.origin!==appOrigin||redirected.pathname!==(purpose==='signup'?'/dashboard':'/reset-password'))throw new Error('Unexpected local Auth redirect');
      const code=redirected.searchParams.get('code');
      if(!code)throw new Error('Expected PKCE code, not an implicit token');
      return code;
    }
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  throw new Error('Expected local Mailpit email not received');
}

describe.skipIf(!enabled)('Real Supabase Auth and PKCE integration in isolated CI',()=>{
  beforeAll(async()=>{
    if(process.env.API_URL!==localApi||!process.env.ANON_KEY)throw new Error('Only local Supabase CI is permitted');
    const fetchLocal:typeof fetch=async(input,init)=>{
      const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
      if(url.origin!==providerOrigin)throw new Error('Unexpected upstream origin');
      // Inject a local-only transport without changing production provider restrictions.
      return fetch(localApi+url.pathname+url.search,init);
    };
    provider=new SupabaseCitizenProvider(providerOrigin,process.env.ANON_KEY,fetchLocal);
    db=new DatabaseSync(':memory:');
    db.exec(readFileSync(new URL('../../server/citizen-session/schema.sql',import.meta.url),'utf8'));
    const database=asStore(db);
    const key=await importSessionKey(randomIdentifier());
    service=new CitizenSessionService(new CitizenSessionStore(database),provider,key);
    emailHandler=createCitizenEmailHandler(service,provider,new CitizenRecoveryStore(database),new CitizenEmailFlowStore(database),key,appOrigin);
    sessionHandler=createCitizenSessionHandler(service,provider,appOrigin);
  });
  afterAll(()=>db?.close());
  it('registers, confirms, signs in, restores and revokes sessions, recovers password and rejects replay',async()=>{
    const registration=await emailHandler(request('/api/citizen/email/register','POST',[],{email,password,fullName:'CI Citizen',phone:'03001234567'}));
    expect(registration.status).toBe(200);
    expect(await registration.json()).toEqual({state:'verification'});
    const signupFlow=cookies(registration);
    expect(signupFlow.some(c=>c.startsWith('__Host-awaaz-email-flow=signup.'))).toBe(true);
    const code=await getEmailCode('signup');
    const confirmed=await emailHandler(request('/api/citizen/email/exchange','POST',signupFlow,{code,purpose:'signup'}));
    expect(confirmed.status).toBe(200);
    const confirmedBody=await confirmed.json();
    expect(confirmedBody.state).toBe('authenticated');
    expect(confirmedBody.citizen.email).toBe(email);
    expect(confirmedBody).not.toHaveProperty('access_token');
    const first=cookies(confirmed).filter(c=>c.startsWith(COOKIE_NAME+'='));
    expect(first).toHaveLength(1);
    expect((await sessionHandler(request('/api/citizen/session','GET',first))).status).toBe(200);
    const login=await sessionHandler(request('/api/citizen/session/login','POST',[],{email,password,remember:true}));
    expect(login.status).toBe(200);
    expect(login.headers.get('Set-Cookie')).toContain('HttpOnly');
    expect(login.headers.get('Set-Cookie')).toContain('Max-Age=2592000');
    const second=cookies(login);
    expect(readSessionCookie(login.headers.get('Set-Cookie'))).not.toBe(readSessionCookie(confirmed.headers.getSetCookie().find(c=>c.startsWith(COOKIE_NAME+'='))??null));
    const devices=await sessionHandler(request('/api/citizen/session/devices','GET',second));
    expect(devices.status).toBe(200);
    const deviceList=(await devices.json()).devices;
    expect(deviceList).toHaveLength(2);
    const other=deviceList.find((d:{current:boolean})=>!d.current);
    expect((await sessionHandler(request('/api/citizen/session/devices/revoke','POST',second,{deviceId:other.device_id}))).status).toBe(200);
    expect((await sessionHandler(request('/api/citizen/session','GET',first))).status).toBe(401);
    const recovery=await emailHandler(request('/api/citizen/email/recover','POST',[],{email}));
    expect(recovery.status).toBe(200);
    const recoveryCode=await getEmailCode('recovery');
    const exchanged=await emailHandler(request('/api/citizen/email/exchange','POST',cookies(recovery),{code:recoveryCode,purpose:'recovery'}));
    expect(exchanged.status).toBe(200);
    expect(await exchanged.json()).toEqual({state:'recovery'});
    const recoveryCookies=cookies(exchanged).filter(c=>c.startsWith('__Host-awaaz-recovery='));
    expect((await sessionHandler(request('/api/citizen/session','GET',recoveryCookies))).status).toBe(401);
    const reset=await emailHandler(request('/api/citizen/email/password','POST',recoveryCookies,{password:newPassword}));
    expect(reset.status).toBe(200);
    expect(await reset.json()).toEqual({state:'password_changed',revocationConfirmed:true});
    expect((await sessionHandler(request('/api/citizen/session','GET',second))).status).toBe(401);
    expect((await emailHandler(request('/api/citizen/email/password','POST',recoveryCookies,{password:newPassword}))).status).toBe(401);
    expect((await sessionHandler(request('/api/citizen/session/login','POST',[],{email,password,remember:false}))).status).toBe(401);
    const fresh=await sessionHandler(request('/api/citizen/session/login','POST',[],{email,password:newPassword,remember:false}));
    expect(fresh.status).toBe(200);
    expect(fresh.headers.get('Set-Cookie')).not.toContain('Max-Age=');
    expect((await sessionHandler(request('/api/citizen/session/logout','POST',cookies(fresh)))).status).toBe(200);
    expect((await sessionHandler(request('/api/citizen/session','GET',cookies(fresh)))).status).toBe(401);
  },120_000);
});
