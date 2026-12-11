import { CitizenSessionStore, type StoredSession, type SessionDevice, type SecurityEvent } from './store';
import {
  MAX_SESSION_MS, REMEMBER_SESSION_MS, IDLE_SESSION_MS, REMEMBER_IDLE_MS, REFRESH_LEASE_MS,
  hashIdentifier, randomIdentifier, sealTokens, openTokens, type ProviderTokens, isSessionIdentifier,
} from './security';

export type CitizenIdentity = { id: string; email: string; phone?:string; fullName?:string };
export interface CitizenAuthProvider {
  // Implementations must use the real provider and validate the returned tokens.
  validateCitizen(accessToken: string): Promise<CitizenIdentity | null>;
  refresh(refreshToken: string): Promise<ProviderTokens>;
  revoke(accessToken: string): Promise<void>;
}

export class SessionUnavailable extends Error {}
export class SessionDenied extends Error {}

// Internal server-only value: do not serialize this into a browser response.
export interface ActiveCitizenSession {
  idHash: string;
  deviceId: string;
  citizen: CitizenIdentity;
  tokens: ProviderTokens;
  remember: boolean;
}
const idleLimit = (remember: boolean) => remember ? REMEMBER_IDLE_MS : IDLE_SESSION_MS;

export class CitizenSessionService {
  private readonly store: CitizenSessionStore;
  private readonly provider: CitizenAuthProvider;
  private readonly key: CryptoKey;
  private readonly clock: () => number;

  constructor(store: CitizenSessionStore, provider: CitizenAuthProvider, key: CryptoKey, clock = Date.now) {
    this.store = store;
    this.provider = provider;
    this.key = key;
    this.clock = clock;
  }

  // Call only after a trusted server-side Auth exchange. An existing cookie is
  // never reused, even if the browser supplies one, preventing fixation.
  async issue(tokens: ProviderTokens, remember: boolean, deviceLabel = 'Unknown device'): Promise<{ identifier: string; citizen: CitizenIdentity }> {
    const citizen = await this.provider.validateCitizen(tokens.accessToken);
    if (!citizen) throw new SessionDenied('Citizen account required');
    const now = this.clock();
    if (tokens.expiresAt <= now) throw new SessionDenied('Provider session expired');
    const identifier = randomIdentifier();
    const idHash = await hashIdentifier(identifier);
    const absoluteExpiry = now + (remember ? REMEMBER_SESSION_MS : MAX_SESSION_MS);
    const row: StoredSession = {
      id_hash: idHash,
      device_id: crypto.randomUUID(),
      user_id: citizen.id,
      device_label: deviceLabel,
      encrypted_tokens: await sealTokens(this.key,idHash,tokens),
      created_at: now,
      last_seen_at: now,
      idle_expires_at: Math.min(absoluteExpiry,now + idleLimit(remember)),
      absolute_expires_at: absoluteExpiry,
      remember_me: remember ? 1 : 0,
      version: 0,
      refresh_lease_until: 0,
    };
    await this.store.create(row);
    return { identifier, citizen };
  }

  async authenticate(identifier: string, activity = true): Promise<ActiveCitizenSession | null> {
    if (!isSessionIdentifier(identifier)) return null;
    const idHash = await hashIdentifier(identifier);
    const row = await this.store.read(idHash);
    if (!row) return null;
    const now = this.clock();
    if (row.idle_expires_at <= now || row.absolute_expires_at <= now) {
      await this.store.revoke(idHash);
      return null;
    }
    if (row.refresh_lease_until !== 0) {
      if (row.refresh_lease_until <= now) {
        // A crashed refresh may have rotated the provider token. Fail closed.
        await this.store.revokeVersion(idHash,row.version);
        return null;
      }
      throw new SessionUnavailable('Session renewal in progress');
    }

    let tokens: ProviderTokens;
    try { tokens = await openTokens(this.key,idHash,row.encrypted_tokens); }
    catch { await this.store.revokeVersion(idHash,row.version); return null; }
    const remember = row.remember_me === 1;

    if (tokens.expiresAt <= now + 60_000) {
      if (!await this.store.claimRefresh(row,now,REFRESH_LEASE_MS)) throw new SessionUnavailable('Session changed');
      try {
        tokens = await this.provider.refresh(tokens.refreshToken);
        const citizen = await this.provider.validateCitizen(tokens.accessToken);
        const current = this.clock();
        if (!citizen || citizen.id !== row.user_id || tokens.expiresAt <= current) {
          await this.store.revokeVersion(idHash,row.version+1);
          return null;
        }
        const encrypted = await sealTokens(this.key,idHash,tokens);
        if (!await this.store.finishRefresh(row,encrypted,this.clock(),idleLimit(remember),activity)) {
          await this.store.revokeVersion(idHash,row.version+1);
          return null;
        }
        return { idHash, deviceId: row.device_id, citizen, tokens, remember };
      } catch {
        // Do not retry a rotating refresh token when its outcome is uncertain.
        await this.store.revokeVersion(idHash,row.version+1);
        throw new SessionUnavailable('Session renewal failed; sign in again');
      }
    }

    const citizen = await this.provider.validateCitizen(tokens.accessToken);
    if (!citizen || citizen.id !== row.user_id) {
      await this.store.revokeVersion(idHash,row.version);
      return null;
    }
    const current = this.clock();
    const valid = activity && current-row.last_seen_at>=60_000
      ? await this.store.touch(row,current,idleLimit(remember))
      : await this.store.isCurrent(row,current);
    if (!valid) throw new SessionUnavailable('Session changed');
    return { idHash, deviceId: row.device_id, citizen, tokens, remember };
  }

  // Local revocation takes effect immediately even when upstream logout fails.
  // The caller must report an upstream failure, clear the browser cookie, and
  // never return tokens. Provider JWTs can remain valid until their own expiry.
  async logout(identifier: string): Promise<void> {
    if (!isSessionIdentifier(identifier)) return;
    const hash = await hashIdentifier(identifier);
    const row = await this.store.read(hash);
    await this.store.revoke(hash);
    if (row) {
      const tokens = await openTokens(this.key,hash,row.encrypted_tokens);
      await this.provider.revoke(tokens.accessToken);
    }
  }

  async devices(active: ActiveCitizenSession): Promise<Array<SessionDevice & { current: boolean }>> {
    return (await this.store.listDevices(active.citizen.id,this.clock())).map(device => ({
      ...device, current: device.device_id === active.deviceId,
    }));
  }

  async revokeDevice(active: ActiveCitizenSession, deviceId: string): Promise<boolean> {
    // Keep this identifier separate from the bearer cookie and its hash.
    return this.store.revokeDevice(active.citizen.id,deviceId);
  }

  // Only call after a provider-verified password recovery for this citizen.
  async revokeCitizenSessions(userId: string): Promise<void> {
    await this.store.revokeAll(userId);
  }

  async securityEvents(active:ActiveCitizenSession):Promise<SecurityEvent[]> {
    return this.store.securityEvents(active.citizen.id,this.clock());
  }

  async recordPasswordChange(userId:string,deviceLabel:string):Promise<void> {
    await this.store.recordPasswordChange(userId,this.clock(),deviceLabel);
  }

  async revokeAll(active: ActiveCitizenSession): Promise<void> {
    await this.store.revokeAll(active.citizen.id);
  }
}
