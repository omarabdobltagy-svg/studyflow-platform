import type { CoreBootstrapSnapshot } from "./types";
import { ARABIC_BRANCHES, neutralBranches, nextFromBranches, type ArabicBranch } from "./arabic-branches";
import { OMAR_PLAN_EXCLUDED_SUBJECT_IDS, isPersonalScope } from "./seed/omar-progress";

/**
 * A dated horizon: the next three weeks, day by day, with the date attached to
 * every item.
 *
 * Why it exists: the plan only dates the days it actually scheduled, so anything
 * drawn past the end of that plan would carry an invented date. The map is a
 * spatial screen, and position has to mean the date it is planned for, so the
 * horizon has to be dated before the map can be built on it.
 *
 * What is real and what is projected is kept apart per day rather than blurred:
 * the days the planner produced are `projected: false`, the days this file adds
 * are `projected: true`, and nothing prints a projected date as a fact.
 *
 * Arabic is taken from the branch cursors and nowhere else. A branch with no
 * position, or one whose next item is in doubt, contributes nothing: the
 * catalogue's Arabic lessons are not a sequence and are never sliced into days.
 */

export type HorizonItem = {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  minutes: number;
  /** `lesson` is a catalog lesson, `branch` is an item released by a branch cursor. */
  kind: "lesson" | "branch";
  done: boolean;
};

export type HorizonDay = {
  date: string;
  /** False for days the planner produced, true for days this file projects. */
  projected: boolean;
  capMin: number;
  loadMin: number;
  items: HorizonItem[];
};

const ARABIC = "اللغة العربية";

function isoAddDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function minutesOf(node: { estimateMin?: number }): number {
  const value = node.estimateMin ?? 0;
  return value > 0 ? value : 30;
}

/** The lessons the roadmap still has ahead, per subject, in curriculum order. */
function remainingBySubject(
  snapshot: CoreBootstrapSnapshot,
  skipIds: Set<string>,
): Map<string, { subjectId: string; subjectName: string; lessons: HorizonItem[] }> {
  const out = new Map<string, { subjectId: string; subjectName: string; lessons: HorizonItem[] }>();
  /* A subject he paused is paused everywhere: the plan does not schedule it, so a
     projection that dates its lessons would be inventing work he has excluded. */
  /* A subject he paused is paused for him, not for the product: applying it to
     every student removed Arabic from the horizon of accounts that never made
     that decision. */
  /* The marker is the account, not the seed flag: four registered accounts
     carry a seeded state, and the account this scope belongs to does not. */
  const personal = isPersonalScope(snapshot.viewer?.personalScope, snapshot.isSeed);
  const paused = new Set(personal ? OMAR_PLAN_EXCLUDED_SUBJECT_IDS : []);
  for (const subject of snapshot.roadmap.subjects) {
    if (paused.has(subject.subjectId)) continue;
    const all = subject.units.flatMap((unit) => unit.lessons);
    const lectures = all.filter((lesson) => lesson.id.includes("_LEC_"));
    const schedulable = lectures.length > 0 ? lectures : all;
    const lessons = schedulable
      .filter((lesson) => !lesson.completed && !skipIds.has(lesson.id))
      .map((lesson) => ({
        id: lesson.id,
        subjectId: subject.subjectId,
        subjectName: subject.subjectName,
        title: lesson.title,
        minutes: lesson.estimatedMinutes > 0 ? lesson.estimatedMinutes : 0,
        kind: "lesson" as const,
        done: false,
      }));
    if (lessons.length > 0) out.set(subject.subjectName, { subjectId: subject.subjectId, subjectName: subject.subjectName, lessons });
  }
  return out;
}

/** Items a branch cursor releases, in the order the branches should come round. */
function branchItems(branches: ArabicBranch[], take: number): HorizonItem[] {
  const out: HorizonItem[] = [];
  for (const branch of branches) {
    if (!branch.cursor || branch.unsettled) continue;
    const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
    if (index < 0) continue;
    for (const item of branch.items.slice(index + 1, index + 1 + take)) {
      out.push({
        id: item.id,
        subjectId: "ARB_G2_BAC",
        subjectName: ARABIC,
        title: `${branch.name}: ${item.title}`,
        minutes: 30,
        kind: "branch",
        done: false,
      });
    }
  }
  return out;
}

