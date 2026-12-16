import type { PlanMode } from "@core/types";

/**
 * Task mode carries no clock: no cap, no per-step minutes, no load numbers.
 * Time mode does. Anything that would print a duration asks this first.
 */
export function showsClock(mode: PlanMode | undefined | null): boolean {
  return mode !== "task";
}

/** The minutes to print, or null when the mode has no clock. */
export function clockMinutes(mode: PlanMode | undefined | null, minutes: number): number | null {
  return showsClock(mode) ? minutes : null;
}
