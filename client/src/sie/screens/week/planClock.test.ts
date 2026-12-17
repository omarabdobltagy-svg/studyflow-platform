import { describe, expect, it } from "vitest";
import { arDigits } from "../../copy/ar";
import { clockMinutes, durationLabel, nodeStateLabel, showsClock } from "./planClock";

describe("progress metric clock", () => {
  it("prints minutes in time mode", () => {
    expect(showsClock("time")).toBe(true);
    expect(clockMinutes("time", 45)).toBe(45);
    // The label follows arDigits, so a change of numeral system cannot leave
    // this test asserting a string the app no longer prints.
    expect(durationLabel("time", 30)).toBe(`${arDigits(30)} د`);
  });

  it("prints no minutes in task mode", () => {
    expect(showsClock("task")).toBe(false);
    expect(clockMinutes("task", 45)).toBeNull();
    expect(durationLabel("task", 30)).toBeNull();
  });

  it("defaults to task, the default metric, when nothing is set", () => {
    expect(showsClock(undefined)).toBe(false);
    expect(clockMinutes(null, 50)).toBeNull();
  });
});

describe("node state words", () => {
  it("keeps the five statuses apart", () => {
    const words = ["done", "active", "needs_explanation", "overdue", "upcoming"].map(nodeStateLabel);
    expect(new Set(words).size).toBe(5);
    expect(nodeStateLabel("needs_explanation")).toBe("محتاج توضيح");
    expect(nodeStateLabel("overdue")).toBe("فات ميعاده");
    expect(nodeStateLabel("upcoming")).toBe("لسه");
  });
});
