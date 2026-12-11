// @vitest-environment node
// Genuine local Auth access tokens with production-derived RLS; no hosted calls.
import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { randomUUID,randomBytes,createHmac } from 'node:crypto';
const local='http://127.0.0.1:54321';
const enabled=process.env.CITIZEN_LOCAL_AUTH_TEST==='1';
function totp(secret:string){
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,value=0;const bytes:number[]=[];
 for(const c of secret.toUpperCase().replace(/=+$/,'')){const n=alphabet.indexOf(c);if(n<0)throw Error('Invalid test factor');value=(value<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((value>>bits)&255);}}
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',Buffer.from(bytes)).update(counter).digest();const off=digest[digest.length-1]&15;
 return String((digest.readUInt32BE(off)&0x7fffffff)%1000000).padStart(6,'0');
}
describe.skipIf(!enabled)('V58B genuine Auth and cross-role authorization matrix',()=>{
 it('denies cross-citizen and cross-department reads, role changes, AAL1 head/admin access and revoked JWTs',async()=>{
  if(process.env.API_URL!==local||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)throw Error('Disposable local stack required');
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const root=createClient(local,process.env.SERVICE_ROLE_KEY,opts);
  const names=['citizenA','citizenB','headA','headB','officerA','officerB','admin'] as const;
  type Name=typeof names[number];type Client=ReturnType<typeof createClient>;
  const people={} as Record<Name,{id:string;client:Client}>;
  const check=(error:unknown)=>{if(error)throw Error('Local fixture operation failed: '+(error as {message?:string}).message);};
  for(const name of names){
   const email=name.toLowerCase()+'-'+randomUUID()+'@example.invalid',password='Qa1!'+randomBytes(32).toString('hex');
   const created=await root.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{role:'main_admin'}});
   check(created.error);const id=created.data.user!.id;
   const client=createClient(local,process.env.ANON_KEY,opts);
   const signed=await client.auth.signInWithPassword({email,password});check(signed.error);expect(signed.data.user?.id).toBe(id);
   const self=await client.from('profiles').select('role').eq('id',id).single();check(self.error);expect(self.data?.role).toBe('citizen');
   if(!name.startsWith('citizen'))check((await root.from('profiles').update({role:name==='admin'?'main_admin':'department_staff'}).eq('id',id)).error);
   people[name]={id,client};
  }
  check((await root.from('departments').upsert([{id:'kmc'},{id:'kwsc'}],{onConflict:'id'})).error);
  check((await root.from('department_memberships').insert([
    {user_id:people.headA.id,department_id:'kmc',staff_role:'head',status:'active'},
    {user_id:people.headB.id,department_id:'kwsc',staff_role:'head',status:'active'},
    {user_id:people.officerA.id,department_id:'kmc',staff_role:'officer',status:'active'},
    {user_id:people.officerB.id,department_id:'kwsc',staff_role:'officer',status:'active'},
  ])).error);
  const a=randomUUID(),b=randomUUID(),unassigned=randomUUID(),oa=randomUUID(),ob=randomUUID();
  check((await root.from('complaints').insert([
    {id:a,citizen_id:people.citizenA.id,assigned_department_id:'kmc',assigned_department_ids:['kmc'],status:'assigned',description:'synthetic A',sanitized_description:'synthetic A',claim_code_hash:'synthetic hash'},
    {id:b,citizen_id:people.citizenB.id,assigned_department_id:'kwsc',assigned_department_ids:['kwsc'],status:'assigned',description:'synthetic B',sanitized_description:'synthetic B'},
    {id:unassigned,citizen_id:people.citizenB.id,assigned_department_id:'kmc',assigned_department_ids:['kmc'],status:'assigned',description:'synthetic C',sanitized_description:'synthetic C'},
  ])).error);
  check((await root.from('complaint_citizen_private').insert([{complaint_id:a,raw_description:'synthetic owner A'},{complaint_id:b,raw_description:'synthetic owner B'}])).error);
  check((await root.from('department_work_orders').insert([{id:oa,department_id:'kmc',officer_id:people.officerA.id},{id:ob,department_id:'kwsc',officer_id:people.officerB.id}])).error);
  check((await root.from('department_work_order_reports').insert([{order_id:oa,complaint_id:a},{order_id:ob,complaint_id:b}])).error);
  async function visible(name:Name,ids:string[]){
   const result=await people[name].client.from('complaints').select('id').in('id',[a,b,unassigned]);check(result.error);expect(result.data?.map(row=>row.id).sort()).toEqual([...ids].sort());
  }
  await visible('citizenA',[a]);await visible('citizenB',[b,unassigned]);
  await visible('officerA',[a]);await visible('officerB',[b]);
  await visible('headA',[]);await visible('headB',[]);await visible('admin',[]);
  for(const name of ['headA','headB','admin'] as const){
   const client=people[name].client;const enrolled=await client.auth.mfa.enroll({factorType:'totp'});check(enrolled.error);
   const factor=enrolled.data!;if(!('totp' in factor))throw Error('Missing local TOTP factor');
   const verified=await client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)});check(verified.error);
   const aal=await client.auth.mfa.getAuthenticatorAssuranceLevel();expect(aal.data?.currentLevel).toBe('aal2');
  }
  await visible('headA',[a,unassigned]);await visible('headB',[b]);await visible('admin',[a,b,unassigned]);
  for(const name of names){
   const client=people[name].client;
   const result=await client.from('complaint_citizen_private').select('complaint_id').in('complaint_id',[a,b,unassigned]);check(result.error);
   expect(result.data?.map(x=>x.complaint_id).sort()).toEqual((name==='citizenA'?[a]:name==='citizenB'?[b]:name==='admin'?[a,b]:[]).sort());
   const secret=await client.from('complaints').select('claim_code_hash');expect(secret.error?.code).toBe('42501');
   const escalation=await client.from('profiles').update({role:'main_admin'}).eq('id',people[name].id);expect(escalation.error?.code).toBe('42501');
  }
  const unauthorized=createClient(local,process.env.ANON_KEY,opts);expect((await unauthorized.from('complaints').select('id')).error?.code).toBe('42501');
  check((await root.rpc('qa_revoke_test_sessions',{p_user:people.headA.id})).error);await visible('headA',[]);
  check((await root.rpc('qa_revoke_test_sessions',{p_user:people.citizenA.id})).error);await visible('citizenA',[]);
  console.log('PASS V58B: 7 genuine Auth identities, AAL1/AAL2, 3 synthetic complaints, cross-owner and cross-department RLS, restricted columns and revoked sessions');
 },120000);
});
