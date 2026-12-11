import { captchaPayload } from './provider-captcha';
import type { ProviderTokens } from './security';
import { SessionDenied, SessionUnavailable, type CitizenAuthProvider, type CitizenIdentity } from './service';
import { fetchWithoutRedirects } from '../fetch-without-redirects';

type Fetch = typeof fetch;
type AuthUser={id?:unknown;email?:unknown;email_confirmed_at?:unknown;user_metadata?:{phone?:unknown}};
type TokenResponse = { user?:AuthUser; access_token?: unknown; refresh_token?: unknown; expires_at?: unknown; expires_in?: unknown };
const APPROVED_BACKEND = 'https://jvbulmmdwovtgaxojxhn.supabase.co';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AuthRateLimited extends Error {}

export class SupabaseCitizenProvider implements CitizenAuthProvider {
  private readonly origin: string;
  private readonly publishableKey: string;
  private readonly fetcher: Fetch;
  // Explicitly enabled only for one email-exchange HTTP request.
  private readonly shareExchangeValidation:boolean;
  private exchangeIdentity?:{token:string;citizen:CitizenIdentity};
  private issuedUser?:{token:string;user:AuthUser};

  constructor(origin: string, publishableKey: string, fetcher: Fetch = fetch, shareExchangeValidation=false, private readonly reuseIssuedUser=false) {
    if (origin !== APPROVED_BACKEND || !publishableKey || publishableKey.length > 4096) throw new Error('Invalid citizen auth configuration');
    // Only public/legacy anon keys are permitted here. The service role is
    // unnecessary: all profile queries retain the user's own RLS identity.
    if (!publishableKey.startsWith('sb_publishable_')) {
      try {
        const segment = publishableKey.split('.')[1];
        const claims = JSON.parse(atob(segment.replace(/-/g,'+').replace(/_/g,'/')));
        if (claims.role !== 'anon') throw new Error('not anon');
      } catch { throw new Error('Only publishable or anon keys are permitted'); }
    }
    this.origin = origin;
    this.publishableKey = publishableKey;
    this.fetcher = fetcher;
    this.shareExchangeValidation=shareExchangeValidation;
  }

  private async call(path: string, options: RequestInit = {}, token?: string): Promise<Response> {
    const headers = new Headers(options.headers);
    headers.set('apikey', this.publishableKey);
    if (token) headers.set('Authorization', 'Bearer ' + token);
    try {
      return await fetchWithoutRedirects(this.fetcher, this.origin + path, {
        ...options, headers, cache: 'no-store', signal: AbortSignal.timeout(8000),
      });
    } catch { throw new SessionUnavailable('Authentication service unavailable'); }
  }

  private async exchange(grant: string, body: Record<string,unknown>): Promise<ProviderTokens> {
    const response = await this.call('/auth/v1/token?grant_type=' + grant, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return this.readTokens(response);
  }

  private async readTokens(response:Response):Promise<ProviderTokens> {
    if (response.status === 429) throw new AuthRateLimited('Too many authentication requests');
    if (response.status >= 500) throw new SessionUnavailable('Authentication service unavailable');
    if (!response.ok) throw new SessionDenied('Authentication failed');
    const data = await response.json() as TokenResponse;
    const expiresAt = typeof data.expires_at === 'number' ? data.expires_at * 1000 :
      typeof data.expires_in === 'number' ? Date.now() + data.expires_in * 1000 : 0;
    if (typeof data.access_token !== 'string' || !data.access_token ||
        typeof data.refresh_token !== 'string' || !data.refresh_token ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) throw new SessionUnavailable('Invalid authentication response');
    this.issuedUser=undefined;
    // The freshly authenticated user and token were returned together by
    // the pinned Auth HTTPS endpoint. Corroborate the subject before reuse;
    // PostgREST still verifies the token and enforces profile RLS.
    if(this.reuseIssuedUser&&data.user&&typeof data.user.id==='string'&&UUID.test(data.user.id)&&typeof data.user.email==='string'&&typeof data.user.email_confirmed_at==='string'&&data.user.email_confirmed_at){
      try{
        const part=data.access_token.split('.')[1];
        const claims=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')));
        if(claims.sub===data.user.id)this.issuedUser={token:data.access_token,user:data.user};
      }catch{/* Older/incomplete responses retain the normal /user validation. */}
    }
    return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt };
  }

  // Use Supabase's PKCE exchange: the verifier is never delivered to browser JS.
  exchangeCode(code: string, verifier: string): Promise<ProviderTokens> {
    return this.exchange('pkce', { auth_code: code, code_verifier: verifier });
  }

