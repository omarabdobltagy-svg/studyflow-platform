import { describe, expect, it, vi } from "vitest";
import { buildTeacherWatchPayload, readTeacherFeed, videosFromAtomFeed } from "./teacher-watch";

const CHANNEL_ID = "UCndPJfSCMRiJTI2QuCqjn_Q";

function atom(entries: Array<{ id: string; title: string; published: string; description?: string }>): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <title>Mahmoud Radwan - إنجلشاوي</title>
${entries
  .map(
    (entry) => `  <entry>
    <id>yt:video:${entry.id}</id>
    <yt:videoId>${entry.id}</yt:videoId>
    <title>${entry.title}</title>
    <published>${entry.published}</published>
    <media:group><media:description>${entry.description ?? ""}</media:description></media:group>
  </entry>`,
  )
  .join("\n")}
</feed>`;
}

describe("teacher feed", () => {
  it("returns the newest upload first, whatever order the feed uses", () => {
    const { videos } = videosFromAtomFeed(
      atom([
        { id: "old111", title: "مراجعة Unit 2", published: "2026-11-26T00:00:00.000Z" },
        { id: "new222", title: "Tic Tac", published: "2026-12-12T18:09:13.000Z" },
      ]),
      { teacherId: "T_EN_MAHMOUD_RADWAN", teacherName: "محمود رضوان" },
    );
    expect(videos[0].videoId).toBe("new222");
    expect(videos[0].url).toBe("https://www.youtube.com/watch?v=new222");
    expect(videos).toHaveLength(2);
  });

  it("reports a channel it cannot read instead of falling back to an old video", async () => {
    const state = await readTeacherFeed("T_EN_MAHMOUD_RADWAN", {
      fetcher: async () => {
        throw new Error("القناة رجّعت خطأ 503");
      },
      cache: new Map(),
      now: Date.parse("2026-12-17T08:00:00.000Z"),
    });
    expect(state.status).toBe("unavailable");
    expect(state.latest).toBeNull();
    expect(state.recent).toEqual([]);
    expect(state.error).toContain("503");
  });

  it("treats an empty feed as unavailable, not as a channel with no news", async () => {
    const state = await readTeacherFeed("T_EN_MAHMOUD_RADWAN", {
      fetcher: async () => atom([]),
      cache: new Map(),
      now: Date.parse("2026-12-17T08:00:00.000Z"),
    });
    expect(state.status).toBe("unavailable");
    expect(state.error).toContain("مفيش فيديوهات");
  });

  it("reads the channel once and serves the cache inside the window", async () => {
    const fetcher = vi.fn(async () => atom([{ id: "abc123", title: "مراجعة", published: "2026-12-12T00:00:00.000Z" }]));
    const cache = new Map();
    const now = Date.parse("2026-12-17T08:00:00.000Z");
    await readTeacherFeed("T_EN_MAHMOUD_RADWAN", { fetcher, cache, now });
    await readTeacherFeed("T_EN_MAHMOUD_RADWAN", { fetcher, cache, now: now + 60_000 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toContain(CHANNEL_ID);
  });

  it("re-reads after the cache window and on force", async () => {
    const fetcher = vi.fn(async () => atom([{ id: "abc123", title: "مراجعة", published: "2026-12-12T00:00:00.000Z" }]));
    const cache = new Map();
    const now = Date.parse("2026-12-17T08:00:00.000Z");
    await readTeacherFeed("T_EN_MAHMOUD_RADWAN", { fetcher, cache, now });
    await readTeacherFeed("T_EN_MAHMOUD_RADWAN", { fetcher, cache, now: now + 11 * 60_000 });
    await readTeacherFeed("T_EN_MAHMOUD_RADWAN", { fetcher, cache, now: now + 11 * 60_000, force: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("builds one payload with cards and ranked alerts", async () => {
    const payload = await buildTeacherWatchPayload({
      teacherIds: ["T_EN_MAHMOUD_RADWAN", "T_HIS_AHMED_ADEL"],
      subjectNames: { ENG1_G2_BAC: "اللغة الإنجليزية", HIS_G2_BAC: "التاريخ" },
      progress: { termOneProgress: 0.4, schoolTerm: 1 },
      now: Date.parse("2026-12-17T08:00:00.000Z"),
      fetcher: async (url) =>
        url.includes("UCndPJfSCMRiJTI2QuCqjn_Q")
          ? atom([{ id: "eng123", title: "مراجعة Unit 2 كاملة", published: "2026-12-12T00:00:00.000Z" }])
          : atom([
              {
                id: "his123",
                title: "واخيرا تفاصيل باكيدج كتب الترم التاني | تانية بكالوريا 2027",
                published: "2026-12-04T00:00:00.000Z",
                description: "باكيدج كتب الترم التاني",
              },
            ]),
    });
    expect(payload.cards).toHaveLength(2);
    expect(payload.alerts.length).toBeGreaterThanOrEqual(2);
    expect(payload.alerts[0].priority).toBe("urgent");
    expect(payload.alerts[0].reasonAr).toContain("الترم التاني");
  });
});
