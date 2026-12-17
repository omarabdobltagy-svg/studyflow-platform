/**
 * برمجتهالك lectures ٥–١٠ as a gated chain, exactly as Omar named them
 * (17 Dec 2026). Each item says what has to be finished before it opens, and
 * anything we do not know is recorded as unknown — never as zero.
 *
 * These are platform work items (lectures, quizzes, homework), not lessons from
 * the curriculum index, so they never enter the 23-lesson coverage fraction.
 */
export type ProgramItemKind = "lecture" | "quiz" | "homework" | "exam";

export type ProgramItem = {
  id: string;
  order: number;
  unit: string;
  kind: ProgramItemKind;
  title: string;
  /** The item that has to be finished before this one opens. */
  afterId: string | null;
  done: boolean;
  /** Facts we do not have yet. Shown as «مش معروف», never as a zero. */
  unknown: string[];
};

export const OMAR_PROGRAM_UNITS: string[] = ["برمجتهالك — محاضرات ٥ لـ١٠"];

const UNIT = OMAR_PROGRAM_UNITS[0];

export const OMAR_PROGRAM_ITEMS: ProgramItem[] = [
  {
    id: "PROG_LEC_05",
    order: 5,
    unit: UNIT,
    kind: "lecture",
    title: "كويز الـ٥٠ سؤال والواجب المقالي",
    afterId: null, // محاضرات ١–٤ خلصت، فهي أول عنصر مفتوح
    done: false,
    unknown: ["هل فيه واجب تاني غير المقالي؟"],
  },
  {
    id: "PROG_LEC_06",
    order: 6,
    unit: UNIT,
    kind: "lecture",
    title: "تصميم أمان الشبكات + واجب النظري",
    afterId: "PROG_LEC_05",
    done: false,
    unknown: ["فيه كويز على المحاضرة دي؟"],
  },
  {
    id: "PROG_LEC_07",
    order: 7,
    unit: UNIT,
    kind: "lecture",
    title: "الاستجابة للحوادث + فيديو بايثون",
    afterId: "PROG_LEC_06",
    done: false,
    unknown: ["فيه واجب مكتوب بعد الفيديو؟"],
  },
  {
    id: "PROG_LEC_08",
    order: 8,
    unit: UNIT,
    kind: "homework",
    title: "واجب المحاضرة",
    afterId: "PROG_LEC_07",
    done: false,
    unknown: ["عنوان المحاضرة ٨ نفسه مش معروف"],
  },
  {
    id: "PROG_LEC_09",
    order: 9,
    unit: UNIT,
    kind: "homework",
    title: "واجب الـ٨٠ سؤال",
    afterId: "PROG_LEC_08",
    done: false,
    unknown: ["عنوان المحاضرة ٩ نفسه مش معروف"],
  },
  {
    id: "PROG_LEC_10",
    order: 10,
    unit: UNIT,
    kind: "homework",
    title: "واجب الـ٨٠ سؤال",
    afterId: "PROG_LEC_09",
    done: false,
    unknown: ["عنوان المحاضرة ١٠ نفسه مش معروف"],
  },
];
