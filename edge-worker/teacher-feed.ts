/**
 * Live pull for the teacher screen.
 *
 * The screen must show what a teacher published now, not what a script wrote
 * into the database days ago. YouTube publishes every channel as Atom at a
 * stable URL, so the pull is a plain GET on the request that needs it.
 *
 * Two rules keep that from turning into a scraper:
 *  - a channel is fetched at most once per FEED_TTL_MS, and the answer is kept
 *    in D1 so every edge isolate sees the same cached copy;
 *  - when a fetch fails, the last good copy is served and marked `stale`, so
 *    the screen can keep working without calling old content new.
 *
 * WhatsApp channels have no such public read: a channel is only visible to a
 * subscriber's session. Those rows stay on the ingest path and are never
 * presented as a live pull.
 */
import { getTeacherWatchSource, type TeacherWatchVideo } from "../shared/teacher-watch";
import type { D1Like } from "./d1-store";

/** Ten minutes: far below how often a teacher posts (measured at 1-4 uploads a
 *  week), so a new upload shows on the next open, and at most 6 requests an
 *  hour per channel — a load the public feed is built for. */
export const FEED_TTL_MS = 10 * 60 * 1_000;
/** A manual refresh cannot hit the source more than once a minute. */
export const MIN_REFRESH_MS = 60 * 1_000;
const FETCH_TIMEOUT_MS = 8_000;
const RECENT_LIMIT = 6;

export type LiveFeed = {
  teacherId: string;
  status: "ok" | "unavailable";
  fetchedAt: string;
  /** True when this is the last good copy rather than an answer from now. */
  stale: boolean;
  error?: string;
  videos: TeacherWatchVideo[];
};

type CacheRow = { teacher_id: string; payload_json: string; fetched_at: string };

export function feedUrl(channelId: string): string {
  return "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(channelId);
}

export function shouldRefresh(fetchedAt: string | null | undefined, nowMs: number, ttlMs = FEED_TTL_MS): boolean {
  if (!fetchedAt) return true;
  const at = Date.parse(fetchedAt);
  if (!Number.isFinite(at)) return true;
  return nowMs - at >= ttlMs;
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number(code)));
}

function tag(entry: string, name: string): string {
  const match = entry.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">"));
  return match ? decodeXml(match[1].trim()) : "";
}

/** Pure: an Atom document to the newest-first list the card draws. */
export function parseAtomFeed(xml: string): TeacherWatchVideo[] {
  const entries = xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/g) ?? [];
  const videos: TeacherWatchVideo[] = [];
  for (const entry of entries) {
    const videoId = tag(entry, "yt:videoId");
    const title = tag(entry, "title");
    const published = tag(entry, "published");
    if (!videoId || !title || !Number.isFinite(Date.parse(published))) continue;
    videos.push({
      videoId,
      title,
      publishedAt: new Date(published).toISOString(),
      url: "https://www.youtube.com/watch?v=" + encodeURIComponent(videoId),
    });
  }
  return videos.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

export type FeedFetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

export async function fetchChannelVideos(
  channelId: string,
  fetcher: FeedFetcher,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<{ ok: true; videos: TeacherWatchVideo[] } | { ok: false; error: string }> {
  try {
    const timer = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs));
    const response = await Promise.race([fetcher(feedUrl(channelId)), timer]);
    if (!response.ok) return { ok: false, error: "القناة رجّعت خطأ " + response.status };
    const videos = parseAtomFeed(await response.text());
    if (!videos.length) return { ok: false, error: "القناة رجّعت مفيش فيديوهات" };
    return { ok: true, videos };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "مش قادر أوصل للقناة" };
  }
}

export async function readLiveFeeds(
  db: D1Like,
  teacherIds: string[],
  options: { now?: number; ttlMs?: number; force?: boolean; fetcher?: FeedFetcher; timeoutMs?: number } = {},
): Promise<Record<string, LiveFeed>> {
  const now = options.now ?? Date.now();
  const ttl = options.ttlMs ?? FEED_TTL_MS;
  const fetcher = options.fetcher ?? (globalThis.fetch as unknown as FeedFetcher);
  const ids = teacherIds.filter((id) => getTeacherWatchSource(id)?.youtube?.channelId);
  const out: Record<string, LiveFeed> = {};
  if (!ids.length) return out;

  const placeholders = ids.map((_, index) => `?${index + 1}`).join(", ");
  let cached = new Map<string, CacheRow>();
  try {
    const rows = await db
      .prepare(`SELECT teacher_id, payload_json, fetched_at FROM teacher_feed_cache WHERE teacher_id IN (${placeholders})`)
      .bind(...ids)
      .all<CacheRow>();
    cached = new Map((rows.results ?? []).map((row) => [row.teacher_id, row]));
  } catch {
    cached = new Map();
  }

  for (const teacherId of ids) {
    const source = getTeacherWatchSource(teacherId);
    const channelId = source?.youtube?.channelId;
    if (!channelId) continue;
    const row = cached.get(teacherId);
    const fresh = row && !shouldRefresh(row.fetched_at, now, ttl);

    if (row && fresh && !options.force) {
      out[teacherId] = {
        teacherId,
        status: "ok",
        fetchedAt: row.fetched_at,
        stale: false,
        videos: JSON.parse(row.payload_json) as TeacherWatchVideo[],
      };
      continue;
    }

    const fetched = await fetchChannelVideos(channelId, fetcher, options.timeoutMs);
    const fetchedAt = new Date(now).toISOString();
    if (fetched.ok) {
      const videos = fetched.videos.slice(0, RECENT_LIMIT);
      out[teacherId] = { teacherId, status: "ok", fetchedAt, stale: false, videos };
      try {
        await db
          .prepare(
            `INSERT INTO teacher_feed_cache (teacher_id, payload_json, fetched_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(teacher_id) DO UPDATE SET payload_json = excluded.payload_json, fetched_at = excluded.fetched_at`,
          )
          .bind(teacherId, JSON.stringify(videos), fetchedAt)
          .run();
      } catch {
        // A cache write that fails costs one extra fetch later; it is not an error.
      }
      continue;
    }

    out[teacherId] = row
      ? {
          teacherId,
          status: "ok",
          fetchedAt: row.fetched_at,
          stale: true,
          error: fetched.error,
          videos: JSON.parse(row.payload_json) as TeacherWatchVideo[],
        }
      : { teacherId, status: "unavailable", fetchedAt, stale: true, error: fetched.error, videos: [] };
  }
  return out;
}
