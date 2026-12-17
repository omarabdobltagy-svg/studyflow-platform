-- One reminder per student, delivered through the browser's own push service.
-- The endpoint is the primary key because the push service assigns it; user_id
-- is what ties it to an account so the same person on a new phone replaces the
-- old row instead of ringing twice.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  hour INTEGER NOT NULL DEFAULT 17,
  created_at TEXT NOT NULL,
  last_sent_on TEXT
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_hour ON push_subscriptions (hour);
