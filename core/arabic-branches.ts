/**
 * Arabic moves along the book's branches, not along lecture numbers.
 *
 * Omar's own description: the plan advances each branch on its own. نحو is one
 * sequence, بلاغة another, نصوص, تعبير, قصة, إملاء. His position in a branch
 * decides the next item in that branch, so a day can be «بلاغة: التشبيه» without
 * being «المحاضرة الثامنة». A lecture is where he finds the item, not what the
 * item is called.
 *
 * Source of the sequences: the printed part-one index of his own book, which he
 * sent himself. It outranks the platform's course page on ORDER, because the
 * platform is where he watches, not what the sequence is. The one difference
 * that changes a decision: in the book الإيجاز والإطناب comes before التشبيه,
 * where the platform has التشبيه first. The book wins, so his next بلاغة item is
 * التشبيه.
 *
 * Confidence travels with the data. The nine text titles and the four نحو
 * headings are confirmed from the printed index. The بلاغة, الإملاء and skills
 * sections are a compilation of topics he listed, not printed lesson titles, and
 * must never be presented as printed lessons.
 *
 * Two rules the data has to carry:
 *  - A branch with no known position is not scheduled at all. Absence of a
 *    position is not position zero.
 *  - A branch whose next item is in doubt contributes nothing beyond its cursor.
 */

export type ArabicBranchId = "nahw" | "balagha" | "nusus" | "ta3bir" | "qissa" | "imla" | "reading" | "writing";

/** How well the sequence is known. `printed` means his book's own index; `compiled` means a topic list he gave. */
export type ArabicSourceConfidence = "printed" | "compiled";

export interface ArabicBranchItem {
  /** Stable id for the item, independent of any lecture it may sit in. */
  id: string;
  /** The topic in the book's own words. */
  title: string;
  /** The unit heading it sits under, when the index gives one. */
  unit?: string;
}

export interface ArabicBranch {
  id: ArabicBranchId;
  name: string;
  items: ArabicBranchItem[];
  /** Where the sequence came from, and how well it is known. */
  source: string;
  confidence: ArabicSourceConfidence;
  /**
   * The item he is on, when that is known from his own words. `null` means the
   * position is unknown, and the branch is not scheduled.
   */
  cursor: string | null;
  cursorSource: string | null;
  /**
   * Set when the next item cannot be decided from what we know. A branch with
   * this set contributes nothing beyond its cursor.
   */
  unsettled?: string;
  /**
   * One line for the screen when this branch contributes nothing, in the words a
   * student can act on. The full reasoning stays in `unsettled` for whoever works
   * on the plan; this is the single line the day sheet shows.
   */
  waiting?: string;
  /**
   * A section whose items were named as a section but not listed. The count is
   * known and the titles are not, so nothing is invented to fill them.
   */
  itemsNotGiven?: number;
}

const item = (id: string, title: string, unit?: string): ArabicBranchItem => ({ id, title, unit });

export const ARABIC_BRANCHES: ArabicBranch[] = [
  {
    id: "nusus",
    name: "نصوص",
    source: "فهرس الكتاب الجزء الأول — الوحدات الثلاث",
    confidence: "printed",
    cursor: null,
    cursorSource: null,
    items: [
      item("NUS_01", "العلم بين القانون والضمير", "الوحدة الأولى: العلم والضمير"),
      item("NUS_02", "الخلق جوهر الفضيلة", "الوحدة الأولى: العلم والضمير"),
      item("NUS_03", "العلم نور", "الوحدة الأولى: العلم والضمير"),
      item("NUS_04", "التقنية وصناعة الرأي العام", "الوحدة الثانية: سلطان الكلمة الرقمية"),
      item("NUS_05", "بين الذوق والعقل", "الوحدة الثانية: سلطان الكلمة الرقمية"),
      item("NUS_06", "أثر الكلمة وحفظ اللسان", "الوحدة الثانية: سلطان الكلمة الرقمية"),
      item("NUS_07", "حقوق الإنسان بين العالمية والخصوصية", "الوحدة الثالثة: الإنسان وكرامته"),
      item("NUS_08", "الحرية الفكرية", "الوحدة الثالثة: الإنسان وكرامته"),
      item("NUS_09", "يا أخي الإنسان", "الوحدة الثالثة: الإنسان وكرامته"),
      /* الجزء الثاني. العناوين من كتالوج المنهج (صفوف ARB_U4–U6)، مش من فهرس
         مطبوع — فالفرع كله بيفضل `printed` في جزئه الأول، والعناوين دي
         مطابقة حرفيًا لصف الوحدة اللي بيدرّسها (شوف BRANCH_COVERS). */
      item("NUS_10", "المرأة وبناء الدولة الحديثة", "الوحدة الرابعة: بناء الوعي"),
      item("NUS_11", "مصر الحقيقة والمرأة المصرية", "الوحدة الرابعة: بناء الوعي"),
      item("NUS_12", "أهواك يا وطني", "الوحدة الرابعة: بناء الوعي"),
      item("NUS_13", "التفاوض إستراتيجية القيادة الواعية", "الوحدة الخامسة: فن التفاوض والقيادة"),
      item("NUS_14", "القيادة أمانة وعدل", "الوحدة الخامسة: فن التفاوض والقيادة"),
      item("NUS_15", "دعوة إلى السلام", "الوحدة الخامسة: فن التفاوض والقيادة"),
      item("NUS_16", "المثقف في العصر الرقمي", "الوحدة السادسة: الثقافة أسلوب حياة"),
      item("NUS_17", "الثقافة أداة لا حلية", "الوحدة السادسة: الثقافة أسلوب حياة"),
      item("NUS_18", "غربة وحنين", "الوحدة السادسة: الثقافة أسلوب حياة"),
    ],
  },
  {
    id: "nahw",
    name: "نحو",
    source: "فهرس الكتاب الجزء الأول — العناوين الأربعة المؤكدة",
    confidence: "printed",
    cursor: "البدل",
    cursorSource: "كلامه: أنا في البدل",
    unsettled:
      "مش معروف إذا كان خلّص النعت ولا لأ. لو خلّصه، اللي بعده العطف. لو لأ، النعت هو اللي جاي والبدل كان برّا الترتيب. سؤال واحد الصبح.",
    waiting: "مش معروف إذا كنت خلّصت النعت، فاللي بعده لسه مش محدد.",
    items: [
      item("NAHW_01", "الأسماء الخمسة"),
      item("NAHW_02", "الممنوع من الصرف وعلل منعه"),
      /* النعت and البدل are two separate lessons in his index, never one heading. */
      item("NAHW_03", "النعت"),
      item("NAHW_04", "البدل"),
      item("NAHW_05", "العطف"),
    ],
  },
  {
    id: "balagha",
    name: "بلاغة",
    source: "قائمة مواضيع من كلامه — مش عناوين دروس مطبوعة",
    confidence: "compiled",
    cursor: "الإيجاز والإطناب",
    cursorSource: "كلامه: أنا في الإيجاز والإطناب",
    /* The book puts الإيجاز والإطناب before التشبيه, so the next item is التشبيه
       and not الاستعارة, which is what the platform's lecture order would give. */
    items: [item("BAL_01", "الأسلوب الخبري والإنشائي"), item("BAL_02", "الإيجاز والإطناب"), item("BAL_03", "التشبيه")],
  },
  {
    id: "imla",
    name: "إملاء",
    source: "قائمة مواضيع من كلامه — مش عناوين دروس مطبوعة",
    confidence: "compiled",
    cursor: null,
    cursorSource: null,
    items: [item("IML_01", "التاء المربوطة والمفتوحة"), item("IML_02", "الهمزة المتوسطة")],
  },
  {
    id: "reading",
    name: "مهارات القراءة والتحليل",
    source: "قسم سمّاه هو، والبنود نفسها ماجاتش",
    confidence: "compiled",
    cursor: null,
    cursorSource: null,
    items: [],
    itemsNotGiven: 8,
  },
  {
    id: "writing",
    name: "التعبير والكتابة والتواصل",
    source: "قسم سمّاه هو، والبنود نفسها ماجاتش",
    confidence: "compiled",
    cursor: null,
    cursorSource: null,
    items: [],
    itemsNotGiven: 6,
  },
];

