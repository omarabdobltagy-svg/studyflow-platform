#!/usr/bin/env node
/**
 * Put teacher-channel posts into the app's database.
 *
 * The scraper is not in this repo and never runs in the worker: an agent
 * follows each teacher's own WhatsApp channel as a normal subscriber, then
 * hands its export here. This script is deliberately dumb — it validates the
 * rows, refuses anything without a source, and writes SQL for D1.
 *
 *   node scripts/ingest-teacher-posts.mjs export.json > /tmp/posts.sql
 *   npx wrangler@4 d1 execute sie-auth --remote --file /tmp/posts.sql
 *
 * export.json: [{ teacherId, title, publishedAt, kind?, url?, body?,
 *                 channelId?, channelTitle?, sourceMessageId?,
 *                 source: "whatsapp_channel" | "youtube_rss" | "seed" }]
 *
 * `source` is required and is stored as given: a row can never pass as
 * verified content when it is a sample. Anything tagged "seed" is shown on the
 * screen as a sample, never as the teacher's own post.
 */
import { readFileSync } from "node:fs";

const ALLOWED_SOURCES = new Set(["whatsapp_channel", "youtube_rss", "seed"]);
const ALLOWED_KINDS = new Set(["course_published", "review_published", "lesson_published", "announcement"]);

const file = process.argv[2];
if (!file) {
  console.error("usage: ingest-teacher-posts.mjs <export.json>");
  process.exit(2);
}

const rows = JSON.parse(readFileSync(file, "utf8"));
if (!Array.isArray(rows)) {
  console.error("export must be a JSON array");
  process.exit(2);
}

const quote = (value) => (value === null || value === undefined ? "NULL" : `'${String(value).replace(/'/g, "''")}'`);
const seen = new Set();
const statements = [];

for (const [index, row] of rows.entries()) {
  const where = `row ${index}`;
  if (!row.teacherId || !/^[A-Za-z0-9_-]{3,64}$/.test(row.teacherId)) throw new Error(`${where}: bad teacherId`);
  if (!row.title || typeof row.title !== "string") throw new Error(`${where}: bad title`);
  if (!row.publishedAt || Number.isNaN(Date.parse(row.publishedAt))) throw new Error(`${where}: bad publishedAt`);
  if (!ALLOWED_SOURCES.has(row.source)) throw new Error(`${where}: source must be one of ${[...ALLOWED_SOURCES].join(", ")}`);
  const kind = row.kind ?? "announcement";
  if (!ALLOWED_KINDS.has(kind)) throw new Error(`${where}: unknown kind ${kind}`);
  const id = row.sourceMessageId ? `${row.source}:${row.sourceMessageId}` : `${row.source}:${row.teacherId}:${row.publishedAt}`;
  if (seen.has(id)) continue;
  seen.add(id);
  statements.push(
    `INSERT INTO teacher_channel_posts
       (id, teacher_id, channel_id, channel_title, kind, title, body, url,
        published_at, captured_at, source, source_message_id, second_term)
     VALUES (${quote(id)}, ${quote(row.teacherId)}, ${quote(row.channelId)}, ${quote(row.channelTitle)},
             ${quote(kind)}, ${quote(row.title)}, ${quote(row.body ?? null)}, ${quote(row.url ?? null)},
             ${quote(new Date(row.publishedAt).toISOString())}, ${quote(new Date().toISOString())},
             ${quote(row.source)}, ${quote(row.sourceMessageId ?? null)}, ${row.secondTerm ? 1 : 0})
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, body = excluded.body,
       kind = excluded.kind, captured_at = excluded.captured_at;`,
  );
}

process.stdout.write(`-- ${statements.length} teacher posts\n${statements.join("\n")}\n`);
