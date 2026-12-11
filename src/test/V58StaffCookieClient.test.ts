// @vitest-environment jsdom
import { describe,it,expect,vi,afterEach } from 'vitest';
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetModules();sessionStorage.clear();localStorage.clear();window.history.replaceState(null,'','/');});
describe('staff browser cookie client contract',()=>{
 it('uses only same-origin session/proxy requests and never saves or exposes provider tokens',async()=>{
  vi.stubEnv('VITE_STAFF_COOKIE_SESSIONS','true');
  window.history.replaceState(null,'','/department/head/login?dept=kmc');
  sessionStorage.setItem('awaaz-staff-head-old','old-sensitive-session');
  let active=false,aal:'aal1'|'aal2'='aal1';
  const requests:Array<{path:string;headers:Headers}>=[];
  const view=()=>({id:'synthetic-head',email:'head@example.invalid',role:'head',department:'kmc',aal,ready:aal==='aal2'});
  const fake=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,window.location.origin);
   expect(url.origin).toBe(window.location.origin);
   const headers=new Headers(init?.headers);requests.push({path:url.pathname,headers});
   expect(headers.get('X-Awaaz-CSRF')).toBe('1');expect(headers.has('Authorization')).toBe(false);expect(headers.has('apikey')).toBe(false);
   const path=url.pathname;
   if(path.endsWith('/login')){active=true;return Response.json({session:view()});}
   if(path.endsWith('/session'))return active?Response.json({session:view()}):Response.json({error:'Sign in required'},{status:401});
   if(path.endsWith('/challenge'))return Response.json({id:'synthetic-challenge'});
   if(path.endsWith('/verify')){aal='aal2';return Response.json({session:view()});}
   if(path.endsWith('/factors'))return Response.json({all:[],totp:[],phone:[],webauthn:[]});
   if(path.endsWith('/complaints'))return Response.json([{id:'synthetic-complaint'}]);
   if(path.endsWith('/logout')){active=false;return Response.json({success:true});}
   return Response.json({error:'Unexpected test request'},{status:500});
  });
  vi.stubGlobal('fetch',fake);
  const {staffSessionApi}=await import('../lib/staffSessionApi');
  const {createCookieStaffClient}=await import('../lib/cookieStaffClient');
  const client=createCookieStaffClient('https://jvbulmmdwovtgaxojxhn.supabase.co',fake as typeof fetch);
  expect(sessionStorage.getItem('awaaz-staff-head-old')).toBeNull();
  await staffSessionApi.login('synthetic-head','synthetic-password','kmc','synthetic-bot');
  const pending=await client.auth.getSession();expect(pending.data.session?.user.id).toBe('synthetic-head');expect(pending.data.session?.access_token).toBeUndefined();expect(pending.data.session?.refresh_token).toBeUndefined();
  expect((await client.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel).toBe('aal1');
  expect((await client.auth.mfa.challengeAndVerify({factorId:'synthetic-factor',code:'123456'})).error).toBeNull();
  expect((await client.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel).toBe('aal2');
  const result=await client.from('complaints').select('id');expect(result.error).toBeNull();expect(result.data).toEqual([{id:'synthetic-complaint'}]);
  expect(requests.some(r=>r.path==='/api/staff/head/proxy/rest/v1/complaints'&&r.headers.get('X-Awaaz-Department')==='kmc')).toBe(true);
  expect(Object.entries(sessionStorage).every(([key,value])=>key.startsWith('awaaz_staff_cookie_')&&!String(value).includes('password'))).toBe(true);
  expect(localStorage.length).toBe(0);
  await client.auth.signOut();expect((await client.auth.getSession()).data.session).toBeNull();
 });
});
