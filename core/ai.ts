import { z } from "zod";
import { hasFabricatedNumber, numbersInPlan } from "./reasonGuard";
import { assertCalmEgyptianCopy } from "./llm";

/**
 * The model's job on this product is narrow on purpose.
 *
 * The deterministic planner owns dates, caps and which step exists: those are
 * rules, and a model must never invent a lesson, a date or a minute count. What
 * the model adds is the reading of the student's own week: which step to start
 * with on a given day, why, and one line for the day. Every field it returns is
 * checked against the real plan before it is shown, and anything that does not
 * match is dropped instead of displayed.
 */

export interface BriefNode {
  id: string;
  title: string;
  subject: string;
  minutes: number;
  kind: string;
  examInDays: number | null;
}

export interface BriefDay {
  date: string;
  label: string;
  capMin: number;
  nodes: BriefNode[];
}

export interface BriefInput {
  todayIso: string;
  mode: string;
  capMin: number;
  examDates: { subject: string; dateIso: string | null }[];
  days: BriefDay[];
}

const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  order: z.array(z.string()).default([]),
  focus: z.string().max(160).default(""),
});

const ReasonSchema = z.object({
  nodeId: z.string().min(1),
  text: z.string().min(1).max(220),
});

export const BriefSchema = z.object({
  summary: z.string().min(1).max(320),
  days: z.array(DaySchema).default([]),
  reasons: z.array(ReasonSchema).default([]),
});

export type PlanBrief = z.infer<typeof BriefSchema>;

/**
 * Reasoning effort, as the model defines it.
 *
 * @cf/qwen/qwen3.8-27b accepts exactly three levels — low, medium, xhigh — with
 * xhigh as its default. We never send `low`: a wrong answer costs the student
 * more than a slower one. The product's four-step ladder maps onto what the
 * model actually offers, which is why high and extra high both land on xhigh.
 */
export type ReasoningEffort = "low" | "medium" | "xhigh";

export interface AiRunner {
  run(
    model: string,
    options: {
      messages: { role: "system" | "user" | "assistant"; content: string }[];
      max_tokens?: number;
      reasoning_effort?: ReasoningEffort;
    },
  ): Promise<unknown>;
}

/**
 * The default model is chosen for Arabic, not for size.
 *
 * Meta's own model card for Llama 3.3 lists eight supported languages and Arabic
 * is not one of them; it also says the model is not recommended for unsupported
 * languages, so the Arabic it writes sits outside its stated competence. Qwen
 * is the model the owner picked for Arabic. env.AI_MODEL still overrides this,
 * so switching needs a deploy variable and no code change.
 */
/**
 * qwen3.8-27b is a reasoning model: on the real week payload it spends the whole
 * token budget thinking and returns empty content, or takes 35s. Measured on the
 * same 7.8KB payload: gpt-oss-120b 17.5s and 17.8s with valid JSON, llama-3.1-8b
 * 8.9s. This one keeps the Arabic and answers in under twenty seconds.
 */
export const DEFAULT_AI_MODEL = "@cf/openai/gpt-oss-120b";

/**
 * The week brief is a long answer: fourteen days of ordering plus reasons, so it
 * is written by the model that answers it as JSON at a predictable speed. The
 * small fast model returned markdown prose instead of JSON on the same payload,
 * which the checks in acceptBrief correctly refused.
 */
export const BRIEF_MODEL = "@cf/openai/gpt-oss-120b";

/** The prompt is Arabic, terse, and carries the plan as data, never as prose. */
export function buildBriefMessages(input: BriefInput): { role: "system" | "user"; content: string }[] {
  const system = [
    "إنت مساعد تخطيط دراسي لطالب بكالوريا مصري.",
    "هتستلم خطة أسبوع جاهزة كـ JSON، ومطلوب منك تقراها وتكتب بلغة مصرية هادية.",
    "قواعد صارمة:",
    "1) ممنوع تخترع خطوة أو مادة أو تاريخ أو عدد دقايق. استخدم بس الـ id اللي في الخطة.",
    "2) الترتيب اللي ترجعه لكل يوم لازم يكون نفس مجموعة الـ id بتاعة اليوم ده بالظبط.",
    "3) ممنوع أي لوم أو تأنيب أو كلام عن الفشل. جمل قصيرة، عملية، وهادية.",
    "4) لو مش متأكد، سيب الحقل فاضي بدل ما تخترع.",
    "5) نص السبب (reasons) جملة حقائق من الخطة بس: نوع الجلسة، ومدتها لو موجودة، والمصدر، وقرب الامتحان لو موجود. ممنوع أي نسبة مئوية أو رقم متوقع أو كلام عن وقت موفَّر.",
    "مثال ممنوع: «المراجعة بتغطي 92% منها وبتوفرلك 20 دقيقة».",
    "مثال مسموح: «شفت الدروس دي قبل كده، فجبتلك مراجعة مع أ. محمد صلاح مدتها 40 دقيقة».",
    "6) حقول reasons لأهم عنصرين أو ثلاثة في اليوم بس. ممنوع تكتب سبب لكل عنصر، الرد بيبقى طويل وبيتقطع.",
    'رجّع JSON بس بالشكل ده: {"summary": string, "days": [{"date": string, "order": [nodeId], "focus": string}], "reasons": [{"nodeId": string, "text": string}]}',
  ].join("\n");

  const user = JSON.stringify({
    today: input.todayIso,
    mode: input.mode,
    dailyCapMinutes: input.capMin,
    exams: input.examDates,
    days: input.days,
  });

  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/** Models wrap JSON in prose or fences; take the object, or nothing. */
export function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]! : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}


