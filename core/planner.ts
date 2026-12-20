import { daysUntilExamDate } from "../shared/cairo-baccalaureate-exam-calendar";
import { CATALOG_LESSONS, CATALOG_SUBJECTS, CATALOG_TEACHERS } from "./catalog";
import { ARABIC_BRANCHES, type ArabicBranch } from "./arabic-branches";
import { assertCalmEgyptianCopy } from "./llm";
import { selectBestSourceForLessons, toSourceRef } from "./rules";
import { OMAR_PLAN_EXCLUDED_LESSON_IDS, OMAR_PLAN_EXCLUDED_SUBJECT_IDS } from "./seed/omar-progress";
import { dayCapMinutes, trimDay } from "./ai/energy-effects";
import type {
  CapOption,
  Comparison,
  Exam,
  Lesson,
  LessonProgressState,
  PlanDay,
  PlanMode,
  PlanNode,
  PlanVersion,
  Student,
  StudySource,
} from "./types";

const ARABIC_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function addDaysIso(iso: string, offset: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** أرقام عربية-هندية: أي رقم بيتحط في نص عربي بيعدي من هنا. */
export function arNum(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

export function formatDayLabelAr(dateIso: string, todayIso: string): string {
  if (dateIso === todayIso) return "النهارده";
  if (dateIso === addDaysIso(todayIso, 1)) return "بكرة";
  const d = new Date(dateIso + "T00:00:00Z");
  const dow = ARABIC_DAYS[d.getUTCDay()];
  const dayNum = arNum(d.getUTCDate());
  const mon = ARABIC_MONTHS[d.getUTCMonth()];
  return `${dow} ${dayNum} ${mon}`;
}

export function formatLessonsCountAr(n: number): string {
  if (n <= 0) return "0 دروس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${n} دروس`;
  return `${n} درس`;
}

/** Minutes a named daily-cap choice resolves to for planning. Not a progress measure. */
const NAMED_CAP_MINUTES: Record<string, number> = {
  variable: 45,
  shifts: 60, // project shift / study shift / work shift
  split: 120, // two separate hours across the day
  after_school: 45,
  weekend: 90,
};

export function resolveNumericCap(cap: CapOption): number {
  if (typeof cap === "number") return cap;
  return NAMED_CAP_MINUTES[cap] ?? 45;
}

export function selectDeterministicMode(params: {
  student: Student;
  exams: Exam[];
  todayIso: string;
  adherenceVariancePct: number;
  remainingLoadMin: number;
}): { mode: PlanMode; reason: string } {
  const { student, exams, todayIso, adherenceVariancePct, remainingLoadMin } = params;
  const nearExam = exams.find((e) => {
    if (!e.date || e.confidence < 60) return false;
    const diff = daysUntilExamDate(e.date, todayIso);
    return diff >= 0 && diff <= 21;
  });

  if (nearExam && remainingLoadMin > resolveNumericCap(student.dailyMinuteCap) * 7) {
    return {
      mode: "time",
      reason: `فيه امتحان قريب لـ ${nearExam.subjectName}، فوضع الوقت يضمن إننا ما نعدّيش ميزانيتك اليومية`,
    };
  }
  if (student.dailyMinuteCap === "variable" || adherenceVariancePct > 40) {
    return {
      mode: "task",
      reason: "وقتك اليومي متغير، فوضع المهمة الواحدة أريح وأوضح ليك",
    };
  }
  return {
    mode: student.planMode,
    reason: student.planMode === "time" ? "ماشيين على وضع الوقت حسب اختيارك" : "ماشيين على وضع المهمة الواحدة حسب اختيارك",
  };
}


/**
 * Spreads the queue across the subjects that are actually in play instead of
 * letting one subject consume every day.
 *
 * The near exam carries the larger share, every subject gets at least one turn
 * inside the first cycle, and the day budget is untouched: the items are only
 * reordered, so each day still takes what it took before. That is what stops
 * the plan being a single queue sorted by urgency.
 */
/**
 * One node, one place in the plan.
 *
 * A node id names a lesson (or one part of it), so a second copy of the same id
 * on a later day is always the same work offered twice: his board showed the same
 * History lesson finished on the 17th and waiting again on the 18th. The first
 * copy wins, except that a finished copy wins over an unfinished one, so the
 * record of what he did is never the copy that gets dropped.
 */
/**
 * Inside a day, the longest thing comes first. A two-hour evening starts at its
 * sharpest, and the short items land when he is tired; the order inside a day
 * carries that intent, and nothing else about the day changes.
 */
export function orderDaysHardestFirst(days: PlanDay[]): PlanDay[] {
  return days.map((day) => ({
    ...day,
    nodes: [...day.nodes].sort((a, b) => {
      /* An exam block and an outstanding homework keep their place: the homework
         rule is that it comes before any further lesson on its day. */
      const rank = (node: PlanNode) => (node.kind === "exam" ? -1 : node.kind === "practice" ? -1 : 0);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return (b.estimatedMinutes ?? 0) - (a.estimatedMinutes ?? 0);
    }),
  }));
}

export function dedupeDays(days: PlanDay[]): PlanDay[] {
  const finished = new Set<string>();
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.status === "done") finished.add(node.id);
    }
  }
  const seen = new Set<string>();
  return days.map((day) => ({
    ...day,
    nodes: day.nodes.filter((node) => {
      if (node.kind === "exam" || node.kind === "buffer") return true;
      const isDone = node.status === "done";
      /* A finished copy elsewhere in the plan means this unfinished copy is the
         same work offered twice: drop it. */
      if (!isDone && finished.has(node.id)) return false;
      if (seen.has(node.id)) return false;
      seen.add(node.id);
      return true;
    }),
  }));
}

