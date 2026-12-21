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
import { MIN_REFRESH_MS, readLiveFeeds, type LiveFeed } from "./teacher-feed";

const RECENT_LIMIT = 6;

type PostRow = {
  teacher_id: string;
  kind: string;
  title: string;
  body: string | null;
  url: string | null;
  published_at: string;
  source: string;
  preview_only?: number | null;
  unread_count?: number | null;
};

/** Last manual refresh, per isolate: a floor, not a scheduler. */
let lastForcedAt = 0;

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
      ...(post.preview_only ? { truncated: true } : {}),
      ...(post.unread_count ? { unreadCount: post.unread_count } : {}),
    }));
    feeds[teacherId] = {
      status: "ok",
      fetchedAt: posts[0].published_at,
      // A preview row is never a full post: the flag rides with the feed so the
      // card can say «مقتطف» instead of printing half a sentence as the news.
      previewOnly: posts.every((post) => Boolean(post.preview_only)),
      latest: videos[0] ?? null,
      recent: videos.slice(0, RECENT_LIMIT),
    };
  }
  return feeds;
}

/** Newest first, one row per video, live copy winning over a stored one. */
export function mergeVideos(live: TeacherWatchVideo[], stored: TeacherWatchVideo[]): TeacherWatchVideo[] {
  const seen = new Set<string>();
  const out: TeacherWatchVideo[] = [];
  for (const video of [...live, ...stored]) {
    const key = video.url || video.videoId;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(video);
  }
  return out.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, RECENT_LIMIT);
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
    let checks: Array<{ teacher_id: string; checked_at: string; source: string; result: string; note: string | null }> = [];
  try {
    const dayStart = new Date(now).toISOString().slice(0, 10) + "T00:00:00.000Z";
    const rows = await db
      .prepare(
        `SELECT teacher_id, checked_at, source, result, note FROM teacher_watch_checks
          WHERE checked_at >= ?1 ORDER BY checked_at DESC LIMIT 40`,
      )
      .bind(dayStart)
      .all<{ teacher_id: string; checked_at: string; source: string; result: string; note: string | null }>();
    checks = rows.results ?? [];
  } catch {
    checks = [];
  }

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
    `SELECT teacher_id, kind, title, body, url, published_at, source, preview_only, unread_count
       FROM teacher_channel_posts
      WHERE teacher_id IN (${placeholders})
      ORDER BY published_at DESC
      LIMIT 240`,
  )
    .bind(...resolvedIds)
    .all<PostRow>();

  const stored = feedsFromRows(result.results ?? []);
  const now = Date.now();
  const force = url.searchParams.get("refresh") === "1";

  // A manual refresh can never hit a channel more than once a minute.
  const cachedRecently = force && lastForcedAt > 0 && now - lastForcedAt < MIN_REFRESH_MS;
  const live = cachedRecently ? {} : await readLiveFeeds(db, resolvedIds, { now, force });
  if (force && !cachedRecently) lastForcedAt = now;

  if (url.searchParams.get("probe") === "1") {
    // One call the deployer can make to see whether this host can reach the
    // feeds at all, with the real reason when it cannot.
    return json({
      probe: Object.values(live).map((feed: LiveFeed) => ({
        teacherId: feed.teacherId,
        status: feed.status,
        stale: feed.stale,
        fetchedAt: feed.fetchedAt,
        videos: feed.videos.length,
        error: feed.error ?? null,
      })),
    });
  }

  const feeds: Record<string, TeacherFeedState> = { ...stored };
  for (const [teacherId, feed] of Object.entries(live)) {
    const videos = mergeVideos(feed.videos, stored[teacherId]?.recent ?? []);
    feeds[teacherId] = {
      status: videos.length ? "ok" : feed.status,
      fetchedAt: feed.fetchedAt,
      stale: feed.stale,
      error: feed.error,
      latest: videos[0] ?? null,
      recent: videos,
    };
  }
  // WhatsApp rows are an ingest, never a live pull: they stay readable, and
  // they never pass as something that just arrived.
  for (const [teacherId, feed] of Object.entries(feeds)) {
    if (!live[teacherId] && feed.status === "ok") feeds[teacherId] = { ...feed, stale: true };
  }

  let checks: Array<{ teacher_id: string; checked_at: string; source: string; result: string; note: string | null }> = [];
  try {
    const dayStart = new Date(now).toISOString().slice(0, 10) + "T00:00:00.000Z";
    const rows = await db
      .prepare(
        `SELECT teacher_id, checked_at, source, result, note FROM teacher_watch_checks
          WHERE checked_at >= ?1 ORDER BY checked_at DESC LIMIT 40`,
      )
      .bind(dayStart)
      .all<{ teacher_id: string; checked_at: string; source: string; result: string; note: string | null }>();
    checks = rows.results ?? [];
  } catch {
    checks = [];
  }

  const cards = buildTeacherWatchCards({
    teacherIds: resolvedIds,
    feeds,
    subjectNames: subjectNames(),
    progress: { termOneProgress: progress, schoolTerm },
  });
  // Nothing is announced as new off a stale copy: a dead source is not news.
  const freshTeacherIds = new Set(
    Object.values(live).filter((feed) => !feed.stale).map((feed) => feed.teacherId),
  );
  const alerts = rankTeacherWatchEvents(
    cards.filter((card) => freshTeacherIds.has(card.teacherId)).flatMap((card) => card.events),
    { termOneProgress: progress, schoolTerm },
  );
  // «دخلت الساعة كذا ومالقيتش» is a result, not silence.
  return json({ generatedAt: new Date().toISOString(), cards, alerts, checks });
}
