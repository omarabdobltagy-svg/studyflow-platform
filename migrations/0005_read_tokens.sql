-- Read-only tokens for the ChatGPT connector. The plain token is shown once and
-- never stored: only its SHA-256 hash lives here, so a copy of this table is not
-- a copy of anyone's key. Revoking is a timestamp, and it takes effect on the
-- next request.
CREATE TABLE IF NOT EXISTS read_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_read_tokens_user ON read_tokens (user_id);
