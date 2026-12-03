export type ExecutionStepStatus = "completed" | "current" | "upcoming";

export type ExecutionWaypoint<T extends {
  status: ExecutionStepStatus;
  dayLabel?: string;
}> = {
  id: string;
  title: string;
  status: ExecutionStepStatus;
  dayLabel?: string;
  startIndex: number;
  endIndex: number;
  steps: T[];
  count: 1;
};

/**
 * Every plan task remains its own selectable map item.
 * The historical function name is kept to avoid breaking imports, but it no
 * longer aggregates tasks into ranges or day groups.
 */
export function buildExecutionWaypoints<T extends {
  id: string;
  title: string;
  status: ExecutionStepStatus;
  dayLabel?: string;
}>(steps: T[], _maxWaypoints?: number): ExecutionWaypoint<T>[] {
  return steps.map((step, index) => ({
    id: step.id,
    title: step.title,
    status: step.status,
    ...(step.dayLabel ? { dayLabel: step.dayLabel } : {}),
    startIndex: index,
    endIndex: index,
    steps: [step],
    count: 1,
  }));
}


/** Keep map branch lanes inside a fixed board, even for unusually large plans. */
export function getFiniteMapLaneOffset(laneIndex: number, laneCount: number, maxSpread = 1.18): number {
  const safeCount = Number.isFinite(laneCount) ? Math.max(1, Math.floor(laneCount)) : 1;
  if (safeCount <= 1) return 0;
  const safeIndex = Number.isFinite(laneIndex)
    ? Math.max(0, Math.min(safeCount - 1, Math.floor(laneIndex)))
    : 0;
  const spread = Number.isFinite(maxSpread)
    ? Math.max(0, Math.min(1.2, Math.abs(maxSpread)))
    : 1.18;
  return -spread + (safeIndex / (safeCount - 1)) * spread * 2;
}
