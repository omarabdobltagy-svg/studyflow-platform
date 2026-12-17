-- Platform credentials and the platforms they open.
--
-- A credential is one number and one password the student can attach to several
-- teacher platforms. The identifier and the secret are AES-GCM ciphertext under
-- a key derived (HKDF) from the worker's AUTH_SECRET; the plain values never sit
-- in this table and never leave the worker. identifier_masked is the only form
-- any response carries.
CREATE TABLE IF NOT EXISTS platform_credentials (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  label TEXT NOT NULL,
  identifier_kind TEXT NOT NULL,
  identifier_masked TEXT NOT NULL,
  identifier_cipher TEXT NOT NULL,
  secret_cipher TEXT NOT NULL,
  iv TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_credentials_account ON platform_credentials (account_id);

-- One row per platform the student connected, pointing at the credential that
-- opens it. Deleting a credential deletes its rows here, so a platform can never
-- point at a credential that no longer exists.
CREATE TABLE IF NOT EXISTS platform_connections (
  account_id TEXT NOT NULL,
  platform_key TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, platform_key)
);

CREATE INDEX IF NOT EXISTS idx_platform_connections_credential ON platform_connections (account_id, credential_id);

-- Wrong-password counters, so the lockout survives an isolate restart.
CREATE TABLE IF NOT EXISTS auth_login_attempts (
  identifier_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start_ms INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
