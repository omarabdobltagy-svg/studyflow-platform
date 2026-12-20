-- Account recovery: the two things a student needs when the account itself is
-- in the way, plus the column that lets a password reset end every old session.
--
-- password_resets and email_verifications store a SHA-256 hash of the token,
-- never the token: a leaked table row must not be a working link. Each row is
-- single-use (used_at) and short-lived (expires_at).

ALTER TABLE accounts ADD COLUMN session_epoch INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN email_verified_at TEXT;

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_password_resets_account
  ON password_resets (account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS email_verifications (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_email_verifications_account
  ON email_verifications (account_id, created_at DESC);
