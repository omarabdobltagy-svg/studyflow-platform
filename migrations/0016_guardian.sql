-- البوت: رقم بدل كود.
--
-- الطالب بيبعت رقمه بزرار واحد في تليجرام، والبوت بيدوّر على الرقم ده في
-- حسابات المنصة. ولي الأمر بيعمل نفس الحاجة، والفرق إن رقمه مكتوب في
-- إعدادات الطالب (guardian_phones) — فالمطابقة بتربط الشاتين.
--
-- مفيش كود بيتكتب بإيد، ومفيش صف بيتقرا إلا والشات هو المفتاح، ففك الربط
-- عملية واحدة.
CREATE TABLE IF NOT EXISTS bot_chats (
  chat_id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  linked_at TEXT
);

CREATE TABLE IF NOT EXISTS student_chats (
  chat_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  linked_at TEXT NOT NULL
);

-- ولي أمر واحد ممكن يتابع أكتر من طالب: صف لكل (شات، طالب).
CREATE TABLE IF NOT EXISTS guardian_chats (
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  linked_at TEXT NOT NULL,
  last_alert_at TEXT,
  PRIMARY KEY (chat_id, user_id)
);

-- الأرقام اللي الطالب قال إنها لولي أمره. المطابقة بتحصل عليها.
CREATE TABLE IF NOT EXISTS guardian_phones (
  user_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, phone)
);

-- مفتاح الطالب: بيوقف تنبيه ولي الأمر من إعداداته في أي وقت.
CREATE TABLE IF NOT EXISTS guardian_prefs (
  user_id TEXT PRIMARY KEY,
  alerts_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS student_chats_user_idx ON student_chats (user_id);
CREATE INDEX IF NOT EXISTS guardian_chats_user_idx ON guardian_chats (user_id);
CREATE INDEX IF NOT EXISTS guardian_phones_phone_idx ON guardian_phones (phone);
