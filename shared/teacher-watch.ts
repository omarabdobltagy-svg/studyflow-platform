/**
 * Teacher watch: one registry of the teachers the student follows, the public
 * channels each one actually publishes on, and the rules that turn a public
 * upload into an event the planner cares about.
 *
 * Every link in this file was read from the teacher's own channel or platform
 * page and checked on the date in `verifiedAt`. Nothing here is guessed: a
 * teacher with no verified channel gets `null`, and the screen says the source
 * does not provide it instead of showing an invented address.
 */

export type TeacherSubjectId = "ARB_G2_BAC" | "ENG1_G2_BAC" | "HIS_G2_BAC" | "PROG_AI_G2_BAC";

export type TeacherLecturePlace = "online" | "center" | "unknown";

export type TeacherLectureSlot = {
  id: string;
  subjectId: string;
  teacherId: string;
  lectureLabel: string;
  /** 0 = Sunday … 6 = Saturday, Cairo week. */
  dayOfWeek: number;
  /** 24-hour Cairo wall clock, «19:30». */
  startTime: string;
  endTime?: string;
  place: TeacherLecturePlace;
  placeLabel?: string;
  sourceUrl: string;
  verifiedAt: string;
};

export type TeacherPlatformSource = {
  name: string;
  url: string;
  /** Where the schedule and new courses are read from. Empty means not published there yet. */
  scheduleStatus: "not_available" | "available";
  scheduleCheckedAt: string;
  scheduleNote: string;
  slots: TeacherLectureSlot[];
};

export type TeacherWhatsAppChannel = {
  joinUrl: string;
  title: string;
  verifiedAt: string;
  /** The page the join link was read from, so the claim can be re-checked. */
  sourceNote: string;
};

export type TeacherSocialLink = {
  platform: "facebook" | "instagram" | "tiktok" | "telegram" | "website";
  label: string;
  url: string;
  verifiedAt: string;
};

export type TeacherWatchRole = "teacher" | "additional_source";

export type TeacherWatchSource = {
  teacherId: string;
  /** «teacher» is the subject's own teacher — the card that represents the
   *  subject. «additional_source» is a second channel the student watches
   *  (a reviewer, an explainer), never the card that stands for the subject. */
  role: TeacherWatchRole;
  nameAr: string;
  brandName: string;
  subjectId: TeacherSubjectId;
  /** Channel avatar, used only when the channel publishes one. */
  photoUrl: string | null;
  youtube: {
    channelId: string;
    channelUrl: string;
    handle: string | null;
    title: string;
    verifiedAt: string;
  };
  /** The channel's public join link only. The platform never reads its content. */
  whatsappChannel: TeacherWhatsAppChannel | null;
  socials: TeacherSocialLink[];
  platform: TeacherPlatformSource;
};

const VERIFIED_2026_12_17 = "2026-12-17";