export function interleaveBySubject<T extends { subjectId: string }>(
  items: T[],
  weightOf: (subjectId: string) => number,
  firstSubjectId?: string,
): T[] {
  const bySubject = new Map<string, T[]>();
  for (const item of items) {
    const list = bySubject.get(item.subjectId) ?? [];
    list.push(item);
    bySubject.set(item.subjectId, list);
  }
  const subjects = [...bySubject.keys()];
  if (subjects.length <= 1) return items;

  // A cycle lists each subject as many times as its weight, so the urgent
  // subject comes round more often without ever starving the others.
  const cycle: string[] = [];
  const maxWeight = Math.max(...subjects.map((s) => Math.max(1, weightOf(s))));
  for (let round = 0; round < maxWeight; round += 1) {
    for (const subjectId of subjects) {
      if (Math.max(1, weightOf(subjectId)) > round) cycle.push(subjectId);
    }
  }
  if (firstSubjectId && cycle.includes(firstSubjectId)) {
    const at = cycle.indexOf(firstSubjectId);
    cycle.push(...cycle.splice(0, at));
  }

  const out: T[] = [];
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const subjectId of cycle) {
      const list = bySubject.get(subjectId);
      const next = list?.shift();
      if (next) {
        out.push(next);
        progressed = true;
      }
    }
  }
  return out;
}

