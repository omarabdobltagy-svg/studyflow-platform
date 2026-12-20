import { describe, expect, it } from "vitest";
import {
  TEACHER_WATCH_SOURCES,
  buildTeacherWatchCards,
  cleanVideoTitle,
  classifyTeacherWatchEvent,
  getTeacherWatchSource,
  rankTeacherWatchEvents,
  resolveTeacherWatchSource,
  teacherWatchEventsForTeacher,
  type TeacherWatchEvent,
} from "./teacher-watch";

const NOW = "2026-12-17T08:00:00.000Z";

function event(overrides: Partial<TeacherWatchEvent>): TeacherWatchEvent {
  return {
    id: "e1",
    teacherId: "T_EN_MAHMOUD_RADWAN",
    kind: "review_published",
    title: "مراجعة",
    url: "https://youtube.com/watch?v=x",
    publishedAt: "2026-12-15T00:00:00.000Z",
    secondTerm: false,
    signals: [],
    ...overrides,
  };
}

describe("teacher watch registry", () => {
  it("keeps the history teacher and the extra source apart", () => {
    const historyTeachers = TEACHER_WATCH_SOURCES.filter(
      (source) => source.subjectId === "HIS_G2_BAC" && source.role === "teacher",
    );
    /* Gomaa El Sayed is the teacher Omar actually studies history with — his
       own words: «تاريخ أنا باخد مع جمعة السيد». Ahmed Adel is a second channel
       he can follow, never the card that stands for the subject. The registry
       says so; an older test had the two the other way round. */
    expect(historyTeachers.map((source) => source.teacherId)).toEqual(["T_HIS_GOMAA_EL_SAYED"]);
    expect(getTeacherWatchSource("T_HIS_AHMED_ADEL")?.role).toBe("additional_source");
  });

  it("cleans a YouTube title for display without touching the link", () => {
    expect(cleanVideoTitle("Tic Tac 🚨 #من_اول_السطر #تالتة_ثانوي #انجلشاوي")).toBe("Tic Tac");
    expect(cleanVideoTitle("واخيرا تفاصيل باكيدج كتب الترم التاني 🔥 | تانية بكالوريا 2027")).toBe(
      "واخيرا تفاصيل باكيدج كتب الترم التاني | تانية بكالوريا 2027",
    );
  });

  it("covers the four teachers the settings list", () => {
    const ids = TEACHER_WATCH_SOURCES.map((source) => source.teacherId);
    expect(ids).toContain("T_AR_MOHAMED_SALAH");
    expect(ids).toContain("T_EN_MAHMOUD_RADWAN");
    expect(ids).toContain("T_HIS_AHMED_ADEL");
    expect(ids).toContain("T_PROG_MAZEN_ALI_BARMAGTHALK");
  });

  it("only ships channel ids and join links that look real", () => {
    for (const source of TEACHER_WATCH_SOURCES) {
      expect(source.youtube.channelId).toMatch(/^UC[\w-]{22}$/);
      expect(source.youtube.channelUrl.startsWith("https://")).toBe(true);
      if (source.whatsappChannel) {
        expect(source.whatsappChannel.joinUrl).toMatch(/^https:\/\/whatsapp\.com\/channel\/[0-9A-Za-z]+$/);
        expect(source.whatsappChannel.verifiedAt).toBeTruthy();
      }
      // A schedule is either verified slots or an explicit "not available from
      // the source" — never a hand-typed table.
      if (source.platform.scheduleStatus === "not_available") expect(source.platform.slots).toHaveLength(0);
      for (const slot of source.platform.slots) expect(slot.sourceUrl.startsWith("https://")).toBe(true);
    }
  });

  it("resolves a teacher picked in settings by name or id", () => {
    expect(resolveTeacherWatchSource("أ. محمود رضوان")?.teacherId).toBe("T_EN_MAHMOUD_RADWAN");
    expect(resolveTeacherWatchSource("محمود رضوان")?.teacherId).toBe("T_EN_MAHMOUD_RADWAN");
    expect(resolveTeacherWatchSource("T_HIS_AHMED_ADEL")?.teacherId).toBe("T_HIS_AHMED_ADEL");
    expect(resolveTeacherWatchSource("مدرس مش موجود")).toBeNull();
    expect(getTeacherWatchSource("T_PROG_MAZEN_ALI_BARMAGTHALK")?.nameAr).toContain("مازن");
  });
});

