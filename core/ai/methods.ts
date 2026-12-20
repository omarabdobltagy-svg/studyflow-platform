/**
 * edge-worker/ai/methods.ts
 *
 * مكتبة طرق المذاكرة — داتا واحدة للسيرفر والكلاينت.
 *
 * Drop-in: انسخ الملف زي ما هو لـ edge-worker/ai/methods.ts واستورده في
 * sie-worker.ts. مفيش أي dependencies.
 *
 * القاعدة: الـAI (أو المحرك الحتمي) **بيختار** من المكتبة دي، وميعملش خطوات
 * من عنده. لو محتاج يفصّل خطوة على الدرس (م٢) بيغيّر `label`/`hint` بس،
 * وممنوع يزوّد أو يشيل خطوة.
 */

export type SubjectKind =
  | "narrative"        // تاريخ، جغرافيا، نصوص أدبية
  | "applied-language" // نحو، بلاغة، قواعد
  | "language-vocab"   // مفردات ولغة أجنبية
  | "programming"      // برمجة وذكاء اصطناعي
  | "math"             // رياضيات
  | "any";

export type PlanNodeKind = "lesson" | "practice" | "review" | "exam" | "buffer";

export interface MethodStepDef {
  order: number;
  label: string;
  hint: string;
  minutes: number;
}

export interface MethodDef {
  id: string;
  nameAr: string;
  oneLineAr: string;
  subjectKinds: SubjectKind[];
  nodeKinds: PlanNodeKind[];
  /** 1 = واطية، 2 = متوسطة، 3 = عالية */
  energyCost: 1 | 2 | 3;
  baseMinutes: number;
  steps: MethodStepDef[];
  evidenceAr: string;
  avoidWhenAr: string;
}

export const METHOD_LIBRARY_VERSION = 1;

