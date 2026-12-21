-- What the teacher screen can honestly say about a WhatsApp channel.
--
-- A channel's posts are only visible to a subscriber's session, and the app
-- holds none. What it can read is the channel list: the latest post per
-- channel, its time, and how many posts are unread. Those rows are stored here
-- with preview_only = 1 so nothing downstream can present them as full text,
-- and the unread count travels with them instead of being hidden.
ALTER TABLE teacher_channel_posts ADD COLUMN preview_only INTEGER NOT NULL DEFAULT 0;
ALTER TABLE teacher_channel_posts ADD COLUMN unread_count INTEGER;

-- One row per check, so «I looked at the lecture time and found nothing» is a
-- recorded fact rather than silence.
CREATE TABLE IF NOT EXISTS teacher_watch_checks (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  source TEXT NOT NULL,
  result TEXT NOT NULL,
  note TEXT
);

CREATE INDEX IF NOT EXISTS idx_teacher_checks_teacher
  ON teacher_watch_checks (teacher_id, checked_at DESC);
