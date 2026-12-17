import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { applyGradedProgress, applyStatedProgress, computeBootstrapSnapshot, migrateCurriculum, pruneUncapturedProgress } from "../engine";
import { buildDatedHorizon } from "../horizon";
import { ARABIC_BRANCHES, nextFromBranches } from "../arabic-branches";

/**
 * The horizon is what the map is built on, so its rules are asserted here rather
 * than trusted: the dates past the plan are marked as projected, Arabic comes
 * only from the branch cursors, and no lesson is placed twice.
 */
function snapshot() {
  const state = createScenarioState("normal");
  applyGradedProgress(state);
  applyStatedProgress(state);
  pruneUncapturedProgress(state);
  state.curriculumVersion = "";
  migrateCurriculum(state);
  return computeBootstrapSnapshot(state);
}

describe("dated horizon", () => {
  it("dates three weeks, keeping the planner's own days apart from the projected ones", () => {
    const snap = snapshot();
    const realDays = snap.plan.days.length;
    const horizon = buildDatedHorizon(snap, 21);
    /* The horizon stops early rather than filling days with nothing, so it is
       at most three weeks and never shorter than the plan it started from. */
    expect(horizon.length).toBeLessThanOrEqual(21);
    expect(horizon.length).toBeGreaterThanOrEqual(Math.min(realDays, 21));
    expect(horizon.filter((day) => !day.projected)).toHaveLength(Math.min(realDays, 21));
    /* Every projected day comes after the last real one, in date order. */
    const dates = horizon.map((day) => day.date);
    expect([...dates].sort()).toEqual(dates);
    const firstProjected = horizon.findIndex((day) => day.projected);
    if (firstProjected > 0) {
      expect(horizon[firstProjected - 1].projected).toBe(false);
    }
  });

  it("never places the same lesson twice, and never a node and its lesson apart", () => {
    const horizon = buildDatedHorizon(snapshot(), 21);
    const ids = horizon.flatMap((day) => day.items.map((item) => item.id.replace(/^node_/, "")));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("takes Arabic from the branch cursors only on the days it projects", () => {
    const horizon = buildDatedHorizon(snapshot(), 21);
    const arabic = horizon
      .filter((day) => day.projected)
      .flatMap((day) => day.items.filter((item) => item.subjectName === "اللغة العربية" && !item.done));
    /* A lecture id is the catalogue's Arabic sequence; the horizon never places one. */
    expect(arabic.every((item) => !item.id.includes("_LEC_"))).toBe(true);
    /* The planner itself has moved onto the branches, so its own days carry no
       Arabic lecture node either. This assertion is the proof of that move: it
       failed before the planner changed, and it must never pass by accident. */
    const fromPlanner = horizon
      .filter((day) => !day.projected)
      .flatMap((day) => day.items.filter((item) => item.id.includes("_LEC_")));
    expect(fromPlanner).toHaveLength(0);
    /* What the cursors release is what appears, and nothing else. */
    const released = new Set(nextFromBranches(ARABIC_BRANCHES).map((next) => next.item.id));
    const branchItems = arabic.filter((item) => item.kind === "branch");
    for (const item of branchItems.slice(0, released.size)) {
      expect(released.has(item.id)).toBe(true);
    }
  });

  it("gives nothing to a branch whose next item is in doubt", () => {
    const nahw = ARABIC_BRANCHES.find((branch) => branch.id === "nahw");
    expect(nahw?.unsettled).toBeTruthy();
    const horizon = buildDatedHorizon(snapshot(), 21);
    const fromNahw = horizon.flatMap((day) => day.items.filter((item) => item.id.startsWith("NAHW_")));
    expect(fromNahw).toHaveLength(0);
  });

  it("does not load a day past its cap", () => {
    const horizon = buildDatedHorizon(snapshot(), 21);
    for (const day of horizon) {
      if (day.projected) expect(day.loadMin).toBeLessThanOrEqual(day.capMin);
    }
  });
});

describe("one node, one place", () => {
  it("never leaves the same node id on two days, and keeps the finished copy", async () => {
    const { dedupeDays } = await import("../planner");
    const day = (date: string, nodes: Array<{ id: string; kind: string; status: string }>) =>
      ({ date, dayLabel: date, capMin: 45, loadMin: 30, isBuffer: false, examIds: [], nodes }) as never;
    const out = dedupeDays([
      day("2026-12-17", [{ id: "node_HIS_U2_L2", kind: "lesson", status: "done" }]),
      day("2026-12-18", [{ id: "node_HIS_U2_L2", kind: "lesson", status: "needs_explanation" }]),
    ]);
    expect(out[1].nodes).toHaveLength(0);
    expect(out[0].nodes[0].status).toBe("done");
  });
});
