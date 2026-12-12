// @vitest-environment node
// Real JWTs and TOTP from disposable local Auth; local SQLite for the D1 contract.
// Real local Auth, TOTP, V57 Edge Function and PostgREST; only Cloudflare Turnstile verification is stubbed.
import { describe,it,expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { randomUUID,randomBytes,createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleStaffRequest,type StaffRuntime } from '../../server/staff-session/runtime';
import type { SessionDatabase,SessionStatement } from '../../server/citizen-session/store';
const LOCAL='http://127.0.0.1:54321',BACKEND='https://jvbulmmdwovtgaxojxhn.supabase.co',ORIGIN='https://staff.local.invalid';
const enabled=process.env.CITIZEN_LOCAL_AUTH_TEST==='1';
function totp(secret:string){
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,value=0;const bytes:number[]=[];
 for(const c of secret.toUpperCase().replace(/=+$/,'')){const n=alphabet.indexOf(c);if(n<0)throw Error('Invalid test factor');value=(value<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((value>>bits)&255);}}
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',Buffer.from(bytes)).update(counter).digest();const off=digest[digest.length-1]&15;
 return String((digest.readUInt32BE(off)&0x7fffffff)%1000000).padStart(6,'0');
}
describe.skipIf(!enabled)('V58C real local staff cookie gateway',()=>{
 it('preserves officer passwords, genuine head/admin MFA, cookie rotation, scoped RLS and logout',async()=>{
  if(process.env.API_URL!==LOCAL||!process.env.ANON_KEY||!process.env.SERVICE_ROLE_KEY)throw Error('Disposable local Auth stack required');
  const root=createClient(LOCAL,process.env.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const check=(e:unknown)=>{if(e)throw Error('Local fixture: '+(e as {message:string}).message);};
  const people={} as Record<'head'|'officer'|'admin'|'other',{id:string;email:string;password:string}>;
  check((await root.from('departments').upsert([{id:'kmc'},{id:'kwsc'}],{onConflict:'id'})).error);
  for(const name of ['head','officer','admin','other'] as const){
   const email=name+'-'+randomUUID()+'@example.invalid',password='Qa1!'+randomBytes(24).toString('hex');
   const x=await root.auth.admin.createUser({email,password,email_confirm:true});check(x.error);const id=x.data.user!.id;
   check((await root.from('profiles').update({role:name==='admin'?'main_admin':name==='other'?'citizen':'department_staff',full_name:'Synthetic '+name}).eq('id',id)).error);
   if(name==='head'||name==='officer')check((await root.from('department_memberships').insert({user_id:id,department_id:'kmc',staff_role:name,status:'active',staff_username:name+'-qa'})).error);
   people[name]={id,email,password};
  }
  const a=randomUUID(),b=randomUUID(),order=randomUUID();
  check((await root.from('complaints').insert([{id:a,citizen_id:people.other.id,assigned_department_id:'kmc',assigned_department_ids:['kmc'],status:'assigned',description:'Synthetic A',sanitized_description:'Synthetic A'},{id:b,citizen_id:people.other.id,assigned_department_id:'kwsc',assigned_department_ids:['kwsc'],status:'assigned',description:'Synthetic B',sanitized_description:'Synthetic B'}])).error);
  check((await root.from('department_work_orders').insert({id:order,department_id:'kmc',officer_id:people.officer.id})).error);
  check((await root.from('department_work_order_reports').insert({order_id:order,complaint_id:a})).error);
  const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../../server/staff-session/schema.sql',import.meta.url),'utf8'));
  const adapter:SessionDatabase={prepare(sql){const stmt=db.prepare(sql);const wrap=(values:(string|number|null)[]):SessionStatement=>({bind:(...v)=>wrap(v),first:async<T>()=>(stmt.get(...values)??null) as T|null,all:async<T>()=>({results:stmt.all(...values) as T[]}),run:async()=>({meta:{changes:Number(stmt.run(...values).changes)}})});return wrap([]);}};
  const env:StaffRuntime={STAFF_SESSIONS_ENABLED:'true',STAFF_ORIGIN:ORIGIN,STAFF_SESSION_KEY:randomBytes(32).toString('hex'),STAFF_DB:adapter,STAFF_TURNSTILE_SECRET:'synthetic',STAFF_SUPABASE_ANON_KEY:process.env.ANON_KEY,VITE_SUPABASE_URL:BACKEND};
  const transport:typeof fetch=async(input,init)=>{
   const req=new Request(input,init),u=new URL(req.url);
   if(u.origin==='https://challenges.cloudflare.com'){
    expect(u.pathname).toBe('/turnstile/v0/siteverify');const b=await req.json();return Response.json({success:b.response==='synthetic-pass',hostname:'staff.local.invalid',action:'login'});
   }
   if(u.origin!==BACKEND)throw Error('Unexpected external request');
   if(u.pathname==='/functions/v1/staff-credential-exchange'){
    const b=await req.json();
    return fetch(LOCAL+'/functions/v1/staff-credential-exchange',{method:'POST',
     headers:{apikey:process.env.ANON_KEY!,Authorization:'Bearer '+process.env.ANON_KEY!,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.44'},
     body:JSON.stringify(b)});
   }
   const response=await fetch(LOCAL+u.pathname+u.search,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:await req.arrayBuffer()});
   if(u.pathname==='/auth/v1/factors'&&req.method==='POST'){
    const body=await response.clone().json().catch(()=>({}));
    const qr=body?.totp?.qr_code;
    const raw=typeof qr==='string'?qr.trim():'';
    let decoded='';
    try{decoded=Buffer.from(raw.replace(/\s/g,''),'base64').toString('utf8').trimStart();}catch{}
    console.log('SAFE_QR_FORMAT',JSON.stringify({
     status:response.status,length:raw.length,startsDataUri:raw.startsWith('data:image/'),
     startsSvg:/^<svg/i.test(raw),startsXml:/^<\?xml/i.test(raw),
     base64Standard:/^[A-Za-z0-9+/=\r\n]+$/.test(raw),
     base64Url:/^[A-Za-z0-9_\-=\r\n]+$/.test(raw),
     decodedStartsSvg:/^<svg/i.test(decoded),decodedStartsXml:/^<\?xml/i.test(decoded),
     decodedStartsDataUri:/^data:image\//i.test(decoded),decodedContainsSvg:decoded.includes('<svg'),
     decodedPng:decoded.startsWith('\x89PNG')
    }));
   }
   return response;
  };
  type Role='head'|'officer'|'admin';const tab:Record<Role,string>={head:'a'.repeat(32),officer:'b'.repeat(32),admin:'c'.repeat(32)};
  const cookies=(r:Response)=>r.headers.get('set-cookie')?.split(';')[0]??'';
  async function api(role:Role,path:string,body?:unknown,cookie='',extra:Record<string,string>={}){
   const req=new Request(ORIGIN+'/api/staff/'+role+'/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Awaaz-CSRF':'1','X-Awaaz-Tab':tab[role],'CF-Connecting-IP':'192.0.2.'+(role==='head'?11:role==='officer'?12:13),'X-Awaaz-Bot-Token':'synthetic-pass',...(role==='admin'?{}:{'X-Awaaz-Department':'kmc'}),...(body===undefined?{}:{Origin:ORIGIN}),...(cookie?{Cookie:cookie}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
   const res=await handleStaffRequest(req,env,transport);
   expect(res.headers.get('cache-control')).toContain('no-store');
   return res;
  }
  async function login(role:Role,identifier:string,password:string){
   const res=await api(role,'login',{identifier,password});expect(res.status).toBe(200);
   const data=await res.json();expect(data).not.toHaveProperty('access_token');expect(data).not.toHaveProperty('refresh_token');expect(data.session.id).toBe(people[role].id);
   expect(res.headers.get('set-cookie')).toContain('Secure; HttpOnly; SameSite=Strict');expect(cookies(res)).not.toBe('');
   return {cookie:cookies(res),view:data.session};
  }
  async function mfa(role:'head'|'admin',pending:string){
   const en=await api(role,'enroll',{},pending);expect(en.status).toBe(200);const factor=await en.json();
   const ch=await api(role,'challenge',{factorId:factor.id},pending);expect(ch.status).toBe(200);const challenge=await ch.json();
   const ver=await api(role,'verify',{factorId:factor.id,challengeId:challenge.id,code:totp(factor.totp.secret)},pending);expect(ver.status).toBe(200);
   const data=await ver.json();expect(data.session.ready).toBe(true);expect(data.session.aal).toBe('aal2');expect(data).not.toHaveProperty('access_token');
   expect(cookies(ver)).not.toBe(pending);expect((await api(role,'session',undefined,pending)).status).toBe(401);
   return cookies(ver);
  }
  const dataPath='proxy/rest/v1/complaints?select=id&id=in.('+a+','+b+')';
  async function visible(role:Role,cookie:string,ids:string[]){
   const res=await api(role,dataPath,undefined,cookie,{Authorization:'Bearer deliberately-invalid-browser-token',apikey:'browser-supplied-key'});
   expect(res.status).toBe(200);const rows=await res.json();expect(rows.map((x:{id:string})=>x.id).sort()).toEqual([...ids].sort());
  }
  try{
   expect((await api('head','session')).status).toBe(401);
   expect((await api('head',dataPath)).status).toBe(401);
   expect((await api('head','login',{identifier:'head-qa',password:people.head.password},'',{Origin:'https://other.invalid'})).status).toBe(403);
   expect((await api('officer','login',{identifier:'head-qa',password:people.head.password})).status).toBe(401);
   // HOD/officer sign-in must not depend on Turnstile configuration or tokens.
   env.STAFF_TURNSTILE_SECRET=undefined;
   expect((await api('head','login',{identifier:'missing-qa',password:'wrong-password'},'',{'X-Awaaz-Bot-Token':'invalid'})).status).toBe(401);
   expect((await api('officer','login',{identifier:'missing-qa',password:'wrong-password'},'',{'X-Awaaz-Bot-Token':'invalid'})).status).toBe(401);
   expect((await api('head','login',{identifier:'head-qa',password:'wrong-password'},'',{'X-Awaaz-Bot-Token':'invalid'})).status).toBe(401);
   const h=await login('head','head-qa',people.head.password);expect(h.view.ready).toBe(false);
   expect((await api('head',dataPath,undefined,h.cookie)).status).toBe(403);
   expect((await api('head','session',undefined,h.cookie,{'X-Awaaz-Department':'kwsc'})).status).toBe(401);
   const hc=await mfa('head',h.cookie);await visible('head',hc,[a]);
   const o=await login('officer','officer-qa',people.officer.password);expect(o.view.ready).toBe(true);expect(o.view.aal).toBe('aal1');await visible('officer',o.cookie,[a]);
   expect((await api('officer','enroll',{},o.cookie)).status).toBe(403);
   expect((await api('head','session',undefined,o.cookie)).status).toBe(401);
   // Administrator verification remains protected by Turnstile.
   env.STAFF_TURNSTILE_SECRET='synthetic';
   expect((await api('admin','login',{identifier:'missing-admin@example.invalid',password:'wrong-password'},'',{'X-Awaaz-Bot-Token':'invalid'})).status).toBe(403);
   const adm=await login('admin',people.admin.email,people.admin.password);expect(adm.view.ready).toBe(false);
   expect((await api('admin',dataPath,undefined,adm.cookie)).status).toBe(403);
   const ac=await mfa('admin',adm.cookie);await visible('admin',ac,[a,b]);
   // Moderate isolated infrastructure concurrency: real local Auth and PostgREST,
   // synthetic data and in-memory D1 adapter only. No hosted service is contacted.
   const latencies=await Promise.all(Array.from({length:60},async(_,i)=>{
    const start=performance.now();
    if(i%3===0)await visible('head',hc,[a]);else if(i%3===1)await visible('officer',o.cookie,[a]);else await visible('admin',ac,[a,b]);
    return performance.now()-start;
   }));
   latencies.sort((x,y)=>x-y);
   console.log('PASS V58C isolated infrastructure: 60/60 authorized concurrent reads, p95 '+Math.round(latencies[Math.ceil(latencies.length*.95)-1])+' ms');
   expect((await api('head','logout',{},hc)).status).toBe(200);expect((await api('head',dataPath,undefined,hc)).status).toBe(401);
   expect((await api('officer','logout',{},o.cookie)).status).toBe(200);
   expect((await api('admin','logout',{},ac)).status).toBe(200);
   expect(db.prepare('SELECT count(*) AS n FROM staff_sessions').get()?.n).toBe(0);
   console.log('PASS V58C: real local staff Auth + TOTP, officer AAL1, HOD/admin AAL2, rotated HttpOnly cookies, role-bound proxy, logout');
  }finally{db.close();}
 },120000);
});
