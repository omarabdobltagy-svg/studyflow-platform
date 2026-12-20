/**
 * أي درس كتاب بيغطيه أنهي محاضرة من محاضرات بسطتهالك.
 *
 * المصدر: فهرس المنصة نفسه — اسم العنصر بينص على موضوع الكتاب، وكل رابط معاه
 * اسم العنصر ومدة الفيديو. الدرس اللي ملوش محاضرة مش موجود هنا أصلاً: الترم
 * التاني المستر لسه ما نزّلش له محاضرات، فالمهمة بتاعته «ذاكر من الكتاب» وخلاص،
 * ومن غير خانة محاضرة فاضية.
 *
 * المحاضرة تغطية، مش مهمة: عدد مهام المنهج ما بيدخلهاش.
 */
export const LECTURES_BY_LESSON: Record<string, number[]> = {
  ARB_U1_L1: [2, 3],
  ARB_U1_L2: [4],
  ARB_G2_BAC_STORY_1: [4],
  ARB_U1_L3: [5],
  ARB_U2_L1: [6],
  ARB_G2_BAC_STORY_2: [6],
  ARB_U2_L2: [7],
  ARB_G2_BAC_STORY_3: [8],
  ARB_U2_L3: [9],
  ARB_G2_BAC_STORY_4: [10],
  ARB_U3_L1: [11],
  ARB_U3_L2: [12],
  ARB_U3_L3: [13],
  ARB_G2_BAC_STORY_5: [14],
};

/** أرقام المحاضرات اللي بتغطي الدروس دي، مرة واحدة لكل محاضرة. */
export function lectureNumbersForLessons(lessonIds: string[]): number[] {
  const seen = new Set<number>();
  for (const lessonId of lessonIds) {
    for (const number of LECTURES_BY_LESSON[lessonId] ?? []) seen.add(number);
  }
  return [...seen].sort((a, b) => a - b);
}
