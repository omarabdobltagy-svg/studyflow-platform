/**
 * Omar's real progress, in one editable place.
 *
 * Every id below is a lesson id from core/catalog.ts. Anything not listed here
 * stays at zero on purpose — the app must never invent progress.
 *
 * Source of truth (Omar, 17 Dec 2026):
 *  • برمجتهالك: المحاضرات 1–4 + مراجعة الفصل الأول + امتحان الفصل الأول الشامل مكتملين،
 *    المحاضرة 5 عند 20%، 6–10 لسه.
 *  • عربي: كله مكتمل ما عدا البلاغة — الإيجاز والإطناب.
 *  • إنجليزي: الوحدتان 1 و2 مكتملتان، 3 و4 لسه.
 *  • تاريخ: لسه ما بدأش.
 *
 * Mapping note: the catalog index is coarser than Omar's platform. برمجتهالك
 * has lectures 1–10 while the catalog has one lesson per chapter, so only
 * chapter 1 (which he confirmed complete with its review and exam) is mapped
 * here. The rest of برمجتهالك stays at zero until the lecture→chapter mapping
 * is confirmed.
 */
export const OMAR_COVERED_LESSON_IDS: string[] = [
  // اللغة العربية — كل الفهرس ما عدا ARB_U2_L2 (الإيجاز والإطناب في البلاغة)
  "ARB_U1_L1",
  "ARB_U1_L2",
  "ARB_U1_L3",
  "ARB_U2_L1",
  "ARB_U2_L3",
  "ARB_U3_L1",
  "ARB_U3_L2",
  "ARB_U3_L3",
  // اللغة الإنجليزية — الوحدة الأولى والثانية
  "ENG_U1_L1",
  "ENG_U2_L1",
  // البرمجة والذكاء الاصطناعي — الفصل الأول كامل (محاضرة 1، 2 + مراجعة + امتحان)
  "PROG_1_1",
  "PROG_1_2",
  // التاريخ — لسه ما بدأش، فمفيش أي id هنا
];

/** Lessons he started but did not finish, with how far he got (0–1). */
export const OMAR_PARTIAL_LESSONS: Record<string, number> = {};

/**
 * What the plan may schedule. Omar's agreed scope (17 Dec 2026):
 *  • عربي: النصوص وروائع الأدب بس — النحو والبلاغة بره الخطة.
 *  • إنجليزي: موقوف لحد ما مراجعة الوحدة التالتة تنزل.
 * Everything else in the catalog stays counted in coverage; it just never
 * appears as a task.
 */
export const OMAR_PLAN_EXCLUDED_LESSON_IDS: string[] = [
  // عربي — نحو وبلاغة
  "ARB_U2_L1",
  "ARB_U2_L2",
  "ARB_U3_L2",
  "ARB_U3_L3",
  // إنجليزي — موقوف
  "ENG_U1_L1",
  "ENG_U2_L1",
  "ENG_U3_L1",
  "ENG_U4_L1",
  "ENG_STORY_1",
];
