/**
 * The teacher-following read API.
 *
 * The screen at /teachers asks for the teachers the student follows and shows
 * what each one last published. Those posts are collected outside the app (an
 * agent follows the teacher's own WhatsApp channel as a normal subscriber and
 * writes the rows; the channel's public YouTube feed is the free seed path),
 * so this endpoint is only a read over stored rows. No scraper, no provider,
 * no paid API runs here.
 */
import { SIE_SUBJECTS } from "../shared/sie-catalog";
import {
  TEACHER_WATCH_SOURCES,
  buildTeacherWatchCards,
  getTeacherWatchSource,
  rankTeacherWatchEvents,
  type TeacherFeedState,
  type TeacherWatchVideo,
} from "../shared/teacher-watch";
import type { D1Like } from "./d1-store";

const RECENT_LIMIT = 6;

type PostRow = {
  teacher_id: string;
  kind: string;
  title: string;
  body: string | null;
  url: string | null;
  published_at: string;
  source: string;
};

const KINDS = new Set(["course_published", "review_published", "lesson_published", "announcement"]);

export function subjectNames(): Record<string, string> {
  return Object.fromEntries(SIE_SUBJECTS.map((subject) => [subject.subjectId, subject.nameAr]));
}

/** Stored rows become the feed the card already knows how to draw. */
export function feedsFromRows(rows: PostRow[]): Record<string, TeacherFeedState> {
  const byTeacher = new Map<string, PostRow[]>();
  for (const row of rows) {
    const list = byTeacher.get(row.teacher_id) ?? [];
    list.push(row);
    byTeacher.set(row.teacher_id, list);
  }
  const feeds: Record<string, TeacherFeedState> = {};
  for (const [teacherId, posts] of byTeacher) {
    const videos: TeacherWatchVideo[] = posts.map((post) => ({
      videoId: post.url ?? post.title,
      title: post.title,
      publishedAt: post.published_at,
      url: post.url ?? "",
    }));
    feeds[teacherId] = {
      status: "ok",
      fetchedAt: posts[0].published_at,
      latest: videos[0] ?? null,
      recent: videos.slice(0, RECENT_LIMIT),
    };
  }
  return feeds;
}

/**
 * A YouTube channel id and a teacher id are two names for the same source, and
 * both reach this endpoint: the screen knows the teacher, the ingest knows the
 * channel. Resolve either to the teacher row the card is built from.
 */
export function resolveTeacherIds(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const direct = getTeacherWatchSource(id);
    const byChannel =
      direct ?? TEACHER_WATCH_SOURCES.find((source) => source.youtube?.channelId === id) ?? null;
    const resolved = byChannel?.teacherId ?? id;
    if (!out.includes(resolved)) out.push(resolved);
  }
  return out;
}

export async function teacherWatchResponse(
  request: Request,
  env: { DB?: D1Like },
): Promise<Response> {
  const url = new URL(request.url);
  const teacherIds = (url.searchParams.get("teacherIds") ?? "")
    .split(",")
    .map((value) => value.trim())
    /* Teacher ids are uppercase; a YouTube channel id is mixed case, and the
       screen may ask for either. Both are opaque keys, so accept both. */
    .filter((value) => /^[A-Za-z0-9_-]{3,64}$/.test(value));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });

  if (!teacherIds.length) return json({ error: "لازم تحدد مدرس واحد على الأقل" }, 400);

  const resolvedIds = resolveTeacherIds(teacherIds);

  const progress = Math.min(1, Math.max(0, Number(url.searchParams.get("termOneProgress") ?? 0) || 0));
  const termParam = url.searchParams.get("schoolTerm");
  const schoolTerm = termParam === "2" ? 2 : termParam === "1" ? 1 : null;

  const db = env.DB;
  if (!db) {
    // No database on this deployment: say so instead of inventing a feed.
    const cards = buildTeacherWatchCards({
      teacherIds: resolvedIds,
      feeds: {},
      subjectNames: subjectNames(),
      progress: { termOneProgress: progress, schoolTerm },
    });
    return json({ generatedAt: new Date().toISOString(), cards, alerts: [] });
  }

  const placeholders = resolvedIds.map((_, index) => `?${index + 1}`).join(", ");
  const result = await db.prepare(
    `SELECT teacher_id, kind, title, body, url, published_at, source
       FROM teacher_channel_posts
      WHERE teacher_id IN (${placeholders})
      ORDER BY published_at DESC
      LIMIT 240`,
  )
    .bind(...resolvedIds)
    .all<PostRow>();

  const feeds = feedsFromRows(result.results ?? []);
  const cards = buildTeacherWatchCards({
    teacherIds: resolvedIds,
    feeds,
    subjectNames: subjectNames(),
    progress: { termOneProgress: progress, schoolTerm },
  });
  const alerts = rankTeacherWatchEvents(
    cards.flatMap((card) => card.events),
    { termOneProgress: progress, schoolTerm },
  );
  return json({ generatedAt: new Date().toISOString(), cards, alerts });
}