export function buildDeterministicPlan(params: {
  student: Student;
  lessonStates: Record<string, LessonProgressState>;
  sources: StudySource[];
  exams: Exam[];
  todayIso: string;
  nextVersion: number;
  existingCompletedToday?: PlanNode[];
  existingPinnedDates?: Record<string, string>; // lessonId -> preserved manual dueDate
  thinForWindowDays?: number; // when backlog / tight exam forces dropping optional depth
  pinnedFirstNodeSubjectId?: string;
  /** The lesson he is on today. It is planned first, whatever catalog order says. */
  todayFocusLessonId?: string;
  /** طاقة كل يوم: بتحدد طول اليوم نفسه، مش بس الطريقة. */
  energyByDate?: Record<string, number>;
  /**
   * Scenario-only: keep the Arabic book texts schedulable. Arabic now schedules
   * its thirteen lectures, and the texts are coverage; the two review-selection
   * scenarios predate that and exist to test review bundling over book lessons.
   */
  scheduleCoverageOnly?: boolean;
  /** Outstanding graded work with no due date. The never-entered one goes first. */
  homework?: Array<{ id: string; label: string; marks: number; entered: boolean }>;
  /** True only while the account still holds the demo: its own exclusions apply there. */
  isSeed?: boolean;
}): {
  plan: PlanVersion;
  comparisons: Record<string, Comparison>;
  questionsNeeded: { nodeId: string; lessonId: string; subjectName: string }[];
} {
  const {
    student,
    lessonStates,
    sources,
    exams,
    todayIso,
    nextVersion,
    existingCompletedToday = [],
    existingPinnedDates = {},
    isSeed = false,
    thinForWindowDays,
  } = params;

  const cap = resolveNumericCap(student.dailyMinuteCap);
  const maxAllowedDailyMin = Math.min(Math.floor(cap * 1.25), cap + 15);

  const mode = student.planMode;
  const enrolledSet = new Set(student.enrolledSubjectIds);

  // Eligible lessons in curriculum prerequisite order
  const subjectOrder = new Map(CATALOG_SUBJECTS.map((s, idx) => [s.id, idx]));
  /* These exclusions are one student's own choices (he paused English). They
     belong to the demo; a real account plans every subject it enrolled in. */
  const excluded = new Set(isSeed ? OMAR_PLAN_EXCLUDED_LESSON_IDS : []);
  // A whole subject can be paused: it still counts in coverage, it just never
  // becomes a task.
  const excludedSubjects = new Set(isSeed ? OMAR_PLAN_EXCLUDED_SUBJECT_IDS : []);
  /* Arabic is not planned from the catalogue any more. Its lectures are not a
     sequence of work: the book's branches are, and his position in each branch
     decides what comes next. So the catalogue's Arabic lessons are dropped here
     and the branches supply the items, in their own order, from their cursors.
     A branch with no known position, or whose next item is in doubt, supplies
     nothing at all: absence of a position is not position zero. */
  const arabicBranches: ArabicBranch[] = ARABIC_BRANCHES;
  const branchLessons = arabicBranches.flatMap((branch) => {
    if (!branch.cursor || branch.unsettled) return [];
    const index = branch.items.findIndex((entry) => entry.title === branch.cursor);
    if (index < 0) return [];
    return branch.items.slice(index + 1).map((entry, offset) => {
      const lesson: Lesson = {
        id: entry.id,
        subjectId: "ARB_G2_BAC",
        chapterTitle: branch.name,
        titleAr: `${branch.name}: ${entry.title}`,
        order: offset + 1,
        prerequisites: [],
        sourceIds: [],
        /* Provenance travels with the item: a compiled branch list is weaker
           evidence than the printed index, and the confidence says so. */
        source: branch.source,
        confidence: branch.confidence === "printed" ? 90 : 70,
        created_at: "2026-12-17T00:00:00.000Z",
        version: 1,
      };
      return lesson;
    });
  });

  const branchLessonIds = new Set(branchLessons.map((lesson) => lesson.id));
  const allCandidateLessons = [...CATALOG_LESSONS, ...branchLessons]
    .filter(
      (l) =>
        enrolledSet.has(l.subjectId) &&
        !excludedSubjects.has(l.subjectId) &&
        !excluded.has(l.id) &&
        /* The Arabic catalogue stays out: only the branch items above speak for
           Arabic, so a lesson that is neither a branch item nor another subject
           is not a candidate. */
        (l.subjectId !== "ARB_G2_BAC" || branchLessonIds.has(l.id) || params.scheduleCoverageOnly === true) &&
        /* English unit one is behind him: the platform shows 33 of its 35 pages
           opened and the only recorded grades are that unit's (16 attempts, best
           96%). So the plan resumes at the start of unit two instead of
           re-teaching unit one, and it is a lesson-level rule, not a subject
           one: the subject is planned. */
        !(isSeed && l.subjectId === "ENG1_G2_BAC" && l.id.startsWith("ENG_U1_")) &&
        // A coverage-only lesson is what a lecture covered, never a task of its own.
        (params.scheduleCoverageOnly === true || !l.coverageOnly) &&
        !lessonStates[l.id]?.confirmedCompletion,
    )
    .sort((a, b) => {
    const aNeeds = lessonStates[a.id]?.needsExplanation ? 0 : 1;
    const bNeeds = lessonStates[b.id]?.needsExplanation ? 0 : 1;
    if (aNeeds !== bNeeds) return aNeeds - bNeeds;
    // A lesson he already began comes before one he has not touched: starting
    // the next chapter while half of this one is open is how work gets lost.
    const aStarted = lessonStates[a.id]?.started ? 0 : 1;
    const bStarted = lessonStates[b.id]?.started ? 0 : 1;
    if (aStarted !== bStarted) return aStarted - bStarted;
    // Prerequisite gaps / earlier order outrank optional depth
    const aOpt = a.optionalDepth ? 1 : 0;
    const bOpt = b.optionalDepth ? 1 : 0;
    if (aOpt !== bOpt) return aOpt - bOpt;
    if (a.order !== b.order) return a.order - b.order;
    return (subjectOrder.get(a.subjectId) ?? 0) - (subjectOrder.get(b.subjectId) ?? 0);
  });

  // Prioritize subjects with exams within 14 days
  const urgentSubjects = new Set(
    exams
      .filter((e) => {
        if (!e.date || e.confidence < 60) return false;
        const diff = daysUntilExamDate(e.date, todayIso);
        return diff >= 0 && diff <= 14;
      })
      .map((e) => e.subjectId),
  );

  allCandidateLessons.sort((a, b) => {
    const au = urgentSubjects.has(a.subjectId) ? 0 : 1;
    const bu = urgentSubjects.has(b.subjectId) ? 0 : 1;
    if (au !== bu) return au - bu;
    return a.order - b.order;
  });

  if (process.env.PLAN_DEBUG) {
    const counts: Record<string, number> = {};
    for (const l of allCandidateLessons) counts[l.subjectId] = (counts[l.subjectId] ?? 0) + 1;
    console.log("candidates per subject:", JSON.stringify(counts));
  }

  // Group lessons that share a single high-coverage compressed review (never create 3 nodes when 1 review covers all 3)
  const scheduledGroups: Lesson[][] = [];
  const consumedLessonIds = new Set<string>();

  for (const lesson of allCandidateLessons) {
    if (consumedLessonIds.has(lesson.id)) continue;
    const st = lessonStates[lesson.id];
    const exposures = st?.exposures ?? 0;

    // Look for a multi-lesson compressed review if seen once before
    if (exposures >= 1) {
      const bundleReview = sources.find(
        (s) =>
          s.kind === "review" &&
          !s.locked &&
          s.coverageRatio >= 0.8 &&
          s.lessonIds.length > 1 &&
          s.lessonIds.includes(lesson.id),
      );
      if (bundleReview) {
        const bundleLessons = bundleReview.lessonIds
          .map((lid) => allCandidateLessons.find((x) => x.id === lid))
          .filter((x): x is Lesson => Boolean(x) && !consumedLessonIds.has(x!.id));
        if (bundleLessons.length > 1) {
          bundleLessons.forEach((bl) => consumedLessonIds.add(bl.id));
          scheduledGroups.push(bundleLessons);
          continue;
        }
      }
    }

    consumedLessonIds.add(lesson.id);
    scheduledGroups.push([lesson]);
  }

  // Convert groups to logical pre-split items via rules.ts
  interface RawPlannedItem {
    group: Lesson[];
    subjectId: string;
    subjectName: string;
    kind: PlanNode["kind"];
    title: string;
    minutes: number;
    reasonText: string;
    reasonRuleId: string;
    reasonSource: string;
    confidence: number;
    sourceId: string | null;
    status: PlanNode["status"];
    optionalDepth: boolean;
    pinnedDate?: string;
    comparison?: Comparison;
  }

  const comparisons: Record<string, Comparison> = {};
  const questionsNeeded: { nodeId: string; lessonId: string; subjectName: string }[] = [];
  const rawItems: RawPlannedItem[] = [];

  for (const group of scheduledGroups) {
    const primary = group[0];
    const subName = CATALOG_SUBJECTS.find((s) => s.id === primary.subjectId)?.nameAr ?? primary.subjectId;
    const res = selectBestSourceForLessons({
      lessons: group,
      student,
      allSources: sources,
      teachers: CATALOG_TEACHERS,
      lessonStates,
      exams,
      todayIso,
    });

    const nodeKind: PlanNode["kind"] =
      res.chosen?.kind === "review" ? "review" : "lesson";

    const title =
      group.length > 1
        ? `مراجعة ${primary.chapterTitle} (${formatLessonsCountAr(group.length)})`
        : primary.titleAr;

    const status: PlanNode["status"] = res.needsExplanationQuestion
      ? "needs_explanation"
      : "upcoming";

    rawItems.push({
      group,
      subjectId: primary.subjectId,
      subjectName: subName,
      kind: nodeKind,
      title: assertCalmEgyptianCopy(title),
      // A captured lecture with no reported duration is not a zero-minute task.
      minutes: res.chosen && res.chosen.durationKnown !== false ? res.chosen.actualDurationMin : 30,
      reasonText: assertCalmEgyptianCopy(res.reasonText),
      reasonRuleId: res.reasonRuleId,
      reasonSource: res.reasonSource,
      confidence: res.confidence,
      sourceId: res.chosen?.id ?? null,
      status,
      optionalDepth: group.every((l) => Boolean(l.optionalDepth)),
      pinnedDate: existingPinnedDates[primary.id],
      comparison: res.comparison,
    });
  }

  if (process.env.PLAN_DEBUG) {
    const counts: Record<string, number> = {};
    for (const it of rawItems) counts[it.subjectId] = (counts[it.subjectId] ?? 0) + 1;
    console.log("rawItems per subject:", JSON.stringify(counts), "windowCap", (thinForWindowDays ?? 7) * cap);
  }

  // Thin out optional depth BEFORE stacking when exam/window capacity requires it
  const windowDays = thinForWindowDays ?? 7;
  const totalWindowCap = windowDays * cap;
  let runningEst = rawItems.reduce((acc, it) => acc + it.minutes, 0);
  const droppedNodeTitles: string[] = [];

  const keptItems: RawPlannedItem[] = [];
  // Keep urgent/core items first; drop optionalDepth tail if over capacity
  for (let i = rawItems.length - 1; i >= 0; i--) {
    const it = rawItems[i];
    if (runningEst > totalWindowCap && it.optionalDepth && !urgentSubjects.has(it.subjectId)) {
      runningEst -= it.minutes;
      droppedNodeTitles.push(it.title);
    } else {
      keptItems.unshift(it);
    }
  }

  // Split long nodes in TIME mode, preserve full items in TASK mode
  const finalNodesQueue: PlanNode[] = [];
  for (const item of keptItems) {
    const baseId = `node_${item.group.map((l) => l.id).join("_")}`;
    const lessonsLabels = item.group.map((l) => l.titleAr);
    const chosenSource = item.sourceId ? sources.find((s) => s.id === item.sourceId) ?? null : null;

    if (mode === "time" && item.minutes > cap) {
      const part1Min = cap;
      const part2Min = Math.max(10, item.minutes - cap);
      const id1 = `${baseId}_p1`;
      const id2 = `${baseId}_p2`;

      if (item.comparison) {
        comparisons[id1] = { ...item.comparison, nodeId: id1 };
        comparisons[id2] = { ...item.comparison, nodeId: id2 };
      }
      finalNodesQueue.push({
        id: id1,
        kind: item.kind,
        title: `${item.title} — الجزء\u00A01`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: part1Min,
        partIndex: 1,
        partTotal: 2,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id1 } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
      finalNodesQueue.push({
        id: id2,
        kind: item.kind,
        title: `${item.title} — الجزء\u00A02`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: Math.min(maxAllowedDailyMin, part2Min),
        partIndex: 2,
        partTotal: 2,
        dueDate: item.pinnedDate ?? addDaysIso(todayIso, 1),
        status: item.status,
        reason: `${item.reasonText} (تكميل الجزء التاني في ميزانية يومك)`,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id2 } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
    } else {
      if (item.comparison) {
        comparisons[baseId] = { ...item.comparison, nodeId: baseId };
      }
      if (item.status === "needs_explanation") {
        questionsNeeded.push({
          nodeId: baseId,
          lessonId: item.group[0].id,
          subjectName: item.subjectName,
        });
      }
      finalNodesQueue.push({
        id: baseId,
        kind: item.kind,
        title: item.title,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: item.minutes,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: baseId } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
    }
  }

  // Create 7–15 day horizon covering upcoming exams within 14 days and their 24h buffer days
  const maxExamOffset = exams
    .filter((e) => e.date && e.confidence >= 60)
    .map((e) => daysUntilExamDate(e.date as string, todayIso))
    .filter((diff) => diff >= 0 && diff <= 14)
    .reduce((mx, diff) => Math.max(mx, diff), 0);
  /* The plan shows two weeks ahead on its own account, not only because an exam
     is coming. Task mode promises one task a day, so the horizon's length is the
     number of tasks he can see: with a seven-day floor, deleting a single exam
     silently shortened his plan from ten days to seven and his week lost three
     tasks. An exam can still stretch the horizon; it can no longer be the only
     reason the horizon has a length. */
  const MIN_HORIZON_DAYS = 14;
  const horizonDays = Math.max(
    MIN_HORIZON_DAYS,
    Math.min(21, Math.max(thinForWindowDays ? thinForWindowDays + 1 : MIN_HORIZON_DAYS, maxExamOffset + 1)),
  );
  const days: PlanDay[] = [];
  for (let d = 0; d < horizonDays; d++) {
    const date = addDaysIso(todayIso, d);
    const examsOnDay = exams.filter((e) => e.date === date && e.confidence >= 60);
    const examsTomorrow = exams.filter((e) => e.date === addDaysIso(date, 1) && e.confidence >= 60);
    const isBuffer = examsTomorrow.length > 0 && d > 0;
    const nodes: PlanNode[] = d === 0 ? [...existingCompletedToday] : [];

    // Put buffer consolidation node before exam (0 new lectures in last 24h)
    if (isBuffer) {
      const targetExam = examsTomorrow[0];
      nodes.push({
        id: `node_buffer_${targetExam.id}_${date}`,
        kind: "buffer",
        title: `تثبيت خفيف قبل امتحان ${targetExam.subjectName}`,
        subjectId: targetExam.subjectId,
        subjectName: targetExam.subjectName,
        linkedLessonIds: targetExam.lessonIds,
        lessonLabels: targetExam.lessonIds
          .map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid)
          .slice(0, 3),
        estimatedMinutes: Math.min(30, cap),
        dueDate: date,
        status: "upcoming",
        reason: "آخر 24 ساعة قبل الامتحان للتثبيت بس، من غير أي شرح جديد",
        reasonRuleId: "RULE_24H_EXAM_FREEZE",
        reasonSource: targetExam.dateSource,
        selectedSourceId: null,
        source: targetExam.dateSource,
        confidence: targetExam.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });
    }

    // Add scheduled exam node markers on exam day
    for (const ex of examsOnDay) {
      nodes.push({
        id: `node_exam_${ex.id}`,
        kind: "exam",
        title: `امتحان ${ex.type === "monthly" ? "شهري" : "مقرر"}: ${ex.subjectName}`,
        subjectId: ex.subjectId,
        subjectName: ex.subjectName,
        linkedLessonIds: ex.lessonIds,
        lessonLabels: ex.lessonIds
          .map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid)
          .slice(0, 3),
        estimatedMinutes: Math.min(45, cap),
        dueDate: date,
        status: "upcoming",
        reason: ex.confirmed
          ? `امتحان مؤكد من: ${ex.dateSource}`
          : `امتحان متوقع (${ex.dateLabel}) — المصدر: ${ex.dateSource}`,
        reasonRuleId: "RULE_EXAM_MILESTONE",
        reasonSource: ex.dateSource,
        selectedSourceId: null,
        source: ex.dateSource,
        confidence: ex.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });
    }

    days.push({
      date,
      dayLabel: formatDayLabelAr(date, todayIso),
      capMin: cap,
      loadMin: nodes.reduce((s, n) => s + n.estimatedMinutes, 0),
      /* هدف اليوم بعدد المهام جنب سقف الوقت: اللي يخلص الأول يوقف اليوم. */
      goalSteps: nodes.length,
      nodes,
      isBuffer,
      examIds: examsOnDay.map((e) => e.id),
    });
  }

  /* Days that received work deferred from an earlier day carry a little more
     than their budget: the debt lands on the day, it is not quietly spread over
     a week the student never sees. */
  const deferredExtra = new Map<string, number>();

  /* الهدف اليومي = ٨٥٪ من السقف، وبيطلع بس لو المنهج مش هيلحق قبل أقرب
     امتحان. السقف المعروض للطالب يفضل زي ما هو. */
  /* السقف سقف مش هدف: بنحزم ٨٥٪ من السقف ونسيب الباقي مساحة للدين — إلا لو
     المنهج مش هيلحق قبل أقرب امتحان، ساعتها بنضغط بالقدر اللي محتاجه فعلاً. */
  const pendingMinutes = finalNodesQueue.reduce((sum, node) => sum + (node.estimatedMinutes || 0), 0);
  const examWindowDays = maxExamOffset >= 1 ? maxExamOffset + 1 : 0;
  const neededPerDay = examWindowDays > 0 ? Math.ceil(pendingMinutes / examWindowDays) : 0;
  const dayBudget = Math.min(maxAllowedDailyMin, Math.min(cap, Math.max(Math.round(cap * 0.85), neededPerDay)));


  // Place manually pinned items onto their exact days first (respecting student.rescheduled)
  const unpinned: PlanNode[] = [];
  for (const node of finalNodesQueue) {
    const lessonId = node.linkedLessonIds[0];
    const pinnedDate = existingPinnedDates[lessonId];
    if (pinnedDate) {
      const targetDay = days.find((d) => d.date === pinnedDate);
      // A pin holds a day, not a promise to overload it: an exam block or a day
      // that is already full is not a valid target, so the node goes back to the
      // allocator, which places it on the nearest day that actually fits.
      /* A day that missed its work carries it tomorrow, and it carries it even
         when tomorrow is already full: deferring it again is how a plan turns
         into a wish. The day may grow past its budget up to a hard ceiling of
         seven items, and the calendar marks it heavy so the student sees the
         debt instead of meeting it by surprise. */
      const roomOnDay = targetDay ? targetDay.loadMin + node.estimatedMinutes <= maxAllowedDailyMin : false;
      const belowCeiling = targetDay ? targetDay.nodes.length < 7 : false;
      const examOnDay = targetDay ? targetDay.examIds.length > 0 : false;
      if (targetDay && !targetDay.isBuffer && !examOnDay && (roomOnDay || belowCeiling)) {
        node.dueDate = targetDay.date;
        targetDay.nodes.push(node);
        targetDay.loadMin += node.estimatedMinutes;
        deferredExtra.set(targetDay.date, 60);
        continue;
      }
    }
    unpinned.push(node);
  }

  // The queue is interleaved by subject before it is placed, so consecutive days
  // rotate through the subjects in play instead of one subject taking the week.
  const orderedQueue = interleaveBySubject(
    unpinned,
    (subjectId) => (urgentSubjects.has(subjectId) ? 3 : 1),
    params.todayFocusLessonId
      ? CATALOG_LESSONS.find((l) => l.id === params.todayFocusLessonId)?.subjectId
      : undefined,
  );
  unpinned.length = 0;
  unpinned.push(...orderedQueue);
  if (process.env.PLAN_DEBUG) {
    console.log("focus:", params.todayFocusLessonId, "first three:", orderedQueue.slice(0, 3).map((n) => n.id).join(","));
    console.log("dropped:", droppedNodeTitles.length, JSON.stringify(droppedNodeTitles.slice(0, 8)));
  }

  // Homework goes on the day after today, before any further lesson: it has no
  // due date of its own, so nothing else would ever bring it forward.
  if (params.homework && params.homework.length > 0) {
    const ordered = [...params.homework].sort((a, b) => Number(a.entered) - Number(b.entered));
    const homeworkNodes: PlanNode[] = ordered.map((hw) => ({
      id: `node_hw_${hw.id}`,
      kind: "practice",
      title: `${hw.label} · ${hw.marks} درجة`,
      subjectId: "PROG_AI_G2_BAC",
      subjectName: "البرمجة والذكاء الاصطناعي",
      // A homework covers the lesson its lecture teaches, so completing it has
      // to move coverage. Without this link the first step of a new plan (an
      // outstanding homework) recorded minutes and no lesson, so the student
      // read "0 of 118" after finishing their first thing.
      linkedLessonIds: homeworkLessonLink(hw.id, "PROG_AI_G2_BAC"),
      lessonLabels: [hw.label],
      estimatedMinutes: 30,
      dueDate: "",
      status: "upcoming",
      reason: hw.entered
        ? `واجب مفتوح من برمجتهالك (${hw.marks} درجة) — مفيش له موعد تسليم`
        : `واجب من برمجتهالك (${hw.marks} درجة) — لسه ما اتعملش، وده أول واحد نبدأ بيه`,
      reasonRuleId: "RULE_HOMEWORK_OUTSTANDING",
      reasonSource: "برمجتهالك",
      selectedSourceId: null,
      source: "برمجتهالك",
      confidence: 90,
      created_at: new Date().toISOString(),
      version: nextVersion,
    } as PlanNode));
    // Only the never-entered one jumps the queue: it goes on the day after
    // today. The rest wait their turn behind the lessons rather than taking the
    // week, because a homework list is not the plan.
    const [first, ...rest] = homeworkNodes;
    if (first) unpinned.splice(Math.min(1, unpinned.length), 0, first);
    unpinned.push(...rest);
  }

  // Allocate unpinned nodes respecting:
  // - Task mode: max 1 study node per day (never stacked)
  // - Time mode: cap + <= 1.25x ceiling & max 3 new nodes/day & no two sources for same lesson on same day
  // - Never schedule new lecture inside 24h before an exam on that subject
  let cursor = 0;
  for (const node of unpinned) {
    let placed = false;
    for (let attempt = 0; attempt < days.length; attempt++) {
      const dayIdx = (cursor + attempt) % days.length;
      const day = days[dayIdx];
      if (dayIdx < cursor) continue; // keep chronological forward order

      // Check 24h exam freeze on this subject
      const nextDayHasExamForSubj = exams.some(
        (e) =>
          e.subjectId === node.subjectId &&
          e.confidence >= 60 &&
          (e.date === day.date || e.date === addDaysIso(day.date, 1)),
      );
      if (nextDayHasExamForSubj && node.kind === "lesson") continue;

      // Never two nodes touching the exact same primary lesson on the same day
      const sameLessonAlreadyOnDay = day.nodes.some(
        (existing) =>
          existing.kind !== "buffer" &&
          existing.linkedLessonIds.some((lid) => node.linkedLessonIds.includes(lid)),
      );
      if (sameLessonAlreadyOnDay) continue;

      const activeDayNewNodes = day.nodes.filter((n) => n.kind === "lesson" || n.kind === "review").length;
      // The day's minute budget holds in both modes. Task mode promises one task
      // a day, not a licence to stack a lesson on top of a 45-minute exam block:
      // a day that is already carrying an exam is full.
      const proposedLoad = day.loadMin + node.estimatedMinutes;
      const extra = deferredExtra.get(day.date) ?? 0;
      const hardCap = (day.nodes.filter((n) => n.status !== "done").length === 0
        ? Math.max(dayBudget, cap)
        : dayBudget) + extra;
      if (proposedLoad > hardCap) continue;
      if (day.isBuffer) continue;
      const lessonCap = extra > 0 ? 4 : 3;
      if (mode === "task") {
        if (activeDayNewNodes >= 1) continue;
      } else if (activeDayNewNodes >= lessonCap) continue;

      node.dueDate = day.date;
      day.nodes.push(node);
      day.loadMin += node.estimatedMinutes;
      if (mode === "task") cursor = dayIdx + 1;
      placed = true;
      break;
    }

    // If unplaced inside 7-day window because of tight caps, place in next non-buffer day after tail
    if (!placed) {
      const tailIdx = days.findIndex((d, idx) => idx >= cursor && !d.isBuffer && d.loadMin + node.estimatedMinutes <= dayBudget);
      if (tailIdx >= 0) {
        node.dueDate = days[tailIdx].date;
        days[tailIdx].nodes.push(node);
        days[tailIdx].loadMin += node.estimatedMinutes;
      }
    }
  }

  // Promote first non-done node on today (or earliest non-done node) to "active" unless overdue/needs_explanation
  let activeAssigned = false;
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.status === "done" || node.kind === "buffer" || node.kind === "exam") continue;
      if (!activeAssigned) {
        if (node.status !== "needs_explanation") {
          node.status = "active";
        }
        activeAssigned = true;
      } else if (node.status === "active") {
        node.status = "upcoming";
      }
    }
  }

  /* الطاقة = طول اليوم كمان، مش الطريقة بس. اليوم اللي طاقته معروفة بيتقصّر
     على سقفه، والكروت اللي مادخلتش بتتنقل لبكرة بسبب مسجّل — والطالب يشوفها. */
  const energyMap = params.energyByDate ?? {};
  const unscheduled: { id: string; title: string; minutes: number; fromDate: string }[] = [];
  /* النقل بيفضل جوه نافذة أقرب امتحان: يوم بعد الامتحان مش مكان لدين
     النهاردة، والبند اللي مفيش له مكان بيتقال للطالب بدل ما يتخبّى. */
  /* النقل مابيعدّيش بعد بكرة، سواء فيه امتحان بعيد أو لأ: دين النهاردة مش
     حاجة تُدفن بعد أسبوعين. اللي مش لاقي مكان في اليومين الجايين بيتقال
     للطالب باسمه بدل ما يتخبّى. */
  const spreadWindowEnd = addDaysIso(params.todayIso, 2);
  const capOf = (day: PlanDay) => {
    const energy = energyMap[day.date];
    return energy ? dayCapMinutes({ energy: energy as 1 | 2 | 3, capMin: day.capMin }) : day.capMin;
  };
  const relabel = (offset: number) =>
    offset === 1
      ? "اتنقلت لبكرة: طاقة النهاردة محدودة، فاليوم اتقصّر على وقته."
      : offset === 2
        ? "اتنقلت لبعد بكرة: طاقة النهاردة محدودة، والنهاردة وبكرة مليانين."
        : `اتنقلت لليوم اللي بعده بـ${offset} أيام: طاقة النهاردة محدودة والأيام اللي قبل كده مليانة.`;

  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    const dayCap = capOf(day);
    if (day.loadMin <= dayCap) {
      day.capMin = dayCap;
      continue;
    }
    const probe = day.nodes.map((node) => ({ ...node, estimateMin: node.estimatedMinutes }));
    const trimmed = trimDay(probe, dayCap);
    const keptIds = new Set(trimmed.kept.map((node) => node.id));
    const kept = day.nodes.filter((node) => keptIds.has(node.id));
    const moved = day.nodes.filter((node) => !keptIds.has(node.id));
    day.nodes = kept;
    day.capMin = dayCap;
    day.loadMin = kept.reduce((sum, node) => sum + (node.estimatedMinutes || 0), 0);

    /* الدين بيتوزّع، مايتراكمش. كل يوم جاي بياخد لحد سقفه بس، والباقي
       بيكمّل للي بعده — ويوم مستحيل مش بيتبني في سر الطالب. */
    for (const node of moved) {
      const minutes = node.estimatedMinutes || 0;
      let placed = false;
      for (let j = i + 1; j < days.length; j += 1) {
        const target = days[j];
        if (target.date > spreadWindowEnd) break;
        const targetCap = capOf(target);
        if (target.loadMin + minutes <= targetCap) {
          target.nodes = [
            { ...node, dueDate: target.date, reason: relabel(j - i), reasonRuleId: "RULE_ENERGY_TRIMMED" } as PlanNode,
            ...target.nodes,
          ];
          target.loadMin += minutes;
          placed = true;
          break;
        }
      }
      /* مفيش يوم فيه مكان لحد آخر الخطة: مش بنحطّ ٢٤٠ دقيقة على يوم سقفه
         ١٥٠، ومش بنخبّي الحاجة في آخر الخطة. البند بيخرج من الخطة ويتقال
         للطالب صريح — الصدق أرحم من يوم مستحيل. */
      if (!placed) {
        unscheduled.push({ id: node.id, title: node.title, minutes, fromDate: day.date });
      }
    }
  }

  return {
    plan: {
      version: nextVersion,
      mode,
      generatedAt: new Date().toISOString(),
      /* One lesson, one place. A node whose lessons are all already recorded as
         finished is dropped from the plan: a lesson that is done must never come
         back tomorrow as fresh work, whatever route put it in the queue. */
      days: orderDaysHardestFirst(dedupeDays(days)),
      energyUnscheduled: unscheduled,
      droppedNodeTitles,
    },
    comparisons,
    questionsNeeded,
  };
}

/** «محاضرة 6» in a platform homework id maps to the sixth lesson of the subject. */
function homeworkLessonLink(homeworkId: string, subjectId: string): string[] {
  const m = /_L(\d+)_/.exec(homeworkId);
  const lecture = m ? Number(m[1]) : NaN;
  if (!Number.isFinite(lecture) || lecture < 1) return [];
  const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subjectId && !l.coverageOnly).sort(
    (a, b) => a.order - b.order,
  );
  const lesson = lessons[lecture - 1];
  return lesson ? [lesson.id] : [];
}
