-- Separate D1 binding and encryption secret from citizen sessions.
-- Apply to disposable staff-session infrastructure only until release approval.
CREATE TABLE IF NOT EXISTS staff_sessions(
 id_hash TEXT PRIMARY KEY CHECK(length(id_hash)=64),
 user_id TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('head','officer','admin')),
 department TEXT,
 encrypted_tokens TEXT NOT NULL,
 idle_expires_at INTEGER NOT NULL,
 absolute_expires_at INTEGER NOT NULL,
 version INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER NOT NULL DEFAULT 0,
 previous_hash TEXT,
 previous_valid_until INTEGER NOT NULL DEFAULT 0,
 CHECK((role='admin' AND department IS NULL) OR (role<>'admin' AND department IS NOT NULL)),
 CHECK(idle_expires_at<=absolute_expires_at)
);
CREATE INDEX IF NOT EXISTS staff_session_expiry ON staff_sessions(absolute_expires_at);
CREATE INDEX IF NOT EXISTS staff_session_user ON staff_sessions(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS staff_session_previous ON staff_sessions(previous_hash) WHERE previous_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS staff_rate_limits(bucket TEXT PRIMARY KEY,hits INTEGER NOT NULL CHECK(hits>0),expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS staff_rate_expiry ON staff_rate_limits(expires_at);
