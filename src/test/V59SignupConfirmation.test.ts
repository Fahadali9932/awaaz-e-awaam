// @vitest-environment node
import {describe,it,expect,vi} from 'vitest';
import {createCitizenEmailHandler} from '../../server/citizen-session/email';
import {importSessionKey,hashIdentifier} from '../../server/citizen-session/security';
import {SessionDenied,type CitizenSessionService} from '../../server/citizen-session/service';
import type {CitizenEmailFlowStore} from '../../server/citizen-session/store';
import type {SupabaseCitizenProvider} from '../../server/citizen-session/provider';
const origin='https://awaaz-e-awam.pages.dev';
const email='fixture@example.invalid',token='pkce_'+ 'a'.repeat(64),verifier='b'.repeat(64);
const tokens={accessToken:'test-access',refreshToken:'test-refresh',expiresAt:Date.now()+60000};
const user={id:'00000000-0000-4000-8000-000000000001',email};
async function fixture(hasFlow=false){
 const emailHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email))),b=>b.toString(16).padStart(2,'0')).join('');
 const flow=hasFlow?{id_hash:await hashIdentifier(verifier),purpose:'signup',email_hash:emailHash,expires_at:Date.now()+60000}:null;
 const consume=vi.fn().mockResolvedValueOnce(flow).mockResolvedValue(null);
 const verifySignupToken=vi.fn().mockResolvedValueOnce(tokens).mockRejectedValue(new SessionDenied('used'));
 const validateCitizen=vi.fn().mockResolvedValue(user),revoke=vi.fn().mockResolvedValue(undefined),exchangeCode=vi.fn().mockResolvedValue(tokens);
 const provider={verifySignupToken,validateCitizen,revoke,exchangeCode} as unknown as SupabaseCitizenProvider;
 const issue=vi.fn().mockResolvedValue({identifier:'c'.repeat(64),citizen:user});
 const service={issue,logout:vi.fn()} as unknown as CitizenSessionService;
 const recovery={create:vi.fn(),consume:vi.fn()};
 const handler=createCitizenEmailHandler(service,provider,recovery,{consume} as unknown as CitizenEmailFlowStore,await importSessionKey('d'.repeat(64)),origin);
 const post=(body:unknown,cookie='',requestOrigin=origin)=>handler(new Request(origin+'/api/citizen/email/exchange',{method:'POST',headers:{Origin:requestOrigin,'X-Awaaz-CSRF':'1','Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)}));
 return {post,consume,verifySignupToken,validateCitizen,revoke,exchangeCode,issue,recovery};
}
describe('V59 signup email confirmation security',()=>{
 it('automatically issues an opaque HttpOnly session for the originating signup browser',async()=>{
  const f=await fixture(true);
  const r=await f.post({purpose:'signup',tokenHash:token},'__Host-awaaz-email-flow=signup.'+verifier);
  expect(r.status).toBe(200);expect(await r.json()).toEqual({state:'authenticated',citizen:user});
  expect(r.headers.get('set-cookie')).toContain('__Host-awaaz-citizen='+'c'.repeat(64));expect(r.headers.get('set-cookie')).toContain('HttpOnly');expect(f.issue).toHaveBeenCalledOnce();expect(f.exchangeCode).not.toHaveBeenCalled();
 });
 it('does not consume a link in an unrelated browser until the user explicitly supplies their email',async()=>{
  const f=await fixture();
  const first=await f.post({purpose:'signup',tokenHash:token});expect(first.status).toBe(400);expect(await first.json()).toMatchObject({code:'EMAIL_CONTEXT_REQUIRED'});expect(f.verifySignupToken).not.toHaveBeenCalled();
  const r=await f.post({purpose:'signup',tokenHash:token,email});expect(r.status).toBe(200);expect(f.issue).toHaveBeenCalledOnce();
  const replay=await f.post({purpose:'signup',tokenHash:token,email});expect(replay.status).toBe(400);expect(f.issue).toHaveBeenCalledOnce();
 });
 it('rejects email mismatches and revokes the newly returned provider session',async()=>{
  const f=await fixture();
  const r=await f.post({purpose:'signup',tokenHash:token,email:'someone-else@example.invalid'});expect(r.status).toBe(403);expect(f.revoke).toHaveBeenCalledWith(tokens.accessToken);expect(f.issue).not.toHaveBeenCalled();expect(r.headers.get('set-cookie')).toBeNull();
 });
 it('rejects wrong purpose, mixed code and token and cross-origin mutation before provider verification',async()=>{
  const f=await fixture();
  expect((await f.post({purpose:'recovery',tokenHash:token,email})).status).toBe(400);
  expect((await f.post({purpose:'signup',tokenHash:token,code:'somecode',email})).status).toBe(400);
  expect((await f.post({purpose:'signup',tokenHash:token,email},'','https://evil.invalid')).status).toBe(403);
  expect(f.verifySignupToken).not.toHaveBeenCalled();expect(f.issue).not.toHaveBeenCalled();expect(f.recovery.create).not.toHaveBeenCalled();
 });
 it('rejects a provider identity without a valid citizen role',async()=>{
  const f=await fixture();f.validateCitizen.mockResolvedValueOnce(null);
  expect((await f.post({purpose:'signup',tokenHash:token,email})).status).toBe(403);expect(f.revoke).toHaveBeenCalledOnce();expect(f.issue).not.toHaveBeenCalled();
 });
});
