import { describe, expect, it } from "vitest";
import {
  CANONICAL_LESSON_PROGRESS_STATES,
  getCanonicalLessonProgressLabel,
  getEffectiveStudentLessonState,
  getStudentLessonStateLabel,
  isCanonicalLessonComplete,
  isCanonicalLessonProgressState,
  isStudentLessonStudyComplete,
  summarizeCanonicalLessonStates,
  summarizeStudentLessonStates,
  toCanonicalLessonProgressState,
  toLegacyStudentLessonState,
} from "./sie-lesson-state";

const choices = [
  { nodeId: "NAHW_1" },
  { nodeId: "NAHW_2" },
  { nodeId: "NAHW_3" },
  { nodeId: "NAHW_4" },
];

describe("student lesson learning states", () => {
  it("keeps watched-only lessons separate from studied lessons in the new state model", () => {
    expect(getEffectiveStudentLessonState({
      choices, nodeId: "NAHW_2", studentFrontierId: "NAHW_3", lessonStateModelVersion: 1,
    })).toBe("watched_only");
    expect(isStudentLessonStudyComplete("watched_only")).toBe(false);
  });

  it("does not assume a student has or has not watched anything before a position is recorded", () => {
    expect(getEffectiveStudentLessonState({
      choices, nodeId: "NAHW_2", studentFrontierId: "__UNKNOWN__", lessonStateModelVersion: 1,
    })).toBe("not_recorded");
  });

  it("does not infer study completion from a legacy inclusive watched frontier", () => {
    expect(getEffectiveStudentLessonState({
      choices, nodeId: "NAHW_2", studentFrontierId: "NAHW_3",
    })).toBe("watched_only");
    expect(isStudentLessonStudyComplete("watched_only")).toBe(false);
  });

  it("allows a missed lesson in the middle of an otherwise watched sequence", () => {
    expect(getEffectiveStudentLessonState({
      choices,
      nodeId: "NAHW_2",
      studentFrontierId: "NAHW_4",
      lessonStateModelVersion: 1,
      saved: { state: "not_watched" },
    })).toBe("not_watched");
    expect(getEffectiveStudentLessonState({
      choices,
      nodeId: "NAHW_3",
      studentFrontierId: "NAHW_4",
      lessonStateModelVersion: 1,
    })).toBe("watched_only");
  });

  it("distinguishes study with retention confidence from study that needs review", () => {
    expect(getEffectiveStudentLessonState({
      choices, nodeId: "NAHW_1", studentFrontierId: "NAHW_4",
      lessonStateModelVersion: 1, saved: { state: "studied" },
    })).toBe("studied");
    expect(getEffectiveStudentLessonState({
      choices, nodeId: "NAHW_2", studentFrontierId: "NAHW_4",
      lessonStateModelVersion: 1, saved: { state: "needs_review" },
    })).toBe("needs_review");
  });

  it("returns an actionable summary across watched, missed, studied and review states", () => {
    expect(summarizeStudentLessonStates(["not_watched", "watched_only", "studied", "needs_review"])).toEqual({
      total: 4, notRecorded: 0, notWatched: 1, watchedOnly: 1, studied: 1, needsReview: 1,
    });
    expect(getStudentLessonStateLabel("watched_only")).toBe("شاهد الشرح فقط");
  });
});

