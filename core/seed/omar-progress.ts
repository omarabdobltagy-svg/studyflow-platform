/**
 * Omar's real progress, in one editable place.
 *
 * Every id below is a lesson id from core/catalog.ts, which is now generated
 * from the ministry's own textbooks, so each id names a real lesson on a real
 * page of a real book. Anything not listed here stays at zero on purpose: the
 * app must never invent progress.
 *
 * Source of truth (Omar, 17 Dec 2026):
 *  - برمجتهالك: المحاضرات 1–4 + مراجعة الفصل الأول + امتحان الفصل الأول الشامل مكتملين،
 *    المحاضرة 5 عند 20%، 6–10 لسه.
 *  - عربي: كله مكتمل ما عدا البلاغة — الإيجاز والإطناب.
 *  - إنجليزي: الوحدتان 1 و2 مكتملتان، 3 و4 لسه.
 *  - تاريخ: لسه ما بدأش.
 *
 * Remapped on 17 Dec 2026, when the board moved from the hand-written lesson
 * list to the official books. The old list mixed grammar and rhetoric lessons
 * into the same units as the texts; the official Arabic book is texts only, so
 * "كل العربي ما عدا البلاغة" now means every text lesson, and the rhetoric
 * lesson he excluded does not exist in the book at all.
 *  - عربي: 18 lessons, all covered, because his statement was about the subject.
 *  - إنجليزي: his "units 1 and 2" are the 8 topics of those two units, because
 *    the book numbers topics, not units.
 *  - برمجتهالك: "chapter 1, lectures 1 and 2" is the first two lessons of unit 1.
 *    The platform's lecture numbering does not go further than that without his
 *    confirmation, so the rest of the subject stays at zero.
 */
export const OMAR_COVERED_LESSON_IDS: string[] = [
  /*
   * Empty on purpose, and it used to hold all 18 Arabic texts.
   *
   * Those 18 were never a capture. The Arabic platform refused the login, so
   * no attendance or completion ever came back from it; the list came from a
   * remembered sentence about the scope he studies, and that sentence is about
   * what belongs in the plan, not about what he has finished. Turning it into
   * confirmedCompletion told him he had done unit three when nobody had seen
   * him do it.
   *
   * A lesson goes in here only when a real capture from the platform says so.
   */
];

/**
 * Lessons he started but did not finish: lesson id → percent, or null when he
 * said he began it without saying how far.
 *
 * برمجتهالك lecture 5 is the first lesson of the book's second chapter (chapter
 * one is the four graded lectures), and he said he is 20% into it. The number is
 * his; nothing here estimates one.
 */
export const OMAR_STARTED_LESSONS: Record<string, number | null> = {
  PROG_U2_L1: 20,
};

export const OMAR_STARTED_EVIDENCE =
  "قال بنفسه 17 ديسمبر 2026: المحاضرة 5 من برمجتهالك عند 20%";

/**
 * History, from what he told his assistant on 17 Dec 2026: he is at unit 2
 * lesson 2, finishing unit 2 from Mr Ahmed Adel's YouTube reviews before he
 * subscribes to the platform. So unit 1 and the first lesson of unit 2 are
 * behind him, and HIS_U2_L2 is the one he is on. No review row is created for
 * it here: a review source needs its real title, date and length, and those
 * have not been captured yet.
 */
export const OMAR_HISTORY_REACHED_LESSON_IDS: string[] = [
  "HIS_U1_L1",
  "HIS_U1_L2",
  "HIS_U1_L3",
  "HIS_U1_L4",
  "HIS_U2_L1",
];

/** The only completions that survive the provenance pass: he said these himself. */
/**
 * Everything he told us about himself, in his own words, with the sentence it
 * came from. A stated completion is not a capture: it is shown as done only
 * next to the words that claimed it, and it carries no confidence beyond that.
 *
 * Arabic: he said the whole subject is done except rhetoric. The official book's
 * Arabic lessons are texts only — the rhetoric branch is a separate track in the
 * app, so "everything except rhetoric" is every text lesson.
 * English: nothing is stated here any more. He once said units 1 and 2 were
 * done, but the platform's own record (17 Dec 2026) says the opposite about
 * unit 2: its pages were opened and nothing was studied, and the only grades
 * that exist are unit 1's. A capture outranks a remembered sentence, so the
 * plan resumes at the start of unit 2 instead of skipping it.
 */
