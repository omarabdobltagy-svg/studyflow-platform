/**
 * A lesson he began is not a lesson he finished, and not one he never opened.
 * The plan has to resume it first: opening the next chapter while half of this
 * one is open is how work gets lost.
 */
import { describe, expect, it } from "vitest";
import {
  applyGradedProgress,
  applyStartedProgress,
  applyStatedProgress,
  computeBootstrapSnapshot,
  migrateCurriculum,
  pruneUncapturedProgress,
} from "../engine";
import { createScenarioState } from "../scenarios";

function planned() {
  const state = createScenarioState("normal");
  applyGradedProgress(state);
  applyStatedProgress(state);
  applyStartedProgress(state);
  pruneUncapturedProgress(state);
  // The server rebuilds the plan when a pass changes the states.
  state.curriculumVersion = "";
  migrateCurriculum(state);
  const snapshot = computeBootstrapSnapshot(state);
  return { state, snapshot };
}

describe("a started lesson", () => {
  it("is not counted as done", () => {
    const { state } = planned();
    const row = state.lessonStates.PROG_U2_L1;
    expect(row.started).toBe(true);
    expect(row.confirmedCompletion).toBe(false);
    expect(row.startedPercent).toBe(20);
  });

  it("carries the sentence it came from", () => {
    const { state } = planned();
    expect(state.lessonStates.PROG_U2_L1.progressEvidence).toContain("المحاضرة 5");
  });

  it("is planned before the lessons after it in the same subject", () => {
    const { snapshot } = planned();
    const ids = snapshot.plan.days.flatMap((d) => d.nodes.map((n) => n.id.replace(/^node_/, "")));
    const started = ids.indexOf("PROG_U2_L1");
    const later = ids.indexOf("PROG_U3_L1");
    expect(started).toBeGreaterThanOrEqual(0);
    if (later >= 0) expect(started).toBeLessThan(later);
  });
});