export const TEACHER_WATCH_SOURCES: TeacherWatchSource[] = [
  {
    teacherId: "T_AR_MOHAMED_SALAH",
    role: "teacher",
    nameAr: "أ. محمد صلاح",
    brandName: "بسطتهالك",
    subjectId: "ARB_G2_BAC",
    photoUrl:
      "https://yt3.googleusercontent.com/VwiiU3UV7L-bGy-XmUeR8kXUleLhosdN_intRpn-qYWd9ptxLlONabZx_6bhvZgDhDzXBbQEzA=s240-c-k-c0x00ffffff-no-rj",
    youtube: {
      channelId: "UCdur25RCItdfoXA89ORWSkw",
      channelUrl: "https://www.youtube.com/channel/UCdur25RCItdfoXA89ORWSkw",
      handle: null,
      title: "بسطتهالك",
      verifiedAt: VERIFIED_2026_12_17,
    },
    whatsappChannel: {
      joinUrl: "https://whatsapp.com/channel/0029Va5f1eFBA1f1239fmT3r",
      title: "أ. محمد صلاح - Mr. Mohamed Salah",
      verifiedAt: VERIFIED_2026_12_17,
      sourceNote: "اللينك مقروء من وصف الفيديوهات الرسمية على قناة بسطتهالك (bit.ly/mosalah_WAchannel).",
    },
    socials: [
      {
        platform: "facebook",
        label: "صفحة بسطتهالك",
        url: "https://www.facebook.com/salah.bassthalk",
        verifiedAt: VERIFIED_2026_12_17,
      },
      {
        platform: "website",
        label: "منصة بسطتهالك",
        url: "https://bassthalk.com",
        verifiedAt: VERIFIED_2026_12_17,
      },
    ],
    platform: {
      name: "بسطتهالك",
      url: "https://bassthalk.com",
      scheduleStatus: "not_available",
      scheduleCheckedAt: VERIFIED_2026_12_17,
      scheduleNote: "المواعيد مش متاحة من المصدر: صفحة المنصة العامة ما بتنشرش جدول محاضرات.",
      slots: [],
    },
  },
  {
    teacherId: "T_EN_MAHMOUD_RADWAN",
    role: "teacher",
    nameAr: "أ. محمود رضوان",
    brandName: "إنجلشاوي",
    subjectId: "ENG1_G2_BAC",
    photoUrl:
      "https://yt3.googleusercontent.com/Sz-2VfzbmCGRDtAFDqf3Cnqh_CFR2DkTTYuDREa3iPrn9ZDFESCxbBIVeYWQmIKC_Ea9j-7vCA=s240-c-k-c0x00ffffff-no-rj",
    youtube: {
      channelId: "UCndPJfSCMRiJTI2QuCqjn_Q",
      channelUrl: "https://www.youtube.com/@MahmoudRadwan.Englishawy",
      handle: "@MahmoudRadwan.Englishawy",
      title: "Mahmoud Radwan - إنجلشاوي",
      verifiedAt: VERIFIED_2026_12_17,
    },
    whatsappChannel: {
      joinUrl: "https://whatsapp.com/channel/0029VaDnZEvJ93wZwuuG6i2T",
      title: "Englishawy - محمود رضوان",
      verifiedAt: VERIFIED_2026_12_17,
      sourceNote: "اللينك مكتوب في وصف فيديوهات القناة الرسمية نفسها.",
    },
    socials: [
      {
        platform: "facebook",
        label: "صفحة إنجلشاوي",
        url: "https://www.facebook.com/MahmoudRadwan.Englishawy",
        verifiedAt: VERIFIED_2026_12_17,
      },
      {
        platform: "website",
        label: "منصة إنجلشاوي",
        url: "https://mrenglishawy.com",
        verifiedAt: VERIFIED_2026_12_17,
      },
    ],
    platform: {
      name: "إنجلشاوي",
      url: "https://mrenglishawy.com",
      scheduleStatus: "not_available",
      scheduleCheckedAt: VERIFIED_2026_12_17,
      scheduleNote: "المواعيد مش متاحة من المصدر: جدول المحاضرات جوه حساب الطالب على المنصة.",
      slots: [],
    },
  },
  {
    teacherId: "T_HIS_GOMAA_EL_SAYED",
    role: "teacher",
    nameAr: "أ. جمعة السيد",
    brandName: "منصة القيصر",
    subjectId: "HIS_G2_BAC",
    photoUrl:
      "https://yt3.googleusercontent.com/zItUR24SwmnSAT0pi830jbnVQK6xbjjUXYQE4WNBTyXhf1lZPFXMayHp0tgavRjXQ7UZLZpmo_c=s240-c-k-c0x00ffffff-no-rj",
    youtube: {
      channelId: "UCjViyKSzgSyETEOCbYaW0Dg",
      channelUrl: "https://www.youtube.com/channel/UCjViyKSzgSyETEOCbYaW0Dg",
      handle: null,
      title: "القيصر -Gomaa El Sayed",
      verifiedAt: VERIFIED_2026_12_17,
    },
    whatsappChannel: {
      joinUrl: "https://whatsapp.com/channel/0029VbAkpfm5q08kRqUnaz0o",
      title: "قناة القيصر — جمعة السيد",
      verifiedAt: VERIFIED_2026_12_17,
      sourceNote: "اللينك مكتوب في وصف فيديوهات القناة الرسمية نفسها.",
    },
    socials: [
      {
        platform: "website",
        label: "منصة القيصر",
        url: "https://gomaa-elsayed.com/years/2",
        verifiedAt: VERIFIED_2026_12_17,
      },
    ],
    platform: {
      name: "القيصر",
      url: "https://gomaa-elsayed.com/years/2",
      scheduleStatus: "not_available",
      scheduleCheckedAt: VERIFIED_2026_12_17,
      scheduleNote: "المواعيد مش متاحة من المصدر: صفحة المنصة ما بتنشرش جدول محاضرات.",
      slots: [],
    },
  },
  {
    teacherId: "T_HIS_AHMED_ADEL",
    role: "additional_source",
    nameAr: "أ. أحمد عادل",
    brandName: "كلام مؤرخين",
    subjectId: "HIS_G2_BAC",
    photoUrl:
      "https://yt3.googleusercontent.com/wOiE8YbSkCc7gsYdAgT430XT3MO2T7-Sfuyg4CBc1VkpbAFChRhbkom70-1l0hx0KzbikGTiZA=s240-c-k-c0x00ffffff-no-rj",
    youtube: {
      channelId: "UCFRnk922CMuYcQACFBEomcg",
      channelUrl: "https://www.youtube.com/@mrahmedadel9962",
      handle: "@mrahmedadel9962",
      title: "Mr Ahmed adel كلام مؤرخين",
      verifiedAt: VERIFIED_2026_12_17,
    },
    whatsappChannel: {
      joinUrl: "https://whatsapp.com/channel/0029Vb6P2Lu8PgsIhq3hL43J",
      title: "قناة المؤرخ أحمد عادل",
      verifiedAt: VERIFIED_2026_12_17,
      sourceNote: "اللينك مكتوب في وصف فيديوهات القناة الرسمية نفسها.",
    },
    socials: [
      {
        platform: "website",
        label: "منصة كلام مؤرخين",
        url: "https://www.mr-ahmed-adel.com",
        verifiedAt: VERIFIED_2026_12_17,
      },
    ],
    platform: {
      name: "كلام مؤرخين",
      url: "https://www.mr-ahmed-adel.com/course/90",
      scheduleStatus: "not_available",
      scheduleCheckedAt: VERIFIED_2026_12_17,
      scheduleNote: "المواعيد مش متاحة من المصدر: صفحة الكورس ما بتعرضش جدول المحاضرات.",
      slots: [],
    },
  },
  {
    teacherId: "T_PROG_MAZEN_ALI_BARMAGTHALK",
    role: "teacher",
    nameAr: "م. مازن",
    brandName: "برمجتهالك",
    subjectId: "PROG_AI_G2_BAC",
    /* His channel photo is a dark square that reads as a broken avatar on the
       card. No photo, so the card shows the letters of his name instead. */
    photoUrl: "",
    youtube: {
      channelId: "UCJDddU8iWywpy75lqzA1-7Q",
      channelUrl: "https://www.youtube.com/@barmagthalk",
      handle: "@barmagthalk",
      title: "برمجتهالك",
      verifiedAt: VERIFIED_2026_12_17,
    },
    whatsappChannel: null,
    socials: [
      {
        platform: "website",
        label: "منصة برمجتهالك",
        url: "https://barmagthalk.pyramitech.com/",
        verifiedAt: VERIFIED_2026_12_17,
      },
    ],
    platform: {
      name: "برمجتهالك",
      url: "https://barmagthalk.pyramitech.com/",
      scheduleStatus: "not_available",
      scheduleCheckedAt: VERIFIED_2026_12_17,
      scheduleNote: "المواعيد مش متاحة من المصدر: المنصة ما بتنشرش جدول محاضرات على الصفحة العامة.",
      slots: [],
    },
  },
];