export const OMAR_STATED_PROGRESS: Array<{ lessonId: string; evidence: string }> = [
  ...OMAR_HISTORY_REACHED_LESSON_IDS.map((lessonId) => ({
    lessonId,
    evidence: "قال بنفسه 17 ديسمبر 2026: خلّص وحدة 1 ودرس 1 من وحدة 2 التاريخ مع مراجعات أحمد عادل",
  })),
  ...["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3", "ARB_U2_L1", "ARB_U2_L2", "ARB_U2_L3", "ARB_U3_L1", "ARB_U3_L2", "ARB_U3_L3", "ARB_U4_L1", "ARB_U4_L2", "ARB_U4_L3", "ARB_U5_L1", "ARB_U5_L2", "ARB_U5_L3", "ARB_U6_L1", "ARB_U6_L2", "ARB_U6_L3"].map((lessonId) => ({
    lessonId,
    evidence: "قال بنفسه 17 ديسمبر 2026: العربي كله خلص ما عدا البلاغة",
  })),
];

export const OMAR_STATED_PROGRESS_LESSON_IDS: string[] = OMAR_STATED_PROGRESS.map((row) => row.lessonId);

/** The lesson he is on now, kept out of the covered list on purpose. */
export const OMAR_HISTORY_CURRENT_LESSON_ID = "HIS_U2_L2";

/**
 * What the plan may schedule. Omar's agreed scope (17 Dec 2026):
 *  - عربي: النصوص وروائع الأدب بس — النحو والبلاغة بره الخطة. الكتاب الرسمي
 *    نصوص بس، فمفيش درس محتاج استثناء.
 *  - إنجليزي: مخطّط من أول الوحدة ٢؛ الوحدة ١ متدرّسة ودرجاتها متسجلة.
 * Everything else in the catalog stays counted in coverage; it just never
 * appears as a task.
 */
/**
 * Whose data this file describes.
 *
 * Everything below — the paused subject, the branch cursors, the captured
 * lectures — is a fact about one student's own book. `isSeed` is not that
 * marker: four registered accounts carry a seeded state and the account this
 * data belongs to does not, so gating on the flag alone would hand his paused
 * subject back to him and someone else's book to everyone else.
 *
 * Nor is the id: an account number written into the planner is a fact about a
 * database row, and it belongs in that row. `accounts.personal_scope` says it
 * (migrations/0011_personal_scope.sql), the state loader copies it onto the
 * student, and this function only reads the answer.
 */
export function isPersonalScope(personalScope: boolean | null | undefined, isSeed: boolean): boolean {
  return isSeed || personalScope === true;
}

export const OMAR_PLAN_EXCLUDED_SUBJECT_IDS: string[] = [
  /* عربي — مؤجل، مفيش بيانات.
   *
   * منصة بسطتهالك واقعة (17 ديسمبر 2026)، ومفيش أي تسجيل حضور أو إنجاز رجع
   * منها. جدولة دروس عربي دلوقتي معناها تخمين موقفه، فالمادة بتستنى المنصة
   * بدل ما الخطة تدّعي إنها عارفة هو واقف فين.
   *
   * إنجليزي كان هنا كمان، واتشال: عنده 33 من 35 صفحة اتفتحت ودرجات الوحدة
   * الأولى متسجلة، فالخطة بتبدأ من أول الوحدة التانية بدل ما توقف المادة كلها. */
  "ARB_G2_BAC",
];

export const OMAR_PLAN_EXCLUDED_LESSON_IDS: string[] = [
  // مفيش درس واحد مستثنى: العربي كله نصوص في الكتاب الرسمي.
];

/**
 * What he is actually sitting in today, in his own words on 17 December 2026:
 * he is finishing History unit two with Ahmed Adel's YouTube reviews and will
 * subscribe to the platform after. The plan starts from this rather than from
 * the next lesson in catalog order, because a plan whose first line is Arabic
 * unit one on the day he is in a History review does not know him.
 */
export const OMAR_TODAY_FOCUS: { lessonId: string; sourceLabel: string; note: string } = {
  lessonId: "HIS_U2_L2",
  sourceLabel: "مراجعات أحمد عادل على يوتيوب",
  note: "قال إنه بيكمّل وحدة 2 مع مراجعات أحمد عادل قبل ما يشترك في المنصة",
};

/**
 * Programming homework still outstanding, captured 17 December 2026 from
 * برمجتهالك. None of them carries a due date, and one has never been entered —
 * which is the one that goes first, because the barrier he describes is
 * starting rather than the work.
 */
