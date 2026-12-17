/**
 * Following through, not policing.
 *
 * The rules here are the student's own, written down so the app cannot drift
 * from them:
 *
 *   - A finished task is believed. There is no honesty check, because a check
 *     turns a study app into a courtroom.
 *   - "مش فاهم" is not a way out. The task stays where it is; what changes is
 *     how it is explained.
 *   - A miss resets the streak to zero without a word of blame, and the missed
 *     work moves to tomorrow. The plan gets denser, never lighter: a miss adds
 *     load, so missing days is not a way to get a smaller week.
 *   - The record the student sees and the record a guardian would see are the
 *     same numbers, from this one function.
 *   - Escalation is gradual: two missed days is a message to the student; on
 *     day three or four a guardian report is prepared and shown before anything
 *     is sent. Nothing in this file sends anything.
 */

import type { CoreState, PlanNode } from "./types";

export interface FollowThroughDay {
  date: string;
  planned: number;
  completed: number;
}

export interface FollowThrough {
  /** Consecutive days with at least one finished item, ending today or yesterday. */
  streak: number;
  /** Days in a row with nothing finished. Resets the streak, says nothing else. */
  missedStreak: number;
  /** Today's numbers, the same ones a guardian would be shown. */
  today: FollowThroughDay;
  /** This week so far: planned vs finished. */
  week: { planned: number; completed: number; days: FollowThroughDay[] };
  /** What moved to tomorrow because it was not done. */
  movedToTomorrow: Array<{ title: string; subject: string }>;
  /**
   * 0 nothing, 1 the student gets a message, 2 a guardian report is ready to be
   * looked at before it is sent. Nothing is sent from here.
   */
  escalation: 0 | 1 | 2;
  /** The sentence the student would read, or null when there is nothing to say. */
  studentMessage: string | null;
  /** The report as it would read, prepared and never sent. */
  guardianReport: { title: string; lines: string[] } | null;
  /** His own words for this week, if he wrote them. */
  commitment: { text: string; weekStart: string; at: string } | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDaysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((to - from) / DAY_MS);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week that contains this date. */
export function weekStartOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDay(); // 0 = Sunday
  const back = day === 0 ? 6 : day - 1;
  return addDays(iso, -back);
}

function dayCounts(nodes: PlanNode[]): { planned: number; completed: number } {
  let completed = 0;
  for (const node of nodes) if (node.status === "done") completed += 1;
  return { planned: nodes.length, completed };
}

/**
 * The whole picture, from stored facts only. `dailyLog` holds the days that have
 * already passed; today comes from the live plan.
 */
export function computeFollowThrough(state: CoreState): FollowThrough {
  const todayIso = state.todayIso;
  const log = state.dailyLog ?? {};
  const today = dayCounts(state.currentPlan.days[0]?.nodes ?? []);
  const todayEntry: FollowThroughDay = { date: todayIso, ...today };

  // ---- streak: consecutive days with something finished, ending today or yesterday
  let streak = 0;
  let cursor = today.completed > 0 ? todayIso : addDays(todayIso, -1);
  for (let guard = 0; guard < 400; guard += 1) {
    const entry = log[cursor];
    if (!entry) break;
    if (entry.completed <= 0) break;
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  // ---- missed days in a row, ending today
  let missedStreak = 0;
  let missedCursor = todayIso;
  for (let guard = 0; guard < 400; guard += 1) {
    const entry = missedCursor === todayIso ? { planned: today.planned, completed: today.completed } : log[missedCursor];
    if (!entry) break;
    // A day with nothing planned is not a miss: there was nothing to miss.
    if (entry.planned === 0) break;
    if (entry.completed > 0) break;
    missedStreak += 1;
    missedCursor = addDays(missedCursor, -1);
  }

  // ---- the week, Monday to today
  const weekStart = weekStartOf(todayIso);
  const weekDays: FollowThroughDay[] = [];
  for (let iso = weekStart; iso <= todayIso; iso = addDays(iso, 1)) {
    if (iso === todayIso) {
      weekDays.push(todayEntry);
      continue;
    }
    const entry = log[iso];
    if (entry) weekDays.push({ date: iso, ...entry });
  }
  const week = {
    planned: weekDays.reduce((sum, day) => sum + day.planned, 0),
    completed: weekDays.reduce((sum, day) => sum + day.completed, 0),
    days: weekDays,
  };

  // ---- what a miss pushed forward: unfinished items that are now overdue
  const movedToTomorrow: Array<{ title: string; subject: string }> = [];
  for (const day of state.currentPlan.days) {
    if (isoDaysBetween(todayIso, day.date) > 1) break;
    for (const node of day.nodes) {
      if (node.status === "done") continue;
      if (isoDaysBetween(node.dueDate, todayIso) > 0) {
        movedToTomorrow.push({ title: node.title, subject: node.subjectName });
      }
    }
  }

  // ---- escalation, in degrees
  const escalation: 0 | 1 | 2 = missedStreak >= 3 ? 2 : missedStreak === 2 ? 1 : 0;
  const studentMessage =
    escalation === 0
      ? null
      : escalation === 1
        ? "يومين من غير حاجة تخلص. مفيش لوم، بس خلّينا نبدأ النهاردة بحاجة واحدة صغيرة."
        : "تلات أيام من غير حاجة تخلص. فيه تقرير جاهز لولي الأمر — مش هيتبعت غير لما يتشاف ويتوافق عليه.";

  const guardianReport =
    escalation === 2
      ? {
          title: "تقرير الأسبوع — للأرقام اللي الطالب شايفها بنفسه",
          lines: [
            `خلص ${week.completed} من ${week.planned} بند في الأسبوع ده.`,
            `النهاردة: ${today.completed} من ${today.planned}.`,
            movedToTomorrow.length > 0
              ? `فيه ${movedToTomorrow.length} بند لسه مفتوح واتنقل لبكرة.`
              : "مفيش بنود متأخرة.",
          ],
        }
      : null;

  const commitment =
    state.weeklyCommitment && state.weeklyCommitment.weekStart === weekStart ? state.weeklyCommitment : null;

  return {
    streak,
    missedStreak,
    today: todayEntry,
    week,
    movedToTomorrow,
    escalation,
    studentMessage,
    guardianReport,
    commitment,
  };
}
