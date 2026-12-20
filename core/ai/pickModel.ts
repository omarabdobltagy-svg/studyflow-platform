/**
 * اختيار الموديل لكل مهمة — قرار عمر ٢٠ ديسمبر ٢٠٢٦.
 *
 * المهام الثقيلة (خطة/شرح/محتوى عربي/تصحيح) → Hydrogen، والباقي (استخراج/تصنيف/
 * مطابقة/تطبيع/صور) → Qwen على Workers AI عبر الـ`env.AI` binding.
 * السلسلة عند الفشل: الأساسي → التاني → gemini-3.5-flash-lite.
 *
 * معرّفات الموديلات بتتقرا من البيئة، مش مكتوبة هنا: معرّف Hydrogen لسه
 * ما اتأكدش من `v1beta/models`، ومش هنخترع واحد. لو المفتاح مش موجود،
 * Hydrogen بيخرج من السلسلة وQwen يبقى الأساسي.
 */

export type AiTask =
  | "plan"
  | "explain"
  | "arabic-content"
  | "grade"
  | "extract"
  | "classify"
  | "match"
  | "normalize"
  | "vision";

export type AiEnv = {
  /** معرّف Hydrogen من `GEMINI_MODEL`، أو null لو المفتاح مش مسجّل. */
  hydrogen?: string | null;
  /** معرّف Qwen على Workers AI. */
  qwen?: string;
  /** آخر حل. */
  lite?: string;
};

export const QWEN_DEFAULT = "@cf/qwen/qwen3.8-27b";
export const LITE_DEFAULT = "gemini-3.5-flash-lite";

const HEAVY: readonly AiTask[] = ["plan", "explain", "arabic-content", "grade"];

export function isHeavyTask(task: AiTask): boolean {
  return HEAVY.includes(task);
}

export type Pick = { primary: string; chain: string[] };

/**
 * السلسلة من غير تكرار، وبنفس الترتيب: الأساسي، وبعده التاني، وبعده lite.
 */
export function pickModel(task: AiTask, env: AiEnv = {}): Pick {
  const qwen = env.qwen || QWEN_DEFAULT;
  const lite = env.lite || LITE_DEFAULT;
  const hydrogen = env.hydrogen || null;

  const order = isHeavyTask(task)
    ? [hydrogen, qwen, lite]
    : [qwen, hydrogen, lite];

  const chain = order.filter((m): m is string => Boolean(m));
  const deduped = chain.filter((m, i) => chain.indexOf(m) === i);
  return { primary: deduped[0], chain: deduped };
}