export const METHODS: MethodDef[] = [
  {
    id: "sq3r",
    nameAr: "SQ3R مبسّطة",
    oneLineAr:
      "اقلب، حوّل العناوين لأسئلة، اقرا وإنت بتدوّر على الإجابة، اقفل الكتاب واكتب، صحّح، راجع بعد يوم.",
    subjectKinds: ["narrative"],
    nodeKinds: ["lesson"],
    energyCost: 2,
    baseMinutes: 45,
    steps: [
      { order: 1, label: "اقلب صفحات الدرس ٣ دقايق", hint: "العناوين والصور والتواريخ والخرايط بس، من غير قراءة", minutes: 3 },
      { order: 2, label: "حوّل كل عنوان لسؤال", hint: "«ليه قامت الثورة؟» أحسن من «الثورة»", minutes: 5 },
      { order: 3, label: "اقرا وإنت بتدوّر على الإجابة", hint: "علّم على أي جملة فيها سبب أو نتيجة", minutes: 12 },
      { order: 4, label: "اقفل الكتاب واكتب اللي فهمته", hint: "الأسباب والنتائج والتواريخ بترتيبها، من غير ما تبص", minutes: 10 },
      { order: 5, label: "افتح الكتاب وصحّح الناقص", hint: "علّم على اللي نسيته، ده اللي هتراجعه", minutes: 5 },
      { order: 6, label: "راجع بعد يوم بسؤال امتحان", hint: "جاوب سؤال من امتحان قديم بالكتابة، بعدين قارن", minutes: 10 },
    ],
    evidenceAr:
      "الـ3R في SQ3R (قراءة، تسميع، مراجعة) عليها دليل (McDaniel, Howard & Einstein 2009)؛ الطقس الكامل دليله أضعف (Jairam & Kiewra 2013).",
    avoidWhenAr: "مادة تطبيقية زي البرمجة أو النحو، أو وقت أقل من ٣٠ دقيقة.",
  },
  {
    id: "rule-examples-recall",
    nameAr: "قاعدة → أمثلة → استرجاع",
    oneLineAr:
      "اقرا القاعدة ومثالها، اعمل أمثلة من عندك، اقفل وحل أسئلة، صحّح الغلط، راجعه بعد يوم.",
    subjectKinds: ["applied-language"],
    nodeKinds: ["lesson", "practice"],
    energyCost: 2,
    baseMinutes: 35,
    steps: [
      { order: 1, label: "اقرا القاعدة والمثال بتاعها", hint: "افهم ليه المثال طلع كده، مش تحفظ نص القاعدة", minutes: 5 },
      { order: 2, label: "اعمل ٣ أمثلة من عندك", hint: "جمل من كلامك اليومي على نفس القاعدة", minutes: 7 },
      { order: 3, label: "اقفل الكتاب وحل ١٠ أسئلة", hint: "لو مش عارف سيبها فاضية ومترجعش للكتاب", minutes: 10 },
      { order: 4, label: "صحّح وعلّم اللي غلطت فيه", hint: "الغلط هو اللي هتراجعه، مش اللي عرفت حله", minutes: 5 },
      { order: 5, label: "اشرح القاعدة بصوتك دقيقة", hint: "من غير ورق؛ لو وقفت يبقى دي الحتة الناقصة", minutes: 3 },
      { order: 6, label: "راجع الغلط بعد يوم", hint: "افتح بس الأسئلة اللي غلطت فيها وحلها تاني", minutes: 5 },
    ],
    evidenceAr:
      "الاختبار الذاتي والشرح الذاتي من أقوى الطرق (Dunlosky et al. 2013؛ Roediger & Karpicke 2006)، وإعادة القراءة من أضعفها.",
    avoidWhenAr: "وقت أقل من ٢٠ دقيقة، أو طاقة واطية جدًا.",
  },
  {
    id: "cards-spaced",
    nameAr: "كروت متباعدة",
    oneLineAr:
      "طلّع الكلمات اللي مش عارفها، اعمل كارت لكل واحدة، اختبر نفسك قبل ما تقلب، ورجّع الغلط بكرة والصح بعد ٣ أيام.",
    subjectKinds: ["language-vocab"],
    nodeKinds: ["lesson", "review"],
    energyCost: 1,
    baseMinutes: 30,
    steps: [
      { order: 1, label: "طلّع ١٠ كلمات من الدرس", hint: "الكلمات اللي مش عارفها بسرعة، من الفيديو أو الملزمة", minutes: 5 },
      { order: 2, label: "اعمل كارت لكل كلمة", hint: "الكلمة قدام، والمعنى وجملة من الدرس ورا", minutes: 8 },
      { order: 3, label: "اختبر نفسك قبل ما تقلب", hint: "شوف الكلمة، قول المعنى بصوت، بعدين اقلب", minutes: 5 },
      { order: 4, label: "الغلط بكرة والصح بعد ٣ أيام", hint: "اكتب التاريخ على الكارت عشان تعرف ترجّعه إمتى", minutes: 2 },
      { order: 5, label: "قاعدة الدرس: ١٠ جمل", hint: "اقرا القاعدة مرة واحدة، والباقي حل", minutes: 10 },
    ],
    evidenceAr: "التكرار المتباعد والاسترجاع من أعلى الطرق فايدة (Dunlosky et al. 2013؛ Cepeda et al. 2006).",
    avoidWhenAr: "مادة مفيهاش مفردات، أو مراجعة ليلة امتحان محتاجة تدريب على أسئلة.",
  },
  {
    id: "worked-fading",
    nameAr: "مثال شغال → عدّل → اكتب من غير ما تبص",
    oneLineAr:
      "شغّل المثال، غيّر فيه وتوقّع الناتج، رتّب حل متلخبط، اكتب الحل لوحدك، اشرحه سطر بسطر، واكتبه تاني بعد يوم.",
    subjectKinds: ["programming"],
    nodeKinds: ["lesson", "practice"],
    energyCost: 3,
    baseMinutes: 48,
    steps: [
      { order: 1, label: "شغّل الكود المثال", hint: "غيّر المدخلات وشوف الناتج بيتغير إزاي", minutes: 5 },
      { order: 2, label: "غيّر سطر وتوقّع الناتج", hint: "اكتب توقعك قبل ما تشغّل، بعدين قارن", minutes: 5 },
      { order: 3, label: "رتّب كود متلخبط", hint: "أسطر من الحل مبعترة، رتّبها من غير ما تكتب من الصفر", minutes: 8 },
      { order: 4, label: "اكتب الحل من غير ما تبص", hint: "اقفل المثال والملزمة واكتب الدالة لوحدك", minutes: 15 },
      { order: 5, label: "اشرح الكود سطر بسطر", hint: "ليه السطر ده موجود؟ لو مش عارف، ده اللي تراجعه", minutes: 5 },
      { order: 6, label: "بعد يوم اكتبه تاني", hint: "نفس المسألة من غير مساعدة، وقارن بالحل", minutes: 10 },
    ],
    evidenceAr:
      "التلاشي التدريجي للأمثلة المحلولة (worked-example fading) والمسائل الناقصة (Parsons problems) بيقللوا الحمل الإدراكي وبيبنوا حل مستقل (Sweller & Kalyuga؛ Parsons & Haden).",
    avoidWhenAr: "طاقة واطية جدًا، أو مفيش مثال محلول جاهز للدرس.",
  },
  {
    id: "blind-recall",
    nameAr: "استرجاع أعمى",
    oneLineAr: "من غير ما تفتح أي حاجة: اكتب كل اللي فاكره، افتح وصحّح، علّم الناقص، وحل ٥ أسئلة عليه.",
    subjectKinds: ["any"],
    nodeKinds: ["review", "lesson"],
    energyCost: 2,
    baseMinutes: 25,
    steps: [
      { order: 1, label: "اكتب كل اللي فاكره", hint: "٥ دقايق متواصلين، من غير ما تفتح أي حاجة", minutes: 5 },
      { order: 2, label: "افتح الدرس وصحّح", hint: "علّم بالأحمر كل حاجة نسيتها أو كتبتها غلط", minutes: 6 },
      { order: 3, label: "اكتب الناقص من غير ما تنقل", hint: "اقفل تاني واكتبه من دماغك، مش نسخ", minutes: 6 },
      { order: 4, label: "حل ٥ أسئلة على الناقص", hint: "أسئلة على الحتت اللي نسيتها بس", minutes: 8 },
    ],
    evidenceAr:
      "الاسترجاع قبل إعادة القراءة بيثبت أحسن (testing effect)، وإعادة القراءة بتحسّسك إنك عارف وإنت مش عارف (Roediger & Karpicke 2006).",
    avoidWhenAr: "أول مرة تشوف الدرس — الاسترجاع محتاج تعرّض سابق.",
  },
  {
    id: "interleaved-drill",
    nameAr: "تدريب متداخل",
    oneLineAr: "تدريب على أنواع مسائل مختلفة بالتبادل، مش نوع واحد ورا بعضه، مع تصحيح فوري.",
    subjectKinds: ["math", "programming"],
    nodeKinds: ["practice", "review"],
    energyCost: 3,
    baseMinutes: 40,
    steps: [
      { order: 1, label: "قسّم التدريب ٣ أنواع", hint: "اختار ٣ أنواع مسائل من الدرس أو الوحدة", minutes: 3 },
      { order: 2, label: "حل ٢ من كل نوع بالتبادل", hint: "متخلّصش نوع كامل ورا بعضه؛ بدّل كل مسألتين", minutes: 18 },
      { order: 3, label: "صحّح فورًا وعلّم سبب الغلط", hint: "السبب أهم من الإجابة: قراءة غلط؟ قاعدة ناقصة؟", minutes: 9 },
      { order: 4, label: "أعد النوع اللي غلطت فيه أكتر", hint: "٣ مسائل على النوع ده بس، آخر الجلسة", minutes: 10 },
    ],
    evidenceAr:
      "التداخل بين الأنواع بيتفوق على التدريب المركّز في الرياضيات والمسائل المتشابهة (Rohrer & Taylor 2007).",
    avoidWhenAr: "لسه بتتعلم نوع واحد لأول مرة — التداخل بعد ما تعرف الأساس.",
  },
  {
    id: "feynman",
    nameAr: "اشرح بصوتك",
    oneLineAr: "اشرح الدرس بصوتك كأنك بتشرح لزميل، وكل حتة وقفت فيها هي اللي ترجع لها.",
    subjectKinds: ["any"],
    nodeKinds: ["lesson", "review"],
    energyCost: 2,
    baseMinutes: 20,
    steps: [
      { order: 1, label: "اشرح الدرس بصوتك دقيقتين", hint: "من غير ورق ومن غير ما تبص للدرس", minutes: 2 },
      { order: 2, label: "علّم الحتت اللي وقفت فيها", hint: "كل وقفة = فجوة، اكتبها في سطر", minutes: 3 },
      { order: 3, label: "ارجع للدرس على الفجوات بس", hint: "متقراش الدرس كله، الحتت اللي وقفت فيها بس", minutes: 8 },
      { order: 4, label: "اشرح تاني من غير وقفة", hint: "نفس الشرح، المرة دي لازم تخلصه من غير ما تقف", minutes: 3 },
      { order: 5, label: "اكتب الشرح في ٥ سطور", hint: "ده الملخص اللي هتراجعه قبل الامتحان", minutes: 4 },
    ],
    evidenceAr: "الشرح الذاتي (self-explanation) من الطرق اللي عليها دليل في الفهم والاحتفاظ (Dunlosky et al. 2013).",
    avoidWhenAr: "وقت طويل متاح ومحتاج تغطية درس جديد.",
  },
  {
    id: "quick-scan",
    nameAr: "مسح سريع + أسئلة",
    oneLineAr: "وقت ضيق: امسح العناوين والأسئلة، اقرا الحتت اللي عليها أسئلة بس، وجاوب.",
    subjectKinds: ["any"],
    nodeKinds: ["lesson", "review"],
    energyCost: 1,
    baseMinutes: 15,
    steps: [
      { order: 1, label: "امسح العناوين والأسئلة", hint: "٣ دقايق: عناوين، كلمات مفتاحية، وأي أسئلة في آخر الدرس", minutes: 3 },
      { order: 2, label: "اقرا الحتت اللي عليها أسئلة بس", hint: "متقراش بالترتيب؛ اقرا اللي هيتسأل عنه", minutes: 7 },
      { order: 3, label: "جاوب الأسئلة بالكتابة", hint: "إجابات قصيرة، سطر لكل سؤال", minutes: 5 },
    ],
    evidenceAr: "طريقة إنقاذ للوقت الضيق مش طريقة تعلّم كاملة — بتحمي من صفر تغطية، مش بتغني عن جلسة كاملة.",
    avoidWhenAr: "لو فيه وقت كافي أو الدرس جديد تمامًا.",
  },
];

export function getMethod(id: string): MethodDef | null {
  for (const m of METHODS) if (m.id === id) return m;
  return null;
}

export function methodsFor(nodeKind: PlanNodeKind, subjectKind: SubjectKind): MethodDef[] {
  return METHODS.filter(
    (m) =>
      m.nodeKinds.indexOf(nodeKind) >= 0 &&
      (m.subjectKinds.indexOf("any") >= 0 || m.subjectKinds.indexOf(subjectKind) >= 0),
  );
}
