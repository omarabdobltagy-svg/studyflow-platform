-- نص الدرس نفسه، والخطوات المولّدة منه.
--
-- الخطوات الحالية قوالب: «حدّد ما يحتاج حفظًا» جملة مالهاش معنى في درس تاريخ.
-- عشان الخطوة تبقى فعل على الدرس ده بالتحديد، لازم النص يكون في الداتابيز،
-- والخطوة تتولد منه مرة واحدة وتتخزن — Workers AI مجاني بس محدود.
CREATE TABLE IF NOT EXISTS lesson_texts (
  code TEXT PRIMARY KEY,          -- HIS_U3_L3 — نفس مفتاح الدرس في الكتالوج
  subject_code TEXT NOT NULL,
  title TEXT NOT NULL,
  page_start INTEGER,
  page_end INTEGER,
  text TEXT NOT NULL,
  char_count INTEGER NOT NULL,
  source TEXT,
  loaded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lesson_steps (
  code TEXT PRIMARY KEY,          -- HIS_U3_L3
  steps_json TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  generated_at TEXT NOT NULL
);
