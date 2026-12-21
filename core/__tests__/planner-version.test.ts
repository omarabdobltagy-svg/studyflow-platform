import { describe, it, expect } from "vitest";
import { migrateCurriculum } from "../engine";
import { PLANNER_VERSION } from "../planner";
import { CATALOG_LESSONS, CURRICULUM_VERSION } from "../catalog";
import { createScenarioState } from "../scenarios";
import { OMAR_CAPTURE_NOTES } from "../seed/omar-lectures";
import type { LessonProgressState } from "../types";

/**
 * A stored plan is rebuilt when the plan-building logic changes, and the rebuild
 * is only allowed if it carries the student's work with it. These are the four
 * things the rebuild must not lose.
 */

function progress(lessonId: string, extra: Partial<LessonProgressState> = {}): LessonProgressState {
  return {
    lessonId,
    exposures: 1,
    covered: true,
    confirmedCompletion: true,
    lastExposureAt: "2026-12-19T18:00:00.000Z",
    lastSourceId: null,
    confidence: 80,
    needsExplanation: false,
    failedSourceIds: [],
    ...extra,
  };
}

describe("stored plan rebuild when the planner changes", () => {
  it("keeps a completed lesson, its reviews, archives a lesson that left the catalogue, and keeps the old plan", () => {
    const state = createScenarioState("normal");
    const lessonId = CATALOG_LESSONS[0].id;
    state.lessonStates[lessonId] = progress(lessonId, {
      reviewedAt: ["2026-12-20T10:00:00.000Z"],
    });
    /* A lesson the catalogue no longer has: its progress has nowhere to live in
       the new plan, and it must not be deleted for that. */
    state.lessonStates["FAKE_GONE_LESSON"] = progress("FAKE_GONE_LESSON");

    /* The stored plan came from the previous planner, the catalogue did not move. */
    state.curriculumVersion = CURRICULUM_VERSION;
    state.plannerVersion = PLANNER_VERSION - 1;
    state.capturedRevision = state.capturedRevision ?? "";
    const previousPlanVersion = state.currentPlan.version;

    const { migrated } = migrateCurriculum(state);
    expect(migrated).toBe(true);

    /* 1. The finished lesson is still finished. */
    expect(state.lessonStates[lessonId]?.confirmedCompletion).toBe(true);
    expect(state.lessonStates[lessonId]?.covered).toBe(true);
    /* 2. Its reviews are still its reviews. */
    expect(state.lessonStates[lessonId]?.reviewedAt).toEqual(["2026-12-20T10:00:00.000Z"]);
    /* 3. The lesson that left the catalogue is archived, not deleted. */
    expect(state.lessonStates["FAKE_GONE_LESSON"]).toBeUndefined();
    expect(state.archivedLessonStates?.["FAKE_GONE_LESSON"]?.confirmedCompletion).toBe(true);
    /* 4. The plan it replaced is still readable. */
    expect(state.planHistory[previousPlanVersion]).toBeTruthy();
    expect(state.plannerVersion).toBe(PLANNER_VERSION);
    /* And the plan itself is a new one. */
    expect(state.currentPlan.version).toBeGreaterThan(previousPlanVersion);
  });

  it("leaves a plan built by the current planner alone", () => {
    const state = createScenarioState("normal");
    state.curriculumVersion = CURRICULUM_VERSION;
    state.capturedRevision = OMAR_CAPTURE_NOTES.capturedAt;
    state.plannerVersion = PLANNER_VERSION;
    const before = state.currentPlan.version;
    const { migrated } = migrateCurriculum(state);
    expect(migrated).toBe(false);
    expect(state.currentPlan.version).toBe(before);
  });
});
