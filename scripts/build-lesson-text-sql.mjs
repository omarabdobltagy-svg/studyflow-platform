/**
 * بيحوّل ملف نص الدروس (JSON من استخراج كتب الوزارة) لملف SQL يتحمّل في D1.
 * التشغيل: node scripts/build-lesson-text-sql.mjs <lessons.json> <out.sql>
 */
import { readFileSync, writeFileSync } from "node:fs";

const [, , input, output] = process.argv;
if (!input || !output) {
  console.error("usage: node scripts/build-lesson-text-sql.mjs <lessons.json> <out.sql>");
  process.exit(1);
}

const payload = JSON.parse(readFileSync(input, "utf8"));
const lessons = Array.isArray(payload) ? payload : payload.lessons ?? [];
if (!lessons.length) {
  console.error("مفيش دروس في الملف");
  process.exit(1);
}

const q = (value) => {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
};

const now = new Date().toISOString();
const rows = lessons.map((lesson) =>
  [
    q(lesson.code),
    q(lesson.subject_code),
    q(lesson.title),
    q(lesson.pageStart ?? null),
    q(lesson.pageEnd ?? null),
    q(lesson.text),
    q(lesson.charCount ?? lesson.text?.length ?? 0),
    q(payload.source ?? null),
    q(now),
  ].join(", "),
);

/* بيان لكل درس: D1 بيرفض أي statement أطول من حدّه (SQLITE_TOOBIG)، و٢٤ درس
   في INSERT واحد كان ٥٠٠ كيلو. */
const sql = [
  "-- مولّد من scripts/build-lesson-text-sql.mjs — متعدّلش بإيدك.",
  `-- ${lessons.length} درس، بيان لكل درس.`,
  ...rows.map((row) =>
    [
      "INSERT INTO lesson_texts (code, subject_code, title, page_start, page_end, text, char_count, source, loaded_at) VALUES",
      `  (${row})`,
      "ON CONFLICT(code) DO UPDATE SET",
      "  title = excluded.title, page_start = excluded.page_start, page_end = excluded.page_end,",
      "  text = excluded.text, char_count = excluded.char_count, source = excluded.source, loaded_at = excluded.loaded_at;",
    ].join("\n"),
  ),
  "",
].join("\n");

writeFileSync(output, sql, "utf8");
console.log(`${lessons.length} دروس → ${output} (${sql.length} حرف)`);
