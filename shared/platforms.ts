/**
 * The platforms a second-year Baccalaureate student actually studies on.
 *
 * One entry per teacher platform the app already knows about through its own
 * catalog (shared/sie-catalog.ts): the English platform, the Arabic platform,
 * the history platform and the programming platform. The app asks the student
 * to connect these, so the list is data here and not copy inside a screen.
 */

export type PlatformKey = "englishawy" | "bassthalk" | "qaisar" | "barmagthalk";

export interface StudyPlatform {
  key: PlatformKey;
  /** What the student calls it. */
  nameAr: string;
  /** The teacher behind it, so two platforms never look alike. */
  teacherAr: string;
  subjectAr: string;
  subjectId: string;
  /** The site the credential belongs to. */
  siteUrl: string;
  /**
   * Whether the app may read this platform on the student's device without
   * being asked. A platform whose account needs a code on every sign-in stays
   * in the list and keeps its own open-on-device link; it just does not get
   * read automatically. Absent means yes.
   */
  autoRead?: boolean;
}

export const STUDY_PLATFORMS: StudyPlatform[] = [
  {
    key: "englishawy",
    nameAr: "انجلشاوي",
    teacherAr: "محمود رضوان",
    subjectAr: "إنجليزي",
    subjectId: "ENG1_G2_BAC",
    siteUrl: "https://mrenglishawy.com",
  },
  {
    key: "bassthalk",
    nameAr: "بسطتهالك",
    teacherAr: "محمد صلاح",
    subjectAr: "عربي",
    subjectId: "ARB_G2_BAC",
    siteUrl: "https://bassthalk.com",
    // His bassthalk account was flagged and asks for an SMS code on every
    // sign-in, so nothing reads it on its own for now. He opens it himself.
    autoRead: false,
  },
  {
    key: "qaisar",
    nameAr: "منصة القيصر",
    teacherAr: "جمعة السيد",
    subjectAr: "تاريخ",
    subjectId: "HIS_G2_BAC",
    siteUrl: "https://gomaa-elsayed.com",
  },
  {
    key: "barmagthalk",
    nameAr: "برمجتهالك",
    teacherAr: "م. مازن علي",
    subjectAr: "برمجة وذكاء اصطناعي",
    subjectId: "PROG_AI_G2_BAC",
    siteUrl: "https://barmagthalk.pyramitech.com",
  },
];

const BY_KEY = new Map<string, StudyPlatform>(STUDY_PLATFORMS.map((platform) => [platform.key, platform]));

export function isPlatformKey(value: unknown): value is PlatformKey {
  return typeof value === "string" && BY_KEY.has(value);
}

export function getStudyPlatform(value: unknown): StudyPlatform | null {
  return typeof value === "string" ? BY_KEY.get(value) ?? null : null;
}

/** Only the keys the app knows, in catalog order, without duplicates. */
export function normalizePlatformKeys(values: unknown): PlatformKey[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<PlatformKey>();
  const out: PlatformKey[] = [];
  for (const platform of STUDY_PLATFORMS) {
    if (values.includes(platform.key) && !seen.has(platform.key)) {
      seen.add(platform.key);
      out.push(platform.key);
    }
  }
  return out;
}
