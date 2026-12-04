export type PageRecoveryBoundaryState = { failed: boolean };

/** Return a clean boundary state only when navigation leaves a failed route. */
export function getPageRecoveryStateForRoute(
  state: PageRecoveryBoundaryState,
  previousRouteKey: string,
  nextRouteKey: string,
): PageRecoveryBoundaryState | null {
  if (!state.failed || previousRouteKey === nextRouteKey) return null;
  return { failed: false };
}
