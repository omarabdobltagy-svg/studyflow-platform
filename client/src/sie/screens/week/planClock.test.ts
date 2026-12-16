import { describe, expect, it } from "vitest";
import { clockMinutes, showsClock } from "./planClock";

describe("plan clock", () => {
  it("prints minutes in time mode", () => {
    expect(showsClock("time")).toBe(true);
    expect(clockMinutes("time", 45)).toBe(45);
  });

  it("prints no minutes in task mode", () => {
    expect(showsClock("task")).toBe(false);
    expect(clockMinutes("task", 45)).toBeNull();
  });

  it("treats a missing mode as a clock, because the engine default is time", () => {
    expect(showsClock(undefined)).toBe(true);
    expect(clockMinutes(null, 50)).toBe(50);
  });
});
