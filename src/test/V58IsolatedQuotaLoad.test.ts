// @vitest-environment node
// Local SQLite only. No hosted traffic, credentials, or external requests.
import { describe,it,expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { allowCitizenRequest } from '../../server/citizen-session/rate-limit';
import type { SessionDatabase,SessionStatement } from '../../server/citizen-session/store';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../../server/citizen-session/schema.sql',import.meta.url),'utf8'));
 const adapter:SessionDatabase={prepare(sql){
  const stmt=db.prepare(sql);
  const wrap=(values:(string|number|null)[]):SessionStatement=>({
   bind:(...args)=>wrap(args),
   first:async<T>()=>(stmt.get(...values)??null) as T|null,
   all:async<T>()=>({results:stmt.all(...values) as T[]}),
   run:async()=>({meta:{changes:Number(stmt.run(...values).changes)}}),
  });return wrap([]);
 }};
 return {db,adapter};
}
const now=300000000;
const req=(ip:string,path='/api/citizen/session/login')=>new Request('https://quota-test.invalid'+path,{method:'POST',headers:{'CF-Connecting-IP':ip}});
describe('V58B bounded concurrent quota verification',()=>{
 it('admits exactly 8 out of 1000 simultaneous requests in one login bucket and resets next window',async()=>{
  const {db,adapter}=fixture();try{
   const results=await Promise.all(Array.from({length:1000},()=>allowCitizenRequest(adapter,req('192.0.2.1'),'isolated-key',now)));
   expect(results.filter(Boolean)).toHaveLength(8);
   expect(await allowCitizenRequest(adapter,req('192.0.2.1'),'isolated-key',now+300000)).toBe(true);
   console.log('PASS single-bucket: 1000 attempts, 8 admitted, 992 rejected; window resets');
  }finally{db.close();}
 });
 it('enforces the global 300 request budget across 1000 synthetic network identities',async()=>{
  const {db,adapter}=fixture();try{
   const results=await Promise.all(Array.from({length:1000},(_,i)=>allowCitizenRequest(adapter,req('2001:db8::'+(i+1).toString(16)),'isolated-key',now)));
   expect(results.filter(Boolean)).toHaveLength(300);
   const stored=db.prepare('SELECT hits FROM citizen_rate_limits WHERE bucket=?').get('auth-global:'+now);
   expect(stored?.hits).toBe(300);
   expect(await allowCitizenRequest(adapter,req('192.0.2.3','/api/citizen/proxy/rest/v1/rpc/v1318_citizen_feedback'),'isolated-key',now)).toBe(true);
   console.log('PASS distributed-bucket: 1000 attempts, 300 admitted, 700 rejected; feedback remains independently available');
  }finally{db.close();}
 });
 it('rejects requests lacking the trusted edge IP and ignores spoofed forwarded headers',async()=>{
  const {db,adapter}=fixture();try{
   const result=await allowCitizenRequest(adapter,new Request('https://quota-test.invalid/api/citizen/session/login',{method:'POST',headers:{'X-Forwarded-For':'192.0.2.7'}}),'isolated-key',now);
   expect(result).toBe(false);
   expect(db.prepare('SELECT count(*) AS n FROM citizen_rate_limits').get()?.n).toBe(0);
  }finally{db.close();}
 });
});
