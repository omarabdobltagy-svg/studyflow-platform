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


export type StableMapStepIdentity = {
  plannerTaskId?: number | null;
  existingTask?: { id?: number | null } | null;
  curriculumNodeIds?: string[] | null;
  sourceStepIndex?: number | null;
  sourceTitle?: string | null;
  title?: string | null;
  category?: string | null;
  day?: string | null;
  segmentIndex?: number | null;
};

/** Build deterministic node ids from persisted task/curriculum identity. */
export function buildStableHomeStudyMapIds<T extends StableMapStepIdentity>(steps: T[]): string[] {
  const occurrences = new Map<string, number>();
  return steps.map(step => {
    const curriculumIds = Array.isArray(step.curriculumNodeIds)
      ? step.curriculumNodeIds.map(value => String(value).trim()).filter(Boolean).sort()
      : [];
    const identity = typeof step.plannerTaskId === "number" && Number.isFinite(step.plannerTaskId)
      ? "task:" + step.plannerTaskId
      : typeof step.existingTask?.id === "number" && Number.isFinite(step.existingTask.id)
        ? "existing:" + step.existingTask.id
        : curriculumIds.length
          ? "curriculum:" + curriculumIds.join("|") + ":segment:" + (step.segmentIndex ?? 0)
          : typeof step.sourceStepIndex === "number" && Number.isFinite(step.sourceStepIndex)
            ? "source:" + step.sourceStepIndex + ":segment:" + (step.segmentIndex ?? 0)
            : "fallback:" + stableMapHash([
                step.sourceTitle, step.title, step.category, step.day, curriculumIds.join("|"), step.segmentIndex,
              ].map(value => String(value ?? "")).join("\u001f"));
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return occurrence === 0 ? identity : identity + ":duplicate:" + occurrence;
  });
}

function stableMapHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Convert a two-pointer distance change into a bounded map zoom factor. */
export function calculateMapPinchZoom(startZoom: number, startDistance: number, currentDistance: number, minZoom = 0.72, maxZoom = 1.55): number {
  const safeStartZoom = Number.isFinite(startZoom) ? startZoom : 1;
  const safeStartDistance = Number.isFinite(startDistance) ? Math.max(1, startDistance) : 1;
  const safeCurrentDistance = Number.isFinite(currentDistance) ? Math.max(1, currentDistance) : safeStartDistance;
  const safeMin = Number.isFinite(minZoom) ? Math.min(minZoom, maxZoom) : 0.72;
  const safeMax = Number.isFinite(maxZoom) ? Math.max(minZoom, maxZoom) : 1.55;
  return Math.min(safeMax, Math.max(safeMin, safeStartZoom * safeCurrentDistance / safeStartDistance));
}
