import { arDigits } from "../../copy/ar";

/**
 * The one switch the student sets: how progress is measured, and therefore
 * whether the plan carries a clock at all.
 *
 * - "task" (default): progress is counted in finished steps, and no screen
 *   prints a duration or a minute budget.
 * - "time": progress is counted in minutes, and every screen that shows
 *   progress prints the minutes it is counting.
 *
 * Anything that would print a duration asks this first.
 */
export type ProgressMetric = "task" | "time";

export function showsClock(metric: ProgressMetric | string | undefined | null): boolean {
  return metric === "time";
}

/** The minutes to print, or null when the metric has no clock. */
export function clockMinutes(metric: ProgressMetric | string | undefined | null, minutes: number): number | null {
  return showsClock(metric) ? minutes : null;
}

/** A duration in the student's words ("30 د"), or null when there is no clock. */
export function durationLabel(
  metric: ProgressMetric | string | undefined | null,
  minutes: number,
): string | null {
  if (!showsClock(metric)) return null;
  /* No duration is not «٠ د». The label disappears with the number. */
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return `${arDigits(Math.round(minutes))} د`;
}

/**
 * The state of one planned step, in words the student can tell apart.
 * needs_explanation is not "not started": the plan is waiting on an answer,
 * and overdue is not "not started" either: the day it was set for has passed.
 */
export function nodeStateLabel(status: string): string {
  if (status === "done") return "خلصت";
  /* «لسه» اتحجزت لـupcoming: الاتنين كانوا نفس الكلمة، فالحالة النشطة
     ماكانتش تتفرّق عن اللي جاي. */
  if (status === "active") return "دلوقتي";
  if (status === "needs_explanation") return "محتاج توضيح";
  if (status === "overdue") return "فات ميعاده";
  return "لسه";
}
