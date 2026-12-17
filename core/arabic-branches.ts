/**
 * Arabic moves along the book's branches, not along lecture numbers.
 *
 * Omar's own description: the plan advances each branch on its own. نحو is one
 * sequence, بلاغة another, نصوص, تعبير, قصة, نطق وإملاء. His position in a branch
 * decides the next item in that branch, so a day can be «بلاغة: الاستعارة» without
 * being «المحاضرة الثامنة». A lecture is where he finds the item, not what the
 * item is called.
 *
 * Source of the sequences: the platform's own course page for the Arabic course
 * (بسطتهالك, course/1731), read logged out, in its order and its wording. The
 * lecture number each item sits in is kept as `lecture` for tracing, never
 * printed as if it were a topic.
 *
 * Two rules the data has to carry:
 *  - A branch with no known position is not scheduled at all. Absence of a
 *    position is not position zero.
 *  - A branch whose stated position contradicts the platform's order is marked
 *    unsettled and not scheduled past what he has confirmed. نحو is unsettled:
 *    he says he is at البدل with النعت next, while the platform puts النعت before
 *    البدل.
 */

export type ArabicBranchId = "nahw" | "balagha" | "nusus" | "ta3bir" | "qissa" | "imla";

export interface ArabicBranchItem {
  /** Stable id for the item, independent of the lecture it sits in. */
  id: string;
  /** The topic, in the platform's own words. */
  title: string;
  /** The lecture the item sits in, for tracing only. */
  lecture: number;
}

export interface ArabicBranch {
  id: ArabicBranchId;
  name: string;
  items: ArabicBranchItem[];
  /**
   * The item he is on, when that is known from his own words or a capture.
   * `null` means the position is unknown, and the branch is not scheduled.
   */
  cursor: string | null;
  /** Where the position came from, so a cursor is never a silent assumption. */
  cursorSource: string | null;
  /**
   * True when his stated position and the platform's order disagree, so the
   * next item is not certain. An unsettled branch stops at the cursor.
   */
  unsettled?: string;
}

const item = (id: string, title: string, lecture: number): ArabicBranchItem => ({ id, title, lecture });