export function getTeacherWatchSource(teacherId: string): TeacherWatchSource | null {
  return TEACHER_WATCH_SOURCES.find((source) => source.teacherId === teacherId) ?? null;
}

export function teacherWatchSourcesForSubject(subjectId: string): TeacherWatchSource[] {
  return TEACHER_WATCH_SOURCES.filter((source) => source.subjectId === subjectId);
}

/** The subject's own teacher(s) — the cards that represent the subject. */
export function teacherWatchTeachersForSubject(subjectId: string): TeacherWatchSource[] {
  return TEACHER_WATCH_SOURCES.filter((source) => source.subjectId === subjectId && source.role === "teacher");
}

/** Resolve the teacher the student picked in settings to a watch source. */
export function resolveTeacherWatchSource(teacherNameOrId: string): TeacherWatchSource | null {
  const value = teacherNameOrId.trim();
  if (!value) return null;
  const byId = getTeacherWatchSource(value);
  if (byId) return byId;
  const normalized = value
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/^(أ|ا|م)\.?\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  return (
    TEACHER_WATCH_SOURCES.find((source) => {
      const name = source.nameAr
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/[ً-ٰٟـ]/g, "")
        .replace(/^(أ|ا|م)\.?\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
      return name === normalized || normalized.includes(name) || name.includes(normalized);
    }) ?? null
  );
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2460}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;

