import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { repairExamDates } from "../engine";
import { INITIAL_EXAMS } from "../catalog";

/**
 * The catalogue is the list of exams that have a checkable source. A stored exam
 * the catalogue no longer carries is dropped unless he confirmed it himself; a
 * stored date that drifted from its catalogue is put back.
 */
describe("exam repair", () => {
  it("drops an unconfirmed exam the catalogue no longer carries", () => {
    const state = createScenarioState("normal");
    state.exams.push({
      id: "EXAM_GHOST",
      type: "monthly",
      subjectId: "ARB_G2_BAC",
      subjectName: "اللغة العربية",
      lessonIds: [],
      date: "2026-12-24",
      dateLabel: "الخميس 24 ديسمبر",
      confirmed: false,
      dateSource: "إعلان غير متحقق",
      source: "قناة",
      confidence: 72,
      created_at: "2026-12-14T12:00:00.000Z",
      version: 1,
    } as (typeof state.exams)[number]);
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    repairExamDates(state);
    expect(state.exams.some((exam) => exam.id === "EXAM_GHOST")).toBe(false);
  });

  it("keeps an exam he confirmed even when the catalogue has dropped it", () => {
    const state = createScenarioState("normal");
    state.exams.push({
      id: "EXAM_GHOST2",
      type: "monthly",
      subjectId: "ARB_G2_BAC",
      subjectName: "اللغة العربية",
      lessonIds: [],
      date: "2026-12-24",
      dateLabel: "الخميس 24 ديسمبر",
      confirmed: true,
      dateSource: "كلامه",
      source: "هو",
      confidence: 95,
      created_at: "2026-12-14T12:00:00.000Z",
      version: 1,
    } as (typeof state.exams)[number]);
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    repairExamDates(state);
    expect(state.exams.some((exam) => exam.id === "EXAM_GHOST2")).toBe(true);
  });

  it("no longer carries a monthly Arabic exam in the catalogue", () => {
    expect(INITIAL_EXAMS.some((exam) => exam.id === "EXAM_ARB_DEC")).toBe(false);
  });

  it("runs once", () => {
    const state = createScenarioState("normal");
    delete (state as { examDatesVersion?: number }).examDatesVersion;
    expect(repairExamDates(state)).toBe(true);
    expect(repairExamDates(state)).toBe(false);
  });
});