export interface ArabicNextItem {
  branchId: ArabicBranchId;
  branchName: string;
  item: ArabicBranchItem;
  /** How many items of the branch are behind the cursor. */
  index: number;
  confidence: ArabicSourceConfidence;
}

/**
 * What the plan may take from each branch next.
 *
 * A branch with no cursor contributes nothing. A branch with an unsettled next
 * item contributes nothing, because its next item is exactly what is in doubt.
 */
/**
 * The Arabic branches as a student's own book: the same curriculum, with nobody
 * else's place in it.
 *
 * The branch list carries the position of the account it was written from —
 * a cursor ("أنا في البدل"), the sentence it came from, and the open question
 * that position left. A new student who inherits those starts his Arabic from
 * the middle of someone else's book, and reads that someone's doubts on his own
 * screen. Everything personal is dropped here; what is left is the book's order,
 * and every student starts it at the beginning.
 */
/**
 * فروع المادة لمستخدم مش عمر: نفس التتابع، ومن غير أي مؤشر شخصي.
 *
 * التتابع نفسه (عناوين الكتاب وترتيبها) معرفة عامة؛ المؤشر (`cursor`) هو موقف
 * طالب واحد. الخلط بينهم هو اللي خلّى حساب جديد ياخد «التشبيه» — البند اللي
 * بعد مؤشر عمر في البلاغة — بدل ما يبدأ الكتاب من أوله.
 */
export function branchesForStudent(personal: boolean): ArabicBranch[] {
  return personal ? ARABIC_BRANCHES : neutralBranches();
}

export function neutralBranches(): ArabicBranch[] {
  return ARABIC_BRANCHES.map((branch) => ({
    ...branch,
    cursor: null,
    cursorSource: null,
    unsettled: undefined,
    waiting: undefined,
  }));
}

/**
 * البند الجاي في كل فرع. الفروع بتتبعت بالكامل من اللي عنده الموقف — مفيش
 * افتراضي بياخد مؤشرات عمر، عشان محدش يورّثها بالغلط.
 */
export function nextFromBranches(branches: ArabicBranch[] = neutralBranches()): ArabicNextItem[] {
  const out: ArabicNextItem[] = [];
  for (const branch of branches) {
    if (!branch.cursor || branch.unsettled) continue;
    const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
    if (index < 0) continue;
    const next = branch.items[index + 1];
    if (!next) continue;
    out.push({
      branchId: branch.id,
      branchName: branch.name,
      item: next,
      index: index + 1,
      confidence: branch.confidence,
    });
  }
  return out;
}

/** The branch's sequence from the cursor forward, for a horizon. */
export function branchAhead(branch: ArabicBranch, take: number): ArabicBranchItem[] {
  if (!branch.cursor || branch.unsettled) return [];
  const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
  if (index < 0) return [];
  return branch.items.slice(index + 1, index + 1 + take);
}

/** Advance a branch's cursor after he finishes an item. */
export function advanceCursor(branch: ArabicBranch, finishedItemId: string): ArabicBranch {
  const index = branch.items.findIndex((entry) => entry.id === finishedItemId);
  if (index < 0) return branch;
  return { ...branch, cursor: branch.items[index].title, cursorSource: "خلص من المنصة" };
}
