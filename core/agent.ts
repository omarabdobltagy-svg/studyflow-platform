/**
 * The agent's five actions, and the rules that keep it from surprising anyone.
 *
 * The rules engine decides; this module holds the actions it may take, the
 * ceiling on how much it may change without asking, and the log it writes so
 * every move is visible and reversible.
 */
export type AgentAction = "read_state" | "replan" | "complete_step" | "propose_change" | "ask_one_question";

export interface AgentLogEntry {
  at: string;
  action: AgentAction;
  before: string[];
  after: string[];
  why: string;
}

/** More than this many moved steps stops being a quiet replan. */
export const MAX_SILENT_STEPS = 3;

/** The app-open run happens at most once inside this window. */
export const AGENT_MIN_GAP_MS = 12 * 60 * 60 * 1000;

/** The log is bounded: the newest entries win. */
export const AGENT_LOG_CAP = 50;

export function shouldRunOnOpen(lastRunAt: string | null | undefined, now: Date): boolean {
  if (!lastRunAt) return true;
  const last = Date.parse(lastRunAt);
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= AGENT_MIN_GAP_MS;
}

/** How many positions actually moved between the old order and the new one. */
export function movedSteps(before: readonly string[], after: readonly string[]): number {
  const shared = before.filter((id) => after.includes(id));
  let moved = 0;
  shared.forEach((id, index) => {
    if (after.indexOf(id) !== index) moved += 1;
  });
  return moved;
}

export function decideReplan(before: readonly string[], after: readonly string[]): AgentAction | null {
  const moved = movedSteps(before, after);
  if (moved === 0) return null;
  if (moved > MAX_SILENT_STEPS) return "propose_change";
  return "replan";
}

export function appendLog(
  log: readonly AgentLogEntry[],
  entry: AgentLogEntry,
  cap: number = AGENT_LOG_CAP,
): AgentLogEntry[] {
  const next = [...log, entry];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

const LABELS: Record<AgentAction, string> = {
  read_state: "قرأ الخطة",
  replan: "رتّب الخطوات",
  complete_step: "علّم خطوة خلصت",
  propose_change: "اقترح تغيير",
  ask_one_question: "سأل سؤال",
};

/** A human-readable line for the changes screen, in the plan's own words. */
export function describeEntry(entry: AgentLogEntry): string {
  return `${LABELS[entry.action]} — ${entry.why}`;
}
