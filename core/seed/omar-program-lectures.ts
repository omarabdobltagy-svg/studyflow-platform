/**
 * برمجتهالك lectures 5–10, as the platform shows them (Omar, 17 Dec 2026).
 *
 * The lecture is the item: its number and its own title. Videos, files, quizzes
 * and homework are sub-items inside it. Durations and grades are numbers here,
 * never baked into a title string, so the screen can format them one way.
 */
export type ProgramChildKind = "quiz" | "homework" | "video" | "file";

export type ProgramChild = {
  id: string;
  kind: ProgramChildKind;
  title: string;
  /** Length in seconds for videos, null when the platform does not say. */
  durationSec: number | null;
  /** Grade out of the platform, when the platform states one. */
  grade: number | null;
  done: boolean;
  /** Set by hand when a monthly exam is known to focus on this item. */
  examFocus?: boolean;
};

export type ProgramLecture = {
  id: string;
  order: number;
  /** null when the platform shows no title for the lecture. */
  title: string | null;
  afterId: string | null;
  done: boolean;
  children: ProgramChild[];
};

export const OMAR_PROGRAM_UNITS: string[] = ["برمجتهالك — محاضرات 5 لـ10"];

const child = (
  id: string,
  kind: ProgramChildKind,
  title: string,
  extra: { durationSec?: number; grade?: number; done?: boolean; examFocus?: boolean } = {},
): ProgramChild => ({
  id,
  kind,
  title,
  durationSec: extra.durationSec ?? null,
  grade: extra.grade ?? null,
  done: extra.done ?? false,
  examFocus: extra.examFocus ?? false,
});

export const OMAR_PROGRAM_LECTURES: ProgramLecture[] = [
  {
    id: "PROG_LEC_05",
    order: 5,
    title: "تقنيات التشفير والمصادقة",
    afterId: null, // محاضرات 1–4 خلصت
    done: false,
    children: [
      child("PROG_LEC_05_Q", "quiz", "كويز من 50 سؤال", { grade: 50 }),
      child("PROG_LEC_05_HW", "homework", "الواجب المقالي"),
    ],
  },
  {
    id: "PROG_LEC_06",
    order: 6,
    title: "تصميم أمان الشبكات",
    afterId: "PROG_LEC_05",
    done: false,
    children: [
      child("PROG_LEC_06_V", "video", "فيديو الشرح"),
      child("PROG_LEC_06_F", "file", "ملف الشرح"),
      child("PROG_LEC_06_HW", "homework", "واجب النظري", { grade: 45 }),
    ],
  },
  {
    id: "PROG_LEC_07",
    order: 7,
    title: "الاستجابة للحوادث",
    afterId: "PROG_LEC_06",
    done: false,
    children: [
      child("PROG_LEC_07_V", "video", "فيديو الشرح", { durationSec: 2274 }),
      child("PROG_LEC_07_V2", "video", "فيديو بايثون", { durationSec: 480 }),
    ],
  },
  {
    id: "PROG_LEC_08",
    order: 8,
    title: "تطبيقات الويب — البنية وطرق الاتصال",
    afterId: "PROG_LEC_07",
    done: false,
    children: [
      child("PROG_LEC_08_A", "video", "فيديو انميشن", { durationSec: 300 }),
      child("PROG_LEC_08_V", "video", "فيديو الشرح", { durationSec: 4264 }),
      child("PROG_LEC_08_F", "file", "ملف الشرح"),
      child("PROG_LEC_08_HW", "homework", "واجب المحاضرة", { grade: 100 }),
    ],
  },
  {
    id: "PROG_LEC_09",
    order: 9,
    title: "أساسيات تقنية الواجهة الأمامية",
    afterId: "PROG_LEC_08",
    done: false,
    children: [
      child("PROG_LEC_09_V", "video", "فيديو الشرح", { durationSec: 2421 }),
      child("PROG_LEC_09_F", "file", "ملف الشرح"),
      child("PROG_LEC_09_HW", "homework", "واجب 80 سؤال", { grade: 80 }),
    ],
  },
  {
    id: "PROG_LEC_10",
    order: 10,
    title: "أنواع الوسائط وتقييم تجربة المستخدم",
    afterId: "PROG_LEC_09",
    done: false,
    children: [
      child("PROG_LEC_10_V", "video", "فيديو الشرح", { durationSec: 2453 }),
      child("PROG_LEC_10_F", "file", "ملف الشرح"),
      child("PROG_LEC_10_HW", "homework", "واجب 80 سؤال", { grade: 80 }),
    ],
  },
];