describe("canonical 7-state lesson progress model", () => {
  it("exposes all 7 canonical states with clean Arabic labels and type guard", () => {
    expect(CANONICAL_LESSON_PROGRESS_STATES).toEqual([
      "not_started",
      "in_progress",
      "completed",
      "blocked",
      "awaiting_homework",
      "awaiting_exam",
      "confirmed_mastery",
    ]);
    expect(isCanonicalLessonProgressState("awaiting_homework")).toBe(true);
    expect(isCanonicalLessonProgressState("invalid_state")).toBe(false);
    expect(CANONICAL_LESSON_PROGRESS_STATES.map(getCanonicalLessonProgressLabel)).toEqual([
      "لم يبدأ",
      "قيد الدراسة",
      "مكتمل",
      "متوقف",
      "بانتظار الواجب",
      "بانتظار الاختبار",
      "إتقان مؤكد",
    ]);
    expect(isCanonicalLessonComplete("completed")).toBe(true);
    expect(isCanonicalLessonComplete("confirmed_mastery")).toBe(true);
    expect(isCanonicalLessonComplete("awaiting_exam")).toBe(false);
  });

  it("never invents confirmed_mastery unless masteryConfirmed is true AND legacyState is studied", () => {
    expect(toCanonicalLessonProgressState({ legacyState: "studied" })).toBe("completed");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      homeworkCompleted: true,
      examPassed: true,
      masteryConfirmed: false,
    })).toBe("completed");
    expect(toCanonicalLessonProgressState({
      legacyState: "watched_only",
      masteryConfirmed: true,
    })).toBe("in_progress");
    expect(toCanonicalLessonProgressState({
      legacyState: "needs_review",
      masteryConfirmed: true,
    })).toBe("in_progress");
    expect(toCanonicalLessonProgressState({
      legacyState: "not_watched",
      masteryConfirmed: true,
    })).toBe("not_started");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      masteryConfirmed: true,
    })).toBe("confirmed_mastery");
  });

  it("maps needs_review to in_progress unless gated by blocker, homework, or exam", () => {
    expect(toCanonicalLessonProgressState({ legacyState: "needs_review" })).toBe("in_progress");
    expect(toCanonicalLessonProgressState({
      legacyState: "needs_review",
      awaitingHomework: true,
    })).toBe("awaiting_homework");
    expect(toCanonicalLessonProgressState({
      legacyState: "needs_review",
      awaitingExam: true,
    })).toBe("awaiting_exam");
    expect(toCanonicalLessonProgressState({
      legacyState: "needs_review",
      blocked: true,
    })).toBe("blocked");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      blockerReason: "بانتظار مراجعة المدرس",
    })).toBe("blocked");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      blocked: false,
      blockerReason: "ملاحظة قديمة",
    })).toBe("completed");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      awaitingHomework: true,
      homeworkCompleted: false,
      masteryConfirmed: true,
    })).toBe("awaiting_homework");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      awaitingHomework: true,
      homeworkCompleted: true,
      awaitingExam: true,
      examPassed: false,
      masteryConfirmed: true,
    })).toBe("awaiting_exam");
    expect(toCanonicalLessonProgressState({
      legacyState: "studied",
      awaitingHomework: true,
      homeworkCompleted: true,
      awaitingExam: true,
      examPassed: true,
      masteryConfirmed: true,
    })).toBe("confirmed_mastery");
  });

  it("maps canonical states back to compatible legacy states without false completion", () => {
    expect(toLegacyStudentLessonState("not_started")).toBe("not_watched");
    expect(toLegacyStudentLessonState("in_progress")).toBe("watched_only");
    expect(toLegacyStudentLessonState("awaiting_homework")).toBe("watched_only");
    expect(toLegacyStudentLessonState("awaiting_exam")).toBe("watched_only");
    expect(toLegacyStudentLessonState("blocked")).toBe("needs_review");
    expect(toLegacyStudentLessonState("completed")).toBe("studied");
    expect(toLegacyStudentLessonState("confirmed_mastery")).toBe("studied");

    for (const state of ["not_started", "in_progress", "blocked", "awaiting_homework", "awaiting_exam"] as const) {
      expect(isStudentLessonStudyComplete(toLegacyStudentLessonState(state))).toBe(false);
    }
  });

  it("summarizes counts accurately across all 7 canonical states with zero fake scores", () => {
    expect(summarizeCanonicalLessonStates([
      "not_started",
      "in_progress",
      "completed",
      "blocked",
      "awaiting_homework",
      "awaiting_exam",
      "confirmed_mastery",
      "completed",
    ])).toEqual({
      total: 8,
      notStarted: 1,
      inProgress: 1,
      completed: 2,
      blocked: 1,
      awaitingHomework: 1,
      awaitingExam: 1,
      confirmedMastery: 1,
    });
    expect(summarizeCanonicalLessonStates([])).toEqual({
      total: 0,
      notStarted: 0,
      inProgress: 0,
      completed: 0,
      blocked: 0,
      awaitingHomework: 0,
      awaitingExam: 0,
      confirmedMastery: 0,
    });
  });
});

