import { readDevQueryParam } from "./client";

/**
 * The model's reading of the week, as the worker returns it.
 *
 * `source: "ai"` means the model answered and its answer survived the checks in
 * core/ai.ts. `source: "fallback"` means it did not, and `noteAr` says why in
 * plain words: the plan is still there, the screen is never blank.
 */
export interface PlanBriefPayload {
  source: "ai" | "stored" | "pending" | "fallback";
  model: string | null;
  brief: {
    summary: string;
    days: { date: string; order: string[]; focus: string }[];
    reasons: { nodeId: string; text: string }[];
    dropped: { days: number; reasons: number };
  } | null;
  code?: string;
  noteAr: string | null;
  /** When the analysis was generated, for a stored one. */
  generatedAt?: string;
}

function parseJsonOrNull<T>(text: string): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function fetchPlanBrief(overrideKey?: string): Promise<PlanBriefPayload> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (overrideKey) headers["x-ai-key"] = overrideKey;
  const res = await fetch("/api/core/ai/brief", { method: "POST", credentials: "include", headers });
  const text = await res.text();
  const parsed = parseJsonOrNull<PlanBriefPayload & { errorAr?: string }>(text);
  if (!res.ok || !parsed) {
    return {
      source: "fallback",
      model: null,
      brief: null,
      code: `http_${res.status}`,
      noteAr: parsed?.errorAr ?? "التحليل مش متاح دلوقتي. اللي قدامك هو خطتك نفسها.",
    };
  }
  return parsed;
}

/**
 * Where he is in the curriculum, what is tight before a dated exam, and an
 * answer to a question about his own progress.
 *
 * The numbers (`facts`) are computed by the engine and always come back, model
 * or no model. `insight` is the reading: the model's sentences when they passed
 * the checks, the facts' own sentences when they did not, and `noteAr` says
 * which in plain words. The screen never has to invent a fallback.
 */
export interface ProgressFactsPayload {
  todayIso: string;
  coverage: { covered: number; total: number; pct: number };
  minutes: { actual: number; planned: number; activeDays: number };
  subjects: {
    name: string;
    covered: number;
    total: number;
    pct: number;
    lessonsLeft: number;
    examIso: string | null;
    daysToExam: number | null;
    behind: boolean;
    lineAr: string;
  }[];
  behind: { subjectName: string; lessonsLeft: number; daysToExam: number; lineAr: string }[];
  lectures: { done: number; total: number };
  positionAr: string;
}

export interface ProgressInsightPayload {
  source: "ai" | "stored" | "pending" | "fallback" | "facts";
  model: string | null;
  facts: ProgressFactsPayload;
  insight: {
    position: string;
    behind: { subjectName: string; text: string }[];
    answer: string | null;
  };
  noteAr: string | null;
  code?: string;
  generatedAt?: string;
}

export async function fetchProgressInsight(question?: string): Promise<ProgressInsightPayload> {
  // Keep the dev scenario hook in step with the rest of the core client: the
  // screen must read the same scenario the URL asked for.
  const scenario = readDevQueryParam("scenario");
  const url = scenario ? `/api/core/ai/progress?scenario=${encodeURIComponent(scenario)}` : "/api/core/ai/progress";
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(question ? { question } : {}),
  });
  const text = await res.text();
  const parsed = parseJsonOrNull<ProgressInsightPayload & { errorAr?: string }>(text);
  if (!res.ok || !parsed) {
    throw new Error(parsed?.errorAr ?? "مش قادرين نوصل لقراءة التقدم دلوقتي");
  }
  return parsed;
}
