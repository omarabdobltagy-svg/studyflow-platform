import { describe, expect, it } from "vitest";
import { getPageRecoveryStateForRoute } from "./route-recovery-state";

describe("page recovery route transitions", () => {
  it("keeps the failure surface while the user remains on the failed route", () => {
    expect(getPageRecoveryStateForRoute({ failed: true }, "/planner", "/planner")).toBeNull();
  });

  it("clears a failed page boundary when navigation moves elsewhere", () => {
    expect(getPageRecoveryStateForRoute({ failed: true }, "/planner", "/tasks")).toEqual({ failed: false });
  });

  it("does not change healthy boundary state on route changes", () => {
    expect(getPageRecoveryStateForRoute({ failed: false }, "/", "/study")).toBeNull();
  });
});
