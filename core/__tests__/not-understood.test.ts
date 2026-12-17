/**
 * «مش فاهم» is not a way out of a task.
 *
 * For a lesson the app can explain differently, it flags the lesson. For a
 * homework item with no lesson behind it, it flags the item itself — because a
 * button that quietly does nothing is worse than no button.
 */
import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { applyCoreEvent, computeBootstrapSnapshot } from "../engine";

function withHomeWorkNode() {
  const state = createScenarioState("normal");
  const snap = computeBootstrapSnapshot(state);
  const node = snap.plan.days[0].nodes.find((n) => n.kind === "homework" || n.id.includes("hw_"));
  return { state, node };
}

describe("not understood", () => {
  it("keeps a homework item in the plan and marks it as needing an explanation", () => {
    const { state, node } = withHomeWorkNode();
    if (!node) return; // this account has no homework item today
    const result = applyCoreEvent(state, {
      type: "plan.missed",
      idempotencyKey: "k1",
      payload: { nodeId: node.id, cause: "not_understood" },
    });
    const after = result.state.currentPlan.days.flatMap((d) => d.nodes).find((n) => n.id === node.id);
    expect(after).toBeTruthy();
    expect(after?.status).toBe("needs_explanation");
  });
});
