/* Real lesson durations, from the platforms own numbers and nothing else.
 *
 * One source only: Bassthalk lecture items, where each item carries its own
 * «٥٣ دقيقة». The Englishawy index is deliberately NOT used: its HH:MM:SS is
 * the sum of five parts and two of them are homework solutions («حل واجب»),
 * which Omar does not study. The platform gives no per-part duration, so the
 * honest answer there is no number at all, not a number inflated by homework.
 * A lesson with no entry here has NO duration, and the UI draws no time for
 * it at all: no placeholder, no zero, no invented thirty minutes.
 */

export const LESSON_DURATION_MIN: Record<string, number> = {
  "الاسلوب الخبري والانشائي": 60,
  "الاسماء الخمسه": 53,
  "الايجاز والاطناب": 43,
  "البدل": 129,
  "التاء المربوطه والمفتوحه": 68,
  "التشبيه": 33,
  "العطف": 86,
  "المجاز المرسل والكنايه": 42,
  "المحسنات الطباق والمقابله والجناس": 28,
  "الممنوع من الصرف وعلل منعه": 80,
  "النعت": 84,
  "الهمزه المتطرفه": 68,
  "الهمزه المتوسطه": 48,
  "همزه القطع والوصل": 54,
};

export const LESSON_DURATION_SOURCE: Record<string, string> = {
  "الاسلوب الخبري والانشائي": "bassthalk:1",
  "الاسماء الخمسه": "bassthalk:1",
  "الايجاز والاطناب": "bassthalk:7",
  "البدل": "bassthalk:9",
  "التاء المربوطه والمفتوحه": "bassthalk:10",
  "التشبيه": "bassthalk:4",
  "العطف": "bassthalk:13",
  "المجاز المرسل والكنايه": "bassthalk:9",
  "المحسنات الطباق والمقابله والجناس": "bassthalk:11",
  "الممنوع من الصرف وعلل منعه": "bassthalk:5",
  "النعت": "bassthalk:8",
  "الهمزه المتطرفه": "bassthalk:10",
  "الهمزه المتوسطه": "bassthalk:7",
  "همزه القطع والوصل": "bassthalk:6",
};

/** The comparison key: no tashkeel, one alef, one ya, no punctuation, and the
 *  «بلاغة:» / «نحو:» prefix dropped so a skill matches its own lesson title. */
export function durationKey(title: string): string {
  return (title || "")
    .replace(/[\u0617-\u061A\u064B-\u0652]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/^[^:]{2,12}:\s*/, "")
    .replace(/[^\w\u0621-\u064A ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * تقدير مشتق، لما المنصة ما ادّتش مدة.
 *
 * القاعدة اللي فوق بتقول «مفيش رقم مخترع». الرقم اللي بيتولد هنا مش مدة من
 * المنصة، ومش بيتقدم كإنه كده: بيطلع موسوم `derived`، والشاشة بتكتبه «حوالي
 * … (تقدير)». أساسه حقيقي: وسيط مدد الدروس اللي إحنا عارفينها فعلًا، مضروب في
 * عدد الدروس اللي الكارت بيغطيها (أو نص عدد مهاراته لما الدروس مش مربوطة).
 * كارت ملوش دروس ولا مهارات بيرجع `null` — «مش معروف»، مش صفر.
 */
export function medianKnownLessonMinutes(): number | null {
  const values = Object.values(LESSON_DURATION_MIN)
    .filter((minutes) => minutes > 0)
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  return values[Math.floor(values.length / 2)];
}

export function derivedLessonMinutes(input: {
  subjectName?: string | null;
  skillCount: number;
  lessonCount: number;
}): number | null {
  const lessonCount = Math.max(0, Math.floor(input.lessonCount || 0));
  const skillCount = Math.max(0, Math.floor(input.skillCount || 0));
  if (lessonCount === 0 && skillCount === 0) return null;
  const per = medianKnownLessonMinutes();
  if (per === null) return null;
  const units = lessonCount > 0 ? lessonCount : Math.max(1, Math.ceil(skillCount / 2));
  return Math.max(15, Math.min(90, Math.round(per * units)));
}

/** The platform's own minutes for this lesson, or null when it never gave one. */
export function lessonDurationMin(...titles: (string | null | undefined)[]): number | null {
  for (const title of titles) {
    if (!title) continue;
    const key = durationKey(title.split(" — ")[0] || title);
    const hit = LESSON_DURATION_MIN[key];
    if (typeof hit === "number" && hit > 0) return hit;
  }
  return null;
}