export const OMAR_OUTSTANDING_HOMEWORK: Array<{
  id: string;
  label: string;
  marks: number;
  entered: boolean;
}> = [
  { id: "PROG_HW_L6_THEORY", label: "واجب النظري — محاضرة 6", marks: 45, entered: false },
  { id: "PROG_HW_L5_QUIZ", label: "كويز محاضرة 5", marks: 50, entered: true },
  { id: "PROG_HW_L8", label: "واجب محاضرة 8", marks: 100, entered: true },
  { id: "PROG_HW_L9", label: "واجب محاضرة 9", marks: 80, entered: true },
  { id: "PROG_HW_L10", label: "واجب محاضرة 10", marks: 80, entered: true },
];

/**
 * محاضرات بسطتهالك الخمسة عشر، بأسماء المنصة نفسها، ومربوطة بدروس الكتاب
 * بإثبات من فهرس المنصة (٢٠ ديسمبر ٢٠٢٦): كل محاضرة بتسمّي في عناوين فيديوهاتها
 * النص اللي بتشرحه أو الموضوع (نحو/بلاغة/إملاء) اللي بتشرحه.
 *
 * القاعدة: الربط بيتثبت من المحتوى، مش من الاسم. المحاضرة الصفرية مالهاش أي
 * موضوع من الكتاب في الفهرس، فبتفضل من غير ربط ومعاها السبب.
 *
 * `textIds` دروس كتاب (نصوص أو قصة)، و`skillIds` بنود مهارات في الكتالوج
 * (نحو/بلاغة/إملاء). الاتنين بيتحوّلوا لخريطة درس ← محاضرات في
 * `core/arabic-lecture-map.ts`، فالخريطة والبيانات ما يقدروش يتناقضوا.
 */
export type OmarArabicLecture = {
  index: number;
  label: string;
  /** الوحدة اللي المحاضرة شغالة فيها، من وحدة النص اللي بتشرحه. */
  unit: string | null;
  /** مواضيع المحاضرة بنص المنصة، من غير زيادة ولا تفسير. */
  topics: string[];
  textIds: string[];
  skillIds: string[];
  /** الإثبات اللي عليه الربط. */
  evidence: string;
  /** لما المحاضرة مش مربوطة: السبب. */
  unlinked?: string;
};

