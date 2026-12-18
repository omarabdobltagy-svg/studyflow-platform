import { z } from "zod";
import { assertCalmEgyptianCopy } from "./llm";
import { BANNED_GUILT_TOKENS } from "./catalog";
import { hasFabricatedNumber, numbersInPlan } from "./reasonGuard";
import type { AiRunner } from "./ai";

/**
 * The second thing the model is allowed to do, and the rules are the same as the
 * week brief: the deterministic engine owns every number, the model only puts a
 * calm Egyptian sentence around facts it was handed. It never counts, never
 * forecasts, never decides whether a subject is behind.
 *
 * "Behind" is arithmetic on the student's own data: lessons left in a subject
 * against the days left before that subject's dated exam, at one lesson a day.
 * If that sentence is wrong, the arithmetic is wrong, and the model cannot make
 * it right or wrong.
 */

export interface SubjectPace {
  name: string;
  covered: number;
  total: number;
  pct: number;
  lessonsLeft: number;
  examIso: string | null;
  daysToExam: number | null;
  behind: boolean;
  /** Facts-only line the screen can show with no model at all. */
  lineAr: string;
}

export interface ProgressFacts {
  todayIso: string;
  coverage: { covered: number; total: number; pct: number };
  minutes: { actual: number; planned: number; activeDays: number };
  subjects: SubjectPace[];
  behind: { subjectName: string; lessonsLeft: number; daysToExam: number; lineAr: string }[];
  lectures: { done: number; total: number };
  positionAr: string;
}

export interface ProgressFactsInput {
  todayIso: string;
  subjects: { name: string; covered: number; total: number; actualMin: number; examIso: string | null }[];
  minutes: { actual: number; planned: number; activeDays: number };
  lectures: { done: number; total: number };
}

/** «فاضل درس» / «درسين» / «3 دروس» — the count and the word agree. */
function lessonsWord(count: number): string {
  if (count === 1) return "درس";
  if (count === 2) return "درسين";
  if (count >= 3 && count <= 10) return "دروس";
  return "درس";
}

/** «بعد يوم» / «بعد يومين» / «بعد 4 أيام». */
function daysWord(count: number): string {
  if (count === 1) return "يوم";
  if (count === 2) return "يومين";
  if (count >= 3 && count <= 10) return "أيام";
  return "يوم";
}

function daysBetween(fromIso: string, toIso: string): number | null {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.round((to - from) / 86_400_000);
}

/** One lesson a day is the pace the plan already assumes, so it is the pace we check. */
export function computeProgressFacts(input: ProgressFactsInput): ProgressFacts {
  const subjects: SubjectPace[] = input.subjects.map((subject) => {
    const total = Math.max(0, subject.total);
    const covered = Math.max(0, Math.min(subject.covered, total));
    const lessonsLeft = Math.max(0, total - covered);
    const pct = total > 0 ? Math.round((covered / total) * 100) : 0;
    const daysToExam = subject.examIso ? daysBetween(input.todayIso, subject.examIso) : null;
    const behind = daysToExam !== null && daysToExam >= 0 && lessonsLeft > daysToExam;
    const lineAr = behind
      ? `فاضل ${lessonsLeft} ${lessonsWord(lessonsLeft)} في ${subject.name}، والامتحان بعد ${daysToExam} ${daysWord(daysToExam)}`
      : lessonsLeft === 0
        ? `${subject.name} خلصت كل دروسها`
        : `فاضل ${lessonsLeft} ${lessonsWord(lessonsLeft)} في ${subject.name}${daysToExam !== null && daysToExam >= 0 ? `، والامتحان بعد ${daysToExam} ${daysWord(daysToExam)}` : ""}`;
    return {
      name: subject.name,
      covered,
      total,
      pct,
      lessonsLeft,
      examIso: subject.examIso,
      daysToExam,
      behind,
      lineAr,
    };
  });

  const covered = subjects.reduce((sum, subject) => sum + subject.covered, 0);
  const total = subjects.reduce((sum, subject) => sum + subject.total, 0);
  const pct = total > 0 ? Math.round((covered / total) * 100) : 0;

  const behind = subjects
    .filter((subject) => subject.behind)
    .sort((a, b) => (a.daysToExam ?? 0) - (b.daysToExam ?? 0))
    .map((subject) => ({
      subjectName: subject.name,
      lessonsLeft: subject.lessonsLeft,
      daysToExam: subject.daysToExam ?? 0,
      lineAr: subject.lineAr,
    }));

  return {
    todayIso: input.todayIso,
    coverage: { covered, total, pct },
    minutes: input.minutes,
    subjects,
    behind,
    lectures: input.lectures,
    positionAr:
      total > 0
        ? // A sentence that ends on a Latin-digit number puts its full stop on
          // the wrong side in RTL (it renders as ".11"). Ending on the counted
          // noun keeps the punctuation where the reader expects it.
          `انت خلصت ${covered} ${lessonsWord(covered)} من ${total} في المقرر، وفاضل ${total - covered} ${lessonsWord(total - covered)}.`
        : "مفيش دروس مسجّلة على المقرر لسه.",
  };
}

