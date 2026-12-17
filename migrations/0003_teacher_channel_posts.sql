-- What the teacher-following screen reads.
--
-- The rows are written by the ingest script from an agent that follows the
-- teacher's own WhatsApp channel as a normal subscriber; the app only reads
-- them. `source` says where a row came from and is never guessed:
--   'whatsapp_channel' - a post read from the channel the student follows
--   'youtube_rss'      - the channel's public feed, the free seed path
--   'seed'             - a hand-written sample row, shown only as a sample
CREATE TABLE IF NOT EXISTS teacher_channel_posts (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  channel_id TEXT,
  channel_title TEXT,
  kind TEXT NOT NULL DEFAULT 'announcement',
  title TEXT NOT NULL,
  body TEXT,
  url TEXT,
  published_at TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  source TEXT NOT NULL,
  source_message_id TEXT,
  second_term INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_teacher_posts_teacher
  ON teacher_channel_posts (teacher_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_teacher_posts_source
  ON teacher_channel_posts (source);
