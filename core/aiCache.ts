import type { BriefInput } from "./ai";

/**
 * The analysis is generated once and kept, not generated on every open.
 *
 * The model takes around twenty seconds on a real week, which is longer than a
 * student should ever wait for a screen. So the screen reads what is stored and
 * answers instantly; when nothing is stored for the current plan, the screen
 * says the analysis is still being prepared and shows the plan itself, while the
 * analysis is generated in the background and stored under the same fingerprint.
 *
 * The fingerprint is the invalidation: any change to the plan's days, its nodes,
 * their order, their minutes or the day cap produces a different string, so the
 * stored analysis simply stops matching and a new one is made. Nothing has to be
 * deleted on purpose, and a stale analysis can never be shown against a plan it
 * was not written for.
 */
export function planFingerprint(input: BriefInput): string {
  const canonical = JSON.stringify({
    today: input.todayIso,
    mode: input.mode,
    cap: input.capMin,
    exams: input.examDates.map((exam) => `${exam.subject}|${exam.dateIso}`).sort(),
    days: input.days.map((day) => ({
      d: day.date,
      c: day.capMin,
      n: day.nodes.map((node) => `${node.id}|${node.minutes}|${node.kind}|${node.examInDays ?? ""}`),
    })),
  });
  // FNV-1a: short, stable across isolates, and this is only ever compared to
  // itself, never used as a security boundary.
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `p${hash.toString(16)}-${canonical.length.toString(16)}`;
}

/**
 * A fingerprint for any input, by the same rule: same input, same string; any
 * change, a different one. Used for the progress reading, whose input is the
 * computed facts plus the question rather than the week's plan.
 */
export function fingerprintOf(value: unknown): string {
  const canonical = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `f${hash.toString(16)}-${canonical.length.toString(16)}`;
}

/** One stored analysis: what the model said, for which plan, and when. */
export interface CachedAnalysis<T> {
  fingerprint: string;
  model: string;
  generatedAt: string;
  value: T;
}

export interface AnalysisCache {
  read<T>(userId: string, kind: string, fingerprint: string): Promise<CachedAnalysis<T> | null>;
  write<T>(userId: string, kind: string, entry: CachedAnalysis<T>): Promise<void>;
}

/** What the screen says while the analysis for this plan does not exist yet. */
export const PENDING_NOTE_AR = "التحليل لسه بيتحضر. اللي قدامك خطتك نفسها، محسوبة من مواعيدك.";
