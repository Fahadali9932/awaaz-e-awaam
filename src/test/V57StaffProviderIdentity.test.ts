// @vitest-environment node
import { describe,it,expect,vi } from 'vitest';
import { SupabaseStaffProvider } from '../../server/staff-session/provider';
import type { ProviderTokens } from '../../server/citizen-session/security';
import type { StaffScope } from '../../server/staff-session/core';
const userId='123e4567-e89b-42d3-a456-426614174000';const exp=Math.floor(Date.now()/1000)+3600;
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
const token=(claims:Record<string,unknown>)=>'header.'+encode(claims)+'.signature';const anonKey=token({role:'anon'});
const tokens=(aal:'aal1'|'aal2'):ProviderTokens=>({accessToken:token({sub:userId,exp,aal}),refreshToken:'fixture-refresh-token',expiresAt:exp*1000});
function providerFor(projection:Record<string,unknown>){
 const calls:Array<{url:string;init:RequestInit}>=[];
 const fetcher=vi.fn(async(input:RequestInfo|URL,init:RequestInit={})=>{
  const url=String(input);calls.push({url,init});const path=new URL(url).pathname;
  if(path==='/auth/v1/user')return new Response(JSON.stringify({id:userId,email:'staff@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z'}),{status:200});
  if(path==='/rest/v1/rpc/v57_staff_session_identity')return new Response(JSON.stringify(projection),{status:200});
  return new Response(JSON.stringify({message:'unexpected request'}),{status:404});
 }) as unknown as typeof fetch;
 return {provider:new SupabaseStaffProvider('https://jvbulmmdwovtgaxojxhn.supabase.co',anonKey,fetcher),fetcher,calls};
}
describe('V57 staff provider identity projection',()=>{
 it.each([
  {scope:{role:'head',department:'kmc'} as StaffScope,aal:'aal1' as const,projection:{role:'head',department:'kmc',full_name:'Head',username:'head-01',must_change_password:false}},
  {scope:{role:'head',department:'kwsc'} as StaffScope,aal:'aal2' as const,projection:{role:'head',department:'kwsc',full_name:'Head',username:'head-02',must_change_password:false}},
  {scope:{role:'officer',department:'ssgc'} as StaffScope,aal:'aal1' as const,projection:{role:'officer',department:'ssgc',full_name:'Officer',username:'officer-01',must_change_password:false}},
  {scope:{role:'admin',department:null} as StaffScope,aal:'aal2' as const,projection:{role:'admin',department:null,full_name:'Administrator'}},
 ])('validates $scope.role/$aal with exactly one scoped identity RPC',async({scope,aal,projection})=>{
  const f=providerFor(projection);const result=await f.provider.validate(tokens(aal),scope);
  expect(result).toMatchObject({id:userId,email:'staff@example.invalid',role:scope.role,department:scope.department,aal});
  expect(f.calls).toHaveLength(2);
  expect(f.calls.map(x=>new URL(x.url).pathname)).toEqual(['/auth/v1/user','/rest/v1/rpc/v57_staff_session_identity']);
  expect(JSON.parse(String(f.calls[1].init.body))).toEqual({p_expected_role:scope.role,p_expected_department:scope.department});
  expect(new Headers(f.calls[1].init.headers).get('Authorization')).toBe('Bearer '+tokens(aal).accessToken);
 });
 it('rejects an identity projection for the wrong department or role',async()=>{
  const scope:StaffScope={role:'head',department:'kmc'};const f=providerFor({role:'head',department:'kwsc',full_name:'Head'});
  expect(await f.provider.validate(tokens('aal1'),scope)).toBeNull();expect(f.calls).toHaveLength(2);
 });
 it('does not call the identity RPC if Auth has not confirmed the account email',async()=>{
  const scope:StaffScope={role:'head',department:'kmc'};
  const fetcher=vi.fn(async()=>new Response(JSON.stringify({id:userId,email:'staff@example.invalid'}),{status:200})) as unknown as typeof fetch;
  const p=new SupabaseStaffProvider('https://jvbulmmdwovtgaxojxhn.supabase.co',anonKey,fetcher);
  expect(await p.validate(tokens('aal1'),scope)).toBeNull();expect(fetcher).toHaveBeenCalledTimes(1);
 });
});
