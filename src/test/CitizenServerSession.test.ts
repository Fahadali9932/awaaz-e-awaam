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
import { CitizenSessionStore, type SessionDatabase, type SessionStatement } from '../../server/citizen-session/store';
import { CitizenSessionService, SessionUnavailable, SessionDenied, type CitizenIdentity } from '../../server/citizen-session/service';
import { createCitizenSessionHandler } from '../../server/citizen-session/http';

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
  const store = new CitizenSessionStore(database());
  const provider = {
    validateCitizen: vi.fn(async (token: string) => token.endsWith('other') ? OTHER : token.endsWith('staff') ? null : USER),
    refresh: vi.fn(async () => tokens('renewed')),
    revoke: vi.fn(async (_accessToken: string) => {}),
    signIn: vi.fn(async (_email: string,_password: string) => tokens()),
  };
  const service = new CitizenSessionService(store,provider,key,() => now);
  return { store, service, provider, key, advance: (delta: number) => { now += delta; }, now: () => now };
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
