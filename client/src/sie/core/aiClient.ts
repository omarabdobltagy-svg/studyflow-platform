/**
 * The model's reading of the week, as the worker returns it.
 *
 * `source: "ai"` means the model answered and its answer survived the checks in
 * core/ai.ts. `source: "fallback"` means it did not, and `noteAr` says why in
 * plain words: the plan is still there, the screen is never blank.
 */
export interface PlanBriefPayload {
  source: "ai" | "fallback";
  model: string | null;
  brief: {
    summary: string;
    days: { date: string; order: string[]; focus: string }[];
    reasons: { nodeId: string; text: string }[];
    dropped: { days: number; reasons: number };
  } | null;
  code?: string;
  noteAr: string | null;
}

export async function fetchPlanBrief(overrideKey?: string): Promise<PlanBriefPayload> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (overrideKey) headers["x-ai-key"] = overrideKey;
  const res = await fetch("/api/core/ai/brief", { method: "POST", credentials: "include", headers });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as PlanBriefPayload & { errorAr?: string }) : null;
  if (!res.ok || !parsed) {
    return {
      source: "fallback",
      model: null,
      brief: null,
      code: `http_${res.status}`,
      noteAr: parsed?.errorAr ?? "مش قادرين نوصل للموديل دلوقتي — الخطة الأساسية شغالة زي ما هي",
    };
  }
  return parsed;
}
