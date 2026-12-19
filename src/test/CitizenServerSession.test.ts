// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  COOKIE_NAME, IDLE_SESSION_MS, REMEMBER_IDLE_MS, REMEMBER_SESSION_MS,
  randomIdentifier, hashIdentifier, importSessionKey, openTokens, sealTokens,
  sessionCookie, clearSessionCookie, readSessionCookie, isTrustedMutation,
  type ProviderTokens,
} from '../../server/citizen-session/security';
import { CitizenSessionStore, CitizenRecoveryStore, CitizenEmailFlowStore, type SessionDatabase, type SessionStatement } from '../../server/citizen-session/store';
import { CitizenSessionService, SessionUnavailable, SessionDenied, type CitizenIdentity } from '../../server/citizen-session/service';
import { createCitizenSessionHandler } from '../../server/citizen-session/http';
import { createCitizenProxyHandler } from '../../server/citizen-session/proxy';
import { createCitizenDataHandler } from '../../server/citizen-session/data';
import { createCitizenEmailHandler } from '../../server/citizen-session/email';
import { allowCitizenRequest } from '../../server/citizen-session/rate-limit';
import { handleCitizenRequest } from '../../server/citizen-session/runtime';

const databases: DatabaseSync[] = [];
afterEach(() => { while (databases.length) databases.pop()!.close(); });

function database(): SessionDatabase {
  const db = new DatabaseSync(':memory:');
  databases.push(db);
  db.exec(readFileSync(new URL('../../server/citizen-session/schema.sql',import.meta.url),'utf8'));
  return {
    prepare(sql: string) {
      const statement = db.prepare(sql);
      const wrap = (values: (string | number | null)[]): SessionStatement => ({
        bind: (...next) => wrap(next),
        first: async <T>() => (statement.get(...values) ?? null) as T | null,
        all: async <T>() => ({ results: statement.all(...values) as T[] }),
        run: async () => ({ meta: { changes: Number(statement.run(...values).changes) } }),
      });
      return wrap([]);
    },
  };
}

const START = 1_800_000_000_000;
const ORIGIN = 'https://citizen.example.invalid';
const USER: CitizenIdentity = { id: 'citizen-one', email: 'one@example.invalid' };
const OTHER: CitizenIdentity = { id: 'citizen-two', email: 'two@example.invalid' };
const tokens = (suffix = 'one', expiry = START + 90 * 86_400_000): ProviderTokens => ({
  accessToken: 'access-' + suffix, refreshToken: 'refresh-' + suffix, expiresAt: expiry,
});
async function fixture() {
  let now = START;
  const key = await importSessionKey(randomIdentifier());
  const db = database();
  const store = new CitizenSessionStore(db);
  const provider = {
    validateCitizen: vi.fn(async (token: string) => token.endsWith('other') ? OTHER : token.endsWith('staff') ? null : USER),
    refresh: vi.fn(async () => tokens('renewed')),
    revoke: vi.fn(async (_accessToken: string) => {}),
    signIn: vi.fn(async (_email: string,_password: string) => tokens()),
  };
  const service = new CitizenSessionService(store,provider,key,() => now);
  return { db, store, service, provider, key, advance: (delta: number) => { now += delta; }, now: () => now };
}
function request(path: string, method = 'GET', id?: string, body?: object, origin = ORIGIN, csrf = '1'): Request {
  const headers = new Headers();
  if (method !== 'GET') {
    headers.set('Origin',origin);
    headers.set('X-Awaaz-CSRF',csrf);
    if (body) headers.set('Content-Type','application/json');
  }
  if (id) headers.set('Cookie', COOKIE_NAME + '=' + id);
  return new Request(ORIGIN + '/api/citizen/session' + path, {
    method,headers,...(body ? { body: JSON.stringify(body) } : {}),
  });
}

