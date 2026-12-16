-- Accounts and each signed-in student's plan.
-- One row per account; the password is stored as PBKDF2-SHA256 (100k rounds)
-- with a 16-byte salt, never in the clear, and the session cookie is an
-- HMAC-signed token that carries the account id and an expiry.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  identifier_normalized TEXT NOT NULL UNIQUE,
  identifier_kind TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_salt_hex TEXT NOT NULL,
  password_hash_hex TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- The plan state is one JSON document per key: `user:<id>` once signed in,
-- the guest session id before that.
CREATE TABLE IF NOT EXISTS states (
  student_key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_identifier ON accounts (identifier_normalized);
