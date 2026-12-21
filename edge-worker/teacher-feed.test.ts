import { describe, expect, it, vi } from "vitest";
import { FEED_TTL_MS, fetchChannelVideos, parseAtomFeed, readLiveFeeds, shouldRefresh } from "./teacher-feed";
import { mergeVideos } from "./teacher-watch-api";

const TEACHER = "T_EN_MAHMOUD_RADWAN";
const CHANNEL = "UCndPJfSCMRiJTI2QuCqjn_Q";

function atom(entries: Array<{ id: string; title: string; published: string }>): string {
  return `<feed>${entries
    .map((e) => `<entry><yt:videoId>${e.id}</yt:videoId><title>${e.title}</title><published>${e.published}</published></entry>`)
    .join("")}</feed>`;
}

function fakeDb(initial: Array<{ teacher_id: string; payload_json: string; fetched_at: string }> = []) {
  const store = new Map(initial.map((row) => [row.teacher_id, row]));
  return {
    store,
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return {
            all: async () => ({ results: [...store.values()].filter((row) => args.includes(row.teacher_id)) }),
            run: async () => {
              if (sql.includes("INSERT")) {
                store.set(args[0], { teacher_id: args[0], payload_json: args[1], fetched_at: args[2] });
              }
              return { success: true };
            },
          };
        },
      };
    },
  } as any;
}

const okFetcher = (xml: string) => async () => ({ ok: true, status: 200, text: async () => xml });
const deadFetcher = async () => {
  throw new Error("القناة رجّعت خطأ 503");
};

describe("feed parsing", () => {
  it("returns the newest upload first", () => {
    const videos = parseAtomFeed(
      atom([
        { id: "old111", title: "قديم", published: "2026-11-26T00:00:00+00:00" },
        { id: "new222", title: "جديد", published: "2026-12-12T18:09:13+00:00" },
      ]),
    );
    expect(videos[0].videoId).toBe("new222");
    expect(videos[0].url).toBe("https://www.youtube.com/watch?v=new222");
  });
});

describe("cache window", () => {
  const now = Date.parse("2026-12-21T12:00:00.000Z");
  it("serves a copy inside the TTL and refetches past it", () => {
    expect(shouldRefresh(new Date(now - 60_000).toISOString(), now)).toBe(false);
    expect(shouldRefresh(new Date(now - FEED_TTL_MS + 1_000).toISOString(), now)).toBe(false);
    expect(shouldRefresh(new Date(now - FEED_TTL_MS).toISOString(), now)).toBe(true);
    expect(shouldRefresh(null, now)).toBe(true);
  });
});

describe("live pull", () => {
  const now = Date.parse("2026-12-21T12:00:00.000Z");

  it("fetches on a cold cache and stores the answer", async () => {
    const db = fakeDb();
    const feeds = await readLiveFeeds(db, [TEACHER], {
      now,
      fetcher: okFetcher(atom([{ id: "abc", title: "مراجعة", published: "2026-12-20T00:00:00+00:00" }])) as any,
    });
    expect(feeds[TEACHER].status).toBe("ok");
    expect(feeds[TEACHER].stale).toBe(false);
    expect(feeds[TEACHER].videos[0].videoId).toBe("abc");
    expect(db.store.get(TEACHER).fetched_at).toBe(new Date(now).toISOString());
  });

  it("does not touch the source while the cache is fresh", async () => {
    const fetcher = vi.fn(okFetcher(atom([{ id: "abc", title: "x", published: "2026-12-20T00:00:00+00:00" }])));
    const db = fakeDb([
      { teacher_id: TEACHER, payload_json: JSON.stringify([{ videoId: "cached", title: "x", publishedAt: "2026-12-19T00:00:00.000Z", url: "u" }]), fetched_at: new Date(now - 60_000).toISOString() },
    ]);
    const feeds = await readLiveFeeds(db, [TEACHER], { now, fetcher: fetcher as any });
    expect(fetcher).not.toHaveBeenCalled();
    expect(feeds[TEACHER].videos[0].videoId).toBe("cached");
    expect(feeds[TEACHER].stale).toBe(false);
  });

  it("serves the last good copy and marks it stale when the source dies", async () => {
    const db = fakeDb([
      { teacher_id: TEACHER, payload_json: JSON.stringify([{ videoId: "cached", title: "x", publishedAt: "2026-12-19T00:00:00.000Z", url: "u" }]), fetched_at: new Date(now - FEED_TTL_MS - 60_000).toISOString() },
    ]);
    const feeds = await readLiveFeeds(db, [TEACHER], { now, fetcher: deadFetcher as any });
    expect(feeds[TEACHER].status).toBe("ok");
    expect(feeds[TEACHER].stale).toBe(true);
    expect(feeds[TEACHER].videos[0].videoId).toBe("cached");
    expect(feeds[TEACHER].error).toContain("503");
  });

  it("reports unavailable rather than inventing a video on a cold dead source", async () => {
    const feeds = await readLiveFeeds(fakeDb(), [TEACHER], { now, fetcher: deadFetcher as any });
    expect(feeds[TEACHER].status).toBe("unavailable");
    expect(feeds[TEACHER].stale).toBe(true);
    expect(feeds[TEACHER].videos).toEqual([]);
  });

  it("times out instead of hanging the screen", async () => {
    const hang = (() => new Promise(() => {})) as any;
    const result = await fetchChannelVideos(CHANNEL, hang, 10);
    expect(result.ok).toBe(false);
  });
});

describe("merging live and stored", () => {
  it("keeps one row per video and puts the live copy first", () => {
    const live = [{ videoId: "a", title: "live", publishedAt: "2026-12-20T00:00:00.000Z", url: "u1" }];
    const stored = [
      { videoId: "a", title: "stored", publishedAt: "2026-12-20T00:00:00.000Z", url: "u1" },
      { videoId: "b", title: "whatsapp", publishedAt: "2026-12-21T00:00:00.000Z", url: "u2" },
    ];
    const merged = mergeVideos(live, stored);
    expect(merged.map((video) => video.videoId)).toEqual(["b", "a"]);
    expect(merged.find((video) => video.videoId === "a")?.title).toBe("live");
  });
});
