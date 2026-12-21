/**
 * أي دروس الكتاب بيغطيها أنهي محاضرة من محاضرات بسطتهالك.
 *
 * الخريطة مش مكتوبة بإيد: بتتولّد من `OMAR_ARB_LECTURES` نفسها، اللي كل محاضرة
 * فيها شايلة دروسها (`textIds`) وبنود مهاراتها (`skillIds`) والإثبات اللي عليه
 * الربط. فمستحيل الخريطة تقول حاجة والبيانات تقول حاجة تانية.
 *
 * المحاضرة تغطية، مش مهمة: عدد مهام المنهج ما بيدخلهاش.
 */
import { OMAR_ARB_LECTURES } from "./seed/omar-progress";

function buildMap(): Record<string, number[]> {
  const map: Record<string, number[]> = {};
  for (const lecture of OMAR_ARB_LECTURES) {
    for (const lessonId of [...lecture.textIds, ...lecture.skillIds]) {
      (map[lessonId] ??= []).push(lecture.index);
    }
  }
  for (const lessonId of Object.keys(map)) map[lessonId].sort((a, b) => a - b);
  return map;
}

export const LECTURES_BY_LESSON: Record<string, number[]> = buildMap();

/** أرقام المحاضرات اللي بتغطي الدروس دي، مرة واحدة لكل محاضرة. */
export function lectureNumbersForLessons(lessonIds: string[]): number[] {
  const seen = new Set<number>();
  for (const lessonId of lessonIds) {
    for (const number of LECTURES_BY_LESSON[lessonId] ?? []) seen.add(number);
  }
  return [...seen].sort((a, b) => a - b);
}