export const ARABIC_BRANCHES: ArabicBranch[] = [
  {
    id: "nahw",
    name: "نحو",
    cursor: "البدل",
    cursorSource: "كلامه: أنا في البدل، واللي بعده النعت",
    unsettled:
      "قال إن النعت بعده، لكن ترتيب المنصة النعت (٨) قبل البدل (٩). متوقف لحد ما يتأكد هو عمل النعت ولا لأ.",
    items: [
      item("NAHW_01", "الأسماء الخمسة", 1),
      item("NAHW_02", "الجملة الفعلية", 2),
      item("NAHW_03", "الجملة الاسمية", 3),
      item("NAHW_04", "كان وكاد", 4),
      item("NAHW_05", "الممنوع من الصرف", 5),
      item("NAHW_06", "إنَّ وأخواتها", 7),
      item("NAHW_07", "النعت", 8),
      item("NAHW_08", "البدل", 9),
      item("NAHW_09", "الحال والمفعول لأجله وبناء الفعل للمجهول", 12),
      item("NAHW_10", "العطف", 13),
    ],
  },
  {
    id: "balagha",
    name: "بلاغة",
    cursor: "الإيجاز والإطناب",
    cursorSource: "كلامه: أنا في الإيجاز والإطناب",
    items: [
      item("BAL_01", "الأساليب", 1),
      item("BAL_02", "التشبيه", 4),
      item("BAL_03", "تابع التشبيه المركب", 6),
      item("BAL_04", "الإيجاز والإطناب", 7),
      item("BAL_05", "الاستعارة", 8),
      item("BAL_06", "مراجعة الكناية", 9),
      item("BAL_07", "مراجعة المجاز المرسل", 10),
      item("BAL_08", "مراجعة المحسنات اللفظية", 11),
      item("BAL_09", "المحسنات المعنوية", 12),
      item("BAL_10", "الموسيقى والصورة الممتدة", 13),
    ],
  },
  {
    id: "nusus",
    name: "نصوص",
    cursor: null,
    cursorSource: null,
    items: [
      item("NUS_01", "العلم بين القانون والضمير ج١", 2),
      item("NUS_02", "تابعه ج٢", 3),
      item("NUS_03", "الأخلاق", 4),
      item("NUS_04", "العلم نور", 5),
      item("NUS_05", "التقنية وصناعة الرأي العام", 6),
      item("NUS_06", "بين الذوق والعقل", 7),
      item("NUS_07", "أثر الكلمة وحفظ اللسان", 9),
      item("NUS_08", "حقوق الإنسان بين العالمية والخصوصية", 11),
      item("NUS_09", "الحرية الفكرية", 12),
      item("NUS_10", "يا أخي الإنسان", 13),
    ],
  },
  {
    id: "ta3bir",
    name: "تعبير",
    cursor: null,
    cursorSource: null,
    items: [
      item("TA3_01", "الفقرة الحجاجية", 3),
      item("TA3_02", "الفقرة النقدية", 4),
      item("TA3_03", "حوار قصير أو مقابلة", 5),
      item("TA3_04", "فقرة تعبّر عن رأي", 6),
      item("TA3_05", "الفقرة الموجَّهة", 7),
      item("TA3_06", "مشهد سردي موجز", 9),
      item("TA3_07", "موقف حياتي ولوحة إرشادية", 10),
      item("TA3_08", "فقرة استهلالية", 13),
    ],
  },
  {
    id: "qissa",
    name: "قصة",
    cursor: null,
    cursorSource: null,
    items: [
      item("QIS_01", "حكايات الغريب", 4),
      item("QIS_02", "عودة الروح", 6),
      item("QIS_03", "كفاح طيبة", 8),
      item("QIS_04", "الأرض", 10),
    ],
  },
  {
    id: "imla",
    name: "نطق وإملاء",
    cursor: null,
    cursorSource: null,
    items: [
      item("IML_01", "همزة القطع وألف الوصل", 6),
      item("IML_02", "الهمزة المتوسطة", 7),
      item("IML_03", "الهمزة المتطرفة والتاء وأل", 10),
    ],
  },
];

export interface ArabicNextItem {
  branchId: ArabicBranchId;
  branchName: string;
  item: ArabicBranchItem;
  /** How many items of the branch are behind the cursor. */
  index: number;
}

/**
 * What the plan may take from each branch next.
 *
 * A branch with no cursor contributes nothing. An unsettled branch contributes
 * nothing beyond the cursor, because its next item is exactly what is in doubt.
 */
export function nextFromBranches(branches: ArabicBranch[] = ARABIC_BRANCHES): ArabicNextItem[] {
  const out: ArabicNextItem[] = [];
  for (const branch of branches) {
    if (!branch.cursor || branch.unsettled) continue;
    const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
    if (index < 0) continue;
    const next = branch.items[index + 1];
    if (!next) continue;
    out.push({ branchId: branch.id, branchName: branch.name, item: next, index: index + 1 });
  }
  return out;
}

/**
 * The branch's sequence from the cursor forward, for a horizon. Never past the
 * end, never starting before the cursor.
 */
export function branchAhead(branch: ArabicBranch, take: number): ArabicBranchItem[] {
  if (!branch.cursor) return [];
  const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
  if (index < 0) return [];
  if (branch.unsettled) return [];
  return branch.items.slice(index + 1, index + 1 + take);
}

/** Advance a branch's cursor after he finishes an item. */
export function advanceCursor(branch: ArabicBranch, finishedItemId: string): ArabicBranch {
  const index = branch.items.findIndex((entry) => entry.id === finishedItemId);
  if (index < 0) return branch;
  return { ...branch, cursor: branch.items[index].title, cursorSource: "خلص من المنصة" };
}
