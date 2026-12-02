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