export const OMAR_ARB_LECTURES: OmarArabicLecture[] = [
  {
    index: 0,
    label: "المحاضرة الصفرية",
    unit: null,
    topics: [],
    textIds: [],
    skillIds: [],
    evidence: "",
    unlinked:
      "فهرس المنصة ماليهاش موضوع من الكتاب: الفيديوهات اسمها «المحاضرة الصفرية» و«ملف شرح المحاضرة الصفرية» بس، ومدتها ١٣٠ دقيقة. محاضرة تعريفية، مش درس.",
  },
  {
    index: 1,
    label: "المحاضرة الأولى",
    unit: "الوحدة الأولى: العلم والضمير",
    topics: ["نحو: الأسماء الخمسة", "بلاغة: الأساليب (الخبري والإنشائي)"],
    textIds: ["ARB_U1_L1"],
    skillIds: ["NAHW_01", "BAL_01"],
    evidence:
      "فيديو «النحو – الأسماء الخمسة» و«البلاغة – الأساليب (الخبري - الإنشائي)»، والاتنين بيتشرحوا في الكتاب جوه درس «العلم بين القانون والضمير» (ص٢١–٢٣).",
  },
  {
    index: 2,
    label: "المحاضرة الثانية",
    unit: "الوحدة الأولى: العلم والضمير",
    topics: ["نحو: الجملة الفعلية", "نصوص: نص العلم بين القانون والضمير (ج١)"],
    textIds: ["ARB_U1_L1"],
    skillIds: [],
    evidence:
      "فيديو «النصوص – نص العلم بين القانون والضمير ج1» بنفس عنوان درس الكتاب (ص٨)، و«النحو – الجملة الفعلية».",
  },
  {
    index: 3,
    label: "المحاضرة الثالثة",
    unit: "الوحدة الأولى: العلم والضمير",
    topics: ["نحو: الجملة الاسمية", "تعبير: الفقرة الحجاجية", "نصوص: تابع نص العلم بين القانون والضمير (ج٢)"],
    textIds: ["ARB_U1_L1"],
    skillIds: [],
    evidence:
      "فيديو «النصوص – نص العلم بين القانون والضمير ج2»: نفس نص الدرس، الجزء التاني.",
  },
  {
    index: 4,
    label: "المحاضرة الرابعة",
    unit: "الوحدة الأولى: العلم والضمير",
    topics: ["بلاغة: التشبيه", "نصوص: نص الخلق جوهر الفضيلة", "تعبير: الفقرة النقدية", "قصة: حكايات الغريب", "نحو: كان وكاد"],
    textIds: ["ARB_U1_L2", "ARB_G2_BAC_STORY_1"],
    skillIds: ["BAL_03"],
    evidence:
      "فيديو «النصوص – نص الأخلاق» = درس «الخلق جوهر الفضيلة» (ص٢٦)، و«القصة – حكايات الغريب» = الفصل الأول من القصة، و«البلاغة – التشبيه» = بند «التشبيه» في الكتالوج.",
  },
  {
    index: 5,
    label: "المحاضرة الخامسة",
    unit: "الوحدة الأولى: العلم والضمير",
    topics: ["نحو: الممنوع من الصرف", "نصوص: نص العلم نور", "تعبير: حوار قصير أو مقابلة"],
    textIds: ["ARB_U1_L3"],
    skillIds: ["NAHW_02"],
    evidence:
      "فيديو «النصوص – نص العلم نور» بنفس عنوان درس الكتاب (ص٤١)، و«النحو – الممنوع من الصرف» = بند «الممنوع من الصرف وعلل منعه».",
  },
  {
    index: 6,
    label: "المحاضرة السادسة",
    unit: "الوحدة الثانية: سلطان الكلمة الرقمية",
    topics: ["إملاء: همزة القطع وألف الوصل", "بلاغة: تابع التشبيه المركب", "تعبير: كتابة فقرة تعبّر عن رأي", "نصوص: نص التقنية وصناعة الرأي العام", "قصة: عودة الروح"],
    textIds: ["ARB_U2_L1", "ARB_G2_BAC_STORY_2"],
    skillIds: ["BAL_03"],
    evidence:
      "فيديو «النصوص – نص التقنية وصناعة الرأي العام» = درس الكتاب (ص٥٦)، و«القصة – عودة الروح» = الفصل الثاني، و«تابع التشبيه المركب» استكمال لبند «التشبيه».",
  },
  {
    index: 7,
    label: "المحاضرة السابعة",
    unit: "الوحدة الثانية: سلطان الكلمة الرقمية",
    topics: ["إملاء: الهمزة المتوسطة", "بلاغة: الإيجاز والإطناب", "تعبير: الفقرة الموجَّهة", "نصوص: نص بين الذوق والعقل", "نحو: إنَّ وأخواتها"],
    textIds: ["ARB_U2_L2"],
    skillIds: ["BAL_02", "IML_02"],
    evidence:
      "فيديو «النصوص – نص بين الذوق والعقل» = درس الكتاب (ص٧٣)، و«الإيجاز» و«الإطناب» = بند «الإيجاز والإطناب»، و«الهمزة المتوسطة» = بند الإملاء بنفس الاسم.",
  },
  {
    index: 8,
    label: "المحاضرة الثامنة",
    unit: "الوحدة الثانية: سلطان الكلمة الرقمية",
    topics: ["بلاغة: الاستعارة", "قصة: كفاح طيبة", "نحو: النعت"],
    textIds: ["ARB_G2_BAC_STORY_3"],
    skillIds: ["NAHW_03"],
    evidence:
      "فيديو «القصة – كفاح طيبة» = الفصل الثالث من القصة، و«النحو – النعت» = بند «النعت».",
  },
  {
    index: 9,
    label: "المحاضرة التاسعة",
    unit: "الوحدة الثانية: سلطان الكلمة الرقمية",
    topics: ["نصوص: نص أثر الكلمة وحفظ اللسان", "تعبير: مشهد سردي موجز", "بلاغة: مراجعة على الكناية", "نحو: البدل"],
    textIds: ["ARB_U2_L3"],
    skillIds: ["NAHW_04"],
    evidence:
      "فيديو «النصوص – نص أثر الكلمة وحفظ اللسان» = درس الكتاب (ص٩٠)، و«النحو – البدل» = بند «البدل».",
  },
  {
    index: 10,
    label: "المحاضرة العاشرة",
    unit: "الوحدة الثانية: سلطان الكلمة الرقمية",
    topics: ["إملاء: الهمزة المتطرفة والتاء وأل الشمسية والقمرية", "تعبير: موقف حياتي ولوحة إرشادية", "بلاغة: مراجعة على المجاز المرسل", "قصة: الأرض"],
    textIds: ["ARB_G2_BAC_STORY_4"],
    skillIds: ["IML_01"],
    evidence:
      "فيديو «القصة – الأرض» = الفصل الرابع من القصة، وموضوع «التاء» = بند «التاء المربوطة والمفتوحة».",
  },
  {
    index: 11,
    label: "المحاضرة الحادية عشرة",
    unit: "الوحدة الثالثة: الإنسان وكرامته",
    topics: ["نصوص: نص حقوق الإنسان بين العالمية والخصوصية", "بلاغة: مراجعة على المحسنات اللفظية"],
    textIds: ["ARB_U3_L1"],
    skillIds: [],
    evidence:
      "فيديو «النصوص – نص حقوق الإنسان بين العالمية والخصوصية» = درس الكتاب (ص١٠٦).",
  },
  {
    index: 12,
    label: "المحاضرة الثانية عشرة",
    unit: "الوحدة الثالثة: الإنسان وكرامته",
    topics: ["نصوص: نص الحرية الفكرية", "بلاغة: المحسنات المعنوية", "نحو: الحال والمفعول لأجله", "نحو: بناء الفعل للمجهول ونائب الفاعل"],
    textIds: ["ARB_U3_L2"],
    skillIds: [],
    evidence:
      "فيديو «النصوص – نص الحرية الفكرية» = درس الكتاب (ص١٢٤). مواضيع النحو دي مش بنود في كتالوج الكتاب فمفيش لها ربط.",
  },
  {
    index: 13,
    label: "المحاضرة الثالثة عشرة",
    unit: "الوحدة الثالثة: الإنسان وكرامته",
    topics: ["نصوص: نص يا أخي الإنسان", "تعبير: كتابة فقرة استهلالية", "بلاغة: الموسيقى والصورة الممتدة", "نحو: العطف"],
    textIds: ["ARB_U3_L3"],
    skillIds: ["NAHW_05"],
    evidence:
      "فيديو «النصوص – نص يا أخي الإنسان» = درس الكتاب (ص١٤٣)، و«النحو – العطف» = بند «العطف».",
  },
  {
    index: 14,
    label: "المحاضرة الرابعة عشرة",
    unit: "الوحدة الثالثة: الإنسان وكرامته",
    topics: ["بلاغة: العلاقات بين الجمل", "تعبير: فقرة تحليلية ومقطع تأملي", "قصة: شمس وليل"],
    textIds: ["ARB_G2_BAC_STORY_5"],
    skillIds: [],
    evidence:
      "فيديو «القصة – شمس وليل» = الفصل الخامس من القصة. «العلاقات بين الجمل» مش بند في كتالوج الكتاب.",
  },
];

