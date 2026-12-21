/**
 * QA scenario fixtures, not product content.
 *
 * The demo scenarios for source selection ("review_seen", "review_unseen",
 * "not_understood") only mean anything if a lecture and a review exist to
 * choose between, so they live here. The product itself ships no invented
 * lectures any more: these are reachable only through the dev scenario hook,
 * they carry origin "demo", and the board they appear on is marked as demo.
 */
import type { StudySource } from "../types";
import { CURRICULUM_VERSION } from "../catalog";

const FIXTURE_CREATED = "2026-12-10T10:00:00.000Z";
const ARABIC_UNIT_ONE = ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"];

export const QA_LECTURE_SOURCES: StudySource[] = [
  {
    id: "SRC_ARB_U1_LEC60",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "محاضرة الوحدة الأولى كاملة — أ. محمد صلاح",
    lessonIds: [...ARABIC_UNIT_ONE],
    actualDurationMin: 60,
    durationKnown: true,
    coverageRatio: 1.0,
    publishDate: "2026-10-12",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    // The QA fixture shows the one state that must never read as done: the
    // platform marked the lecture page opened, and nothing more.
    watchState: "opened",
    openedAt: "2026-10-12",
    source: "قناة بسطتهالك — يوتيوب (بيانات سيناريو تجريبي)",
    confidence: 94,
    created_at: "2026-10-12T10:00:00.000Z",
    version: 1,
    origin: "demo",
  },
  {
    id: "SRC_ARB_U1_ALT60",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_REDA_FAROUK",
    teacherName: "أ. رضا الفاروق",
    label: "شرح بديل للوحدة الأولى — أ. رضا الفاروق",
    lessonIds: [...ARABIC_UNIT_ONE],
    actualDurationMin: 55,
    durationKnown: true,
    coverageRatio: 0.95,
    publishDate: "2026-11-02",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    watchState: "opened",
    openedAt: "2026-11-02",
    source: "منصة أ. رضا الفاروق (بيانات سيناريو تجريبي)",
    confidence: 88,
    created_at: "2026-11-02T10:00:00.000Z",
    version: 1,
    origin: "demo",
  },
  {
    /* نفس شكل مراجعة العربي بالظبط، على التاريخ: العربي مستثنى من خطة حساب
       العرض (مفيش بيانات موقفه)، فقاعدة «مراجعة تغطي دروس اتشافت = عقدة واحدة
       مدمجة» بتتقاس على مادة موجودة في العرض. القاعدة نفسها لأي طالب. */
    id: "SRC_HIS_U2_REV40",
    kind: "review",
    subjectId: "HIS_G2_BAC",
    teacherId: "T_HIS_AHMED_ADEL",
    teacherName: "أ. أحمد عادل",
    label: "مراجعة مضغوطة للوحدة التانية (40 دقيقة)",
    lessonIds: ["HIS_U2_L1", "HIS_U2_L2", "HIS_U2_L3"],
    actualDurationMin: 40,
    coverageRatio: 0.92,
    publishDate: "2026-12-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "مراجعات أحمد عادل — ديسمبر (بيانات سيناريو تجريبي)",
    confidence: 93,
    created_at: FIXTURE_CREATED,
    version: 1,
    origin: "demo",
  },
  {
    id: "SRC_ARB_U1_REV40",
    kind: "review",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "مراجعة مضغوطة للوحدة الأولى (40 دقيقة)",
    lessonIds: [...ARABIC_UNIT_ONE],
    actualDurationMin: 40,
    coverageRatio: 0.92,
    publishDate: "2026-12-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة بسطتهالك — مراجعة شهر ديسمبر (بيانات سيناريو تجريبي)",
    confidence: 93,
    created_at: FIXTURE_CREATED,
    version: 1,
    origin: "demo",
  },
];