/**
 * A YouTube title as it should read on a card: no emoji (the Arabic face has no
 * emoji glyphs), no hashtag soup, no underscore noise. The original title stays
 * on the link — this is the display string only.
 */
export function cleanVideoTitle(raw: string): string {
  const cleaned = raw
    .replace(EMOJI, " ")
    .replace(/#[^\s#]+/g, " ")
    .replace(/_/g, " ")
    .replace(/\s*[|•]\s*$/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned || raw.trim();
}

export type TeacherWatchVideo = {
  videoId: string;
  title: string;
  publishedAt: string;
  url: string;
  /** The source only publishes a preview, so the text is cut, not whole. */
  truncated?: boolean;
  /** WhatsApp keeps the rest of the channel out of reach; this is how much. */
  unreadCount?: number;
};

export type TeacherFeedState = {
  status: "ok" | "unavailable";
  fetchedAt: string;
  /** True when this is the last good copy: the source did not answer now. */
  stale?: boolean;
  /** True when the only content here is a channel-list preview, never full text. */
  previewOnly?: boolean;
  error?: string;
  latest: TeacherWatchVideo | null;
  recent: TeacherWatchVideo[];
};

export type TeacherWatchEventKind = "course_published" | "review_published" | "lesson_published" | "announcement";

export type TeacherWatchPriority = "urgent" | "high" | "normal";

export type TeacherWatchEvent = {
  id: string;
  teacherId: string;
  kind: TeacherWatchEventKind;
  title: string;
  url: string;
  publishedAt: string;
  /** True when the teacher's own words say this belongs to the second term. */
  secondTerm: boolean;
  signals: string[];
};

const COURSE_SIGNALS: Array<[RegExp, string]> = [
  [/(?:^|\s)(?:باكيدج|باقة|باكدج)(?:\s|$)/, "باكيدج/باقة"],
  [/(?:^|\s)كورس(?:\s|$)/, "كورس"],
  [/(?:^|\s)(?:منهج|المنهج)\s+(?:ال)?(?:جديد|كامل)/, "منهج جديد"],
  [/(?:^|\s)وحدة\s+جديدة/, "وحدة جديدة"],
  [/كورس\s+الشهر/, "كورس الشهر"],
];

const REVIEW_SIGNALS: Array<[RegExp, string]> = [
  [/مراجع(?:ة|ات|ه)/, "مراجعة"],
  [/(?:^|\s)شامل(?:\s|$)/, "شامل"],
  [/ليلة\s+الامتحان/, "ليلة الامتحان"],
];

const LESSON_SIGNALS: Array<[RegExp, string]> = [
  [/(?:^|\s)شرح(?:\s|$)/, "شرح"],
  [/(?:^|\s)(?:درس|الدرس)(?:\s|$)/, "درس"],
  [/(?:^|\s)محاضر(?:ة|ه)(?:\s|$)/, "محاضرة"],
  [/(?:^|\s)ملخص(?:\s|$)/, "ملخص"],
  [/(?:^|\s)حل\s+تقييمات/, "حل تقييمات"],
];

const SECOND_TERM_SIGNALS = [
  /الترم\s+(?:التاني|الثاني)/,
  /(?:^|\s)ترم\s*2(?:\s|$)/,
  /\bterm\s*2\b/i,
];

function normalizeArabic(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * What kind of upload this is, read from the teacher's own title and
 * description. A review is a review even when the title also says «منهج»;
 * a new course/unit is a separate event from a review, because it moves the
 * target the student is chasing.
 */
export function classifyTeacherWatchEvent(
  title: string,
  description = "",
): { kind: TeacherWatchEventKind; secondTerm: boolean; signals: string[] } {
  const text = normalizeArabic(title + " " + description.slice(0, 600));
  const signals: string[] = [];
  const secondTerm = SECOND_TERM_SIGNALS.some((pattern) => pattern.test(text));

  const reviewHits = REVIEW_SIGNALS.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
  const courseHits = COURSE_SIGNALS.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
  const lessonHits = LESSON_SIGNALS.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);

  signals.push(...reviewHits, ...courseHits, ...lessonHits);

  // A course/unit announcement wins over a review only when it is the point of
  // the upload: «كورس الشهر» or a package, not a review that happens to mention
  // the word «منهج».
  const courseIsTheSubject = courseHits.some((label) => label !== "منهج جديد") || (courseHits.length > 0 && reviewHits.length === 0);

  if (courseIsTheSubject) return { kind: "course_published", secondTerm, signals };
  if (reviewHits.length) return { kind: "review_published", secondTerm, signals };
  if (lessonHits.length) return { kind: "lesson_published", secondTerm, signals };
  return { kind: "announcement", secondTerm, signals };
}

export function teacherWatchEventsForTeacher(
  teacherId: string,
  videos: TeacherWatchVideo[],
  descriptions: Record<string, string> = {},
): TeacherWatchEvent[] {
  return videos.map((video) => {
    const classified = classifyTeacherWatchEvent(video.title, descriptions[video.videoId] ?? "");
    return {
      id: `${teacherId}:${video.videoId}`,
      teacherId,
      kind: classified.kind,
      title: video.title,
      url: video.url,
      publishedAt: video.publishedAt,
      secondTerm: classified.secondTerm,
      signals: classified.signals,
    };
  });
}

export type TeacherWatchProgressContext = {
  /** 0..1 of the first term the student has actually finished. */
  termOneProgress: number;
  /** The school phase the calendar says we are in. */
  schoolTerm: 1 | 2 | null;
};

export type RankedTeacherWatchEvent = TeacherWatchEvent & {
  priority: TeacherWatchPriority;
  reasonAr: string;
};

export const TEACHER_WATCH_COPY = {
  courseWhileBehind:
    "المدرس نزّل كورس/وحدة جديدة وإحنا لسه في الترم الأول. لازم نلمّ المتراكم بسرعة قبل ما يسبقنا في الترم التاني وإحنا واقفين مكاننا.",
  courseAhead: "المدرس نزّل كورس/وحدة جديدة. راجع الخطة قبل ما تبدأ فيها.",
  reviewFresh: "نزلت مراجعة جديدة — شوفها قبل ما تكمل.",
  review: "مراجعة نزلت على القناة.",
  lesson: "درس/شرح جديد نزل على القناة.",
  announcement: "فيديو جديد نزل على القناة.",
} as const;

const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Priority is not just «new». A new course while the student is still inside
 * the first term is the case that costs him the term, so it outranks
 * everything else and says so in words.
 */
export function rankTeacherWatchEvents(
  events: TeacherWatchEvent[],
  context: TeacherWatchProgressContext,
  nowIso = new Date().toISOString(),
): RankedTeacherWatchEvent[] {
  const now = Date.parse(nowIso);
  const ranked = events.map((event) => {
    const ageDays = Number.isFinite(now) ? Math.max(0, (now - Date.parse(event.publishedAt)) / DAY_MS) : 0;
    if (event.kind === "course_published") {
      const behind = context.termOneProgress < 0.85;
      const termTwoRunning = context.schoolTerm === 2 || event.secondTerm;
      if (behind || termTwoRunning) {
        return { ...event, priority: "urgent" as const, reasonAr: TEACHER_WATCH_COPY.courseWhileBehind };
      }
      return { ...event, priority: "high" as const, reasonAr: TEACHER_WATCH_COPY.courseAhead };
    }
    if (event.kind === "review_published") {
      return {
        ...event,
        priority: ageDays <= 10 ? ("high" as const) : ("normal" as const),
        reasonAr: ageDays <= 10 ? TEACHER_WATCH_COPY.reviewFresh : TEACHER_WATCH_COPY.review,
      };
    }
    if (event.kind === "lesson_published") {
      return { ...event, priority: ageDays <= 5 ? ("high" as const) : ("normal" as const), reasonAr: TEACHER_WATCH_COPY.lesson };
    }
    return { ...event, priority: "normal" as const, reasonAr: TEACHER_WATCH_COPY.announcement };
  });

  const weight: Record<TeacherWatchPriority, number> = { urgent: 0, high: 1, normal: 2 };
  return ranked.sort(
    (left, right) =>
      weight[left.priority] - weight[right.priority] || Date.parse(right.publishedAt) - Date.parse(left.publishedAt),
  );
}

export type TeacherWatchCard = {
  teacherId: string;
  role: TeacherWatchRole;
  nameAr: string;
  brandName: string;
  subjectId: string;
  subjectName: string;
  photoUrl: string | null;
  youtube: TeacherWatchSource["youtube"];
  whatsappChannel: TeacherWhatsAppChannel | null;
  socials: TeacherSocialLink[];
  platform: TeacherPlatformSource;
  feed: TeacherFeedState;
  events: RankedTeacherWatchEvent[];
};

export function buildTeacherWatchCards(input: {
  teacherIds: string[];
  feeds: Record<string, TeacherFeedState>;
  subjectNames: Record<string, string>;
  progress: TeacherWatchProgressContext;
  nowIso?: string;
}): TeacherWatchCard[] {
  const cards: TeacherWatchCard[] = [];
  for (const teacherId of input.teacherIds) {
    const source = getTeacherWatchSource(teacherId);
    if (!source) continue;
    const feed: TeacherFeedState =
      input.feeds[teacherId] ?? { status: "unavailable", fetchedAt: input.nowIso ?? new Date().toISOString(), error: "لم يتم قراءة القناة", latest: null, recent: [] };
    const events = teacherWatchEventsForTeacher(teacherId, feed.recent);
    cards.push({
      teacherId,
      role: source.role,
      nameAr: source.nameAr,
      brandName: source.brandName,
      subjectId: source.subjectId,
      subjectName: input.subjectNames[source.subjectId] ?? source.subjectId,
      photoUrl: source.photoUrl,
      youtube: source.youtube,
      whatsappChannel: source.whatsappChannel,
      socials: source.socials,
      platform: source.platform,
      feed,
      events: rankTeacherWatchEvents(events, input.progress, input.nowIso),
    });
  }
  return cards;
}

/** A channel-list preview is cut by WhatsApp, not by us: say how much we keep. */
export const PREVIEW_TEXT_LIMIT = 150;

export function clipPreview(text: string, limit = PREVIEW_TEXT_LIMIT): { text: string; truncated: boolean } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return { text: clean, truncated: false };
  return { text: clean.slice(0, limit).trimEnd(), truncated: true };
}

/** The channel id inside a public join link, or null when there is none. */
export function whatsappChannelIdFor(teacherId: string): string | null {
  const joinUrl = getTeacherWatchSource(teacherId)?.whatsappChannel?.joinUrl ?? "";
  const match = /whatsapp\.com\/channel\/([0-9A-Za-z]+)/.exec(joinUrl);
  return match ? match[1] : null;
}

export const TEACHER_WATCH_LIMITS = {
  /** Shown on the screen, in the student's own language. */
  whatsappScopeLine: "المنصة بتقرا القنوات اللي تختارها بس. الشاتات الشخصية مش بتتقرأ خالص.",
  whatsappJoinOnlyLine: "لينك انضمام بس — المحتوى مش بيتقرا أوتوماتيك من غير ربط.",
  youtubeNoLinkLine: "يوتيوب شغال من غير أي ربط، من RSS القناة.",
  scheduleMissingLine: "المواعيد مش متاحة من المصدر.",
} as const;
