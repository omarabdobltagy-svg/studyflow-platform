/**
 * Omar's real progress, in one editable place.
 *
 * Every id below is a lesson id from core/catalog.ts, which is now generated
 * from the ministry's own textbooks, so each id names a real lesson on a real
 * page of a real book. Anything not listed here stays at zero on purpose: the
 * app must never invent progress.
 *
 * Source of truth (Omar, 17 Dec 2026):
 *  - برمجتهالك: المحاضرات 1–4 + مراجعة الفصل الأول + امتحان الفصل الأول الشامل مكتملين،
 *    المحاضرة 5 عند 20%، 6–10 لسه.
 *  - عربي: كله مكتمل ما عدا البلاغة — الإيجاز والإطناب.
 *  - إنجليزي: الوحدتان 1 و2 مكتملتان، 3 و4 لسه.
 *  - تاريخ: لسه ما بدأش.
 *
 * Remapped on 17 Dec 2026, when the board moved from the hand-written lesson
 * list to the official books. The old list mixed grammar and rhetoric lessons
 * into the same units as the texts; the official Arabic book is texts only, so
 * "كل العربي ما عدا البلاغة" now means every text lesson, and the rhetoric
 * lesson he excluded does not exist in the book at all.
 *  - عربي: 18 lessons, all covered, because his statement was about the subject.
 *  - إنجليزي: his "units 1 and 2" are the 8 topics of those two units, because
 *    the book numbers topics, not units.
 *  - برمجتهالك: "chapter 1, lectures 1 and 2" is the first two lessons of unit 1.
 *    The platform's lecture numbering does not go further than that without his
 *    confirmation, so the rest of the subject stays at zero.
 */
export const OMAR_COVERED_LESSON_IDS: string[] = [
  // اللغة العربية — كل النصوص (الكتاب الرسمي نصوص بس، مفيش نحو ولا بلاغة)
  "ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3", "ARB_U2_L1",
  "ARB_U2_L2", "ARB_U2_L3", "ARB_U3_L1", "ARB_U3_L2",
  "ARB_U3_L3", "ARB_U4_L1", "ARB_U4_L2", "ARB_U4_L3",
  "ARB_U5_L1", "ARB_U5_L2", "ARB_U5_L3", "ARB_U6_L1",
  "ARB_U6_L2", "ARB_U6_L3",
  // اللغة الإنجليزية — الوحدة الأولى والتانية (8 موضوعات)
  "ENG_U1_SA_T1", "ENG_U1_SA_T2", "ENG_U1_SB_T1", "ENG_U1_SB_T2",
  "ENG_U2_SA_T1", "ENG_U2_SA_T2", "ENG_U2_SB_T1", "ENG_U2_SB_T2",
  // البرمجة والذكاء الاصطناعي — الفصل الأول، محاضرة 1 و2
  "PROG_U1_L1", "PROG_U1_L2",
  // التاريخ — لسه ما بدأش، فمفيش أي id هنا
];

/** Lessons he started but did not finish, with how far he got (0–1). */
export const OMAR_PARTIAL_LESSONS: Record<string, number> = {};

/**
 * What the plan may schedule. Omar's agreed scope (17 Dec 2026):
 *  - عربي: النصوص وروائع الأدب بس — النحو والبلاغة بره الخطة. الكتاب الرسمي
 *    نصوص بس، فمفيش درس محتاج استثناء.
 *  - إنجليزي: موقوف لحد ما مراجعة الوحدة التالتة تنزل.
 * Everything else in the catalog stays counted in coverage; it just never
 * appears as a task.
 */
export const OMAR_PLAN_EXCLUDED_SUBJECT_IDS: string[] = [
  // إنجليزي — موقوف بالكامل
  "ENG1_G2_BAC",
];

export const OMAR_PLAN_EXCLUDED_LESSON_IDS: string[] = [
  // مفيش درس واحد مستثنى: العربي كله نصوص في الكتاب الرسمي.
];