/**
 * Answers arrive wrapped: a classic `{response: "..."}` or an OpenAI-style
 * `{choices:[{message:{content:"..."}}]}`, sometimes inside a fence. Peel until
 * the object that actually has a summary, or give up and let the checks decide.
 */
export function unwrapAnswer(raw: unknown): unknown {
  let current = raw;
  for (let depth = 0; depth < 3; depth += 1) {
    const obj = current as {
      summary?: unknown;
      response?: unknown;
      choices?: { message?: { content?: unknown } }[];
    } | null;
    if (obj && typeof obj === "object" && typeof obj.summary === "string") return obj;
    const inner =
      typeof obj?.response === "string"
        ? obj.response
        : typeof obj?.choices?.[0]?.message?.content === "string"
          ? obj.choices[0]!.message!.content
          : null;
    if (!inner) return current;
    current = extractJson(inner) ?? inner;
  }
  return current;
}

export interface AcceptedBrief {
  summary: string;
  days: { date: string; order: string[]; focus: string }[];
  reasons: { nodeId: string; text: string }[];
  dropped: { days: number; reasons: number };
}

/**
 * Keep only what the real plan supports: a day's order must be a permutation of
 * that day's own steps, a reason must belong to a real step, and every sentence
 * must pass the calm-voice contract.
 */
/**
 * A good answer with one over-long sentence used to be thrown away whole: the
 * schema capped every string, so a focus line of 200 characters failed the parse
 * and the student got the fallback. Shape it first, then judge it.
 */
function normalizeBrief(raw: unknown): unknown {
  const record = (raw ?? {}) as Record<string, unknown>;
  const clip = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const days = Array.isArray(record.days) ? record.days : [];
  const reasons = Array.isArray(record.reasons) ? record.reasons : [];
  return {
    summary: clip(record.summary, 320),
    days: days
      .filter((day) => day && typeof day === "object")
      .map((day) => {
        const entry = day as Record<string, unknown>;
        return {
          date: typeof entry.date === "string" ? entry.date.trim() : "",
          order: Array.isArray(entry.order) ? entry.order.filter((id): id is string => typeof id === "string") : [],
          focus: clip(entry.focus, 160),
        };
      })
      .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date)),
    reasons: reasons
      .filter((reason) => reason && typeof reason === "object")
      .map((reason) => {
        const entry = reason as Record<string, unknown>;
        return {
          nodeId: typeof entry.nodeId === "string" ? entry.nodeId : "",
          text: clip(entry.text, 220),
        };
      })
      .filter((reason) => reason.nodeId.length > 0 && reason.text.length > 0),
  };
}

