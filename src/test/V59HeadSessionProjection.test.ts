// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {SupabaseStaffProvider} from '../../server/staff-session/provider';
const id='11111111-1111-4111-8111-111111111111',scope={role:'head' as const,department:'kmc'};
function fixture(aal:'aal1'|'aal2'='aal2',projection:unknown=undefined){
 const result=projection===undefined?{id,department:'kmc',role:'head',aal,full_name:'Head',staff_username:'head-1',must_change_password:false}:projection;
 const f=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const path=new URL(String(input)).pathname;
  if(path==='/auth/v1/user')return Response.json({id,email:'head@example.invalid',email_confirmed_at:'2026-01-01'});
  if(path==='/rest/v1/rpc/v59_head_session_projection'){expect(JSON.parse(String(init?.body))).toEqual({p_department:'kmc'});return Response.json(result);}
  throw Error('Unexpected provider call');
 });
 const p=new SupabaseStaffProvider('https://jvbulmmdwovtgaxojxhn.supabase.co','sb_publishable_fixture',f as typeof fetch);
 return {p,f,t:{accessToken:'x.'+btoa(JSON.stringify({sub:id,aal,exp:Math.floor(Date.now()/1000)+3600}))+'.x',refreshToken:'fixture-refresh',expiresAt:Date.now()+3600000}};
}
describe('V59 fresh HOD projection',()=>{
 it.each(['aal1','aal2'] as const)('keeps identity plus fresh scoped authorization in two calls (%s)',async aal=>{
  const {p,f,t}=fixture(aal);expect(await p.validate(t,scope)).toMatchObject({id,role:'head',department:'kmc',aal,username:'head-1'});expect(f).toHaveBeenCalledTimes(2);
 });
 it.each([null,{id,role:'officer',department:'kmc',aal:'aal2'},{id,role:'head',department:'kwsc',aal:'aal2'},{id:'wrong',role:'head',department:'kmc',aal:'aal2'},{id,role:'head',department:'kmc',aal:'aal1'}])('fails closed on invalid projection %j',async row=>{
  const {p,t}=fixture('aal2',row);expect(await p.validate(t,scope)).toBeNull();
 });
});
