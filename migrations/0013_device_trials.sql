-- التجربة المجانية على الجهاز، مش على الحساب.
--
-- الجهاز بيتعرف بكوكي عشوائي بيحطه السيرفر (mw_device، سنة كاملة، httpOnly)،
-- مش بـIP ومش ببصمة متصفح: واحد ورا نفس الشبكة مع جيرانه مايتحسبوش جهاز
-- واحد، وواحد بيمسح الكوكيز بياخد جهاز جديد.
--
-- القاعدة اللي طلبها عمر: ٣ حسابات على نفس الجهاز بياخدوا التجربة، والرابع
-- بيتسجل وبيشتغل عادي — من غير تجربة، ومن غير ما نرفضه أو نقفل حسابه.
--
-- الصف هنا بيتكتب عند التسجيل مرة واحدة ومارجعتش: الحساب اللي ليه صف هو حساب
-- خد تجربة، وده اللي بيتعدّ.

CREATE TABLE IF NOT EXISTS device_trials (
  device_key TEXT NOT NULL,
  account_id TEXT NOT NULL,
  trial_started_at TEXT NOT NULL,
  /* آخر ١٦٠ حرف من user-agent: للتشخيص بس، مش جزء من المفتاح. */
  ua_hint TEXT,
  PRIMARY KEY (device_key, account_id)
);

CREATE INDEX IF NOT EXISTS idx_device_trials_device ON device_trials (device_key);

-- 'active' = الحساب ده عليه تجربة. 'device_limit' = الجهاز خد تجربته، والحساب
-- شغال من غير تاريخ نهاية (trial_ends_at = NULL). NULL = حساب من قبل 0013.
ALTER TABLE accounts ADD COLUMN trial_status TEXT;
