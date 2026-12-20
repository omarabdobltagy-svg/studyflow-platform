/**
 * طرق الطالب نفسه — بيكتبها أو يحكيها، والسيرفر بيخزنها ويحوّلها لخطوات.
 *
 * مفيش اختراع: الخطوات اللي بتيجي من كلامه هي كلامه، واللي بتيجي من الطرق
 * التسعة هي خطوات المكتبة نفسها. سقف أربع خطوات، وكل خطوة ليها دقايق.
 */

import type { MethodStepDef, PlanNodeKind } from "./methods";

export interface CustomMethodDef {
  id: string;
  nameAr: string;
  steps: MethodStepDef[];
  /** «any» معناها كل المواد؛ أو أسماء مواد بعينها. */
  subjectKinds: string[];
  nodeKinds: PlanNodeKind[];
  createdAt: string;
  updatedAt: string;
}

export const CUSTOM_METHOD_MAX_STEPS = 4;
export const CUSTOM_METHOD_CAP = 12;

const AR_DIGITS: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

const toLatinDigits = (text: string) => text.replace(/[٠-٩]/g, (d) => AR_DIGITS[d] ?? d);
const stripDiacritics = (text: string) => text.replace(/[\u064B-\u0652\u0670\u0640]/g, "");

export function customTotalMinutes(def: { steps: MethodStepDef[] }): number {
  return def.steps.reduce((sum, step) => sum + (Number(step.minutes) || 0), 0);
}

/** Four steps at most, each with a label and minutes. Anything else is refused. */
export function normalizeCustomSteps(input: unknown): MethodStepDef[] | null {
  if (!Array.isArray(input)) return null;
  const steps: MethodStepDef[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { label?: unknown; hint?: unknown; minutes?: unknown };
    const label = String(row.label ?? "").replace(/\s+/g, " ").trim().slice(0, 90);
    if (!label) continue;
    const hint = String(row.hint ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
    const minutes = Math.round(Number(row.minutes));
    steps.push({
      order: steps.length + 1,
      label,
      hint,
      minutes: Number.isFinite(minutes) ? Math.min(120, Math.max(1, minutes)) : 5,
    });
    if (steps.length === CUSTOM_METHOD_MAX_STEPS) break;
  }
  if (steps.length === 0) return null;
  return steps;
}

export function normalizeCustomName(raw: unknown, fallback: string): string {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 48);
  return name || fallback;
}

/**
 * «اضغطها»: نفس خطواته، بدقايق أقل. مفيش خطوة بتتشال — اللي بيتغيّر الوقت بس.
 */
export function compressCustomSteps(steps: MethodStepDef[], targetMinutes: number): MethodStepDef[] {
  const total = steps.reduce((sum, step) => sum + step.minutes, 0);
  if (targetMinutes >= total || total === 0) return steps;
  const target = Math.max(steps.length, Math.round(targetMinutes));
  const factor = target / total;
  let used = 0;
  return steps.map((step, index) => {
    const last = index === steps.length - 1;
    const scaled = last ? Math.max(1, target - used) : Math.max(1, Math.round(step.minutes * factor));
    used += scaled;
    return { ...step, minutes: scaled };
  });
}

/** A custom method stands in for a card when it was written for that subject and kind. */
export function customFitsNode(
  def: CustomMethodDef,
  subjectName: string | null | undefined,
  nodeKind: string,
): boolean {
  const kinds = def.nodeKinds ?? [];
  if (kinds.length > 0 && !kinds.includes(nodeKind as PlanNodeKind)) return false;
  const subjects = def.subjectKinds ?? [];
  if (subjects.length === 0) return true;
  if (subjects.includes("any")) return true;
  const subject = (subjectName ?? "").trim();
  return subjects.some((s) => s.trim() === subject);
}

/** His own methods outrank the library: the newest one that fits the card wins. */
export function pickCustomFor(
  list: CustomMethodDef[] | undefined,
  subjectName: string | null | undefined,
  nodeKind: string,
): CustomMethodDef | null {
  if (!list || list.length === 0) return null;
  const fitting = list.filter((def) => customFitsNode(def, subjectName, nodeKind));
  if (fitting.length === 0) return null;
  return [...fitting].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0] ?? null;
}

const CONNECTORS =
  /(?:^|[\s،؛.])(?:وبعد(?:ين|ها| كده| ذلك)?|بعد(?:ين|ها| كده| ذلك)?|ثم|و\s?بعد|كمان|وأخيرًا|وأخيرا|اخيرًا|أخيرًا)(?=[\s،؛.]|$)/g;

/**
 * من العامية لخطوات: بيقسّم كلامه على الوصلات اللي هو نفسه كتبها (وبعدين،
 * بعدها، ثم، فاصلة، سطر جديد، ترقيم)، وبيسيب الخطوة زي ما هي. مفيش زيادة.
 */
