import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { repairExamDates } from "../engine";
import { INITIAL_EXAMS } from "../catalog";

/**
 * The exam marker lands on the exam's date, so a stored date that drifted from
 * the catalogue puts the marker on the wrong day. 24 December 2026 is a Thursday,
 * which is the weekday the label names; 26 December is a Saturday and cannot be.
 */
describe("exam dates", () => {
  it("puts an unconfirmed exam back on the catalogue's own date", () => {
    const state = createScenarioState("normal");
    const exam = state.exams.find((entry) => entry.id === "EXAM_ARB_DEC");
    expect(exam).toBeTruthy();
    const catalogue = INITIAL_EXAMS.find((entry) => entry.id === "EXAM_ARB_DEC");
    exam!.date = "2026-12-26";
    exam!.confirmed = false;
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    expect(repairExamDates(state)).toBe(true);
    expect(exam!.date).toBe(catalogue!.date);
    expect(exam!.date).toBe("2026-12-24");
  });

  it("never touches a date he confirmed himself", () => {
    const state = createScenarioState("normal");
    const exam = state.exams.find((entry) => entry.id === "EXAM_ARB_DEC")!;
    exam.date = "2026-12-26";
    exam.confirmed = true;
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    repairExamDates(state);
    expect(exam.date).toBe("2026-12-26");
  });

  it("runs once", () => {
    const state = createScenarioState("normal");
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    expect(repairExamDates(state)).toBe(true);
    expect(repairExamDates(state)).toBe(false);
  });
});
