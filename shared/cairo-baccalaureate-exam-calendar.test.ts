import { describe, expect, it } from "vitest";
import { getDateKeyInTimeZone } from "./date-time";
import { daysUntilExamDate, nextExamCountdown } from "./cairo-baccalaureate-exam-calendar";

const EXAM = "2026-12-25";

describe("exam countdown single source", () => {
  it("gives the same number to every caller asking about the same exam on the same Cairo day", () => {
    const today = getDateKeyInTimeZone(new Date("2026-12-16T09:00:00Z"), "Africa/Cairo");
    expect(today).toBe("2026-12-16");

    const direct = daysUntilExamDate(EXAM, today);
    const nearest = nextExamCountdown([EXAM], today);
    const fromAnotherScreen = daysUntilExamDate(EXAM, "2026-12-16");

    expect(direct).toBe(9);
    expect(nearest).toEqual({ date: EXAM, days: 9 });
    expect(fromAnotherScreen).toBe(direct);
  });

  it("moves by exactly one day across a Cairo midnight, without waiting", () => {
    const justBefore = getDateKeyInTimeZone(new Date("2026-12-16T21:59:00Z"), "Africa/Cairo");
    const justAfter = getDateKeyInTimeZone(new Date("2026-12-16T22:00:00Z"), "Africa/Cairo");

    expect(justBefore).toBe("2026-12-16");
    expect(justAfter).toBe("2026-12-17");
    expect(daysUntilExamDate(EXAM, justBefore) - daysUntilExamDate(EXAM, justAfter)).toBe(1);
  });

  it("counts zero on the exam day and a negative number after it", () => {
    expect(daysUntilExamDate(EXAM, "2026-12-25")).toBe(0);
    expect(daysUntilExamDate(EXAM, "2026-12-26")).toBe(-1);
  });

  it("picks the nearest exam that has not passed and ignores unknown dates", () => {
    const today = "2026-12-16";
    expect(nextExamCountdown(["2026-12-10", null, "2026-12-20", "2026-12-18"], today)).toEqual({
      date: "2026-12-18",
      days: 2,
    });
    expect(nextExamCountdown(["2026-12-10", null], today)).toBeNull();
  });
});