export function buildDatedHorizon(
  snapshot: CoreBootstrapSnapshot,
  days = 21,
  /* The branch cursors are one student's position; everyone else gets the book
     without them, which is the same rule the planner follows. */
  branches: ArabicBranch[] = isPersonalScope(snapshot.viewer?.personalScope, snapshot.isSeed) ? ARABIC_BRANCHES : neutralBranches(),
): HorizonDay[] {
  const real = snapshot.plan.days ?? [];
  const horizon: HorizonDay[] = real.slice(0, days).map((day) => ({
    date: day.date,
    projected: false,
    capMin: day.capMin,
    loadMin: day.loadMin,
    items: (day.nodes ?? []).map((node) => ({
      id: node.id,
      subjectId: node.subjectName,
      subjectName: node.subjectName,
      title: node.title,
      minutes: minutesOf(node),
      kind: "lesson" as const,
      done: node.status === "done",
    })),
  }));

  if (horizon.length >= days) return horizon;

  /* The pace comes from the plan itself: what it scheduled per day is the rate
     he is actually holding, not a number chosen for the projection. */
  const plannedDays = Math.max(1, real.length);
  const plannedMinutes = real.reduce((sum, day) => sum + (day.nodes ?? []).reduce((s, n) => s + minutesOf(n), 0), 0);
  const paceMin = Math.max(20, Math.round(plannedMinutes / plannedDays));
  const capMin = real[0]?.capMin ?? paceMin;

  /* A plan node id is `node_<lessonId>`, so the lesson it covers has to be
     stripped out of it before the projection can tell what is already placed.
     Without this the same lesson came back a week later under its lesson id. */
  const alreadyPlanned = new Set(
    horizon.flatMap((day) => day.items.map((item) => item.id.replace(/^node_/, ""))),
  );
  const remaining = remainingBySubject(snapshot, alreadyPlanned);
  /* Arabic is never taken from `remaining`: its lessons are not a sequence. */
  const arabic = remaining.get(ARABIC);
  if (arabic) remaining.delete(ARABIC);

  /* What the planner already placed must not come round again: the branches
     supply the same items the plan took, so the queue is filtered by what is
     already on a day. */
  const arabicQueue = branchItems(branches, Math.ceil(days / 4)).filter(
    (item) => !alreadyPlanned.has(item.id),
  );
  const subjectOrder = [...remaining.keys()];
  let cursor = 0;
  let lastDate = horizon[horizon.length - 1]?.date ?? new Date().toISOString().slice(0, 10);

  for (let index = horizon.length; index < days; index += 1) {
    lastDate = isoAddDays(lastDate, 1);
    const items: HorizonItem[] = [];
    let load = 0;

    /* One item from the branch queue first: Arabic advances a step per day, not
       in a block, because the branches are the only Arabic sequence there is. */
    const branchItem = arabicQueue.shift();
    if (branchItem) {
      items.push(branchItem);
      load += branchItem.minutes;
    }

    let guard = 0;
    while (load < Math.min(capMin, paceMin) && subjectOrder.length > 0 && guard < 8) {
      const name = subjectOrder[cursor % subjectOrder.length];
      cursor += 1;
      guard += 1;
      const bucket = remaining.get(name);
      const next = bucket?.lessons.shift();
      if (!next) {
        remaining.delete(name);
        subjectOrder.splice(subjectOrder.indexOf(name), 1);
        continue;
      }
      if (load + next.minutes > capMin && items.length > 0) {
        bucket?.lessons.unshift(next);
        break;
      }
      items.push(next);
      load += next.minutes;
    }

    horizon.push({ date: lastDate, projected: true, capMin, loadMin: load, items });
    if (items.length === 0) break;
  }

  return horizon;
}

/** A week's shape, for reading the projection before it goes near a screen. */
export function printWeek(horizon: HorizonDay[], take = 7): string {
  return horizon
    .slice(0, take)
    .map((day) => {
      const head = `${day.date}${day.projected ? " (متوقع)" : ""} · ${day.loadMin}/${day.capMin} د`;
      const lines = day.items.map((item) => `    - ${item.subjectName} · ${item.title}${item.done ? " ✓" : ""}`);
      return [head, ...lines].join("\n");
    })
    .join("\n");
}

export { nextFromBranches };
