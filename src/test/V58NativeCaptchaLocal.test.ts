// @vitest-environment node
// Local Supabase only. Official public dummy Turnstile token, not a bypass
// against any hosted deployment. No hosted Supabase or real user accounts.
import { describe,it,expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { randomUUID,randomBytes } from 'node:crypto';
import { SupabaseCitizenProvider } from '../../server/citizen-session/provider';
import { SupabaseStaffProvider } from '../../server/staff-session/provider';
const local='http://127.0.0.1:54321';
const approved='https://jvbulmmdwovtgaxojxhn.supabase.co';
const dummy='XXXX.DUMMY.TOKEN.XXXX';
describe.skipIf(process.env.NATIVE_CAPTCHA_LOCAL_TEST!=='1')('Actual native CAPTCHA on disposable Auth',()=>{
 it('requires proof on direct auth requests and verifies the configured provider decision',async()=>{
  if(process.env.API_URL!==local||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)throw Error('Local fixture required');
  const mode=process.env.NATIVE_CAPTCHA_TEST_MODE;
  if(mode!=='accept'&&mode!=='reject')throw Error('Explicit isolated CAPTCHA fixture mode required');
  const key=process.env.ANON_KEY;
  const root=createClient(local,process.env.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const email='qa-'+randomUUID()+'@example.invalid',password='Qa1!'+randomBytes(32).toString('hex');
  const made=await root.auth.admin.createUser({email,password,email_confirm:true});if(made.error)throw made.error;
  const transport:typeof fetch=async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
   if(url.origin!==approved)throw Error('Unexpected transport origin');
   return fetch(local+url.pathname+url.search,init);
  };
  const citizen=new SupabaseCitizenProvider(approved,key,transport);
  const staff=new SupabaseStaffProvider(approved,key,transport);
  const signup='qa-'+randomUUID()+'@example.invalid';
  for(const [path,body] of [
    ['/auth/v1/token?grant_type=password',{email,password}],
    ['/auth/v1/signup',{email:signup,password}],
    ['/auth/v1/recover',{email}],
  ] as const){
   for(const proof of mode==='reject'?[undefined,dummy]:[undefined]){
    const res=await fetch(local+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({...body,...(proof?{gotrue_meta_security:{captcha_token:proof}}:{})})});
    expect(res.ok,`${mode}: ${path}, ${proof?'provider rejection':'missing proof'}`).toBe(false);const j=await res.json();expect(JSON.stringify(j),`${mode}: ${path}`).toMatch(/captcha|security verification/i);
   }
  }
  if(mode==='reject'){
   await expect(citizen.signIn(email,password,dummy)).rejects.toThrow();
   await expect(staff.login({role:'admin',department:null},email,password,dummy)).rejects.toThrow();
   console.log('PASS native CAPTCHA rejection: missing proof and provider-rejected dummy proof denied by isolated Auth');
   return;
  }
  const c=await citizen.signIn(email,password,dummy);expect(c.accessToken).toBeTruthy();
  const a=await staff.login({role:'admin',department:null},email,password,dummy);expect(a.accessToken).toBeTruthy();
  // This only tests transport and native Auth, not staff role authorization.
  await citizen.revoke(c.accessToken);await staff.revoke(a.accessToken);
  const r=await citizen.register(signup,password,'Synthetic Test','03000000000','a'.repeat(43),'http://127.0.0.1:3000',dummy);
  expect(r).toBe('verification');
  await citizen.requestRecovery(email,'a'.repeat(43),'http://127.0.0.1:3000',dummy);
  console.log('PASS native CAPTCHA: direct missing proof rejected on login, signup, recovery; provider adapters accepted official dummy proof in isolated Auth');
 },120000);
});
