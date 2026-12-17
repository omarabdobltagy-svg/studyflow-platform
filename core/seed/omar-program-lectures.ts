/**
 * برمجتهالك lectures ٥–١٠, as the platform actually shows them (Omar, 17 Dec 2026).
 *
 * The lecture is the item: its number and its own title. Videos, files, quizzes
 * and homework are sub-items inside it — never a replacement for its name. When
 * the platform shows no title, the lecture says so plainly.
 */
export type ProgramChildKind = "quiz" | "homework" | "video" | "file";

export type ProgramChild = {
  id: string;
  kind: ProgramChildKind;
  title: string;
  /** Grade out of the platform, when the platform states one. */
  grade: number | null;
  done: boolean;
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

export const OMAR_PROGRAM_UNITS: string[] = ["برمجتهالك — محاضرات ٥ لـ١٠"];

const child = (
  id: string,
  kind: ProgramChildKind,
  title: string,
  grade: number | null = null,
): ProgramChild => ({ id, kind, title, grade, done: false });

export const OMAR_PROGRAM_LECTURES: ProgramLecture[] = [
  {
    id: "PROG_LEC_05",
    order: 5,
    title: null,
    afterId: null, // محاضرات ١–٤ خلصت
    done: false,
    children: [
      child("PROG_LEC_05_Q", "quiz", "كويز الـ٥٠ سؤال", 50),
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
      child("PROG_LEC_06_HW", "homework", "واجب النظري", 45),
    ],
  },
  {
    id: "PROG_LEC_07",
    order: 7,
    title: "الاستجابة للحوادث",
    afterId: "PROG_LEC_06",
    done: false,
    children: [
      child("PROG_LEC_07_V", "video", "فيديو الشرح ٣٧:٥٤"),
      child("PROG_LEC_07_V2", "video", "فيديو بايثون ٨:٠٠"),
    ],
  },
  {
    id: "PROG_LEC_08",
    order: 8,
    title: null,
    afterId: "PROG_LEC_07",
    done: false,
    children: [
      child("PROG_LEC_08_A", "video", "فيديو انميشن ٥ دقايق"),
      child("PROG_LEC_08_V", "video", "فيديو الشرح ١:١١:٠٤"),
      child("PROG_LEC_08_F", "file", "ملف الشرح"),
      child("PROG_LEC_08_HW", "homework", "واجب المحاضرة", 100),
    ],
  },
  {
    id: "PROG_LEC_09",
    order: 9,
    title: "أساسيات تقنية الواجهة الأمامية",
    afterId: "PROG_LEC_08",
    done: false,
    children: [
      child("PROG_LEC_09_V", "video", "فيديو الشرح ٤٠:٢١"),
      child("PROG_LEC_09_F", "file", "ملف الشرح"),
      child("PROG_LEC_09_HW", "homework", "واجب ٨٠ سؤال", 80),
    ],
  },
  {
    id: "PROG_LEC_10",
    order: 10,
    title: null,
    afterId: "PROG_LEC_09",
    done: false,
    children: [
      child("PROG_LEC_10_V", "video", "فيديو الشرح ٣٠ دقيقة"),
      child("PROG_LEC_10_F", "file", "ملف الشرح"),
      child("PROG_LEC_10_HW", "homework", "واجب ٨٠ سؤال", 80),
    ],
  },
];
