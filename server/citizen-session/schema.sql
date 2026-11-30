-- D1 database exclusively for citizen sessions. Not a Supabase migration.
-- Apply only to an isolated test database until end-to-end verification passes.
CREATE TABLE IF NOT EXISTS citizen_sessions (
  id_hash TEXT PRIMARY KEY CHECK (length(id_hash) = 64),
  device_id TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  encrypted_tokens TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  idle_expires_at INTEGER NOT NULL,
  absolute_expires_at INTEGER NOT NULL,
  remember_me INTEGER NOT NULL CHECK (remember_me IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 0,
  refresh_lease_until INTEGER NOT NULL DEFAULT 0,
  CHECK (idle_expires_at <= absolute_expires_at),
  CHECK (created_at <= last_seen_at)
);
CREATE INDEX IF NOT EXISTS citizen_sessions_user_idx
  ON citizen_sessions(user_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS citizen_sessions_absolute_expiry_idx
  ON citizen_sessions(absolute_expires_at);
CREATE INDEX IF NOT EXISTS citizen_sessions_idle_expiry_idx
  ON citizen_sessions(idle_expires_at);

-- Single-use recovery records have their own short lifetime and cannot access complaints.
CREATE TABLE IF NOT EXISTS citizen_password_recoveries (
  id_hash TEXT PRIMARY KEY CHECK(length(id_hash)=64),
  user_id TEXT NOT NULL,
  encrypted_tokens TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS citizen_recovery_expiry_idx ON citizen_password_recoveries(expires_at);

-- A PKCE verifier is accepted once and is bound to the original flow and email.
CREATE TABLE IF NOT EXISTS citizen_email_flows (
  id_hash TEXT PRIMARY KEY CHECK(length(id_hash)=64),
  purpose TEXT NOT NULL CHECK(purpose IN ('signup','recovery')),
  email_hash TEXT NOT NULL CHECK(length(email_hash)=64),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS citizen_email_flow_expiry_idx ON citizen_email_flows(expires_at);

-- Short-lived edge throttles; only keyed digests of IP addresses are retained.
CREATE TABLE IF NOT EXISTS citizen_rate_limits (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL CHECK(hits>0),
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS citizen_rate_limits_expiry_idx ON citizen_rate_limits(expires_at);
