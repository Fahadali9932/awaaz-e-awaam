// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {SupabaseCitizenProvider} from '../../server/citizen-session/provider';
import {SupabaseStaffProvider} from '../../server/staff-session/provider';
const origin='https://jvbulmmdwovtgaxojxhn.supabase.co';
const id='00000000-0000-4000-8000-000000000001';
const user={id,email:'qa@example.invalid',email_confirmed_at:'2026-01-01T00:00:00.000Z'};
const jwt=(aal='aal1',subject=id)=>'eyJhbGciOiJub25lIn0.'+btoa(JSON.stringify({sub:subject,aal,exp:Math.floor(Date.now()/1000)+600})).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_')+'.fixture';
const json=(value:unknown)=>new Response(JSON.stringify(value),{status:200});
function citizenFixture(profileRole='citizen',tokenSubject=id,returnedUser:unknown=user,share=true){
 const accessToken=jwt('aal1',tokenSubject);
 const transport=vi.fn(async (input:RequestInfo|URL)=>{
  const path=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url).pathname;
  if(path==='/auth/v1/token')return json({access_token:accessToken,refresh_token:'fixture',expires_in:600,user:returnedUser});
  if(path==='/auth/v1/user')return json(user);
  if(path==='/rest/v1/profiles')return json([{role:profileRole}]);
  throw Error('unexpected path');
 });
 return {provider:new SupabaseCitizenProvider(origin,'sb_publishable_fixture',transport as typeof fetch,true,share),transport,accessToken};
}
describe('V61 citizen fresh provider response optimization',()=>{
 it('skips only the redundant user read and still checks profile RLS',async()=>{
  const f=citizenFixture();
  const t=await f.provider.signIn(user.email,'fixture');
  expect(await f.provider.validateCitizen(t.accessToken)).toMatchObject({id,email:user.email});
  expect(f.transport.mock.calls.map(c=>new URL(String(c[0])).pathname)).toEqual(['/auth/v1/token','/rest/v1/profiles']);
 });
 it('retains role denial and never reuses a proof for another token',async()=>{
  const f=citizenFixture('department_staff');
  const t=await f.provider.signIn(user.email,'fixture');
  expect(await f.provider.validateCitizen(t.accessToken)).toBeNull();
  expect(await f.provider.validateCitizen(jwt('aal2'))).toBeNull();
  expect(f.transport.mock.calls.map(c=>new URL(String(c[0])).pathname)).toContain('/auth/v1/user');
 });
 it('falls back to the live user endpoint for incomplete or mismatched provider identity',async()=>{
  for(const f of [citizenFixture('citizen','00000000-0000-4000-8000-000000000002'),citizenFixture('citizen',id,null)]){
   const t=await f.provider.signIn(user.email,'fixture');
   expect(await f.provider.validateCitizen(t.accessToken)).toMatchObject({id});
   expect(f.transport.mock.calls.map(c=>new URL(String(c[0])).pathname)).toContain('/auth/v1/user');
  }
 });
});
describe('V61 concurrent staff authorization',()=>{
 it('starts independent checks together but denies access unless every check passes',async()=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const observed:string[]=[];
  const transport=vi.fn(async(input:RequestInfo|URL)=>{
   const path=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url).pathname;
   if(path==='/auth/v1/user')return json(user);
   observed.push(path);
   await gate;
   if(path.endsWith('v56_session_active'))return json(true);
   if(path.endsWith('/profiles'))return json([{role:'department_staff'}]);
   if(path.endsWith('/department_memberships'))return json([{staff_role:'officer',status:'active',department_id:'kmc'}]);
   if(path.endsWith('v16_staff_operational_access'))return json(false);
   throw Error('unexpected path');
  });
  const p=new SupabaseStaffProvider(origin,'sb_publishable_fixture',transport as typeof fetch);
  const result=p.validate({accessToken:jwt(),refreshToken:'fixture',expiresAt:Date.now()+600000},{role:'officer',department:'kmc'});
  try{await vi.waitFor(()=>expect(observed).toHaveLength(4));}finally{release();}
  expect(await result).toBeNull();
 });
});
