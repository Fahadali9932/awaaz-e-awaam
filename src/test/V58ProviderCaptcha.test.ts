// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {readProviderCaptcha,captchaPayload} from '../../server/citizen-session/provider-captcha';
import {SupabaseCitizenProvider} from '../../server/citizen-session/provider';
import {SupabaseStaffProvider} from '../../server/staff-session/provider';
const backend='https://jvbulmmdwovtgaxojxhn.supabase.co',key='sb_publishable_local_test';
const req=(provider?:string)=>new Request('https://example.invalid',{headers:{'X-Awaaz-Bot-Token':'edge-test',...(provider?{'X-Awaaz-Provider-Bot-Token':provider}:{})}});
describe('Provider CAPTCHA readiness: independent proofs',()=>{
 it('never forwards the consumed edge challenge or requires a second challenge in legacy mode',()=>{
  expect(readProviderCaptcha(req('provider-test'),false)).toBeUndefined();
  expect(()=>readProviderCaptcha(req(),true)).toThrow();
  expect(()=>readProviderCaptcha(req('edge-test'),true)).toThrow();
  expect(()=>readProviderCaptcha(req('x'.repeat(2049)),true)).toThrow();
  expect(captchaPayload(readProviderCaptcha(req('provider-test'),true))).toEqual({gotrue_meta_security:{captcha_token:'provider-test'}});
 });
 it('forwards provider challenge for citizen sign-in, registration and recovery only',async()=>{
  const f=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{const u=new URL(String(input));const b=JSON.parse(String(init?.body));expect(b.gotrue_meta_security).toEqual({captcha_token:'provider-test'});return Response.json(u.pathname.endsWith('/token')?{access_token:'test',refresh_token:'test-refresh',expires_in:3600}:{identities:[{}]});});
  const p=new SupabaseCitizenProvider(backend,key,f as typeof fetch);
  await p.signIn('test@example.invalid','synthetic-password','provider-test');
  await p.register('test@example.invalid','synthetic-password','Test','03000000000','pkce','https://example.invalid/dashboard','provider-test');
  await p.requestRecovery('test@example.invalid','pkce','https://example.invalid/reset-password','provider-test');
  expect(f).toHaveBeenCalledTimes(3);
 });
 it('keeps provider CAPTCHA for admin while HOD/officer credential exchange sends no Cloudflare proof',async()=>{
  const f=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const u=new URL(String(input));const b=JSON.parse(String(init?.body));
   if(u.pathname.endsWith('/token'))expect(b.gotrue_meta_security).toEqual({captcha_token:'provider-test'});
   else expect(b.captchaToken).toBeUndefined();
   return Response.json({access_token:'x.'+btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600}))+'.x',refresh_token:'synthetic-refresh'});
  });
  const p=new SupabaseStaffProvider(backend,key,f as typeof fetch);
  await p.login({role:'admin',department:null},'test@example.invalid','synthetic','provider-test');
  await p.login({role:'head',department:'kmc'},'head-test','synthetic');
  await p.login({role:'officer',department:'kmc'},'officer-test','synthetic');
  expect(f).toHaveBeenCalledTimes(3);
 });
});