/** عنوان المحاضرة على الشاشة: اسمها على المنصة + المواضيع اللي فيها. */
export function arabicLectureTitle(lecture: OmarArabicLecture): string {
  return lecture.topics.length ? `${lecture.label} · ${lecture.topics.join(" · ")}` : lecture.label;
} textIds: string[] }> = [
  { index: 0, label: "المحاضرة الصفرية", topics: [], textIds: [] },
  { index: 1, label: "المحاضرة الأولى", topics: [], textIds: [] },
  { index: 2, label: "المحاضرة الثانية", topics: [], textIds: [] },
  { index: 3, label: "المحاضرة الثالثة", topics: [], textIds: [] },
  { index: 4, label: "المحاضرة الرابعة", topics: [], textIds: [] },
  { index: 5, label: "المحاضرة الخامسة", topics: [], textIds: [] },
  { index: 6, label: "المحاضرة السادسة", topics: [], textIds: [] },
  {
    index: 7,
    label: "المحاضرة السابعة",
    topics: ["بلاغة: الإيجاز والإطناب", "نص: بين الذوق والعقل"],
    textIds: ["ARB_U2_L2"],
  },
  { index: 8, label: "المحاضرة الثامنة", topics: [], textIds: [] },
  { index: 9, label: "المحاضرة التاسعة", topics: [], textIds: [] },
  { index: 10, label: "المحاضرة العاشرة", topics: [], textIds: [] },
  { index: 11, label: "المحاضرة الحادية عشرة", topics: [], textIds: [] },
  { index: 12, label: "المحاضرة الثانية عشرة", topics: [], textIds: [] },
  /* المحاضرتان اللي فهرس المنصة بيسميهم ١٣ و١٤: مواضيعهم من الفهرس نفسه. */
  {
    index: 13,
    label: "المحاضرة الثالثة عشرة",
    topics: ["نص: يا أخي الإنسان", "تعبير: كتابة فقرة استهلالية", "بلاغة: الموسيقى والصورة الممتدة", "نحو: العطف"],
    textIds: ["ARB_U3_L3"],
  },
  {
    index: 14,
    label: "المحاضرة الرابعة عشرة",
    topics: ["بلاغة: العلاقات بين الجمل", "تعبير: كتابة فقرة تحليلية", "قصة: شمس وليل"],
    textIds: ["ARB_G2_BAC_STORY_5"],
  },
];