describe('Citizen session security primitives', () => {
  it('uses a host-only HTTPS HttpOnly cookie and optional persistence', () => {
    const id = randomIdentifier();
    const cookie = sessionCookie(id,false);
    expect(cookie).toContain('Path=/; Secure; HttpOnly; SameSite=Lax');
    expect(cookie).not.toMatch(/Domain=|Max-Age=/);
    expect(sessionCookie(id,true)).toContain('Max-Age=2592000');
    expect(clearSessionCookie()).toContain('Max-Age=0');
    expect(readSessionCookie('unrelated=x; ' + COOKIE_NAME + '=' + id)).toBe(id);
    expect(readSessionCookie(COOKIE_NAME + '=' + id + '; ' + COOKIE_NAME + '=' + id)).toBeNull();
    expect(readSessionCookie(COOKIE_NAME + '=bad')).toBeNull();
    expect(randomIdentifier()).not.toBe(id);
  });

  it('encrypts provider tokens with a fresh IV and binds ciphertext to the session', async () => {
    const key = await importSessionKey(randomIdentifier());
    const hash = await hashIdentifier(randomIdentifier());
    const sealed = await sealTokens(key,hash,tokens());
    expect(sealed).not.toContain('refresh-one');
    expect(sealed).not.toBe(await sealTokens(key,hash,tokens()));
    expect(await openTokens(key,hash,sealed)).toEqual(tokens());
    await expect(openTokens(key,await hashIdentifier(randomIdentifier()),sealed)).rejects.toThrow();
    const tampered = sealed.slice(0,-1) + (sealed.endsWith('a') ? 'b' : 'a');
    await expect(openTokens(key,hash,tampered)).rejects.toThrow();
  });

  it('rejects cross-origin and simple-request mutations', () => {
    expect(isTrustedMutation(request('/logout','POST'),ORIGIN)).toBe(true);
    expect(isTrustedMutation(request('/logout','POST',undefined,undefined,'https://evil.example.invalid'),ORIGIN)).toBe(false);
    expect(isTrustedMutation(request('/logout','POST',undefined,undefined,ORIGIN,''),ORIGIN)).toBe(false);
    expect(isTrustedMutation(request(''),ORIGIN)).toBe(false);
  });
});

describe('Citizen server-side session lifecycle', () => {
  it('stores only a hash and encrypted provider credentials, issues fresh identifiers, and rejects staff', async () => {
    const { service,store } = await fixture();
    const issued = await service.issue(tokens(),false);
    const second = await service.issue(tokens(),false);
    expect(issued.identifier).not.toBe(second.identifier);
    expect(await store.read(issued.identifier)).toBeNull();
    const row = await store.read(await hashIdentifier(issued.identifier));
    expect(row?.user_id).toBe(USER.id);
    expect(row?.encrypted_tokens).not.toContain('access-one');
    expect(row?.encrypted_tokens).not.toContain('refresh-one');
    expect(await service.authenticate(issued.identifier)).toMatchObject({ citizen: USER });
    await expect(service.issue(tokens('staff'),false)).rejects.toBeInstanceOf(SessionDenied);
  });

  it('enforces idle expiry and an absolute remembered-session lifetime', async () => {
    const { service,store,advance,now } = await fixture();
    const standard = await service.issue(tokens(),false);
    advance(IDLE_SESSION_MS);
    expect(await service.authenticate(standard.identifier)).toBeNull();
    const remembered = await service.issue(tokens(),true);
    const hash = await hashIdentifier(remembered.identifier);
    const row = await store.read(hash);
    expect(row?.absolute_expires_at).toBe(now() + REMEMBER_SESSION_MS);
    expect(row?.idle_expires_at).toBe(now() + REMEMBER_IDLE_MS);
    for (let day = 0; day < 30; day++) {
      advance(23*60*60*1000);
      expect(await service.authenticate(remembered.identifier)).not.toBeNull();
    }
    advance(23*60*60*1000);
    expect(await service.authenticate(remembered.identifier)).not.toBeNull();
    advance(7*60*60*1000);
    expect(await service.authenticate(remembered.identifier)).toBeNull();
  });

  it('rotates provider tokens through a single exclusive refresh lease', async () => {
    const { service,store,provider,key } = await fixture();
    const issued = await service.issue(tokens('one',START+30_000),false);
    let complete!: (value: ProviderTokens) => void;
    let entered!: () => void;
    const started = new Promise<void>(resolve => { entered = resolve; });
    provider.refresh.mockImplementationOnce(async () => {
      entered();
      return new Promise<ProviderTokens>(resolve => { complete = resolve; });
    });
    const first = service.authenticate(issued.identifier);
    await started;
    await expect(service.authenticate(issued.identifier)).rejects.toBeInstanceOf(SessionUnavailable);
    complete(tokens('renewed'));
    await expect(first).resolves.toMatchObject({ tokens: tokens('renewed') });
    expect(provider.refresh).toHaveBeenCalledTimes(1);
    const hash = await hashIdentifier(issued.identifier);
    const row = await store.read(hash);
    expect(row?.refresh_lease_until).toBe(0);
    expect(await openTokens(key,hash,row!.encrypted_tokens)).toEqual(tokens('renewed'));
  });

  it('never retries a refresh lease whose upstream result is uncertain', async () => {
    const { service,store,provider,advance,now } = await fixture();
    const issued = await service.issue(tokens('one',START+30_000),false);
    const row = await store.read(await hashIdentifier(issued.identifier));
    expect(await store.claimRefresh(row!,now(),1000)).toBe(true);
    advance(1001);
    expect(await service.authenticate(issued.identifier)).toBeNull();
    expect(provider.refresh).not.toHaveBeenCalled();
  });

  it('limits device revocation to the authenticated owner and invalidates a revoked cookie', async () => {
    const { service,provider } = await fixture();
    const a = await service.issue(tokens(),false);
    const b = await service.issue(tokens('two'),true);
    const other = await service.issue(tokens('other'),false);
    const active = (await service.authenticate(a.identifier))!;
    const second = (await service.authenticate(b.identifier))!;
    const different = (await service.authenticate(other.identifier))!;
    expect(await service.devices(active)).toHaveLength(2);
    expect(await service.revokeDevice(active,different.deviceId)).toBe(false);
    expect(await service.revokeDevice(active,second.deviceId)).toBe(true);
    expect(await service.authenticate(b.identifier)).toBeNull();
    expect(await service.authenticate(other.identifier)).not.toBeNull();
    await service.logout(a.identifier);
    expect(await service.authenticate(a.identifier)).toBeNull();
    expect(provider.revoke).toHaveBeenCalledWith('access-one');
  });
});

