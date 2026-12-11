import { readProviderCaptcha } from './provider-captcha';
import { clearSessionCookie, isTrustedMutation, privateResponseHeaders, readSessionCookie, sessionCookie } from './security';
import { CitizenSessionService, SessionDenied, SessionUnavailable, type CitizenAuthProvider } from './service';
import { AuthRateLimited } from './provider';
import type { ProviderTokens } from './security';
import { describeDevice } from './device';
import type { CitizenBotVerifier } from './bot';

type LoginProvider = CitizenAuthProvider & { signIn(email: string, password: string, captchaToken?:string): Promise<ProviderTokens> };
const API = '/api/citizen/session';

function json(body: unknown, status = 200, cookie?: string): Response {
  const headers = privateResponseHeaders();
  headers.set('Content-Type','application/json; charset=utf-8');
  if (cookie) headers.append('Set-Cookie',cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJson(request: Request): Promise<Record<string,unknown>> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      !request.body) throw new Error('Invalid body');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let value = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 8192) { await reader.cancel(); throw new Error('Body too large'); }
      value += decoder.decode(chunk.value, { stream: true });
    }
    value += decoder.decode();
  } finally { reader.releaseLock(); }
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid body');
  return parsed as Record<string,unknown>;
}

// Deliberately not attached to production routing until registration, recovery,
// complaint APIs, staff isolation and preview-browser checks are completed.
export function createCitizenSessionHandler(
  service: CitizenSessionService, provider: LoginProvider, trustedOrigin: string, verifyBot?:CitizenBotVerifier, providerCaptchaRequired=false,
): (request: Request) => Promise<Response> {
  if (new URL(trustedOrigin).origin !== trustedOrigin || !trustedOrigin.startsWith('https://')) throw new Error('Invalid citizen origin');
  return async (request: Request) => {
    const url = new URL(request.url);
    if (url.origin !== trustedOrigin) return json({ error: 'Invalid origin' },403);
    const method = request.method;
    const path = url.pathname;
    const identifier = readSessionCookie(request.headers.get('Cookie'));
    if (method !== 'GET' && !isTrustedMutation(request,trustedOrigin)) return json({ error: 'Invalid request origin' },403);
    try {
      if (path === API + '/login' && method === 'POST') {
        let body: Record<string,unknown>;
        try { body = await readJson(request); } catch { return json({ error: 'Invalid sign-in request' },400); }
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = body.password;
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            typeof password !== 'string' || password.length === 0 || password.length > 1024 ||
            typeof body.remember !== 'boolean') return json({ error: 'Invalid sign-in request' },400);
        if(verifyBot&&!await verifyBot(request,'login'))return json({error:'Security verification failed. Please try again.',code:'BOT_VERIFICATION_REQUIRED'},403);
        let proof:string|undefined;
        try{proof=readProviderCaptcha(request,providerCaptchaRequired);}catch{return json({error:'Independent security verification required',code:'BOT_VERIFICATION_REQUIRED'},403);}
        const tokens = proof?await provider.signIn(email,password,proof):await provider.signIn(email,password);
        let issued: Awaited<ReturnType<CitizenSessionService['issue']>>;
        try { issued = await service.issue(tokens,body.remember,describeDevice(request.headers.get('User-Agent'))); }
        catch (error) {
          // Do not leave a newly issued non-citizen provider session active.
          try { await provider.revoke(tokens.accessToken); } catch { /* never expose tokens */ }
          throw error;
        }
        if (identifier) {
          try { await service.logout(identifier); } catch {
            // Avoid silently retaining the previous local session if its
            // removal failed: remove the newly created session and fail closed.
            try { await service.logout(issued.identifier); } catch { /* expires server-side */ }
            throw new SessionUnavailable('Previous session could not be closed');
          }
        }
        return json({ citizen: issued.citizen },200,sessionCookie(issued.identifier,body.remember));
      }

      if (path === API + '/logout' && method === 'POST') {
        if (identifier) await service.logout(identifier);
        return json({ success: true },200,clearSessionCookie());
      }

      const allowed = (path === API && method === 'GET') ||
        (path === API + '/devices' && method === 'GET') ||
        (path === API + '/security-events' && method === 'GET') ||
        (path === API + '/devices/revoke' && method === 'POST') ||
        (path === API + '/activity' && method === 'POST');
      if (!allowed) return json({ error: 'Not found' },404);
      const active = identifier ? await service.authenticate(identifier, method === 'POST') : null;
      if (!active) return json({ error: 'Sign in required' },401,clearSessionCookie());
      if (path === API) return json({ citizen: active.citizen });
      if (path === API + '/activity') return json({ success: true });
      if (path === API + '/devices') return json({ devices: await service.devices(active) });
      if (path === API + '/security-events') return json({ events: await service.securityEvents(active) });
      let body: Record<string,unknown>;
      try { body = await readJson(request); } catch { return json({ error: 'Invalid device request' },400); }
      const deviceId = body.deviceId;
      if (typeof deviceId !== 'string' || !/^[0-9a-f-]{36}$/i.test(deviceId)) return json({ error: 'Invalid device request' },400);
      if (deviceId === active.deviceId) {
        await service.logout(identifier!);
        return json({ success: true },200,clearSessionCookie());
      }
      return await service.revokeDevice(active,deviceId)
        ? json({ success: true }) : json({ error: 'Device not found' },404);
    } catch (error) {
      if (error instanceof AuthRateLimited) return json({ error: 'Too many authentication requests. Try again later.' },429);
      if (error instanceof SessionDenied) return json({ error: 'Unable to sign in with these citizen credentials.' },401);
      return json({ error: 'Secure session service unavailable. Try again.' },503);
    }
  };
}