const AnswerSchema = z.object({
  position: z.string().max(260).default(""),
  behind: z.array(z.object({ subject: z.string().min(1), text: z.string().min(1).max(220) })).default([]),
  answer: z.string().max(600).default(""),
});

export type ProgressInsight = {
  position: string;
  behind: { subjectName: string; text: string }[];
  answer: string | null;
};

export function buildProgressMessages(facts: ProgressFacts, question: string | null) {
  const system = [
    "إنت مساعد دراسي لطالب بكالوريا مصري، وبتكلمه بالمصري الهادي.",
    "هتستلم حقائق عن تقدمه كـ JSON. كل رقم فيها محسوب قبلك، وممنوع تحسب أو تخمّن أو تضيف رقم جديد.",
    "قواعد صارمة:",
    "1) استخدم بس المواد والأرقام اللي في الحقائق. ممنوع تخترع مادة أو درس أو ميعاد.",
    "2) ممنوع أي نسبة مئوية أو توقع أو كلام عن وقت موفَّر.",
    "3) ممنوع اللوم أو كلام عن الفشل أو التأخير بأسلوب تقييم. قول الحقائق بهدوء.",
    "4) لو مش متأكد، سيب الحقل فاضي.",
    'رجّع JSON بس: {"position": string, "behind": [{"subject": string, "text": string}], "answer": string}',
  ].join("\n");

  const user = JSON.stringify({
    today: facts.todayIso,
    coverage: facts.coverage,
    minutes: facts.minutes,
    subjects: facts.subjects.map((subject) => ({
      name: subject.name,
      covered: subject.covered,
      total: subject.total,
      lessonsLeft: subject.lessonsLeft,
      daysToExam: subject.daysToExam,
      behind: subject.behind,
    })),
    behind: facts.behind,
    lectures: facts.lectures,
    question,
  });

  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

function clean(text: string, allowed?: ReadonlySet<string>, allowedWords: readonly string[] = []): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  /* One clause the voice rules refuse should cost that clause, not the whole
     answer: the student asked a question and got "not available" because the
     model put a percentage in a sentence it did not need. Keep the sentences
     that pass and drop the ones that do not. */
  const sentences = trimmed.split(/(?<=[.!؟])\s+/).filter(Boolean);
  const kept: string[] = [];
  for (const sentence of sentences) {
    try {
      const calm = assertCalmEgyptianCopy(sentence, allowedWords);
      if (hasFabricatedNumber(calm, allowed)) continue;
      kept.push(calm);
    } catch {
      continue;
    }
  }
  if (kept.length === 0) return null;
  const joined = kept.join(" ").trim();
  try {
    return assertCalmEgyptianCopy(joined, allowedWords);
  } catch {
    return null;
  }
}

/** Every number the facts carry, so a sentence that quotes them is not "fabricated". */
function numbersInFacts(facts: ProgressFacts): Set<string> {
  return numbersInPlan([
    facts.coverage.covered,
    facts.coverage.total,
    facts.minutes.actual,
    facts.minutes.planned,
    facts.minutes.activeDays,
    facts.lectures.done,
    facts.lectures.total,
    ...facts.subjects.flatMap((subject) => [subject.covered, subject.total, subject.lessonsLeft, subject.daysToExam]),
    ...facts.behind.flatMap((entry) => [entry.lessonsLeft, entry.daysToExam]),
    ...facts.behind.map((entry) => entry.lineAr),
    facts.positionAr,
  ]);
}

