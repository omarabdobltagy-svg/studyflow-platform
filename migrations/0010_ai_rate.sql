-- A ceiling on model calls per account.
--
-- Every route that spends a model call is behind a session, and this table is
-- the second half of that: one row per account per minute, so a script with a
-- valid cookie cannot run up the bill or the free allowance. The window is the
-- minute itself (ISO string to the minute), so old rows age out on their own
-- and a delete pass is not needed for correctness.
CREATE TABLE IF NOT EXISTS ai_rate (
  user_id TEXT NOT NULL,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_ai_rate_window ON ai_rate (window_start);