describe('Citizen session HTTP contract (not yet exposed in Pages)', () => {
  it('returns an opaque cookie and a minimal identity, never provider tokens', async () => {
    const { service,provider } = await fixture();
    const handler = createCitizenSessionHandler(service,provider,ORIGIN);
    const response = await handler(request('/login','POST',undefined,{ email:'ONE@example.invalid',password:'test-password',remember:true }));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    expect(response.headers.get('Set-Cookie')).toContain('HttpOnly');
    const identifier = readSessionCookie(response.headers.get('Set-Cookie'));
    expect(identifier).not.toBeNull();
    expect(await response.json()).toEqual({ citizen: USER });
    expect(provider.signIn).toHaveBeenCalledWith('one@example.invalid','test-password');
    const status = await handler(request('','GET',identifier!));
    expect(await status.json()).toEqual({ citizen: USER });
    const logout = await handler(request('/logout','POST',identifier!));
    expect(logout.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect((await handler(request('','GET',identifier!))).status).toBe(401);
  });

  it('rejects a forged origin before touching authentication and prevents staff login', async () => {
    const { service,provider } = await fixture();
    const handler = createCitizenSessionHandler(service,provider,ORIGIN);
    const body = { email:'one@example.invalid',password:'test-password',remember:false };
    expect((await handler(request('/login','POST',undefined,body,'https://evil.example.invalid'))).status).toBe(403);
    expect(provider.signIn).not.toHaveBeenCalled();
    provider.signIn.mockResolvedValueOnce(tokens('staff'));
    const response = await handler(request('/login','POST',undefined,body));
    expect(response.status).toBe(401);
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(provider.revoke).toHaveBeenCalledWith('access-staff');
  });
});

function apiRequest(path:string,method='GET',cookies:string[]=[],body?:object,origin=ORIGIN):Request {
  const headers=new Headers({'CF-Connecting-IP':'192.0.2.10'});
  if(cookies.length)headers.set('Cookie',cookies.join('; '));
  if(method!=='GET'){headers.set('Origin',origin);headers.set('X-Awaaz-CSRF','1');}
  if(body)headers.set('Content-Type','application/json');
  return new Request(ORIGIN+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});
}
function cookiePairs(response:Response):string[] {
  return response.headers.getSetCookie().map(value=>value.split(';')[0]);
}
describe('Citizen data API boundary',()=>{
  it('uses fixed projection, citizen ownership and server-only bearer tokens',async()=>{
    const {service}=await fixture();
    const issued=await service.issue(tokens(),false);
    const upstream=vi.fn(async (_path:string,_token:string|undefined,_options?:RequestInit)=>new Response(JSON.stringify([{id:'one'}])));
    const handler=createCitizenDataHandler(service,upstream,ORIGIN);
    const cookies=[COOKIE_NAME+'='+issued.identifier];
    expect((await handler(apiRequest('/api/citizen/data/complaints'))).status).toBe(401);
    const res=await handler(apiRequest('/api/citizen/data/complaints?citizen_id=other&select=*','GET',cookies));
    expect(res.status).toBe(200);
    const [path,token]=upstream.mock.calls[0];
    const url=new URL('https://example.invalid'+path);
    expect(url.searchParams.get('citizen_id')).toBe('eq.'+USER.id);
    expect(url.searchParams.get('select')).not.toMatch(/claim_code_hash|guest_tracking_hash/);
    expect(token).toBe('access-one');
    expect(await res.json()).toEqual([{id:'one'}]);
    expect((await handler(apiRequest('/api/citizen/data/admin','GET',cookies))).status).toBe(404);
    expect((await handler(apiRequest('/api/citizen/data/claim','POST',cookies,{reference:'ABC',claimHash:'a'.repeat(64)},'https://evil.example.invalid'))).status).toBe(403);
    expect(upstream).toHaveBeenCalledTimes(1);
  });
  it('allows guest tracking without a citizen or staff token',async()=>{
    const {service}=await fixture();
    const upstream=vi.fn(async (_path:string,_token:string|undefined,_options?:RequestInit)=>new Response(JSON.stringify({found:false})));
    const handler=createCitizenDataHandler(service,upstream,ORIGIN);
    const res=await handler(apiRequest('/api/citizen/data/track','POST',[],{trackingHash:'a'.repeat(64)}));
    expect(res.status).toBe(200);
    expect(upstream.mock.calls[0][0]).toBe('/rest/v1/rpc/get_guest_complaint_status');
    expect(upstream.mock.calls[0][1]).toBeUndefined();
  });
  it('does not extend idle expiry through background requests',async()=>{
    const {service,advance}=await fixture();
    const issued=await service.issue(tokens(),false);
    advance(IDLE_SESSION_MS-60_000);
    expect(await service.authenticate(issued.identifier,false)).not.toBeNull();
    advance(60_000);
    expect(await service.authenticate(issued.identifier,false)).toBeNull();
  });
});
describe('Server-side email and password recovery',()=>{
  async function emailFixture(registration:'verification'|'duplicate'='verification',screen?:import('../../server/citizen-session/password-screen').PasswordScreen){
    const f=await fixture();
    const provider={
      ...f.provider,
      register:vi.fn(async()=> registration),
      requestRecovery:vi.fn(async()=>{}),
      exchangeCode:vi.fn(async()=>tokens()),
      updatePassword:vi.fn(async()=>{}),
      revokeAllProviderSessions:vi.fn(async()=>{}),
    };
    const handler=createCitizenEmailHandler(f.service,provider,new CitizenRecoveryStore(f.db),new CitizenEmailFlowStore(f.db),f.key,ORIGIN,f.now,undefined,screen);
    return {...f,handler,provider};
  }
  it('rejects a duplicate registration without creating a verification cookie',async()=>{
    const body={email:USER.email,password:'Example123!',fullName:'Citizen Test',phone:'03001234567'};
    const duplicate=await emailFixture('duplicate');
    const rejected=await duplicate.handler(apiRequest('/api/citizen/email/register','POST',[],body));
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toEqual({error:'This email is already being used.',code:'EMAIL_ALREADY_IN_USE'});
    expect(rejected.headers.get('Set-Cookie')).toBeNull();
    const fresh=await emailFixture('verification');
    const accepted=await fresh.handler(apiRequest('/api/citizen/email/register','POST',[],body));
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({state:'verification'});
    expect(cookiePairs(accepted)[0]).toMatch(/^__Host-awaaz-email-flow=signup\./);
  });
  it('rejects compromised passwords before contacting Auth',async()=>{const {handler,provider}=await emailFixture('verification',async()=> 'compromised');const res=await handler(apiRequest('/api/citizen/email/register','POST',[],{email:USER.email,password:'Example123!',fullName:'Citizen Test',phone:'03001234567'}));expect(res.status).toBe(400);expect((await res.json()).code).toBe('COMPROMISED_PASSWORD');expect(provider.register).not.toHaveBeenCalled();});
  it('issues no session until a matching one-time PKCE signup exchange',async()=>{
    const {handler,provider}=await emailFixture();
    const res=await handler(apiRequest('/api/citizen/email/register','POST',[],{email:USER.email,password:'Example123!',fullName:'Citizen Test',phone:'03001234567'}));
    expect(res.status).toBe(200);
    const flow=cookiePairs(res);
    expect(flow).toHaveLength(1);
    expect(flow[0]).toMatch(/^__Host-awaaz-email-flow=signup\./);
    expect(res.headers.get('Set-Cookie')).toContain('HttpOnly');
    const invalid=await handler(apiRequest('/api/citizen/email/exchange','POST',flow,{code:'one-time-code',purpose:'recovery'}));
    expect(invalid.status).toBe(400);
    expect(provider.exchangeCode).not.toHaveBeenCalled();
    const exchanged=await handler(apiRequest('/api/citizen/email/exchange','POST',flow,{code:'one-time-code',purpose:'signup'}));
    expect(exchanged.status).toBe(200);
    expect(await exchanged.json()).toEqual({state:'authenticated',citizen:USER});
    expect(cookiePairs(exchanged).some(value=>value.startsWith(COOKIE_NAME+'='))).toBe(true);
    expect((await handler(apiRequest('/api/citizen/email/exchange','POST',flow,{code:'one-time-code',purpose:'signup'}))).status).toBe(400);
    expect(provider.exchangeCode).toHaveBeenCalledTimes(1);
  });
  it('isolates password-recovery cookies, consumes them once, and revokes citizen sessions',async()=>{
    const {handler,provider,service}=await emailFixture();
    const prior=await service.issue(tokens(),false);
    const requested=await handler(apiRequest('/api/citizen/email/recover','POST',[],{email:USER.email}));
    expect(requested.status).toBe(200);
    const exchanged=await handler(apiRequest('/api/citizen/email/exchange','POST',cookiePairs(requested),{code:'recovery-code',purpose:'recovery'}));
    expect(exchanged.status).toBe(200);
    const cookies=cookiePairs(exchanged).filter(value=>value.startsWith('__Host-awaaz-recovery='));
    expect(cookies).toHaveLength(1);
    expect(cookiePairs(exchanged).some(value=>value.startsWith(COOKIE_NAME+'='))).toBe(false);
    const password=await handler(apiRequest('/api/citizen/email/password','POST',cookies,{password:'NewPassword123!'}));
    expect(password.status).toBe(200);
    expect(await password.json()).toEqual({state:'password_changed',revocationConfirmed:true});
    expect(await service.authenticate(prior.identifier)).toBeNull();
    expect(provider.revokeAllProviderSessions).toHaveBeenCalledTimes(1);
    expect((await handler(apiRequest('/api/citizen/email/password','POST',cookies,{password:'AnotherPassword123!'}))).status).toBe(401);
    expect(provider.updatePassword).toHaveBeenCalledTimes(1);
  });
});
describe('Citizen rate limits and release gate',()=>{
  it('atomically rejects requests above the route-specific edge limit',async()=>{
    const {db}=await fixture();
    const secret=randomIdentifier();
    const make=()=>apiRequest('/api/citizen/session/login','POST',[],{email:USER.email,password:'test'});
    for(let i=0;i<8;i++)expect(await allowCitizenRequest(db,make(),secret,START)).toBe(true);
    expect(await allowCitizenRequest(db,make(),secret,START)).toBe(false);
    expect(await allowCitizenRequest(db,make(),secret,START+300_000)).toBe(true);
  });
  it('fails closed without explicit runtime configuration',async()=>{
    const res=await handleCitizenRequest(apiRequest('/api/citizen/session'),{});
    expect(res.status).toBe(503);
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });
});