/**
 * The box has to answer every time it is asked. When the model's sentence is
 * rejected by the voice or number guards, the facts themselves still answer the
 * question: what is left, and which subject is furthest from its exam.
 */
function answerFromFacts(facts: ProgressFacts): string {
  const left = Math.max(0, facts.coverage.total - facts.coverage.covered);
  const head = left === 0
    ? "خلصت كل الدروس اللي في المقرر."
    : `فاضلك ${left} ${lessonsWord(left)} من ${facts.coverage.total}.`;
  const first = facts.behind[0];
  return first ? `${head} ${first.lineAr}` : head;
}

/** Keep only sentences the facts can stand behind; anything else falls back to the facts' own line. */
export function acceptProgress(
  raw: unknown,
  facts: ProgressFacts,
  askedQuestion: boolean,
  question: string | null = null,
): ProgressInsight | null {
  const parsed = AnswerSchema.safeParse(raw);
  if (!parsed.success) return null;

  const position = clean(parsed.data.position, numbersInFacts(facts)) ?? facts.positionAr;

  const behind = facts.behind.map((fact) => {
    const offered = parsed.data.behind.find((entry) => entry.subject === fact.subjectName);
    const text = offered ? clean(offered.text, numbersInFacts(facts)) : null;
    return { subjectName: fact.subjectName, text: text ?? fact.lineAr };
  });

  const allowed = numbersInFacts(facts);
  const fromQuestion = question
    ? BANNED_GUILT_TOKENS.filter((token) => question.includes(token))
    : [];
  const answer = askedQuestion
    ? clean(parsed.data.answer, allowed, fromQuestion) ?? answerFromFacts(facts)
    : null;

  if (!position && behind.length === 0 && !answer) return null;
  return { position: position || facts.positionAr, behind, answer };
}

export type ProgressInsightResult =
  | { ok: true; model: string; insight: ProgressInsight }
  | { ok: false; code: "no_runner" | "timeout" | "error" | "junk"; messageAr: string; detail?: string };

const TIMEOUT_MS = 12_000;

export async function runProgressInsight(
  runner: AiRunner | null | undefined,
  facts: ProgressFacts,
  question: string | null,
  options: { model?: string; timeoutMs?: number } = {},
): Promise<ProgressInsightResult> {
  if (!runner) {
    return {
      ok: false,
      code: "no_runner",
      messageAr: "الأرقام دي من خطتك نفسها. القراءة الإضافية مش متاحة دلوقتي.",
    };
  }
  const model = options.model || "";
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      // A question about his own progress has to reason across subjects and
      // exam dates, which is the hardest thing this product asks of the model:
      // the top level the model offers (xhigh is its highest).
      runner.run(model, { messages: buildProgressMessages(facts, question), max_tokens: 700, reasoning_effort: "xhigh" }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      }),
    ]);
    const asRecord = (result ?? {}) as { response?: unknown; choices?: { message?: { content?: unknown } }[] };
    const choiceContent = asRecord.choices?.[0]?.message?.content;
    const text =
      typeof result === "string"
        ? result
        : typeof asRecord.response === "string"
          ? asRecord.response
          : typeof choiceContent === "string"
            ? choiceContent
            : JSON.stringify(result);
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    const json = start !== -1 && end > start ? (JSON.parse(text.slice(start, end + 1)) as unknown) : null;
    if (!json) {
      return { ok: false, code: "junk", messageAr: "الأرقام دي من خطتك نفسها. القراءة الإضافية مش واضحة دلوقتي.", detail: text.slice(0, 200) };
    }
    const insight = acceptProgress(json, facts, Boolean(question), question);
    if (!insight) {
      return { ok: false, code: "junk", messageAr: "الأرقام دي من خطتك نفسها. القراءة الإضافية مش متوافقة مع بياناتك.", detail: text.slice(0, 200) };
    }
    return { ok: true, model, insight };
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === "timeout";
    return {
      ok: false,
      code: isTimeout ? "timeout" : "error",
      messageAr: isTimeout
        ? "الأرقام دي من خطتك نفسها. القراءة الإضافية اتأخرت شوية."
        : "الأرقام دي من خطتك نفسها. القراءة الإضافية مش متاحة دلوقتي.",
      detail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
