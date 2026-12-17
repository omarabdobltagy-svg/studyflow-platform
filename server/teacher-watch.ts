/**
 * Teacher watch server side: read each followed teacher's public YouTube feed
 * (the channel's own RSS) and answer with the last upload that actually
 * exists. There is no model in this path and nothing is inferred: a channel
 * that cannot be read comes back as `unavailable` with the reason, and the
 * screen says so instead of showing an older video as if it were new.
 */
import { parseYoutubeAtomFeed } from "./teacher-content-monitor";
import {
  buildTeacherWatchCards,
  getTeacherWatchSource,
  rankTeacherWatchEvents,
  teacherWatchEventsForTeacher,
  type TeacherFeedState,
  type TeacherWatchCard,
  type TeacherWatchProgressContext,
  type TeacherWatchVideo,
} from "@shared/teacher-watch";

const FEED_TTL_MS = 10 * 60 * 1_000;
const FEED_TIMEOUT_MS = 8_000;
const RECENT_LIMIT = 6;

type CacheEntry = { at: number; state: TeacherFeedState };

const feedCache = new Map<string, CacheEntry>();

export function feedUrlForChannel(channelId: string): string {
  return "https://www.youtube.com/feeds/videos.xml?channel_id=" + encodeURIComponent(channelId);
}

export type FeedFetcher = (url: string) => Promise<string>;

const defaultFetcher: FeedFetcher = async (url) => {
  const response = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; Mehwar-TeacherWatch/1.0; +public-rss)",
      accept: "application/atom+xml, application/xml;q=0.9, */*;q=0.8",
    },
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("القناة رجّعت خطأ " + response.status);
  return response.text();
};

/** Pure: turn one Atom document into the video list the card shows. */
export function videosFromAtomFeed(
  xml: string,
  teacher: { teacherId: string; teacherName: string },
): { videos: TeacherWatchVideo[]; descriptions: Record<string, string> } {
  const updates = parseYoutubeAtomFeed(xml, teacher);
  const descriptions: Record<string, string> = {};
  const videos: TeacherWatchVideo[] = [];
  for (const update of updates) {
    const videoId = update.externalId.replace(/^youtube:/, "");
    if (!videoId) continue;
    descriptions[videoId] = update.description;
    videos.push({
      videoId,
      title: update.title,
      publishedAt: update.publishedAt,
      url: update.url,
    });
  }
  videos.sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
  return { videos, descriptions };
}

export async function readTeacherFeed(
  teacherId: string,
  options: { fetcher?: FeedFetcher; now?: number; cache?: Map<string, CacheEntry>; force?: boolean } = {},
): Promise<TeacherFeedState> {
  const cache = options.cache ?? feedCache;
  const now = options.now ?? Date.now();
  const cached = cache.get(teacherId);
  if (!options.force && cached && now - cached.at < FEED_TTL_MS) return cached.state;

  const source = getTeacherWatchSource(teacherId);
  const fetchedAt = new Date(now).toISOString();
  if (!source) {
    return { status: "unavailable", fetchedAt, error: "المدرس مش في قائمة المتابعة", latest: null, recent: [] };
  }

  try {
    const fetcher = options.fetcher ?? defaultFetcher;
    const xml = await fetcher(feedUrlForChannel(source.youtube.channelId));
    const { videos } = videosFromAtomFeed(xml, { teacherId, teacherName: source.nameAr });
    if (!videos.length) {
      const state: TeacherFeedState = {
        status: "unavailable",
        fetchedAt,
        error: "القناة رجّعت مفيش فيديوهات",
        latest: null,
        recent: [],
      };
      cache.set(teacherId, { at: now, state });
      return state;
    }
    const state: TeacherFeedState = {
      status: "ok",
      fetchedAt,
      latest: videos[0],
      recent: videos.slice(0, RECENT_LIMIT),
    };
    cache.set(teacherId, { at: now, state });
    return state;
  } catch (error) {
    const state: TeacherFeedState = {
      status: "unavailable",
      fetchedAt,
      error: error instanceof Error ? error.message : "مش قادر أقرا القناة دلوقتي",
      latest: null,
      recent: [],
    };
    // A failure is cached too, so a broken channel cannot be hammered on every
    // screen open; the screen still says the source did not answer.
    cache.set(teacherId, { at: now, state });
    return state;
  }
}

export async function readTeacherFeeds(
  teacherIds: string[],
  options: { fetcher?: FeedFetcher; now?: number; cache?: Map<string, CacheEntry>; force?: boolean } = {},
): Promise<Record<string, TeacherFeedState>> {
  const unique = Array.from(new Set(teacherIds.filter(Boolean)));
  const settled = await Promise.all(
    unique.map(async (teacherId) => [teacherId, await readTeacherFeed(teacherId, options)] as const),
  );
  return Object.fromEntries(settled);
}

export function clearTeacherFeedCache(): void {
  feedCache.clear();
}

export async function getTeacherWatchCards(input: {
  teacherIds: string[];
  subjectNames: Record<string, string>;
  progress: TeacherWatchProgressContext;
  fetcher?: FeedFetcher;
  now?: number;
  force?: boolean;
}): Promise<TeacherWatchCard[]> {
  const now = input.now ?? Date.now();
  const feeds = await readTeacherFeeds(input.teacherIds, {
    fetcher: input.fetcher,
    now,
    force: input.force,
  });
  return buildTeacherWatchCards({
    teacherIds: input.teacherIds,
    feeds,
    subjectNames: input.subjectNames,
    progress: input.progress,
    nowIso: new Date(now).toISOString(),
  });
}

/** Everything the watch screen needs, from one place, for the client. */
export async function buildTeacherWatchPayload(input: {
  teacherIds: string[];
  subjectNames: Record<string, string>;
  progress: TeacherWatchProgressContext;
  fetcher?: FeedFetcher;
  now?: number;
  force?: boolean;
}): Promise<{
  generatedAt: string;
  cards: TeacherWatchCard[];
  alerts: ReturnType<typeof rankTeacherWatchEvents>;
}> {
  const now = input.now ?? Date.now();
  const cards = await getTeacherWatchCards({ ...input, now });
  const alerts = rankTeacherWatchEvents(
    cards.flatMap((card) => card.events),
    input.progress,
    new Date(now).toISOString(),
  );
  return { generatedAt: new Date(now).toISOString(), cards, alerts };
}

export { teacherWatchEventsForTeacher };
