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
 *                 previewOnly?, unreadCount?,
 *                 source: "whatsapp_channel" | "youtube_rss" | "seed" },
 *                { type: "check", teacherId, source, result, note? }]
 *
 * `previewOnly` defaults to true for whatsapp_channel: what a subscriber sees
 * in the channel list is a preview — the last post's opening lines, its time,
 * and how many are unread. Pass `previewOnly: false` only when the whole post
 * text was actually read. A body longer than the preview limit is clipped and
 * flagged, never shown as if it were the full post.
 *
 * A `check` row records that the agent looked: result is "new_post",
 * "no_new_post" or "source_unavailable". Silence is not a result.
 *
 * `source` is required and is stored as given: a row can never pass as
 * verified content when it is a sample. Anything tagged "seed" is shown on the
 * screen as a sample, never as the teacher's own post.
 */
import { readFileSync } from "node:fs";

const ALLOWED_SOURCES = new Set(["whatsapp_channel", "youtube_rss", "seed"]);
const ALLOWED_KINDS = new Set(["course_published", "review_published", "lesson_published", "announcement"]);
const ALLOWED_CHECKS = new Set(["new_post", "no_new_post", "source_unavailable"]);
const PREVIEW_TEXT_LIMIT = 150;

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
  if (row.type === "check") {
    if (!row.teacherId || !/^[A-Za-z0-9_-]{3,64}$/.test(row.teacherId)) throw new Error(`${where}: bad teacherId`);
    if (!ALLOWED_SOURCES.has(row.source)) throw new Error(`${where}: source must be one of ${[...ALLOWED_SOURCES].join(", ")}`);
    if (!ALLOWED_CHECKS.has(row.result)) throw new Error(`${where}: result must be one of ${[...ALLOWED_CHECKS].join(", ")}`);
    const checkedAt = row.checkedAt ? new Date(row.checkedAt) : new Date();
    if (Number.isNaN(checkedAt.getTime())) throw new Error(`${where}: bad checkedAt`);
    statements.push(
      `INSERT INTO teacher_watch_checks (id, teacher_id, source, result, note, checked_at)
       VALUES (${quote(`${row.teacherId}:${row.source}:${checkedAt.toISOString()}`)}, ${quote(row.teacherId)},
               ${quote(row.source)}, ${quote(row.result)}, ${quote(row.note ?? null)},
               ${quote(checkedAt.toISOString())})
       ON CONFLICT(id) DO NOTHING;`,
    );
    continue;
  }
  if (!row.teacherId || !/^[A-Za-z0-9_-]{3,64}$/.test(row.teacherId)) throw new Error(`${where}: bad teacherId`);
  if (!row.title || typeof row.title !== "string") throw new Error(`${where}: bad title`);
  if (!row.publishedAt || Number.isNaN(Date.parse(row.publishedAt))) throw new Error(`${where}: bad publishedAt`);
  if (!ALLOWED_SOURCES.has(row.source)) throw new Error(`${where}: source must be one of ${[...ALLOWED_SOURCES].join(", ")}`);
  const kind = row.kind ?? "announcement";
  if (!ALLOWED_KINDS.has(kind)) throw new Error(`${where}: unknown kind ${kind}`);
  // A channel-list preview is the default for WhatsApp, not an exception.
  const previewOnly = row.previewOnly === undefined ? row.source === "whatsapp_channel" : Boolean(row.previewOnly);
  let body = row.body ?? null;
  if (previewOnly && typeof body === "string" && body.length > PREVIEW_TEXT_LIMIT) {
    body = body.replace(/\s+/g, " ").trim().slice(0, PREVIEW_TEXT_LIMIT).trimEnd();
  }
  const unreadCount = Number.isFinite(row.unreadCount) ? Number(row.unreadCount) : null;
  const id = row.sourceMessageId ? `${row.source}:${row.sourceMessageId}` : `${row.source}:${row.teacherId}:${row.publishedAt}`;
  if (seen.has(id)) continue;
  seen.add(id);
  statements.push(
    `INSERT INTO teacher_channel_posts
       (id, teacher_id, channel_id, channel_title, kind, title, body, url,
        published_at, captured_at, source, source_message_id, second_term,
        preview_only, unread_count)
     VALUES (${quote(id)}, ${quote(row.teacherId)}, ${quote(row.channelId)}, ${quote(row.channelTitle)},
             ${quote(kind)}, ${quote(row.title)}, ${quote(body)}, ${quote(row.url ?? null)},
             ${quote(new Date(row.publishedAt).toISOString())}, ${quote(new Date().toISOString())},
             ${quote(row.source)}, ${quote(row.sourceMessageId ?? null)}, ${row.secondTerm ? 1 : 0},
             ${previewOnly ? 1 : 0}, ${unreadCount === null ? "NULL" : unreadCount})
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, body = excluded.body,
       kind = excluded.kind, captured_at = excluded.captured_at,
       preview_only = excluded.preview_only, unread_count = excluded.unread_count;`,
  );
}

process.stdout.write(`-- ${statements.length} teacher posts\n${statements.join("\n")}\n`);
