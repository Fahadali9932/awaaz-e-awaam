// @vitest-environment node
import { describe,it,expect,vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { StaffSessionService,StaffSessionStore,StaffSessionDenied,staffCookie,readStaffCookie,type StaffScope,type StaffIdentity } from '../../server/staff-session/core';
import { importSessionKey,randomIdentifier } from '../../server/citizen-session/security';
import type { SessionDatabase,SessionStatement } from '../../server/citizen-session/store';
const head:StaffScope={role:'head',department:'kmc'};
const officer:StaffScope={role:'officer',department:'kmc'};
const other:StaffScope={role:'head',department:'kwsc'};
const admin:StaffScope={role:'admin',department:null};
const now=1000000;
const tokens={accessToken:'synthetic-first',refreshToken:'synthetic-refresh',expiresAt:now+3600000};
async function fixture(scope=head,aal:'aal1'|'aal2'='aal1'){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../../server/staff-session/schema.sql',import.meta.url),'utf8'));
 const adapter:SessionDatabase={prepare(sql){const statement=db.prepare(sql);const wrap=(values:(string|number|null)[]):SessionStatement=>({bind:(...a)=>wrap(a),first:async<T>()=>(statement.get(...values)??null) as T|null,all:async<T>()=>({results:statement.all(...values) as T[]}),run:async()=>({meta:{changes:Number(statement.run(...values).changes)}})});return wrap([]);}};
 const identity:StaffIdentity={...scope,id:'synthetic-staff',email:'staff@example.invalid',aal};
 const provider={validate:vi.fn(async(t:typeof tokens,s:StaffScope)=>s.role===identity.role&&s.department===identity.department?{...identity,aal:(t.accessToken==='synthetic-mfa'?'aal2':identity.aal) as 'aal1'|'aal2'}:null),refresh:vi.fn(async()=>tokens),revoke:vi.fn(async()=>{})};
 let clock=now;const service=new StaffSessionService(new StaffSessionStore(adapter),provider,await importSessionKey(randomIdentifier()),()=>clock);
 return {db,service,provider,advance:(ms:number)=>clock+=ms};
}
describe('V58C staff cookie server-session foundation',()=>{
 it('separates citizen, head, officer and admin cookies, rejects duplicate values',()=>{
  const id=randomIdentifier();const cookie=staffCookie('head',id);expect(cookie).toContain('Secure; HttpOnly; SameSite=Strict');expect(readStaffCookie('head',cookie)).toBe(id);expect(readStaffCookie('officer',cookie)).toBeNull();expect(readStaffCookie('admin',cookie)).toBeNull();expect(readStaffCookie('head',cookie+'; '+cookie)).toBeNull();
 });
 it('keeps tokens encrypted and rejects all non-MFA head data access',async()=>{
  const f=await fixture();try{const issued=await f.service.issue(tokens,head);expect(issued.session.ready).toBe(false);expect(JSON.stringify(issued)).not.toContain(tokens.accessToken);const row=f.db.prepare('SELECT encrypted_tokens FROM staff_sessions').get();expect(row?.encrypted_tokens).not.toContain(tokens.refreshToken);await expect(f.service.authorize(issued.identifier,head)).rejects.toBeInstanceOf(StaffSessionDenied);expect(await f.service.current(issued.identifier,other)).toBeNull();expect(await f.service.current(issued.identifier,officer)).toBeNull();}finally{f.db.close();}
 });
 it('rotates the cookie on verified MFA and invalidates the pending identifier',async()=>{
  const f=await fixture();try{const first=await f.service.issue(tokens,head);const next=await f.service.rotateAfterMfa(first.identifier,head,async()=>({...tokens,accessToken:'synthetic-mfa'}));expect(next.identifier).not.toBe(first.identifier);expect(next.session.ready).toBe(true);expect(await f.service.current(first.identifier,head)).toBeNull();expect((await f.service.authorize(next.identifier,head)).accessToken).toBe('synthetic-mfa');await f.service.logout(next.identifier,head);expect(await f.service.current(next.identifier,head)).toBeNull();}finally{f.db.close();}
 });
 it('does not accept a fake MFA upgrade, and consumes the failed pending session',async()=>{
  const f=await fixture(admin);try{const first=await f.service.issue(tokens,admin);await expect(f.service.rotateAfterMfa(first.identifier,admin,async()=>tokens)).rejects.toBeInstanceOf(StaffSessionDenied);expect(await f.service.current(first.identifier,admin)).toBeNull();expect(f.provider.revoke).toHaveBeenCalled();}finally{f.db.close();}
 });
 it('preserves password-only officers and bounded idle expiration',async()=>{
  const f=await fixture(officer);try{const first=await f.service.issue(tokens,officer);expect(first.session.ready).toBe(true);await expect(f.service.authorize(first.identifier,officer)).resolves.toBeDefined();f.advance(21*60000);expect(await f.service.current(first.identifier,officer)).toBeNull();}finally{f.db.close();}
 });
});

describe('logout during MFA rotation',()=>{
 it('a just-rotated old cookie can revoke but never authenticate the replacement',async()=>{
  const f=await fixture();try{const first=await f.service.issue(tokens,head);const next=await f.service.rotateAfterMfa(first.identifier,head,async()=>({...tokens,accessToken:'synthetic-mfa'}));expect(await f.service.current(first.identifier,head)).toBeNull();await f.service.logout(first.identifier,head);expect(await f.service.current(next.identifier,head)).toBeNull();}finally{f.db.close();}
 });
});
