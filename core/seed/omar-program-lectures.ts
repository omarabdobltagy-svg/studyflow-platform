/**
 * برمجتهالك lectures ٥–١٠, exactly as Omar named them (17 Dec 2026).
 *
 * These are platform lectures with quizzes and homework, not lessons from the
 * curriculum index — so they never enter the 23-lesson coverage fraction. They
 * are their own line: «محاضرات البرمجة: ٠ من ٦».
 */
export type ProgramLecture = { id: string; order: number; title: string };

export const OMAR_PROGRAM_LECTURES: ProgramLecture[] = [
  { id: "PROG_LEC_05", order: 5, title: "كويز الـ٥٠ سؤال والواجب المقالي" },
  { id: "PROG_LEC_06", order: 6, title: "تصميم أمان الشبكات + واجب النظري" },
  { id: "PROG_LEC_07", order: 7, title: "الاستجابة للحوادث + فيديو بايثون" },
  { id: "PROG_LEC_08", order: 8, title: "واجب المحاضرة" },
  { id: "PROG_LEC_09", order: 9, title: "واجب الـ٨٠ سؤال" },
  { id: "PROG_LEC_10", order: 10, title: "واجب الـ٨٠ سؤال" },
];

/** Finished lecture ids. Empty on purpose: none of ٥–١٠ is done yet. */
export const OMAR_PROGRAM_LECTURES_DONE: string[] = [];
