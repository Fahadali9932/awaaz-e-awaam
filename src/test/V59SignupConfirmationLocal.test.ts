// @vitest-environment node
// Real disposable local Auth only. Never uses hosted user records.
import {describe,it,expect} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {randomUUID,randomBytes} from 'node:crypto';
import {SupabaseCitizenProvider} from '../../server/citizen-session/provider';
const local='http://127.0.0.1:54321';
const approved='https://jvbulmmdwovtgaxojxhn.supabase.co';
describe.skipIf(process.env.SIGNUP_CONFIRMATION_LOCAL_TEST!=='1')('Actual isolated signup token exchange',()=>{
 it('accepts one-time signup hash, rejects replay and recovery hashes',async()=>{
  if(process.env.API_URL!==local||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)throw Error('Disposable local Auth fixture required');
  const key=process.env.ANON_KEY;
  const admin=createClient(local,process.env.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const email='qa-'+randomUUID()+'@example.com',password='Qa1!'+randomBytes(32).toString('hex');
  const transport:typeof fetch=async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
   if(url.origin!==approved)throw Error('Unexpected transport origin');
   return fetch(local+url.pathname+url.search,init);
  };
  const provider=new SupabaseCitizenProvider(approved,key,transport);
  const made=await admin.auth.admin.generateLink({type:'signup',email,password});
  if(made.error)throw Error('Could not create isolated signup link');
  const hash=made.data.properties.hashed_token;
  expect(hash).toMatch(/^[A-Za-z0-9_-]{32,256}$/);
  const tokens=await provider.verifySignupToken(hash);
  expect(tokens.accessToken).toBeTruthy();expect(tokens.refreshToken).toBeTruthy();
  const session=await admin.auth.admin.getUserById(made.data.user.id);
  expect(session.data.user?.email_confirmed_at).toBeTruthy();
  await expect(provider.verifySignupToken(hash)).rejects.toThrow();
  const recovery=await admin.auth.admin.generateLink({type:'recovery',email});
  if(recovery.error)throw Error('Could not create isolated recovery link');
  await expect(provider.verifySignupToken(recovery.data.properties.hashed_token)).rejects.toThrow();
  await provider.revoke(tokens.accessToken);
  console.log('PASS real local signup token: confirmed, issued provider tokens once, rejected replay and recovery token');
 },120000);
});
