export const DEFAULT_DAILY_PLANNING_MINUTES = 120;

/** Keep the student's saved daily capacity; do not compress it into pace tiers. */
export function resolveDailyPlanningMinutes(value: unknown): number {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim().length > 0
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_DAILY_PLANNING_MINUTES;
  return Math.max(1, Math.round(parsed));
}
