/**
 * The chat page's link to the worker.
 *
 * The answer arrives as server-sent events, one text delta per frame, so the
 * student reads the reply while the model is still writing it. The same stream
 * ends with the plan block when the student handed over a plan of his own; the
 * block is machine-readable and is rendered as accept controls, never applied
 * here.
 */

export type ChatRole = "user" | "assistant";

export interface ChatAttachmentMeta {
  name: string;
  kind: "text" | "pdf" | "image";
  size: number;
  chars: number;
}

export interface ChatAttachmentPayload {
  name: string;
  kind: "text" | "pdf" | "image";
  text?: string;
  dataBase64?: string;
  mimeType?: string;
}

export interface PlanOp {
  op: "exam_date" | "cap" | "intensity" | "mode" | "task";
  examId?: string;
  subject?: string;
  dateIso?: string;
  capMin?: number;
  intensity?: number;
  mode?: string;
  title?: string;
  minutes?: number;
  why?: string;
}

export interface PlanRecommendation {
  title: string;
  text: string;
  severity?: "high" | "medium" | "low" | string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  /** A folded-in summary line: it belongs to the flow, not to the conversation. */
  kind?: "summary";
  text: string;
  at: number;
  attachments?: ChatAttachmentMeta[];
  /** Set on the assistant turn that answered a plan: the block, already parsed. */
  ops?: PlanOp[];
  recommendations?: PlanRecommendation[];
  /** The student's answer to each op, keyed by its index in `ops`. */
  decisions?: Record<number, "accept" | "reject">;
  applied?: { applied: number; failed: string[] } | null;
  /** The answer stopped mid-way; the text that arrived stays on screen. */
  interrupted?: boolean;
  streaming?: boolean;
  error?: string | null;
  model?: string | null;
  mode?: "chat" | "plan";
}

export interface StreamOutcome {
  ok: boolean;
  errorAr?: string;
  /** The stream stopped after some text had already arrived. */
  interrupted?: boolean;
}

export function newMessageId(prefix = "m"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * One request, one stream.
 *
 * `onDelta` is called with each piece of text as it lands. A frame that is not
 * valid JSON is skipped rather than thrown: a partial line at a chunk boundary
 * is the normal case on a phone, and losing the answer over it would be worse
 * than losing one word.
 */
/** How long the screen waits for the model's first byte before it gives up and
    says so. A reply that has not started in this long is not coming: the
    student was left watching «بيكتب…» with nothing behind it. */
const FIRST_BYTE_TIMEOUT_MS = 20_000;

export async function streamChat(options: {
  messages: { role: ChatRole; text: string }[];
  attachments: ChatAttachmentPayload[];
  mode: "chat" | "plan" | "summary";
  /** The summary the long conversation already carries, when folding a branch in. */
  summary?: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onModel?: (model: string | null) => void;
}): Promise<StreamOutcome> {
  /* The caller's abort plus a first-byte clock: whichever comes first ends the
     wait, and the clock is cleared the moment the model starts answering. */
  const guard = new AbortController();
  let timedOut = false;
  const relayAbort = () => guard.abort();
  if (options.signal.aborted) guard.abort();
  else options.signal.addEventListener("abort", relayAbort, { once: true });
  const clock = setTimeout(() => {
    timedOut = true;
    guard.abort();
  }, FIRST_BYTE_TIMEOUT_MS);
  const settle = () => {
    clearTimeout(clock);
    options.signal.removeEventListener("abort", relayAbort);
  };

  let res: Response;
  try {
    res = await fetch("/api/core/ai/chat", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify({
        messages: options.messages,
        attachments: options.attachments,
        mode: options.mode,
        ...(options.summary ? { summary: options.summary } : {}),
      }),
      signal: guard.signal,
    });
  } catch (error) {
    settle();
    if (timedOut) return { ok: false, errorAr: "الموديل اتأخر في الرد. جرّب تاني." };
    if ((error as { name?: string })?.name === "AbortError") return { ok: false, interrupted: true };
    return { ok: false, interrupted: true, errorAr: "مش قادر أوصل للسيرفر. اتأكد من النت وجرب تاني." };
  }

  if (!res.ok || !res.body) {
    settle();
    let message = "المساعد مش راد دلوقتي. جرب تاني.";
    try {
      const parsed = (await res.json()) as { errorAr?: string };
      if (parsed?.errorAr) message = parsed.errorAr;
    } catch {
      /* the body was not JSON: the default line is the honest one */
    }
    return { ok: false, errorAr: message };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let failure: string | undefined;

  const handleFrame = (raw: string) => {
    for (const line of raw.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      let event: { delta?: string; errorAr?: string; model?: string | null; done?: boolean };
      try {
        event = JSON.parse(payload);
      } catch {
        continue;
      }
      if (typeof event.delta === "string" && event.delta) options.onDelta(event.delta);
      if (event.model !== undefined) options.onModel?.(event.model);
      if (event.errorAr) failure = event.errorAr;
    }
  };

  let armed = true;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (armed) {
        armed = false;
        settle();
      }
      buffer += decoder.decode(value, { stream: true });
      let cut = buffer.indexOf("\n\n");
      while (cut !== -1) {
        handleFrame(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim()) handleFrame(buffer);
  } catch (error) {
    settle();
    if (timedOut) return { ok: false, errorAr: "الموديل اتأخر في الرد. جرّب تاني." };
    if ((error as { name?: string })?.name === "AbortError") return { ok: false, interrupted: true };
    return { ok: false, interrupted: true, errorAr: "الاتصال اتقطع قبل آخر الرد." };
  }

  settle();
  return failure ? { ok: false, errorAr: failure } : { ok: true };
}

/**
 * The model's plan block, split off the prose.
 *
 * The reply reads as sentences and ends with one fenced json block. The screen
 * shows the sentences and turns the block into controls, so the student sees a
 * written answer and can act on it without reading JSON.
 */
export function splitPlanBlock(text: string): {
  prose: string;
  ops: PlanOp[];
  recommendations: PlanRecommendation[];
} {
  const match = text.match(/```json\s*([\s\S]*?)```\s*$/);
  if (!match) return { prose: text.trim(), ops: [], recommendations: [] };
  const prose = text.slice(0, match.index).trim();
  try {
    const parsed = JSON.parse(match[1]) as { ops?: PlanOp[]; recommendations?: PlanRecommendation[] };
    const ops = Array.isArray(parsed.ops) ? parsed.ops.filter(isPlanOp) : [];
    const recommendations = Array.isArray(parsed.recommendations)
      ? parsed.recommendations
          .filter((item) => item && typeof item.title === "string" && typeof item.text === "string")
          .slice(0, 6)
          .map((item) => ({ title: item.title, text: item.text, severity: item.severity }))
      : [];
    return { prose, ops, recommendations };
  } catch {
    return { prose, ops: [], recommendations: [] };
  }
}

function isPlanOp(candidate: PlanOp | null | undefined): boolean {
  if (!candidate || typeof candidate !== "object") return false;
  return candidate.op === "exam_date" || candidate.op === "cap" || candidate.op === "intensity" || candidate.op === "mode" || candidate.op === "task";
}

/* ------------------------------------------------------------------ labels */

export const OP_LABEL: Record<PlanOp["op"], string> = {
  exam_date: "تاريخ امتحان",
  cap: "الدقايق اليومية",
  intensity: "كثافة الخطة",
  mode: "طريقة القياس",
  task: "مهمة زيادة",
};

export const STUDY_WINDOW_AR: Record<string, string> = {
  morning: "صباح",
  afternoon: "بعد الضهر",
  night: "بالليل",
};
