-- Cache for the live teacher-channel pull.
--
-- The teacher screen asks for fresh content every time it opens. Each channel
-- feed is fetched at most once per TTL and the last good answer is kept here,
-- so a dead source still shows what it last published instead of an empty card.
CREATE TABLE IF NOT EXISTS teacher_feed_cache (
  teacher_id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);
