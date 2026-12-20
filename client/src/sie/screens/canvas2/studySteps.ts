/**
 * How a subject is studied, step by step — the method that sits beside the card.
 *
 * These are not the lesson's sources: they are the method the student works
 * through for that subject. History is SQ3R, Arabic is rule → examples →
 * recall, English is word cards plus grammar drills, programming is a running
 * example, then change it, then write it from memory. Each subject carries its
 * own six steps, and a step that is ticked stays ticked on this device.
 *
 * The data is the catalogue's own (`subject → method, steps[]`); nothing here is
 * invented. A subject that is not in the table has no steps and no branch.
 */
export type StudyStep = { order: number; label: string; hint?: string; minutes?: number };
export type StudyMethod = { method: string; steps: StudyStep[] };

export const STUDY_STEPS: Record<string, StudyMethod> = {
  "اللغة العربية": {
    method: "قاعدة → أمثلة → استرجاع",
    steps: [
      { order: 1, label: "اقرا القاعدة والمثال بتاعها", hint: "افهم ليه المثال طلع كده، مش تحفظ نص القاعدة", minutes: 5 },
      { order: 2, label: "اعمل ٣ أمثلة من عندك", hint: "جمل من كلامك اليومي على نفس القاعدة", minutes: 7 },
      { order: 3, label: "اقفل الكتاب وحل ١٠ أسئلة", hint: "لو مش عارف سيبها فاضية ومترجعش للكتاب", minutes: 10 },
      { order: 4, label: "صحّح وعلّم اللي غلطت فيه", hint: "الغلط هو اللي هتراجعه، مش اللي عرفت حله", minutes: 5 },
      { order: 5, label: "اشرح القاعدة بصوتك دقيقة", hint: "من غير ورق؛ لو وقفت يبقى دي الحتة الناقصة", minutes: 3 },
      { order: 6, label: "راجع الغلط بعد يوم", hint: "افتح بس الأسئلة اللي غلطت فيها وحلها تاني", minutes: 5 },
    ],
  },
  "اللغة الإنجليزية": {
    method: "كروت الكلمات + تدريب القواعد",
    steps: [
      { order: 1, label: "طلّع ١٠ كلمات من الدرس", hint: "الكلمات اللي مش عارفها بسرعة، من الفيديو أو الملزمة", minutes: 5 },
      { order: 2, label: "اعمل كارت لكل كلمة", hint: "الكلمة قدام، والمعنى وجملة من الدرس ورا", minutes: 8 },
      { order: 3, label: "اختبر نفسك قبل ما تقلب", hint: "شوف الكلمة، قول المعنى بصوت، بعدين اقلب", minutes: 5 },
      { order: 4, label: "الغلط بكرة والصح بعد ٣ أيام", hint: "اكتب التاريخ على الكارت عشان تعرف ترجّعه إمتى", minutes: 2 },
      { order: 5, label: "قاعدة الدرس: ١٠ جمل", hint: "اقرا القاعدة مرة واحدة، والباقي حل", minutes: 10 },
      { order: 6, label: "قطعة قراءة في ١٠ دقايق", hint: "اقرا السؤال الأول، وبعدين دوّر على إجابته في القطعة", minutes: 10 },
    ],
  },
  "التاريخ": {
    method: "SQ3R مبسّطة للتاريخ",
    steps: [
      { order: 1, label: "اقلب صفحات الدرس ٣ دقايق", hint: "العناوين والصور والتواريخ والخرايط بس، من غير قراءة", minutes: 3 },
      { order: 2, label: "حوّل كل عنوان لسؤال", hint: "«ليه قامت الثورة؟» أحسن من «الثورة»", minutes: 5 },
      { order: 3, label: "اقرا وإنت بتدوّر على الإجابة", hint: "علّم على أي جملة فيها سبب أو نتيجة", minutes: 12 },
      { order: 4, label: "اقفل الكتاب واكتب اللي فهمته", hint: "الأسباب والنتائج والتواريخ بترتيبها، من غير ما تبص", minutes: 10 },
      { order: 5, label: "افتح الكتاب وصحّح الناقص", hint: "علّم على اللي نسيته، ده اللي هتراجعه", minutes: 5 },
      { order: 6, label: "راجع بعد يوم بسؤال امتحان", hint: "جاوب سؤال من امتحان قديم بالكتابة، بعدين قارن", minutes: 10 },
    ],
  },
  "البرمجة والذكاء الاصطناعي": {
    method: "مثال شغال، عدّل، اكتب من غير ما تبص",
    steps: [
      { order: 1, label: "شغّل الكود المثال", hint: "غيّر المدخلات وشوف الناتج بيتغير إزاي", minutes: 5 },
      { order: 2, label: "غيّر سطر وتوقّع الناتج", hint: "اكتب توقعك قبل ما تشغّل، بعدين قارن", minutes: 5 },
      { order: 3, label: "رتّب كود متلخبط", hint: "أسطر من الحل مبعترة، رتّبها من غير ما تكتب من الصفر", minutes: 8 },
      { order: 4, label: "اكتب الحل من غير ما تبص", hint: "اقفل المثال والملزمة واكتب الدالة لوحدك", minutes: 15 },
      { order: 5, label: "اشرح الكود سطر بسطر", hint: "ليه السطر ده موجود؟ لو مش عارف، ده اللي تراجعه", minutes: 5 },
      { order: 6, label: "بعد يوم اكتبه تاني", hint: "نفس المسألة من غير مساعدة، وقارن بالحل", minutes: 10 },
    ],
  },
};

export function studyMethodFor(subject: string | undefined): StudyMethod | null {
  if (!subject) return null;
  return STUDY_STEPS[subject] ?? null;
}

/* ---- what he has ticked, on this device ---- */
const KEY = "mehwar:study-steps";

type Ticked = Record<string, number[]>;

function readAll(): Ticked {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Ticked) : {};
  } catch {
    return {};
  }
}

export function tickedFor(nodeId: string): number[] {
  return readAll()[nodeId] ?? [];
}

export function toggleTicked(nodeId: string, order: number): number[] {
  const all = readAll();
  const mine = new Set(all[nodeId] ?? []);
  if (mine.has(order)) mine.delete(order);
  else mine.add(order);
  all[nodeId] = [...mine];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the step still toggles for this render */
  }
  return all[nodeId];
}
