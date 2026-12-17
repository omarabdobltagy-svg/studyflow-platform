-- Linking a Telegram chat to an account, and the short code that does it.
-- The code is single use and dies in fifteen minutes; the chat row is what the
-- bot reads on every message, so unlinking is one delete.
CREATE TABLE IF NOT EXISTS telegram_links (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  chat_id TEXT,
  linked_at TEXT
);

CREATE TABLE IF NOT EXISTS telegram_chats (
  chat_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  linked_at TEXT NOT NULL
);
