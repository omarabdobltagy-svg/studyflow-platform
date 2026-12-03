import { describe, expect, it } from "vitest";
import { DEFAULT_DAILY_PLANNING_MINUTES, resolveDailyPlanningMinutes } from "./planner-capacity";

describe("resolveDailyPlanningMinutes", () => {
  it("preserves configured minute budgets", () => {
    expect(resolveDailyPlanningMinutes(75)).toBe(75);
    expect(resolveDailyPlanningMinutes("95")).toBe(95);
    expect(resolveDailyPlanningMinutes(180)).toBe(180);
  });

  it("uses the default for missing or invalid values", () => {
    expect(resolveDailyPlanningMinutes(undefined)).toBe(DEFAULT_DAILY_PLANNING_MINUTES);
    expect(resolveDailyPlanningMinutes("")).toBe(DEFAULT_DAILY_PLANNING_MINUTES);
    expect(resolveDailyPlanningMinutes(0)).toBe(DEFAULT_DAILY_PLANNING_MINUTES);
    expect(resolveDailyPlanningMinutes(-15)).toBe(DEFAULT_DAILY_PLANNING_MINUTES);
    expect(resolveDailyPlanningMinutes(Number.NaN)).toBe(DEFAULT_DAILY_PLANNING_MINUTES);
  });
});
