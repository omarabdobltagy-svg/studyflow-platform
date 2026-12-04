import { describe, expect, it } from "vitest";
import { getPageRecoveryStateForRoute } from "./route-recovery-state";

describe("page recovery route transitions", () => {
  it("keeps the failure surface while the user remains on the failed route", () => {
    expect(getPageRecoveryStateForRoute(
      { failed: true, routeKey: "/planner" },
      "/planner",
    )).toBeNull();
  });

  it("clears a failed route when navigation moves to another route", () => {
    expect(getPageRecoveryStateForRoute(
      { failed: true, routeKey: "/planner" },
      "/tasks",
    )).toEqual({ failed: false, routeKey: "/tasks" });
  });

  it("keeps the shell healthy when the route changes before an error occurs", () => {
    expect(getPageRecoveryStateForRoute(
      { failed: false, routeKey: "/" },
      "/study",
    )).toEqual({ failed: false, routeKey: "/study" });
  });
});