describe("event classification", () => {
  it("reads a review as a review", () => {
    expect(classifyTeacherWatchEvent("مراجعة شهر نوفمبر تاريخ تانية بكالوريا 2027 | الوحدة التانية كاملة").kind).toBe(
      "review_published",
    );
  });

  it("separates a new course/unit from a review", () => {
    expect(classifyTeacherWatchEvent("واخيرا تفاصيل باكيدج كتب الترم التاني 🔥 | تانية بكالوريا 2027").kind).toBe(
      "course_published",
    );
    expect(classifyTeacherWatchEvent("كورس الشهر الثالث للصف الثاني بكالوريا").kind).toBe("course_published");
    expect(classifyTeacherWatchEvent("باقة المنهج كاملًا — التاريخ الوطني").kind).toBe("course_published");
  });

  it("marks the second term when the teacher says so", () => {
    const classified = classifyTeacherWatchEvent("تفاصيل باكيدج كتب الترم التاني");
    expect(classified.secondTerm).toBe(true);
    expect(classifyTeacherWatchEvent("شرح الدرس الأول").secondTerm).toBe(false);
  });

  it("falls back to lesson, then announcement", () => {
    expect(classifyTeacherWatchEvent("شرح درس الحياة الثقافية | تاريخ أولى ثانوي").kind).toBe("lesson_published");
    expect(classifyTeacherWatchEvent("شاهد عيان من مذبحة القلعة | Ep1").kind).toBe("announcement");
  });
});

describe("event priority", () => {
  it("puts a new course above a review when the student is still inside term one", () => {
    const ranked = rankTeacherWatchEvents(
      [
        event({ id: "review", kind: "review_published", publishedAt: "2026-12-16T00:00:00.000Z" }),
        event({ id: "course", kind: "course_published", publishedAt: "2026-12-10T00:00:00.000Z", secondTerm: true }),
      ],
      { termOneProgress: 0.4, schoolTerm: 1 },
      NOW,
    );
    expect(ranked[0].id).toBe("course");
    expect(ranked[0].priority).toBe("urgent");
    expect(ranked[0].reasonAr).toContain("الترم التاني");
  });

  it("keeps a new course high but not urgent once term one is nearly done", () => {
    const ranked = rankTeacherWatchEvents(
      [event({ id: "course", kind: "course_published", secondTerm: false })],
      { termOneProgress: 0.95, schoolTerm: 1 },
      NOW,
    );
    expect(ranked[0].priority).toBe("high");
  });

  it("treats a second-term course as urgent when the calendar is in term two", () => {
    const ranked = rankTeacherWatchEvents(
      [event({ id: "course", kind: "course_published", secondTerm: true })],
      { termOneProgress: 0.95, schoolTerm: 2 },
      NOW,
    );
    expect(ranked[0].priority).toBe("urgent");
  });

  it("ages a review down to normal", () => {
    const ranked = rankTeacherWatchEvents(
      [event({ kind: "review_published", publishedAt: "2026-10-01T00:00:00.000Z" })],
      { termOneProgress: 0.5, schoolTerm: 1 },
      NOW,
    );
    expect(ranked[0].priority).toBe("normal");
  });
});

describe("cards", () => {
  it("keeps an unreadable feed unreadable instead of inventing a video", () => {
    const cards = buildTeacherWatchCards({
      teacherIds: ["T_EN_MAHMOUD_RADWAN"],
      feeds: {
        T_EN_MAHMOUD_RADWAN: {
          status: "unavailable",
          fetchedAt: NOW,
          error: "القناة رجّعت خطأ 503",
          latest: null,
          recent: [],
        },
      },
      subjectNames: { ENG1_G2_BAC: "اللغة الإنجليزية" },
      progress: { termOneProgress: 0.5, schoolTerm: 1 },
      nowIso: NOW,
    });
    expect(cards).toHaveLength(1);
    expect(cards[0].feed.status).toBe("unavailable");
    expect(cards[0].feed.latest).toBeNull();
    expect(cards[0].events).toHaveLength(0);
    expect(cards[0].subjectName).toBe("اللغة الإنجليزية");
  });

  it("carries the latest video and its event onto the card", () => {
    const cards = buildTeacherWatchCards({
      teacherIds: ["T_EN_MAHMOUD_RADWAN"],
      feeds: {
        T_EN_MAHMOUD_RADWAN: {
          status: "ok",
          fetchedAt: NOW,
          latest: {
            videoId: "abc123",
            title: "مراجعة Unit 2 كاملة",
            publishedAt: "2026-12-12T18:00:00.000Z",
            url: "https://www.youtube.com/watch?v=abc123",
          },
          recent: [
            {
              videoId: "abc123",
              title: "مراجعة Unit 2 كاملة",
              publishedAt: "2026-12-12T18:00:00.000Z",
              url: "https://www.youtube.com/watch?v=abc123",
            },
          ],
        },
      },
      subjectNames: { ENG1_G2_BAC: "اللغة الإنجليزية" },
      progress: { termOneProgress: 0.5, schoolTerm: 1 },
      nowIso: NOW,
    });
    expect(cards[0].feed.latest?.videoId).toBe("abc123");
    expect(cards[0].events[0].kind).toBe("review_published");
  });

  it("builds events for every recent upload", () => {
    const events = teacherWatchEventsForTeacher(
      "T_HIS_AHMED_ADEL",
      [
        { videoId: "v1", title: "شاهد عيان | Ep1", publishedAt: "2026-12-10T18:30:00.000Z", url: "https://youtu.be/v1" },
        { videoId: "v2", title: "مراجعة شهر نوفمبر", publishedAt: "2026-11-26T00:00:00.000Z", url: "https://youtu.be/v2" },
      ],
    );
    expect(events.map((item) => item.kind)).toEqual(["announcement", "review_published"]);
  });
});