  // Verify the one-use signup token on the server, never in the browser SDK.
  // The fixed signup type cannot be used to exchange a recovery link.
  async verifySignupToken(tokenHash:string):Promise<ProviderTokens> {
    const response=await this.call('/auth/v1/verify',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({token_hash:tokenHash,type:'signup'}),
    });
    return this.readTokens(response);
  }

  async register(email: string, password: string, fullName: string, phone: string, challenge: string, redirect: string, captchaToken?:string): Promise<'verification' | 'duplicate'> {
    const res = await this.call('/auth/v1/signup?redirect_to=' + encodeURIComponent(redirect), {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
        email,password,data:{full_name:fullName,phone},code_challenge:challenge,code_challenge_method:'s256',...captchaPayload(captchaToken),
      }),
    });
    if (res.status === 429) throw new AuthRateLimited('Too many authentication requests');
    if (res.status >= 500) throw new SessionUnavailable('Registration service unavailable');
    const result = await res.json() as { code?: string; identities?: unknown[]; user?: {identities?:unknown[]}; access_token?: string };
    if (['user_already_exists','email_exists'].includes(result.code ?? '')) return 'duplicate';
    if (!res.ok) throw new SessionDenied('Registration could not be completed');
    const identities = result.user?.identities ?? result.identities;
    if (Array.isArray(identities) && identities.length === 0 && !result.access_token) return 'duplicate';
    // This flow requires confirmation; never send immediate auth tokens to JS.
    if (result.access_token) {
      try { await this.revoke(result.access_token); } catch { /* never expose credentials */ }
      throw new SessionUnavailable('Email confirmation configuration must be reviewed');
    }
    return 'verification';
  }

  async requestRecovery(email: string, challenge: string, redirect: string, captchaToken?:string): Promise<void> {
    const res = await this.call('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect),{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email,code_challenge:challenge,code_challenge_method:'s256',...captchaPayload(captchaToken)}),
    });
    if (res.status === 429) throw new AuthRateLimited('Too many authentication requests');
    if (!res.ok) throw new SessionUnavailable('Recovery request unavailable');
  }

  async updatePassword(accessToken: string, password: string): Promise<void> {
    const res = await this.call('/auth/v1/user',{
      method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({password}),
    },accessToken);
    if (!res.ok) throw new SessionDenied('Password change was not accepted');
  }

  async revokeAllProviderSessions(accessToken: string): Promise<void> {
    const res = await this.call('/auth/v1/logout?scope=global',{method:'POST'},accessToken);
    if (!res.ok) throw new SessionUnavailable('Provider session revocation could not be confirmed');
  }

  signIn(email: string, password: string, captchaToken?:string): Promise<ProviderTokens> {
    return this.exchange('password', { email, password, ...captchaPayload(captchaToken) });
  }

  refresh(refreshToken: string): Promise<ProviderTokens> {
    return this.exchange('refresh_token', { refresh_token: refreshToken });
  }

  async validateCitizen(accessToken: string): Promise<CitizenIdentity | null> {
    // Consume a successful identity proof at most once, for the exact same
    // provider token in the same request. No sharing across HTTP requests.
    const previous=this.exchangeIdentity;this.exchangeIdentity=undefined;
    if(this.shareExchangeValidation&&previous?.token===accessToken)return previous.citizen;
    const issued=this.issuedUser;this.issuedUser=undefined;
    let user:AuthUser;
    if(this.reuseIssuedUser&&issued?.token===accessToken){
      user=issued.user;
    }else{
      const response = await this.call('/auth/v1/user', {}, accessToken);
      if ([401,403].includes(response.status)) return null;
      if (!response.ok) throw new SessionUnavailable('Unable to validate session');
      user = await response.json() as AuthUser;
    }
    if (typeof user.id !== 'string' || !UUID.test(user.id) || typeof user.email !== 'string' ||
        typeof user.email_confirmed_at !== 'string' || !user.email_confirmed_at) return null;
    const query = new URLSearchParams({ select: 'role,full_name', id: 'eq.' + user.id, limit: '1' });
    const result = await this.call('/rest/v1/profiles?' + query.toString(), {}, accessToken);
    if (!result.ok) throw new SessionUnavailable('Unable to validate citizen role');
    const rows = await result.json() as Array<{ role?: unknown; full_name?: unknown }>;
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0].role !== 'citizen') return null;
    const citizen={ id: user.id, email: user.email, ...(typeof rows[0].full_name==='string'?{fullName:rows[0].full_name.slice(0,200)}:{}), ...(typeof user.user_metadata?.phone==='string'?{phone:user.user_metadata.phone.slice(0,40)}:{}) };
    if(this.shareExchangeValidation)this.exchangeIdentity={token:accessToken,citizen};
    return citizen;
  }

  async revoke(accessToken: string): Promise<void> {
    this.exchangeIdentity=undefined;this.issuedUser=undefined;
    const result = await this.call('/auth/v1/logout?scope=local', { method: 'POST' }, accessToken);
    if (!result.ok) throw new SessionUnavailable('Provider logout could not be confirmed');
  }
}
