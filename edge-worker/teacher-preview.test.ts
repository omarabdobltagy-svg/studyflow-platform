import { describe, expect, it } from "vitest";
import { feedsFromRows, mergeVideos } from "./teacher-watch-api";
import { clipPreview, whatsappChannelIdFor, PREVIEW_TEXT_LIMIT } from "../shared/teacher-watch";

const TEACHER = "T_HIS_AHMED_ADEL";

describe("channel-list previews", () => {
  it("marks a preview row as cut, and carries the unread count", () => {
    const feeds = feedsFromRows([
      {
        teacher_id: TEACHER,
        kind: "announcement",
        title: "https://www.facebook.com/share/p/1CxDqEyDEM/ مسدج النهاردة هتلاقيها في البوست دا",
        body: null,
        url: null,
        published_at: "2026-12-21T10:19:00.000Z",
        source: "whatsapp_channel",
        preview_only: 1,
        unread_count: 27,
      },
    ]);
    const feed = feeds[TEACHER];
    expect(feed.previewOnly).toBe(true);
    expect(feed.recent[0].truncated).toBe(true);
    expect(feed.recent[0].unreadCount).toBe(27);
  });

  it("does not call a full post a preview", () => {
    const feeds = feedsFromRows([
      {
        teacher_id: TEACHER,
        kind: "review_published",
        title: "مراجعة شهر نوفمبر",
        body: "نص كامل",
        url: "https://youtu.be/x",
        published_at: "2026-12-20T10:00:00.000Z",
        source: "youtube_rss",
        preview_only: 0,
        unread_count: null,
      },
    ]);
    expect(feeds[TEACHER].previewOnly).toBe(false);
    expect(feeds[TEACHER].recent[0].truncated).toBeUndefined();
  });

  it("clips to the limit and says it clipped", () => {
    const long = "ا".repeat(PREVIEW_TEXT_LIMIT + 40);
    expect(clipPreview(long)).toEqual({ text: "ا".repeat(PREVIEW_TEXT_LIMIT), truncated: true });
    expect(clipPreview("قصير")).toEqual({ text: "قصير", truncated: false });
  });

  it("knows each teacher's channel id from the public join link", () => {
    expect(whatsappChannelIdFor("T_HIS_AHMED_ADEL")).toBe("0029Vb6P2Lu8PgsIhq3hL43J");
    expect(whatsappChannelIdFor("T_EN_MAHMOUD_RADWAN")).toBe("0029VaDnZEvJ93wZwuuG6i2T");
    expect(whatsappChannelIdFor("T_PROG_MAZEN_ALI_BARMAGTHALK")).toBeNull();
  });

  it("keeps the live video above a stored preview of the same item", () => {
    const merged = mergeVideos(
      [{ videoId: "a", title: "live", publishedAt: "2026-12-20T00:00:00.000Z", url: "u1" }],
      [{ videoId: "a", title: "preview", publishedAt: "2026-12-20T00:00:00.000Z", url: "u1", truncated: true }],
    );
    expect(merged[0].title).toBe("live");
  });
});
