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
  count: number;
};

type IndexedStep<T> = { step: T; index: number };

function aggregateStatus<T extends { status: ExecutionStepStatus }>(items: IndexedStep<T>[]): ExecutionStepStatus {
  if (items.some(item => item.step.status === "current")) return "current";
  if (items.length > 0 && items.every(item => item.step.status === "completed")) return "completed";
  return "upcoming";
}

/**
 * Compresses a dense task list into a small number of navigable 3D waypoints.
 * No task is discarded: each waypoint retains its exact inclusive index range
 * and original task objects so the UI can drill back into every item.
 */
export function buildExecutionWaypoints<T extends {
  id: string;
  title: string;
  status: ExecutionStepStatus;
  dayLabel?: string;
}>(steps: T[], maxWaypoints = 8): ExecutionWaypoint<T>[] {
  if (!steps.length) return [];
  const cap = Math.max(1, Math.floor(maxWaypoints));
  const indexed = steps.map((step, index) => ({ step, index }));

  const makeWaypoint = (items: IndexedStep<T>[], groupTitle?: string): ExecutionWaypoint<T> => {
    const first = items[0];
    const last = items[items.length - 1];
    const labels = [...new Set(items.map(item => item.step.dayLabel?.trim()).filter((value): value is string => Boolean(value)))];
    const dayLabel = labels.length === 1 ? labels[0] : undefined;
    const count = items.length;
    const title = count === 1
      ? first.step.title
      : groupTitle ?? (dayLabel
        ? dayLabel + " · " + count.toLocaleString("ar-EG") + " مهام"
        : "المهام " + (first.index + 1).toLocaleString("ar-EG") + "–" + (last.index + 1).toLocaleString("ar-EG"));
    return {
      id: "waypoint-" + first.index + "-" + last.index,
      title,
      status: aggregateStatus(items),
      ...(dayLabel ? { dayLabel } : {}),
      startIndex: first.index,
      endIndex: last.index,
      steps: items.map(item => item.step),
      count,
    };
  };

  if (steps.length <= cap) return indexed.map(item => makeWaypoint([item]));

  const dayGroups: IndexedStep<T>[][] = [];
  for (const item of indexed) {
    const label = item.step.dayLabel?.trim() || "";
    const lastGroup = dayGroups[dayGroups.length - 1];
    const lastLabel = lastGroup?.[lastGroup.length - 1]?.step.dayLabel?.trim() || "";
    if (!lastGroup || !label || label !== lastLabel) dayGroups.push([item]);
    else lastGroup.push(item);
  }

  // When the plan has a useful day structure, represent each day as a waypoint.
  if (dayGroups.length > 1 && dayGroups.length <= cap && dayGroups.every(group =>
    group.every(item => Boolean(item.step.dayLabel?.trim()))
  )) {
    return dayGroups.map(group => makeWaypoint(group));
  }

  // Otherwise balance the original sequence into no more than eight contiguous
  // chunks. This avoids squeezing a marker for every lesson onto one small scene.
  const groupCount = Math.min(cap, steps.length);
  const baseSize = Math.floor(steps.length / groupCount);
  const remainder = steps.length % groupCount;
  const waypoints: ExecutionWaypoint<T>[] = [];
  let cursor = 0;
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    const size = baseSize + (groupIndex < remainder ? 1 : 0);
    const items = indexed.slice(cursor, cursor + size);
    cursor += size;
    const firstIndex = items[0].index + 1;
    const lastIndex = items[items.length - 1].index + 1;
    const labels = [...new Set(items.map(item => item.step.dayLabel?.trim()).filter((value): value is string => Boolean(value)))];
    const label = labels.length === 1 ? labels[0] + " · " : "";
    waypoints.push(makeWaypoint(items, label + "المهام " + firstIndex.toLocaleString("ar-EG") + "–" + lastIndex.toLocaleString("ar-EG")));
  }
  return waypoints;
}
