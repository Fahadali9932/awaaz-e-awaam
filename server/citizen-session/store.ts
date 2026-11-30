// Minimal structural D1 interface keeps the session layer independent of the browser SDK.
export interface SessionStatement {
  bind(...values: (string | number | null)[]): SessionStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface SessionDatabase {
  prepare(sql: string): SessionStatement;
}

export interface StoredSession {
  id_hash: string;
  device_id: string;
  user_id: string;
  device_label?: string;
  encrypted_tokens: string;
  created_at: number;
  last_seen_at: number;
  idle_expires_at: number;
  absolute_expires_at: number;
  remember_me: 0 | 1;
  version: number;
  refresh_lease_until: number;
}
export interface SessionDevice {
  device_id: string;
  device_label: string;
  created_at: number;
  last_seen_at: number;
  absolute_expires_at: number;
  remember_me: 0 | 1;
}

export class CitizenSessionStore {
  private readonly db: SessionDatabase;
  constructor(db: SessionDatabase) { this.db = db; }

  async create(row: StoredSession): Promise<void> {
    await this.db.prepare(
      'INSERT INTO citizen_sessions (id_hash,device_id,user_id,device_label,encrypted_tokens,created_at,last_seen_at,idle_expires_at,absolute_expires_at,remember_me,version,refresh_lease_until) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(row.id_hash,row.device_id,row.user_id,row.device_label??'Unknown device',row.encrypted_tokens,row.created_at,row.last_seen_at,row.idle_expires_at,row.absolute_expires_at,row.remember_me,row.version,row.refresh_lease_until).run();
  }

  read(idHash: string): Promise<StoredSession | null> {
    return this.db.prepare('SELECT * FROM citizen_sessions WHERE id_hash=?').bind(idHash).first<StoredSession>();
  }

  async isCurrent(row: StoredSession, now: number): Promise<boolean> {
    const result = await this.db.prepare('SELECT id_hash FROM citizen_sessions WHERE id_hash=? AND version=? AND refresh_lease_until=0 AND idle_expires_at>? AND absolute_expires_at>?').bind(row.id_hash,row.version,now,now).first<{id_hash:string}>();
    return Boolean(result);
  }

  async touch(row: StoredSession, now: number, idleMs: number): Promise<boolean> {
    const result = await this.db.prepare(
      'UPDATE citizen_sessions SET last_seen_at=MAX(last_seen_at,?), idle_expires_at=MIN(absolute_expires_at,MAX(idle_expires_at,?)) WHERE id_hash=? AND version=? AND refresh_lease_until=0 AND idle_expires_at>? AND absolute_expires_at>?'
    ).bind(now,now+idleMs,row.id_hash,row.version,now,now).run();
    return result.meta.changes === 1;
  }

  // Acquire an exclusive refresh lease using a single conditional SQL write.
  // Never reacquire a timed-out lease: the upstream provider might already have
  // rotated the refresh token before the first caller crashed.
  async claimRefresh(row: StoredSession, now: number, leaseMs: number): Promise<boolean> {
    const result = await this.db.prepare(
      'UPDATE citizen_sessions SET version=version+1, refresh_lease_until=? WHERE id_hash=? AND version=? AND refresh_lease_until=0 AND idle_expires_at>? AND absolute_expires_at>?'
    ).bind(now+leaseMs,row.id_hash,row.version,now,now).run();
    return result.meta.changes === 1;
  }

  async finishRefresh(row: StoredSession, encrypted: string, now: number, idleMs: number, activity = true): Promise<boolean> {
    const result = await this.db.prepare(
      'UPDATE citizen_sessions SET encrypted_tokens=?, refresh_lease_until=0, version=version+1, last_seen_at=MAX(last_seen_at,?), idle_expires_at=MIN(absolute_expires_at,MAX(idle_expires_at,?)) WHERE id_hash=? AND version=? AND refresh_lease_until>? AND idle_expires_at>? AND absolute_expires_at>?'
    ).bind(encrypted,activity?now:row.last_seen_at,activity?now+idleMs:row.idle_expires_at,row.id_hash,row.version+1,now,now,now).run();
    return result.meta.changes === 1;
  }

  async revoke(idHash: string): Promise<void> {
    await this.db.prepare('DELETE FROM citizen_sessions WHERE id_hash=?').bind(idHash).run();
  }

  async revokeVersion(idHash: string, version: number): Promise<void> {
    await this.db.prepare('DELETE FROM citizen_sessions WHERE id_hash=? AND version=?').bind(idHash,version).run();
  }

  async listDevices(userId: string, now: number): Promise<SessionDevice[]> {
    const result = await this.db.prepare(
      'SELECT device_id,device_label,created_at,last_seen_at,absolute_expires_at,remember_me FROM citizen_sessions WHERE user_id=? AND idle_expires_at>? AND absolute_expires_at>? ORDER BY last_seen_at DESC'
    ).bind(userId,now,now).all<SessionDevice>();
    return result.results;
  }

  async revokeDevice(userId: string, deviceId: string): Promise<boolean> {
    const result = await this.db.prepare('DELETE FROM citizen_sessions WHERE user_id=? AND device_id=?').bind(userId,deviceId).run();
    return result.meta.changes === 1;
  }

  async securityEvents(userId:string,now:number):Promise<SecurityEvent[]> {
    const result=await this.db.prepare('SELECT event_id,kind,device_label,occurred_at FROM citizen_security_events WHERE user_id=? AND occurred_at>=? ORDER BY occurred_at DESC,event_id DESC LIMIT 50').bind(userId,now-90*86400000).all<SecurityEvent>();
    return result.results;
  }

  async recordPasswordChange(userId:string,now:number,deviceLabel:string):Promise<void> {
    await this.db.prepare("INSERT INTO citizen_security_events(user_id,kind,device_label,occurred_at) VALUES(?,'password_changed',?,?)").bind(userId,deviceLabel,now).run();
  }

  async purgeSecurityHistory(now:number):Promise<void> {
    await this.db.prepare('DELETE FROM citizen_security_events WHERE event_id IN (SELECT event_id FROM citizen_security_events WHERE occurred_at<? LIMIT 200)').bind(now-90*86400000).run();
  }

  async revokeAll(userId: string): Promise<void> {
    await this.db.prepare('DELETE FROM citizen_sessions WHERE user_id=?').bind(userId).run();
  }

  // Bound housekeeping batches to avoid unbounded deletes.
  async purgeExpired(now: number): Promise<number> {
    const result = await this.db.prepare(
      'DELETE FROM citizen_sessions WHERE id_hash IN (SELECT id_hash FROM citizen_sessions WHERE idle_expires_at<=? OR absolute_expires_at<=? LIMIT 200)'
    ).bind(now,now).run();
    return result.meta.changes;
  }
}

export class CitizenRecoveryStore {
  private readonly db: SessionDatabase;
  constructor(db: SessionDatabase) { this.db=db; }
  async create(row:{id_hash:string;user_id:string;encrypted_tokens:string;expires_at:number}):Promise<void> {
    await this.db.prepare('INSERT INTO citizen_password_recoveries (id_hash,user_id,encrypted_tokens,expires_at) VALUES (?,?,?,?)').bind(row.id_hash,row.user_id,row.encrypted_tokens,row.expires_at).run();
  }
  async consume(idHash:string,now:number):Promise<{id_hash:string;user_id:string;encrypted_tokens:string;expires_at:number}|null> {
    return this.db.prepare('DELETE FROM citizen_password_recoveries WHERE id_hash=? AND expires_at>? RETURNING id_hash,user_id,encrypted_tokens,expires_at').bind(idHash,now).first<{id_hash:string;user_id:string;encrypted_tokens:string;expires_at:number}>();
  }
  async purgeExpired(now:number):Promise<void> {
    await this.db.prepare('DELETE FROM citizen_password_recoveries WHERE id_hash IN (SELECT id_hash FROM citizen_password_recoveries WHERE expires_at<=? LIMIT 200)').bind(now).run();
  }
}

export type EmailFlow = {id_hash:string;purpose:'signup'|'recovery';email_hash:string;expires_at:number};
export class CitizenEmailFlowStore {
  private readonly db:SessionDatabase;
  constructor(db:SessionDatabase){this.db=db;}
  async create(row:EmailFlow):Promise<void>{
    await this.db.prepare('INSERT INTO citizen_email_flows (id_hash,purpose,email_hash,expires_at) VALUES (?,?,?,?)').bind(row.id_hash,row.purpose,row.email_hash,row.expires_at).run();
  }
  async consume(idHash:string,purpose:'signup'|'recovery',now:number):Promise<EmailFlow|null>{
    return this.db.prepare('DELETE FROM citizen_email_flows WHERE id_hash=? AND purpose=? AND expires_at>? RETURNING id_hash,purpose,email_hash,expires_at').bind(idHash,purpose,now).first<EmailFlow>();
  }
  async purgeExpired(now:number):Promise<void>{
    await this.db.prepare('DELETE FROM citizen_email_flows WHERE id_hash IN (SELECT id_hash FROM citizen_email_flows WHERE expires_at<=? LIMIT 200)').bind(now).run();
  }
}

export type SecurityEvent={event_id:number;kind:'sign_in'|'session_ended'|'password_changed';device_label:string;occurred_at:number};
