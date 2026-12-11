// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {createAuthInFlightRead} from '../lib/authInFlight';
import {SupabaseCitizenProvider} from '../../server/citizen-session/provider';
const origin='https://jvbulmmdwovtgaxojxhn.supabase.co';
const user={id:'00000000-0000-4000-8000-000000000001',email:'qa@example.invalid',email_confirmed_at:'2026-01-01T00:00:00.000Z'};
function deferred<T>(){
 let resolve!:(v:T)=>void,reject!:(reason?:unknown)=>void;
 const promise=new Promise<T>((res,rej)=>{resolve=res;reject=rej;});
 return {promise,resolve,reject};
}
describe('V60 authentication request coalescing',()=>{
 it('shares concurrent reads but never caches a settled result',async()=>{
  const first=deferred<string>();
  const read=vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce('next');
  const f=createAuthInFlightRead(read as (key:string)=>Promise<string>);
  const a=f.get('citizen'),b=f.get('citizen');
  expect(a).toBe(b);await Promise.resolve();expect(read).toHaveBeenCalledTimes(1);
  first.resolve('old');expect(await a).toBe('old');expect(await b).toBe('old');
  expect(await f.get('citizen')).toBe('next');expect(read).toHaveBeenCalledTimes(2);
 });
 it('invalidates a pending session read across sign-in or sign-out',async()=>{
  const old=deferred<string|null>(),fresh=deferred<string|null>();
  const read=vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  const f=createAuthInFlightRead(read as (key:string)=>Promise<string|null>);
  const a=f.get('citizen');await Promise.resolve();
  f.invalidate();const b=f.get('citizen');await Promise.resolve();
  old.resolve('stale identity');fresh.resolve(null);
  expect(await a).toBeNull();expect(await b).toBeNull();expect(read).toHaveBeenCalledTimes(2);
 });
 it('does not reuse errors or results across department scopes',async()=>{
  const read=vi.fn().mockRejectedValueOnce(Error('transient')).mockResolvedValueOnce('kmc').mockResolvedValueOnce('ssgc');
  const f=createAuthInFlightRead(read as (key:string)=>Promise<string>);
  await expect(f.get('kmc')).rejects.toThrow('transient');
  const a=f.get('kmc'),b=f.get('ssgc');expect(a).not.toBe(b);
  expect(await a).toBe('kmc');expect(await b).toBe('ssgc');expect(read).toHaveBeenCalledTimes(3);
 });
});
function makeProvider(share:boolean){
 const transport=vi.fn(async (input:RequestInfo|URL)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(url.pathname==='/auth/v1/user')return new Response(JSON.stringify(user),{status:200});
  if(url.pathname==='/rest/v1/profiles')return new Response(JSON.stringify([{role:'citizen'}]),{status:200});
  if(url.pathname==='/auth/v1/logout')return new Response(null,{status:204});
  throw Error('Unexpected URL');
 });
 const provider=new SupabaseCitizenProvider(origin,'sb_publishable_fixture',transport as typeof fetch,share);
 return {transport,provider};
}
describe('V60 request-local signup identity validation',()=>{
 it('uses two provider calls rather than four for the exact same signup exchange token',async()=>{
  const {transport,provider}=makeProvider(true);
  expect(await provider.validateCitizen('a')).toMatchObject({id:user.id,email:user.email});
  expect(await provider.validateCitizen('a')).toMatchObject({id:user.id,email:user.email});
  expect(transport).toHaveBeenCalledTimes(2);
  expect(await provider.validateCitizen('a')).not.toBeNull();expect(transport).toHaveBeenCalledTimes(4);
 });
 it('does not reuse another token or another request identity proof',async()=>{
  const a=makeProvider(true),b=makeProvider(true);
  await a.provider.validateCitizen('a');await a.provider.validateCitizen('b');await b.provider.validateCitizen('b');
  expect(a.transport).toHaveBeenCalledTimes(4);expect(b.transport).toHaveBeenCalledTimes(2);
 });
 it('preserves independent validation outside the signup exchange',async()=>{
  const {transport,provider}=makeProvider(false);
  await provider.validateCitizen('a');await provider.validateCitizen('a');
  expect(transport).toHaveBeenCalledTimes(4);
 });
});
