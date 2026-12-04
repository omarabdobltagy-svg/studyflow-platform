export type PageRecoveryBoundaryState = {
  failed: boolean;
  routeKey: string;
};

/**
 * Keep the current route's failure visible, but clear it as soon as navigation
 * moves to a different route so a broken lazy page cannot poison the shell.
 */
export function getPageRecoveryStateForRoute(
  state: PageRecoveryBoundaryState,
  routeKey: string,
): PageRecoveryBoundaryState | null {
  if (state.routeKey === routeKey) return null;
  return { failed: false, routeKey };
}
