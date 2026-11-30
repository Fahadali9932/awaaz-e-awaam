// Server only. Never import this module into a browser bundle.
export const COOKIE_NAME = '__Host-awaaz-citizen';
export const MAX_SESSION_MS = 12 * 60 * 60 * 1000;
export const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const IDLE_SESSION_MS = 60 * 60 * 1000;
export const REMEMBER_IDLE_MS = 24 * 60 * 60 * 1000;
export const REFRESH_LEASE_MS = 30_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const HEX_32 = /^[a-f0-9]{64}$/;

export function randomIdentifier(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
}

export function isSessionIdentifier(value: string): boolean { return HEX_32.test(value); }

export async function hashIdentifier(value: string): Promise<string> {
  if (!isSessionIdentifier(value)) throw new Error('Invalid session identifier');
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function sessionCookie(id: string, remember: boolean): string {
  if (!isSessionIdentifier(id)) throw new Error('Invalid session identifier');
  return COOKIE_NAME + '=' + id + '; Path=/; Secure; HttpOnly; SameSite=Lax' +
    (remember ? '; Max-Age=' + Math.floor(REMEMBER_SESSION_MS / 1000) : '');
}

export function clearSessionCookie(): string {
  return COOKIE_NAME + '=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
}

export function readSessionCookie(header: string | null): string | null {
  if (!header) return null;
  const matches = header.split(';').map(part => part.trim()).filter(part => part.startsWith(COOKIE_NAME + '='));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(COOKIE_NAME.length + 1);
  return isSessionIdentifier(value) ? value : null;
}

// Require an exact configured HTTPS origin and a non-simple request header for
// every state-changing browser API call. Do not enable cross-origin CORS.
export function isTrustedMutation(request: Request, trustedOrigin: string): boolean {
  const url = new URL(request.url);
  const origin = new URL(trustedOrigin);
  return origin.protocol === 'https:' && trustedOrigin === origin.origin &&
    url.origin === trustedOrigin && request.headers.get('Origin') === trustedOrigin &&
    request.headers.get('X-Awaaz-CSRF') === '1' &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
}

export function privateResponseHeaders(): Headers {
  return new Headers({
    'Cache-Control': 'no-store, private, max-age=0',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  });
}

export type ProviderTokens = { accessToken: string; refreshToken: string; expiresAt: number };
function validTokens(value: unknown): value is ProviderTokens {
  if (typeof value !== 'object' || value === null) return false;
  const t = value as Partial<ProviderTokens>;
  return typeof t.accessToken === 'string' && t.accessToken.length > 0 &&
    typeof t.refreshToken === 'string' && t.refreshToken.length > 0 &&
    Number.isSafeInteger(t.expiresAt) && Number(t.expiresAt) > 0;
}

function encodeHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
function decodeHex(hex: string): Uint8Array<ArrayBuffer> {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/.test(hex)) throw new Error('Invalid encrypted session data');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function importSessionKey(secret: string): Promise<CryptoKey> {
  if (!HEX_32.test(secret)) throw new Error('Citizen session encryption key is missing or invalid');
  return crypto.subtle.importKey('raw', decodeHex(secret), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function sealTokens(key: CryptoKey, idHash: string, tokens: ProviderTokens): Promise<string> {
  if (!HEX_32.test(idHash) || !validTokens(tokens)) throw new Error('Invalid session data');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode('citizen-session:v1:' + idHash) },
    key, encoder.encode(JSON.stringify(tokens)),
  );
  return 'v1.' + encodeHex(iv) + '.' + encodeHex(new Uint8Array(cipher));
}

export async function openTokens(key: CryptoKey, idHash: string, sealed: string): Promise<ProviderTokens> {
  if (!HEX_32.test(idHash)) throw new Error('Invalid session data');
  const parts = sealed.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || parts[1].length !== 24) throw new Error('Invalid encrypted session data');
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeHex(parts[1]), additionalData: encoder.encode('citizen-session:v1:' + idHash) },
    key, decodeHex(parts[2]),
  );
  const value: unknown = JSON.parse(decoder.decode(clear));
  if (!validTokens(value)) throw new Error('Invalid decrypted session data');
  return value;
}