describe('Citizen security activity',()=>{
  it('records sign-ins and password changes only for the authenticated owner',async()=>{
    const {service,provider}=await fixture();
    const a=await service.issue(tokens(),false,'Chrome · Windows');
    await service.issue(tokens('other'),false,'Firefox · Linux');
    const active=(await service.authenticate(a.identifier))!;
    await service.recordPasswordChange(USER.id,'Chrome · Windows');
    const handler=createCitizenSessionHandler(service,provider,ORIGIN);
    const result=await handler(request('/security-events','GET',a.identifier));
    expect(result.status).toBe(200);
    const body=await result.json();
    expect(body.events).toHaveLength(2);
    expect(body.events.map((event:{kind:string})=>event.kind)).toEqual(['password_changed','sign_in']);
    expect(JSON.stringify(body)).not.toMatch(/Firefox|refresh-one|access-one|citizen-two|id_hash/);
    expect(await service.securityEvents(active)).toHaveLength(2);
    expect((await handler(request('/security-events'))).status).toBe(401);
    expect((await service.devices(active))[0].device_label).toBe('Chrome · Windows');
  });
});

describe('V58 citizen proxy negative authorization tests (synthetic identities only)',()=>{
 function req(path:string,method='GET',id?:string,origin=ORIGIN,body?:unknown,extra:Record<string,string>={}){
  return new Request(ORIGIN+'/api/citizen/proxy'+path,{method,headers:{'X-Awaaz-CSRF':'1',...(method==='POST'?{Origin:origin,'Content-Type':'application/json'}:{}),...(id?{Cookie:COOKIE_NAME+'='+id}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
 }
 it('denies anonymous private data, admin RPCs, wrong schemas and cross-origin mutations before upstream',async()=>{
  const {service}=await fixture();const issued=await service.issue(tokens(),false);
  const upstream=vi.fn(async (_path:string,_token:string|undefined,_options?:RequestInit)=>Response.json([]));const handler=createCitizenProxyHandler(service,upstream,ORIGIN);
  expect((await handler(req('/rest/v1/complaints'))).status).toBe(401);
  expect((await handler(req('/rest/v1/rpc/admin_reassign_complaint','POST',issued.identifier,ORIGIN,{}))).status).toBe(403);
  expect((await handler(req('/rest/v1/profiles','GET',issued.identifier,ORIGIN,undefined,{'Accept-Profile':'app_private'}))).status).toBe(403);
  expect((await handler(req('/rest/v1/rpc/v44_link_tracking_receipt','POST',issued.identifier,'https://other.invalid',{}))).status).toBe(403);
  expect((await handler(req('/rest/v1/complaints','POST',issued.identifier,ORIGIN,{}))).status).toBe(403);
  expect(upstream).not.toHaveBeenCalled();
 });
 it('ignores browser bearer credentials and refuses identity changes during intake',async()=>{
  const {service}=await fixture();const issued=await service.issue(tokens(),false);
  const upstream=vi.fn(async (_path:string,_token:string|undefined,_options?:RequestInit)=>Response.json([]));const handler=createCitizenProxyHandler(service,upstream,ORIGIN);
  expect((await handler(req('/rest/v1/profiles','GET',issued.identifier,ORIGIN,undefined,{Authorization:'Bearer synthetic-forged',apikey:'synthetic-forged'}))).status).toBe(200);
  expect(upstream.mock.calls[0][1]).toBe('access-one');
  const h=new Headers(upstream.mock.calls[0][2]?.headers);expect(h.has('Authorization')).toBe(false);expect(h.has('apikey')).toBe(false);expect(h.has('Cookie')).toBe(false);
  expect((await handler(req('/functions/v1/submit-classified-complaint','POST',issued.identifier,ORIGIN,{},{'X-Awaaz-Expected-Citizen':'citizen-two'}))).status).toBe(401);
  expect(upstream).toHaveBeenCalledTimes(1);
 });
 it('rejects oversized bodies and expired revoked sessions',async()=>{
  const {service}=await fixture();const issued=await service.issue(tokens(),false);
  const upstream=vi.fn(async (_path:string,_token:string|undefined,_options?:RequestInit)=>Response.json([]));const handler=createCitizenProxyHandler(service,upstream,ORIGIN);
  expect((await handler(req('/rest/v1/rpc/v44_link_tracking_receipt','POST',issued.identifier,ORIGIN,{value:'x'.repeat(9000)}))).status).toBe(413);
  await service.logout(issued.identifier);
  expect((await handler(req('/rest/v1/complaints','GET',issued.identifier))).status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
 });
});
