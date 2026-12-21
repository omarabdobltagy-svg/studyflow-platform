-- سجل أخطاء السيرفر.
--
-- الغرض واحد: العطل مايوصلش للطالب قبل ما يوصل لنا. الصف بيقول إيه اللي حصل
-- (الرسالة)، فين (المسار والكود)، إمتى، ومين (الحساب لو معروف، ورقم الـrequest
-- من Cloudflare عشان يتقري في اللوج الأصلي).
--
-- مفيش بيانات طالب هنا غير معرّف الحساب، ومفيش كلمات سر ولا محتوى رسائل.

CREATE TABLE IF NOT EXISTS error_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  detail TEXT,
  path TEXT,
  method TEXT,
  user_id TEXT,
  ua TEXT,
  ray TEXT
);

CREATE INDEX IF NOT EXISTS idx_error_log_fp_ts ON error_log (fingerprint, ts);
CREATE INDEX IF NOT EXISTS idx_error_log_ts ON error_log (ts);
