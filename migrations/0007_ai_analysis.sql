-- One stored analysis per account and kind, valid only for the plan fingerprint
-- it was generated for. See core/aiCache.ts.
CREATE TABLE IF NOT EXISTS ai_analysis (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  model TEXT,
  payload TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kind)
);