export function draftStepsFromText(text: string, budgetMinutes: number): MethodStepDef[] {
  const clean = stripDiacritics(toLatinDigits(String(text ?? ""))).replace(/\r/g, "");
  const byLine = clean.split(/\n+/).flatMap((line) => line.split(CONNECTORS));
  const clauses = byLine
    .map((part) =>
      part
        .replace(/^\s*(?:\d+|[أا]ول(?:ا|اً)?|تان?ي(?:ا|اً)?|ثالث(?:ا|اً)?|رابع(?:ا|اً)?)\s*[).\-:،]?\s*/, "")
        .replace(/^[\s،؛.\-]+|[\s،؛.\-]+$/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((part) => part.length > 1);

  let steps = clauses;
  if (steps.length > CUSTOM_METHOD_MAX_STEPS) {
    steps = [...steps.slice(0, CUSTOM_METHOD_MAX_STEPS - 1), steps.slice(CUSTOM_METHOD_MAX_STEPS - 1).join(" و")];
  }
  if (steps.length === 0) return [];
  if (steps.length === 1) {
    steps = [steps[0], "اقفل المصدر وسمّع اللي فهمته", "راجع الناقص"];
  }
  const budget = Math.max(steps.length, Math.round(budgetMinutes) || 20);
  const weights = steps.map((step) => Math.max(6, step.length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let used = 0;
  return steps.map((label, index) => {
    const last = index === steps.length - 1;
    const minutes = last ? Math.max(1, budget - used) : Math.max(1, Math.round((weights[index] / totalWeight) * budget));
    used += minutes;
    return { order: index + 1, label: label.slice(0, 90), hint: "", minutes };
  });
}

/** One tap from the library: his subject and time, the best-fitting method's own steps. */
export function draftFromLibrarySteps(steps: MethodStepDef[], budgetMinutes: number): MethodStepDef[] {
  return compressCustomSteps(
    steps.slice(0, CUSTOM_METHOD_MAX_STEPS).map((step, index) => ({ ...step, order: index + 1 })),
    budgetMinutes,
  );
}

/**
 * المسار التاني: بيحكي بالعامية، والمنصة بترجّعله خطوات مرتبة.
 *
 * بيتنادى على موديل المنصة نفسه؛ ولو الموديل رجّع كلام مش JSON أو اتأخر،
 * اللي بيرجعله هو تقسيم كلامه زي ما هو (draftStepsFromText) — مفيش خطوة
 * متألّفة من غير كلامه.
 */
export async function aiDraftSteps(
  runner: { run: (model: string, options: { messages: { role: "system" | "user"; content: string }[]; max_tokens?: number }) => Promise<unknown> },
  model: string,
  input: { descriptionAr: string; minutes: number; subjectName?: string },
): Promise<{ nameAr: string; steps: MethodStepDef[] } | null> {
  const system = [
    "إنت بتحوّل وصف طالب مصري لطريقة مذاكرة بصيغة JSON بس، من غير أي كلام حوالينها.",
    "الشكل المطلوب: {\"nameAr\":\"اسم قصير للطريقة\",\"steps\":[{\"label\":\"الخطوة\",\"hint\":\"سطر توضيحي قصير\",\"minutes\":رقم}]}",
    "قواعد: من خطوتين لـ٤ خطوات، مجموع الدقايق قريب من الوقت المتاح، ممنوع تذكر كتاب أو ملزمة أو اسم مدرس، واللغة مصرية بسيطة.",
  ].join("\n");
  const user = [
    `الوقت المتاح: ${input.minutes} دقيقة.`,
    input.subjectName ? `المادة: ${input.subjectName}.` : "",
    `كلام الطالب: ${input.descriptionAr}`,
  ]
    .filter(Boolean)
    .join("\n");
  let raw: unknown;
  try {
    raw = await runner.run(model, {
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      max_tokens: 700,
    });
  } catch {
    return null;
  }
  const text = extractText(raw);
  if (!text) return null;
  const json = firstJsonObject(text);
  if (!json) return null;
  const steps = normalizeCustomSteps((json as { steps?: unknown }).steps);
  if (!steps || steps.length < 1) return null;
  return { nameAr: normalizeCustomName((json as { nameAr?: unknown }).nameAr, "طريقتك"), steps };
}

function extractText(raw: unknown): string | null {
  if (typeof raw === "string") return raw;
  if (!raw || typeof raw !== "object") return null;
  const row = raw as { response?: unknown; result?: { response?: unknown }; choices?: { message?: { content?: unknown } }[] };
  if (typeof row.response === "string") return row.response;
  if (typeof row.result?.response === "string") return row.result.response;
  const choice = row.choices?.[0]?.message?.content;
  return typeof choice === "string" ? choice : null;
}

function firstJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
