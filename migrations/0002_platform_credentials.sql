-- Platform connections, and the shared number behind them.
--
-- The password is NOT here and there is no column for one. It stays on the
-- student's phone: MEHWAR never holds a platform secret, and it never signs in
-- to a teacher platform from our servers, because a datacenter IP looks like a
-- proxy or a VPN to those platforms and the block lands on the student's own
-- school account. What the worker keeps is the label, the masked identifier and
-- which platforms share it: enough to say "connected" and to show him the
-- number he used.
CREATE TABLE IF NOT EXISTS platform_credentials (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  label TEXT NOT NULL,
  identifier_kind TEXT NOT NULL,
  identifier_masked TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_credentials_account ON platform_credentials (account_id);

-- One row per platform the student connected, pointing at the credential he
-- uses for it. Deleting a credential deletes its rows here, so a platform can
-- never point at a credential that no longer exists.
CREATE TABLE IF NOT EXISTS platform_connections (
  account_id TEXT NOT NULL,
  platform_key TEXT NOT NULL,
  credential_id TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, platform_key)
);

CREATE INDEX IF NOT EXISTS idx_platform_connections_credential ON platform_connections (account_id, credential_id);

-- Wrong-password counters for the MEHWAR account itself, so the lockout
-- survives an isolate restart. Nothing here relates to a teacher platform.
CREATE TABLE IF NOT EXISTS auth_login_attempts (
  identifier_key TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_start_ms INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);