export function acceptBrief(raw: unknown, input: BriefInput): AcceptedBrief | null {
  const parsed = BriefSchema.safeParse(normalizeBrief(raw));
  if (!parsed.success) return null;

  const dayByDate = new Map(input.days.map((day) => [day.date, day]));
  // The numbers a sentence may use: what the plan already says.
  const allowedNumbers = numbersInPlan([
    input.capMin,
    ...input.days.flatMap((day) => [
      day.capMin,
      ...day.nodes.flatMap((node) => [node.title, node.minutes, node.examInDays ?? ""]),
    ]),
  ]);
  const nodeIds = new Set(input.days.flatMap((day) => day.nodes.map((node) => node.id)));

  const days: AcceptedBrief["days"] = [];
  let droppedDays = 0;
  for (const day of parsed.data.days) {
    const real = dayByDate.get(day.date);
    if (!real) {
      droppedDays += 1;
      continue;
    }
    const wanted = day.order.filter((id) => real.nodes.some((node) => node.id === id));
    const complete = wanted.length === real.nodes.length && new Set(wanted).size === real.nodes.length;
    let focus = "";
    if (day.focus) {
      try {
        focus = assertCalmEgyptianCopy(day.focus);
      } catch {
        focus = "";
      }
    }
    if (!complete && !focus) {
      droppedDays += 1;
      continue;
    }
    days.push({ date: day.date, order: complete ? wanted : real.nodes.map((node) => node.id), focus });
  }

  const reasons: AcceptedBrief["reasons"] = [];
  let droppedReasons = 0;
  for (const reason of parsed.data.reasons) {
    if (!nodeIds.has(reason.nodeId)) {
      droppedReasons += 1;
      continue;
    }
    try {
      const calm = assertCalmEgyptianCopy(reason.text);
      // A reason is a sentence of facts. Any invented precision is dropped here,
      // once, before it can reach any screen.
      if (hasFabricatedNumber(calm, allowedNumbers)) {
        droppedReasons += 1;
        continue;
      }
      reasons.push({ nodeId: reason.nodeId, text: calm });
    } catch {
      droppedReasons += 1;
    }
  }

  let summary = "";
  try {
    summary = assertCalmEgyptianCopy(parsed.data.summary);
  } catch {
    summary = "";
  }
  if (!summary && days.length === 0 && reasons.length === 0) return null;

  return { summary, days, reasons, dropped: { days: droppedDays, reasons: droppedReasons } };
}

export type BriefResult =
  | { ok: true; model: string; brief: AcceptedBrief; rawChars: number }
  | { ok: false; code: "no_runner" | "timeout" | "error" | "junk" | "truncated"; messageAr: string; detail?: string };

/**
 * How long the model gets before the app falls back to its own reading.
 *
 * Twelve seconds was too short for the real brief: the prompt carries the week,
 * the gaps and the exams, and the model answered after the timer had already
 * given up, so every student got the fallback sentence and never the model's
 * reading. A Worker may wait up to thirty seconds on a subrequest; twenty-five
 * leaves room for the plan work around it.
 */
const TIMEOUT_MS = 28_000;

/** Run the model, then keep only what the plan can stand behind. */
export async function runBrief(
  runner: AiRunner | null | undefined,
  input: BriefInput,
  options: { model?: string; timeoutMs?: number; maxTokens?: number } = {},
): Promise<BriefResult> {
  if (!runner) {
    return {
      ok: false,
      code: "no_runner",
      messageAr: "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها، محسوبة من مواعيدك والساعات اللي عندك.",
    };
  }
  const model = options.model || DEFAULT_AI_MODEL;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      // A weekly brief is a short, structured read of data we already computed,
      // so the middle level is enough. See ReasoningEffort for the mapping.
      runner.run(model, { messages: buildBriefMessages(input), max_tokens: options.maxTokens ?? 4000 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      }),
    ]);

    // Workers AI answers in two shapes depending on the model: `{response}` for
    // the classic text models and OpenAI-style `{choices:[{message:{content}}]}`
    // for the chat models. Read both, then look for JSON inside the text.
    const asRecord = (result ?? {}) as {
      response?: unknown;
      choices?: { message?: { content?: unknown } }[];
    };
    const choiceContent = asRecord.choices?.[0]?.message?.content;
    const text =
      typeof result === "string"
        ? result
        : typeof asRecord.response === "string"
          ? asRecord.response
          : typeof choiceContent === "string"
            ? choiceContent
            : JSON.stringify(result);

    const json = extractJson(text);
    if (!json) {
      // An answer that stops mid-sentence was cut off by the token budget, not
      // written badly: the difference is what tells the next attempt what to fix.
      const truncated = text.trim().length > 40 && !text.trim().endsWith("}");
      return {
        ok: false,
        code: truncated ? "truncated" : "junk",
        messageAr: "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها، محسوبة من مواعيدك.",
        detail: text.slice(0, 240),
      };
    }
    const brief = acceptBrief(unwrapAnswer(json), input);
    if (!brief) {
      return {
        ok: false,
        code: "junk",
        messageAr: "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها، محسوبة من مواعيدك.",
        detail: text.slice(0, 240),
      };
    }
    return { ok: true, model, brief, rawChars: text.length };
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === "timeout";
    return {
      ok: false,
      code: isTimeout ? "timeout" : "error",
      messageAr: isTimeout
        ? "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها، محسوبة من مواعيدك."
        : "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها، محسوبة من مواعيدك.",
      detail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
