import { getDateKeyInTimeZone } from "@shared/date-time";

export type TodayTaskLike = {
  dueAt?: Date | string | null;
  status: string;
  priority?: string | null;
};

function getDueTimestamp(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  const timestamp = date.getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function priorityRank(priority: string | null | undefined): number {
  if (priority === "high") return 3;
  if (priority === "medium") return 2;
  return 1;
}

/**
 * Returns every persisted task whose due date falls on the requested calendar
 * day in the target timezone. Open tasks come first, then priority and due time.
 * The original order is the deterministic final tie-breaker; no result limit is
 * applied here.
 */
export function getTodayTaskRows<T extends TodayTaskLike>(
  tasks: readonly T[],
  dateKey: string,
  timeZone = "Africa/Cairo",
): T[] {
  return tasks
    .map((task, originalIndex) => ({
      task,
      originalIndex,
      dueTimestamp: getDueTimestamp(task.dueAt),
    }))
    .filter(({ dueTimestamp }) =>
      dueTimestamp !== null
      && getDateKeyInTimeZone(new Date(dueTimestamp), timeZone) === dateKey
    )
    .sort((left, right) => {
      const completionOrder = Number(left.task.status === "done") - Number(right.task.status === "done");
      if (completionOrder !== 0) return completionOrder;

      const priorityOrder = priorityRank(right.task.priority) - priorityRank(left.task.priority);
      if (priorityOrder !== 0) return priorityOrder;

      const dueOrder = (left.dueTimestamp ?? Number.POSITIVE_INFINITY)
        - (right.dueTimestamp ?? Number.POSITIVE_INFINITY);
      return dueOrder || left.originalIndex - right.originalIndex;
    })
    .map(({ task }) => task);
}
