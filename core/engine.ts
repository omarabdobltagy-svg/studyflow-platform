import { derivedLessonMinutes, lessonDurationMin } from "./lesson-durations";
import { dayCapMinutes } from "./ai/energy-effects";
import { formatDayLabelAr, arNum } from "./planner";
import { fallbackReason, guardReason } from "./reasonGuard";
import { MAX_SILENT_STEPS, appendLog, movedSteps, type AgentLogEntry } from "./agent";
import { computeFollowThrough } from "./followthrough";
import { nextExamCountdown } from "../shared/cairo-baccalaureate-exam-calendar";
import { catalogLessonCount } from "../shared/sie-learning-progress";
import { CATALOG_LESSONS, CATALOG_SUBJECTS, CATALOG_TEACHERS, CURRICULUM_VERSION, INITIAL_EXAMS } from "./catalog";
import { ARABIC_SKILLS, skillTitlesForLessons } from "./arabic-skills";
import { lectureNumbersForLessons } from "./arabic-lecture-map";
import { OMAR_ARB_LECTURES, arabicLectureTitle } from "./seed/omar-progress";
import { SIE_CHECKPOINT_CHOICES, SIE_SUBJECTS, canonicalBranchTitle } from "../shared/sie-catalog";
import { assertCalmEgyptianCopy, parseTeacherAnnouncement } from "./llm";
import { applyMemoryDecay, checkBehavioralCapCalibration, formatMemoryForUI } from "./memory";
import { computeYearMap } from "./pacing";
import {
  addDaysIso,
  buildDeterministicPlan,
  PLANNER_VERSION,
  clampReviewSharePct,
  formatLessonsCountAr,
  resolveEffectiveCap,
  resolveNumericCap,
  selectDeterministicMode,
} from "./planner";
import { cleanSourceLabel } from "./rules";
import { OMAR_PROGRAM_LECTURES, OMAR_PROGRAM_UNITS } from "./seed/omar-program-lectures";
import { OMAR_CAPTURED_SOURCES, OMAR_CAPTURE_NOTES } from "./seed/omar-lectures";
import { OMAR_PLATFORM_FACTS } from "./seed/omar-platform-facts";
import {
  OMAR_STARTED_EVIDENCE,
  OMAR_STARTED_LESSONS,
  OMAR_OUTSTANDING_HOMEWORK,
  OMAR_STATED_PROGRESS,
  OMAR_STATED_PROGRESS_LESSON_IDS,
  OMAR_TODAY_FOCUS,
} from "./seed/omar-progress";
/** The lesson's chapter, resolved on the server so the client never ships the catalog. */
function branchForLesson(labels: readonly string[] | undefined, title: string): string | null {
  const wanted = [...(labels ?? []), title].map((value) => value.trim()).filter(Boolean);
  const matches = (name: string) =>
    wanted.some((value) => value === name || value.includes(name) || name.includes(value));

  for (const subject of SIE_SUBJECTS) {
    const subjectId = subject.subjectId;
    const choices = SIE_CHECKPOINT_CHOICES[subjectId] ?? [];
    const chosen = choices.find((lesson) => matches(lesson.title.trim()));
    if (chosen) {
      return canonicalBranchTitle(subjectId, chosen) ?? chosen.branchTitle ?? chosen.unitTitle ?? null;
    }
  }

  const catalogHit = CATALOG_LESSONS.find((lesson) => matches(lesson.titleAr.trim()));
  return catalogHit?.chapterTitle?.trim() || null;
}

import type {
  AuthViewerInfo,
  BacklogSummary,
  CapOption,
  Comparison,
  CoreBootstrapSnapshot,
  CoreEvent,
  CoreQuestion,
  CoreState,
  DataOrigin,
  Decision,
  NavDockPosition,
  PlanMode,
  PlanIntensity,
  PlanNode,
  RoadmapExamItem,
  RoadmapSnapshot,
  RoadmapSubjectFolder,
  StudyWindow,
  StudyStyle,
  LessonProgressState,
  ManualTask,
} from "./types";
import { CoreEventSchema, confidenceTier, parseCapOption } from "./types";

export class CoreBoundaryError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * The Arabic name of an enrolled subject. The catalogue carries the four core
 * subjects; the SIE list carries every subject a student can pick, including the
 * ones whose index is not loaded. A raw id is never shown as a subject name.
 */
function subjectNameAr(subjectId: string): string {
  return (
    CATALOG_SUBJECTS.find((s) => s.id === subjectId)?.nameAr ??
    SIE_SUBJECTS.find((s) => s.subjectId === subjectId)?.nameAr ??
    subjectId
  );
}

function toUIConfidence(score: number, source: string): "confirmed" | "probable" | "unconfirmed" {
  const t = confidenceTier(score, source);
  return t === "rejected" ? "unconfirmed" : t;
}

/* نافذة الامتحان القريب: الخطة بتتمدّ أفقها لامتحان جوه أسبوعين. امتحان بعيد
   بأشهر مش نافذة ضيقة — قبل كده كان بيرجّع ١٥٨ يوم، فكل إعادة تخطيط كانت
   تطلع أفق ٢١ يوم بينما أول خطة اتبنت على ١٤، والتبديل بين الأوضاع كان
   بيبان كأنه ضيّع دروس. */
const THIN_WINDOW_MAX_DAYS = 14;

function daysUntilExam(todayIso: string, exams: CoreState["exams"]): number | undefined {
  const next = nextExamCountdown(
    exams.filter((e) => e.confidence >= 60).map((e) => e.date),
    todayIso,
  );
  if (!next || next.days > THIN_WINDOW_MAX_DAYS) return undefined;
  return Math.max(1, next.days);
}

function saveUndoCheckpoint(state: CoreState): void {
  const v = state.currentPlan.version;
  state.planHistory[v] = structuredClone(state.currentPlan);
  state.previousStatesForUndo[v] = {
    lessonStates: structuredClone(state.lessonStates),
    student: structuredClone(state.student),
  };
  /* الاحتفاظ بالخطة السابقة للتراجع مطلوب، لكن عشر نسخ من خطة سنة (١٥٨ يوم،
     ١١٤ عقدة) معناها فوق الميجابايت في صف D1 واحد — والحساب بيقف عن الحفظ
     بصمت (SQLITE_TOOBIG). تلات نسخ كفاية للتراجع، والباقي بيتشال. */
  const keys = Object.keys(state.planHistory).map(Number).sort((a, b) => a - b);
  while (keys.length > 3) {
    const old = keys.shift()!;
    delete state.planHistory[old];
    delete state.previousStatesForUndo[old];
  }
}

function collectPinnedAndCompleted(state: CoreState): {
  completedToday: PlanNode[];
  pinnedDates: Record<string, string>;
} {
  const completedToday: PlanNode[] = [];
  const pinnedDates: Record<string, string> = {};
  const todayDay = state.currentPlan.days.find((d) => d.date === state.todayIso);
  if (todayDay) {
    for (const n of todayDay.nodes) {
      if (n.status === "done") completedToday.push(structuredClone(n));
    }
  }
  for (const d of state.decisions) {
    if (d.eventType === "student.rescheduled" && !d.undoneAt) {
      const lid = typeof d.inputs.lessonId === "string" ? d.inputs.lessonId : null;
      const target = typeof d.inputs.targetDate === "string" ? d.inputs.targetDate : null;
      if (lid && target) pinnedDates[lid] = target;
    }
  }
  return { completedToday, pinnedDates };
}

/**
 * What the days before today planned and did not finish.
 *
 * A step the student finished is not a debt, and neither is an exam marker or a
 * buffer: those are calendar facts. Everything else that is still open on a day
 * that has passed is read here before the plan is rebuilt, so a rebuild can
 * carry it instead of losing it. A manual task and a homework are excluded
 * because they are written back from their own lists.
 */
export function collectCarryOver(state: CoreState, todayIso: string): PlanNode[] {
  const out: PlanNode[] = [];
  for (const day of state.currentPlan?.days ?? []) {
    if (day.date >= todayIso) continue;
    for (const node of day.nodes) {
      if (node.status === "done") continue;
      if (node.kind === "buffer" || node.kind === "exam") continue;
      if (node.id.startsWith("node_manual_") || node.id.startsWith("node_hw_")) continue;
      /* Work that is now recorded as finished is not a debt. */
      const lessons = node.linkedLessonIds ?? [];
      if (lessons.length > 0 && lessons.every((id) => state.lessonStates[id]?.confirmedCompletion)) continue;
      out.push({ ...structuredClone(node), movedFrom: node.movedFrom ?? day.date });
    }
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * His own tasks.
 *
 * The planner is the book's order; this is what he wrote himself. The two meet
 * in one place: a node on the day he chose, with the same shape as every other
 * row, so finishing it, counting it and reading it need no second code path.
 * ------------------------------------------------------------------------- */
const MANUAL_NODE_PREFIX = "node_manual_";

export function manualNodeId(taskId: string): string {
  return `${MANUAL_NODE_PREFIX}${taskId}`;
}

/** The task behind a row, or null when the row came from the plan itself. */
export function manualTaskIdOf(nodeId: string): string | null {
  return nodeId.startsWith(MANUAL_NODE_PREFIX) ? nodeId.slice(MANUAL_NODE_PREFIX.length) : null;
}

/**
 * مدة الكارت ومصدرها.
 *
 * `known`: المنصة قالت المدة بنفسها (جدول `LESSON_DURATION_MIN`).
 * `derived`: مفيش مدة من المنصة، والرقم جاي من الخطة أو من تقدير مشتق.
 * `unknown`: مفيش رقم خالص — والواجهة تقول «مش معروف».
 */
function nodeMinutesKnown(node: PlanNode): number | null {
  return lessonDurationMin(node.title, ...(node.lessonLabels ?? []));
}

function estimateForNode(node: PlanNode, skillCount: number): number {
  const real = nodeMinutesKnown(node);
  if (real !== null) return real;
  const planned = Number(node.estimatedMinutes);
  if (Number.isFinite(planned) && planned > 0) return Math.round(planned);
  return (
    derivedLessonMinutes({
      subjectName: node.subjectName,
      skillCount,
      lessonCount: node.linkedLessonIds?.length ?? 0,
    }) ?? 0
  );
}

function estimateStatusForNode(node: PlanNode, skillCount: number): "known" | "derived" | "unknown" {
  if (nodeMinutesKnown(node) !== null) return "known";
  const planned = Number(node.estimatedMinutes);
  if (Number.isFinite(planned) && planned > 0) return "derived";
  return derivedLessonMinutes({
    subjectName: node.subjectName,
    skillCount,
    lessonCount: node.linkedLessonIds?.length ?? 0,
  }) !== null
    ? "derived"
    : "unknown";
}

function manualNode(task: ManualTask, version: number): PlanNode {
  const done = Boolean(task.doneAt);
  return {
    id: manualNodeId(task.id),
    kind: "practice",
    title: task.title,
    subjectId: task.subjectId,
    subjectName: task.subjectName,
    linkedLessonIds: task.lessonId ? [task.lessonId] : [],
    lessonLabels: [],
    estimatedMinutes: task.minutes,
    dueDate: task.date,
    status: done ? "done" : "upcoming",
    reason: task.lessonId
      ? "محاضرة من المنهج حطيتها بنفسك على اليوم ده"
      : "مهمة كتبتها بنفسك وحطيتها على اليوم ده",
    reasonRuleId: "RULE_STUDENT_ADDED_TASK",
    reasonSource: "أنت",
    selectedSourceId: null,
    source: "أنت",
    confidence: 100,
    created_at: task.createdAt,
    version,
  };
}

/**
 * Put his own tasks back onto the plan, every time the plan is read or rebuilt.
 * Idempotent by construction: the manual rows are cleared first and written
 * again from the tasks, so a replan can neither duplicate nor drop them.
 */
export function materializeManualTasks(state: CoreState): void {
  const tasks = state.manualTasks ?? [];
  for (const day of state.currentPlan.days) {
    const kept = day.nodes.filter((node) => !node.id.startsWith(MANUAL_NODE_PREFIX));
    if (kept.length !== day.nodes.length) {
      day.nodes = kept;
      day.loadMin = kept.reduce((sum, node) => sum + (node.estimatedMinutes ?? 0), 0);
    }
  }
  for (const task of tasks) {
    const day = state.currentPlan.days.find((d) => d.date === task.date);
    /* A day outside the plan's window has nowhere to show it, so the task waits
       in the state until the window reaches it rather than landing somewhere it
       was not put. */
    if (!day) continue;
    const node = manualNode(task, state.currentPlan.version);
    day.nodes.push(node);
    day.loadMin += node.estimatedMinutes;
  }
}

function recordDecision(
  state: CoreState,
  partial: Omit<Decision, "id" | "source" | "confidence" | "created_at" | "version" | "previousPlanVersion" | "newPlanVersion">,
  prevVersion: number,
  newVersion: number,
): Decision {
  const d: Decision = {
    ...partial,
    id: `dec_${Date.now()}_${state.decisions.length + 1}`,
    summary: assertCalmEgyptianCopy(partial.summary),
    reason: assertCalmEgyptianCopy(partial.reason),
    previousPlanVersion: prevVersion,
    newPlanVersion: newVersion,
    source: "محرك قرار SIE",
    confidence: 94,
    created_at: new Date().toISOString(),
    version: newVersion,
  };
  /* إعداد واحد بيتغير = طلب واحد = سطر. ست إعدادات في عملية تبديل واحدة كانت
     بتطلّع ست سطور بنفس المعنى، والطالب شاف ١٢ سطر في يوم. السطر بيمثّل
     العملية مش الحقل: لو آخر سطر هو نفس النوع ونفس القاعدة وقريب في الوقت،
     بنحدّثه بدل ما نضيف واحد جديد. */
  const COALESCE_MS = 15 * 60 * 1000;
  const last = state.decisions[0];
  const coalesce =
    last &&
    !last.undoneAt &&
    last.eventType === d.eventType &&
    last.ruleFired === d.ruleFired &&
    /* نفس النص كمان: تبديل النمط من وقت لمهمة ومن مهمة لوقت عمليتين
       مختلفتين بنفس القاعدة، ومينفعش يتجمّعوا في سطر واحد. */
    last.summary === d.summary &&
    Date.now() - Date.parse(last.created_at) < COALESCE_MS;
  if (coalesce) {
    d.id = last.id;
    d.created_at = last.created_at;
    state.decisions[0] = d;
  } else {
    state.decisions.unshift(d);
  }

  // Every autonomous change leaves a line in the agent log, with the order it
  // replaced and the order it wrote, so the changes screen shows real movement.
  const beforeOrder = (state.planHistory[prevVersion]?.days[0]?.nodes ?? []).map((n) => n.id);
  const afterOrder = (state.currentPlan?.days[0]?.nodes ?? []).map((n) => n.id);
  if (beforeOrder.length > 0 && afterOrder.length > 0) {
    const action = movedSteps(beforeOrder, afterOrder) > MAX_SILENT_STEPS ? "propose_change" : "replan";
    const entry: AgentLogEntry = {
      at: d.created_at,
      action,
      before: beforeOrder,
      after: afterOrder,
      why: d.summary,
    };
    state.agent = { ...(state.agent ?? {}), log: appendLog(state.agent?.log ?? [], entry) };
  }
  return d;
}

/**
 * Keep a stored state on the real calendar. When the day has moved since the
 * plan was built, rebuild the plan from the new today and carry the manual
 * pins with it, so "today" is never a day behind the clock.
 */
export function rollStateToToday(state: CoreState, todayIso: string): { state: CoreState; rolled: boolean } {
  if (state.todayIso === todayIso) return { state, rolled: false };
  // Write yesterday down before the plan forgets it: a streak and a week's
  // record can only be read from days that were kept.
  const leaving = state.currentPlan.days.find((day) => day.date === state.todayIso);
  if (leaving) {
    const log = (state.dailyLog ||= {});
    log[leaving.date] = {
      planned: leaving.nodes.length,
      completed: leaving.nodes.filter((node) => node.status === "done").length,
    };
  }
  const { pinnedDates } = collectPinnedAndCompleted(state);
  const nextVersion = state.currentPlan.version + 1;
  const built = buildDeterministicPlan({
    student: state.student,
    energyByDate: state.student.energyByDate ?? {},
    lessonStates: state.lessonStates,
    sources: state.sources,
    exams: state.exams,
    todayIso,
    nextVersion,
    existingCompletedToday: [],
    existingPinnedDates: pinnedDates,
    carryOver: collectCarryOver(state, todayIso),
    thinForWindowDays: daysUntilExam(todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
  });
  state.planHistory[nextVersion] = structuredClone(state.currentPlan);
  state.todayIso = todayIso;
  state.currentPlan = built.plan;
  state.currentPlan.generatedAt = new Date().toISOString();
  return { state, rolled: true };
}

/**
 * A stored plan is built against a lesson list, so when that list changes the
 * stored plan is a shape the lessons no longer have: it names nodes whose
 * lessons are gone and days that were arranged around them. Rebuild it here, on
 * load, so a student who already has a plan gets the new board on his next
 * visit instead of only fresh accounts getting it.
 */
/**
 * A completion survives only if something can be shown for it.
 *
 * Two things can: a captured lecture for that lesson which the platform says
 * was opened or finished, or the student's own first-person account of where he
 * has got to. Anything else is a remembered sentence about what he studies, and
 * a scope sentence is not a record of work. This is the general rule, not a
 * one-off cleanup: a seed that invents a completion is dropped on the next load
 * the same way, so it cannot come back in through a different list.
 */
export const PROGRESS_PROVENANCE_VERSION = 1;
export const STATED_PROGRESS_VERSION = 3;

/** Bumped when a "he began it" statement is applied. */
export const STARTED_PROGRESS_VERSION = 1;

/**
 * A started lesson is not a completion, so it is applied apart from the stated
 * list and never sets confirmedCompletion. What it does is change the plan: the
 * planner resumes it before it opens a new lesson in the same subject.
 */
export function applyStartedProgress(state: CoreState): { state: CoreState; applied: string[] } {
  if (state.startedProgressVersion === STARTED_PROGRESS_VERSION) return { state, applied: [] };
  if (state.scenarioName !== "normal" || !state.isSeed) return { state, applied: [] };
  const applied: string[] = [];
  for (const [lessonId, percent] of Object.entries(OMAR_STARTED_LESSONS)) {
    const current = state.lessonStates[lessonId];
    state.lessonStates[lessonId] = {
      lessonId,
      exposures: Math.max(1, current?.exposures ?? 0),
      covered: current?.covered ?? false,
      confirmedCompletion: false,
      lastExposureAt: current?.lastExposureAt ?? null,
      lastSourceId: current?.lastSourceId ?? null,
      confidence: 60,
      needsExplanation: false,
      failedSourceIds: current?.failedSourceIds ?? [],
      started: true,
      startedPercent: percent === null || percent === undefined ? null : Math.max(0, Math.min(100, Math.round(percent))),
      progressKind: "started",
      progressEvidence: OMAR_STARTED_EVIDENCE,
    };
    applied.push(lessonId);
  }
  state.startedProgressVersion = STARTED_PROGRESS_VERSION;
  return { state, applied };
}

/**
 * He told us where he had got to, first person, on 17 December: unit one of
 * History and the first lesson of unit two, finished from Mr Ahmed Adel's
 * reviews. That is evidence of a different kind from a capture, so it is applied
 * with a mark of its own: done, and labelled as his account rather than as
 * something the platform confirmed.
 */
/**
 * What a stored lesson is allowed to claim, from how its completion is known.
 * This is the only place that answers "is this done", so a renderer cannot
 * upgrade a stated completion into a plain tick by reading a boolean.
 */
export function completionClaim(st: LessonProgressState | undefined): "done" | "stated" | "none" {
  if (!st?.confirmedCompletion) return "none";
  const evidenced = Boolean(st.progressEvidence);
  if (st.progressKind === "graded" || st.progressKind === "captured") return evidenced ? "done" : "none";
  if (st.progressKind === "stated") return evidenced ? "stated" : "none";
  return "none";
}

/** His graded platform work, as captured on 17 December 2026. */
export const GRADED_PROGRESS: Array<{ lessonId: string; evidence: string }> = [
  { lessonId: "ENG_U1_SA_T1", evidence: "انجلشاوي: الوحدة 1 متقيّمة — 16 محاولة، متوسط 81%" },
  { lessonId: "ENG_U1_SA_T2", evidence: "انجلشاوي: الوحدة 1 متقيّمة — 16 محاولة، متوسط 81%" },
  { lessonId: "ENG_U1_SB_T1", evidence: "انجلشاوي: الوحدة 1 متقيّمة — 16 محاولة، متوسط 81%" },
  { lessonId: "ENG_U1_SB_T2", evidence: "انجلشاوي: الوحدة 1 متقيّمة — 16 محاولة، متوسط 81%" },
  { lessonId: "PROG_U1_L1", evidence: "برمجتهالك: الفصل الأول + الامتحان الشامل 100" },
  { lessonId: "PROG_U1_L2", evidence: "برمجتهالك: الفصل الأول + الامتحان الشامل 100" },
  { lessonId: "PROG_U1_L3", evidence: "برمجتهالك: الفصل الأول + الامتحان الشامل 100" },
  { lessonId: "PROG_U1_L4", evidence: "برمجتهالك: الفصل الأول + الامتحان الشامل 100" },
];

export const GRADED_PROGRESS_VERSION = 1;

/** Applies his graded work with its evidence, and never without it. */
/**
 * Stamps the inputs the plan is built from (today's focus, the outstanding
 * homework) onto a stored state that predates them, and asks for one rebuild so
 * the stored plan is rebuilt from the same inputs a fresh one would be.
 */
/* Bumped whenever the inputs to the plan change, so a stored plan cannot keep
   an old model. 2: Arabic moved from the catalogue's lectures to the book's
   branch cursors. */
export const PLAN_INPUTS_VERSION = 8;

/* One version per repair, so a stored state gets it exactly once. */
export const EXAM_DATES_VERSION = 2;

/* His study window, in his own words: he studies in the evening, roughly 4pm to
   1am, and two to three hours of that are real. The plan fills that time rather
   than one task a day. Applied as a migration so his stored account changes once
   and the default for a new student stays task mode. */
export const STUDY_WINDOW_VERSION = 1;

export function stampStudyWindow(state: CoreState): boolean {
  if (state.scenarioName !== "normal") return false;
  if (state.studyWindowVersion === STUDY_WINDOW_VERSION) return false;
  state.student.planMode = "mix";
  state.student.dailyMinuteCap = 150;
  state.student.effectiveCapMinutes = resolveEffectiveCap(state.student);
  state.studyWindowVersion = STUDY_WINDOW_VERSION;
  return true;
}

/**
 * Keeps `student.effectiveCapMinutes` equal to the budget the planner will
 * actually use. It is derived, so recomputing it can never invent a setting: it
 * only stops a screen from showing the raw cap while the plan was built on a
 * different number. Returns true when the stored value moved.
 */
export function refreshEffectiveCap(state: CoreState): boolean {
  const next = resolveEffectiveCap(state.student);
  if (state.student.effectiveCapMinutes === next) return false;
  state.student.effectiveCapMinutes = next;
  return true;
}

/**
 * A stored exam can carry a date that disagrees with the catalogue it came from
 * and with its own label: the Arabic monthly exam was stored on 2026-12-26 while
 * its label says «الخميس 24 ديسمبر» and the catalogue says 2026-12-24, and 24
 * December 2026 is the Thursday the label names. A plan built on the drifted date
 * puts the exam marker two days late, which is a wrong instruction in the place
 * he trusts most.
 *
 * A date he confirmed himself is never touched. Only an unconfirmed one is
 * brought back to the catalogue's own date, and the label stays as it was
 * written, because the label is what he reads.
 */
export function repairExamDates(state: CoreState): boolean {
  if (state.scenarioName !== "normal") return false;
  if (state.examDatesVersion === EXAM_DATES_VERSION) return false;
  /* An unconfirmed exam the catalogue no longer carries is dropped: the catalogue
     is the list of exams that have a checkable source. A date he confirmed
     himself is never touched, and neither is an exam he confirmed. */
  state.exams = state.exams.filter(
    (exam) => exam.confirmed || INITIAL_EXAMS.some((entry) => entry.id === exam.id),
  );
  for (const exam of state.exams) {
    if (exam.confirmed) continue;
    const source = INITIAL_EXAMS.find((entry) => entry.id === exam.id);
    if (!source?.date) continue;
    exam.date = source.date;
  }
  state.examDatesVersion = EXAM_DATES_VERSION;
  return true;
}

export function stampTodayFocus(state: CoreState): boolean {
  /* These are one student's own first-person records. They belong to the demo
     the app shows before anyone has answered anything; on a real account they
     put someone else's homework, focus and progress in front of the student. */
  if (state.scenarioName !== "normal" || !state.isSeed) return false;
  let changed = false;
  const current = state.todayFocus;
  if (!current || current.lessonId !== OMAR_TODAY_FOCUS.lessonId) {
    state.todayFocus = OMAR_TODAY_FOCUS;
    changed = true;
  }
  if (state.planInputsVersion !== PLAN_INPUTS_VERSION) {
    state.planInputsVersion = PLAN_INPUTS_VERSION;
    changed = true;
  }
  return changed;
}

export function applyGradedProgress(state: CoreState): { state: CoreState; applied: string[] } {
  if (state.gradedProgressVersion === GRADED_PROGRESS_VERSION) return { state, applied: [] };
  if (state.scenarioName !== "normal" || !state.isSeed) return { state, applied: [] };
  const applied: string[] = [];
  for (const row of GRADED_PROGRESS) {
    const current = state.lessonStates[row.lessonId];
    state.lessonStates[row.lessonId] = {
      lessonId: row.lessonId,
      exposures: Math.max(2, current?.exposures ?? 0),
      covered: true,
      confirmedCompletion: true,
      lastExposureAt: current?.lastExposureAt ?? null,
      lastSourceId: current?.lastSourceId ?? null,
      confidence: 90,
      needsExplanation: false,
      failedSourceIds: current?.failedSourceIds ?? [],
      progressKind: "graded",
      progressEvidence: row.evidence,
    };
    applied.push(row.lessonId);
  }
  state.gradedProgressVersion = GRADED_PROGRESS_VERSION;
  return { state, applied };
}

export function applyStatedProgress(state: CoreState): { state: CoreState; applied: string[] } {
  if (state.statedProgressVersion === STATED_PROGRESS_VERSION) return { state, applied: [] };
  // Only his own scenario carries a first-person account. An empty first-run
  // state is a new account with no history, and must stay empty.
  if (state.scenarioName !== "normal" || !state.isSeed) return { state, applied: [] };
  const applied: string[] = [];
  for (const { lessonId, evidence } of OMAR_STATED_PROGRESS) {
    const current = state.lessonStates[lessonId];
    state.lessonStates[lessonId] = {
      lessonId,
      exposures: Math.max(1, current?.exposures ?? 0),
      covered: true,
      confirmedCompletion: true,
      lastExposureAt: current?.lastExposureAt ?? null,
      lastSourceId: current?.lastSourceId ?? null,
      confidence: 60,
      needsExplanation: false,
      failedSourceIds: current?.failedSourceIds ?? [],
      statedByStudent: true,
      progressKind: "stated",
      progressEvidence: evidence,
    };
    applied.push(lessonId);
  }
  state.statedProgressVersion = STATED_PROGRESS_VERSION;
  return { state, applied };
}

export function pruneUncapturedProgress(state: CoreState): { state: CoreState; pruned: string[] } {
  if (state.progressProvenanceVersion === PROGRESS_PROVENANCE_VERSION) return { state, pruned: [] };

  const evidenced = new Set<string>(OMAR_STATED_PROGRESS_LESSON_IDS);
  for (const source of state.sources) {
    if (source.origin !== "student") continue;
    if (source.watchState !== "opened" && source.watchState !== "completed") continue;
    for (const lessonId of source.lessonIds) evidenced.add(lessonId);
  }

  const pruned: string[] = [];
  for (const [lessonId, value] of Object.entries(state.lessonStates)) {
    if (!value.confirmedCompletion) continue;
    if (evidenced.has(lessonId)) continue;
    // A graded or captured completion carries its own evidence and survives on
    // that, whether or not a lecture row happens to be attached to the lesson.
    /* A completion that names its kind and carries its evidence stands, even
       when the evidence is the student's own word: the migration removes rows
       that claim a finish and cannot say how they know. */
    if (completionClaim(value) !== "none") continue;
    state.lessonStates[lessonId] = {
      ...value,
      covered: false,
      confirmedCompletion: false,
      exposures: 0,
      confidence: 0,
    };
    pruned.push(lessonId);
  }
  state.progressProvenanceVersion = PROGRESS_PROVENANCE_VERSION;
  return { state, pruned };
}

/**
 * A student who already has subjects and a daily cap has enough for a plan.
 * The interview makes the plan sharper; it is not what makes it exist. So a
 * first-run state is built once from what is in it, and a state that already
 * has days is never touched here.
 */
export function seedStarterPlan(state: CoreState): boolean {
  if (state.currentPlan.days.length > 0) return false;
  if (state.student.enrolledSubjectIds.length === 0) return false;
  /*
   * An account that has not been through the setup questions has no plan of its
   * own, and building one from the catalogue is inventing a plan for a student
   * nobody has asked yet: he signed up and found ٨٤ tasks over three weeks in
   * subjects he never chose. It opens empty, and the setup builds the plan.
   * The guard is here, not in the screen, because every read path goes through
   * this function — a screen fix would only hide the plan, not stop making it.
   */
  if (!state.student.interviewCompleted) return false;
  const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
  const nextVersion = state.currentPlan.version + 1;
  const built = buildDeterministicPlan({
    student: state.student,
    energyByDate: state.student.energyByDate ?? {},
    lessonStates: state.lessonStates,
    sources: state.sources,
    exams: state.exams,
    todayIso: state.todayIso,
    nextVersion,
    existingCompletedToday: completedToday,
    existingPinnedDates: pinnedDates,
    carryOver: collectCarryOver(state, state.todayIso),
    thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly: false,
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
  });
  if (built.plan.days.length === 0) return false;
  /* Before he has answered anything, the account is his, not a plan: one day
     says «هنا هتبدأ» without inventing ٨٤ خطوة over ٢١ يوم من مواد مش اختارها. */
  if (!state.student.interviewCompleted && built.plan.days.length > 1) {
    built.plan.days = built.plan.days.slice(0, 1);
  }
  state.planHistory[nextVersion] = structuredClone(state.currentPlan);
  state.currentPlan = built.plan;
  state.currentPlan.generatedAt = new Date().toISOString();
  return true;
}

export function migrateCurriculum(state: CoreState): { state: CoreState; migrated: boolean } {
  const knownSourceIdsNow = new Set(state.sources.map((source) => source.id));
  /* مصادر عمر المسجّلة بتخص الحساب التجريبي. طالب جديد ماعندهاش، وغيابها
     عنده مش «قديم» — المقارنة دي كانت بتخلي الحساب الجديد يعيد بناء خطته في
     كل تحميل للصفحة (رقم الخطة بيزيد، ونسخة جديدة في التاريخ كل مرة). */
  const missingSeedSource =
    state.isSeed && OMAR_CAPTURED_SOURCES.some((source) => !knownSourceIdsNow.has(source.id));
  const sourcesStale = state.capturedRevision !== OMAR_CAPTURE_NOTES.capturedAt || missingSeedSource;
  /* منطق التوليد اتغيّر؟ الخطة المتخزّنة بقت قديمة حتى لو الكتالوج هو هو.
     من غير الشرط ده الحساب الموجود بيفضل على خطته القديمة للأبد. */
  const plannerStale = (state.plannerVersion ?? 0) < PLANNER_VERSION;
  if (state.curriculumVersion === CURRICULUM_VERSION && !sourcesStale && !plannerStale) {
    return { state, migrated: false };
  }
  const known = new Set(CATALOG_LESSONS.map((lesson) => lesson.id));
  const keptStates: CoreState["lessonStates"] = {};
  /* الدرس اللي خرج من الكتالوج: تقدّمه بيتنقل لأرشيف مش بيتمسح. إعادة
     التوليد مش من حقها تضيّع شغل الطالب. */
  const archived: CoreState["lessonStates"] = { ...(state.archivedLessonStates ?? {}) };
  for (const [lessonId, value] of Object.entries(state.lessonStates)) {
    if (known.has(lessonId)) keptStates[lessonId] = value;
    else archived[lessonId] = value;
  }
  state.lessonStates = keptStates;
  if (Object.keys(archived).length > 0) state.archivedLessonStates = archived;
  // The captured platform lectures arrived after some stored states were made,
  // so they are merged in by id: a lecture already in the state is kept as it
  // is, a missing one is added. Nothing is overwritten with a guess.
  /* محاضرات عمر المسجّلة محتوى تجريبي: بتتحقن في حالة العرض بس، مش في حساب
     طالب حقيقي. قبل كده كانت بتتحقن في كل حالة، فحساب جديد بيفتح «المدرسين»
     ويلاقي «فتحت ٧ منها» و«آخر محاضرة ١٥ ديسمبر» — نشاط مالوش وجود. */
  if (state.isSeed) {
    const knownSourceIds = new Set(state.sources.map((source) => source.id));
    for (const source of structuredClone(OMAR_CAPTURED_SOURCES)) {
      if (!knownSourceIds.has(source.id)) state.sources.push(source);
    }
  }
  // A state with no plan at all is a first-run or demo state, not a stale plan:
  // stamp it and leave its empty plan empty.
  if (state.currentPlan.days.length === 0) {
    state.curriculumVersion = CURRICULUM_VERSION;
    state.capturedRevision = OMAR_CAPTURE_NOTES.capturedAt;
    return { state, migrated: true };
  }
  const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
  const nextVersion = state.currentPlan.version + 1;
  const built = buildDeterministicPlan({
    student: state.student,
    energyByDate: state.student.energyByDate ?? {},
    lessonStates: state.lessonStates,
    sources: state.sources,
    exams: state.exams,
    todayIso: state.todayIso,
    nextVersion,
    existingCompletedToday: completedToday,
    existingPinnedDates: pinnedDates,
    carryOver: collectCarryOver(state, state.todayIso),
    thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
  });
  state.planHistory[nextVersion] = structuredClone(state.currentPlan);
  state.currentPlan = built.plan;
  state.currentPlan.generatedAt = new Date().toISOString();
  state.curriculumVersion = CURRICULUM_VERSION;
  state.capturedRevision = OMAR_CAPTURE_NOTES.capturedAt;
  state.plannerVersion = PLANNER_VERSION;
  /* مش بنكتب سطر في «التغييرات» هنا: سطر متخزّن بيتكرر لو طلبين حمّلوا الحالة
     القديمة قبل ما أي واحد يحفظ (حصل فعلًا: مرتين). بنخزّن النسخة بس، والسطر
     بيتحسب وقت العرض في computeBootstrapSnapshot — فمستحيل يتكرر. */
  state.plannerNoticeVersion = PLANNER_VERSION;
  return { state, migrated: true };
}

/**
 * Where the content on screen actually came from, read from the lessons and the
 * lectures themselves rather than from a flag about the student: a demo
 * scenario is demo, a lesson the app made up is demo, the official book is
 * official, and only when every lesson on the board is covered by a lecture the
 * student captured is it his. This is what the badge reads, so finishing the
 * interview can no longer make an invented board look verified.
 */
function contentOriginOf(state: CoreState): DataOrigin {
  // The mark is about the content, not about the student. A stored state built
  // before the board moved to the ministry books still carries the old flag,
  // and a demo pill over real lessons is the same lie in the other direction.
  // What decides is whether a lesson on the board was made up.
  const enrolled = CATALOG_LESSONS.filter((lesson) => state.student.enrolledSubjectIds.includes(lesson.subjectId));
  if (enrolled.length === 0) return "demo";
  if (enrolled.some((lesson) => (lesson.origin ?? "demo") === "demo")) return "demo";
  const captured = new Set(
    state.sources.filter((source) => source.origin === "student").flatMap((source) => source.lessonIds),
  );
  if (captured.size > 0 && enrolled.every((lesson) => captured.has(lesson.id))) return "student";
  return "official";
}

/**
 * His platform lectures, grouped by subject and kept in the order the platform
 * lists them. This is the layer that shows what he actually has, which is a
 * different question from what the plan says to study, and it is shown whether
 * or not a lecture could be tied to a lesson.
 */
function capturedLectureGroups(state: CoreState): CoreBootstrapSnapshot["capturedLectures"] {
  const groups = new Map<string, CoreBootstrapSnapshot["capturedLectures"][number]>();
  for (const source of state.sources) {
    if (source.origin !== "student") continue;
    const lesson = source.lessonIds.length ? CATALOG_LESSONS.find((l) => l.id === source.lessonIds[0]) : undefined;
    let group = groups.get(source.subjectId);
    if (!group) {
      group = {
        subjectId: source.subjectId,
        subjectName: CATALOG_SUBJECTS.find((s) => s.id === source.subjectId)?.nameAr ?? source.subjectId,
        teacherNames: [],
        lectures: [],
      };
      groups.set(source.subjectId, group);
    }
    if (!group.teacherNames.includes(source.teacherName)) group.teacherNames.push(source.teacherName);
    group.lectures.push({
      id: source.id,
      label: cleanSourceLabel(source.label),
      teacherName: source.teacherName,
      platform: source.platform,
      watchState: source.watchState ?? "unknown",
      openedAt: source.openedAt ?? null,
      lessonId: lesson?.id ?? null,
      lessonTitle: lesson?.titleAr ?? null,
      matchEvidence: source.matchEvidence ?? null,
    });
  }
  return [...groups.values()];
}

export function applyCoreEvent(
  state: CoreState,
  rawEvent: unknown,
): { state: CoreState; change?: CoreBootstrapSnapshot["changes"][number]; question?: CoreQuestion; deduped: boolean } {
  const parsed = CoreEventSchema.safeParse(rawEvent);
  if (!parsed.success) {
    throw new CoreBoundaryError(`نوع حدث أو بيانات غير مقبولة عند بوابة المحرك: ${parsed.error.issues[0]?.message ?? "invalid"}`, 400);
  }
  const event: CoreEvent = parsed.data;

  // Idempotency check: safe replay
  if (state.processedIdempotencyKeys[event.idempotencyKey]) {
    return { state, deduped: true };
  }

  applyMemoryDecay(state, new Date().toISOString());

  /* The onboarding step replaces a demo plan with the student's own, and it
     clears the plan first. A replan that has no previous plan to read is a
     first plan, not an error: a guest who answered the questions before
     signing up used to hit a 500 here, and his answers were never saved. */
  const prevVersion = state.currentPlan?.version ?? 0;
  const nextVersion = prevVersion + 1;
  saveUndoCheckpoint(state);

  let emittedDecision: Decision | undefined;
  let emittedQuestion: CoreQuestion | undefined;
  let suppressReplanCard = false;
  /* A student edit is its own change card, so «تراجع» works without new code. */
  let directChange: CoreBootstrapSnapshot["changes"][number] | undefined;
  const studentEditUndo = () => new Date(Date.now() + 30 * 60 * 1000).toISOString();

  if (event.type === "student.method_chosen") {
    const { nodeId, methodId, variant } = event.payload;
    const own = (state.customMethods ?? []).find((m) => m.id === methodId);
    const def = getMethod(methodId);
    /* «غير محدد» اختيار زي أي اختيار: الكارت بيفضل من غير لوحة خطوات. */
    const none = methodId === "none";
    if (!def && !own && !none) throw new CoreBoundaryError("الطريقة المطلوبة مش في المكتبة", 404);
    let found: PlanNode | undefined;
    for (const day of state.currentPlan.days) {
      found = day.nodes.find((n) => n.id === nodeId);
      if (found) break;
    }
    if (!found) throw new CoreBoundaryError("الكارت المطلوب مش في الخطة الحالية", 404);
    if (found.status === "done") throw new CoreBoundaryError("الكارت ده خلص — مش بنغيّر طريقة شغل خلص", 422);
    state.nodeMethods = state.nodeMethods ?? {};
    state.nodeMethods[nodeId] = {
      methodId: none ? "none" : own ? own.id : def!.id,
      source: "student",
      chosenAt: new Date().toISOString(),
      whyAr: variant === "quick" ? "اخترتها بنفسك، ومضغوطة على وقتك." : "اخترتها بنفسك.",
      variant: variant ?? "full",
    };
    /* Another method's ticks are another method's work: the session starts clean. */
    if (state.methodStepTicks) delete state.methodStepTicks[nodeId];
    directChange = {
      id: `method_${nodeId}_${Date.now()}`,
      at: new Date().toISOString(),
      summary: none
        ? `شلنا طريقة «${found.title}» — من غير خطوات`
        : `غيّرنا طريقة «${found.title}» لـ«${own ? own.nameAr : def!.nameAr}»`,
      reason: "اختيارك إنت، مش اختيار المحرك.",
      autonomous: false,
      undoUntil: studentEditUndo(),
      nodeId,
    };
  } else if (event.type === "student.custom_method_saved") {
    const { method } = event.payload;
    const steps = normalizeCustomSteps(method.steps);
    if (!steps) throw new CoreBoundaryError("الطريقة محتاجة خطوة واحدة على الأقل، وأربع خطوات بالكتير", 400);
    const now = new Date().toISOString();
    const list = state.customMethods ?? [];
    const existing = list.find((m) => m.id === method.id);
    const saved = {
      id: existing ? existing.id : method.id,
      nameAr: normalizeCustomName(method.nameAr, "طريقتي"),
      steps,
      subjectKinds: (method.subjectKinds ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 8),
      nodeKinds: (method.nodeKinds ?? []).filter((k): k is "lesson" | "practice" | "review" | "exam" | "buffer" =>
        ["lesson", "practice", "review", "exam", "buffer"].includes(k),
      ),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };
    /* A method he just wrote stands in front of the library for its subject. */
    state.customMethods = [saved, ...list.filter((m) => m.id !== saved.id)].slice(0, CUSTOM_METHOD_CAP);
    directChange = {
      id: `custom_method_${saved.id}_${Date.now()}`,
      at: now,
      summary: existing ? `عدّلنا طريقة «${saved.nameAr}»` : `أضفت طريقة «${saved.nameAr}»`,
      reason: "طريقتك إنت، والسيرفر بيحفظها على حسابك.",
      autonomous: false,
      undoUntil: studentEditUndo(),
      nodeId: undefined,
    };
  } else if (event.type === "student.custom_method_deleted") {
    const { methodId } = event.payload;
    const list = state.customMethods ?? [];
    if (!list.some((m) => m.id === methodId)) throw new CoreBoundaryError("الطريقة دي مش موجودة", 404);
    state.customMethods = list.filter((m) => m.id !== methodId);
    for (const [nodeId, chosen] of Object.entries(state.nodeMethods ?? {})) {
      if (chosen.methodId === methodId) delete state.nodeMethods![nodeId];
    }
  } else if (event.type === "student.method_step_toggled") {
    const { nodeId, stepId, done } = event.payload;
    state.methodStepTicks = state.methodStepTicks ?? {};
    const forNode = state.methodStepTicks[nodeId] ?? {};
    forNode[stepId] = { done, doneAt: done ? new Date().toISOString() : null };
    state.methodStepTicks[nodeId] = forNode;
  } else if (event.type === "student.energy_checkin") {
    const date = event.payload.date || state.todayIso;
    state.student.energyByDate = { ...(state.student.energyByDate ?? {}), [date]: event.payload.level };
    /* الطاقة بتغيّر طول اليوم نفسه، فاليوم لازم يتبني تاني — من غير كده
       الرقم بيتحفظ والخطة بتفضل زي ما هي والزرار بيبان ميت. */
    {
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      const builtEnergy = buildDeterministicPlan({
        student: state.student,
        energyByDate: state.student.energyByDate ?? {},
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion: state.currentPlan.version + 1,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        carryOver: collectCarryOver(state, state.todayIso),
        thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
        isSeed: state.isSeed,
        todayFocusLessonId: state.todayFocus?.lessonId,
        scheduleCoverageOnly:
          state.scenarioName === "review_seen" ||
          state.scenarioName === "review_unseen" ||
          state.scenarioName === "not_understood",
        homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
      });
      state.currentPlan = builtEnergy.plan;
    }
    const energyQ = state.questions.find((q) => q.kind === "energy_checkin" && q.targetId === date);
    if (energyQ) energyQ.answeredChoiceId = String(event.payload.level);
  } else if (event.type === "teacher.announcement") {
    const { announcementId, rawText, teacherId, subjectId, choiceId } = event.payload;
    if (choiceId && announcementId) {
      const ann = state.announcements.find((a) => a.id === announcementId);
      const q = state.questions.find((qq) => qq.targetId === announcementId);
      if (q) q.answeredChoiceId = choiceId;

      if (choiceId === "unsure") {
        if (q) q.dismissed = true;
        state.processedIdempotencyKeys[event.idempotencyKey] = {
          at: new Date().toISOString(),
          status: 200,
          summary: "أبقينا الإعلان غير مؤكد بناءً على اختيار الطالب",
        };
        return { state, deduped: false };
      }

      if (ann && choiceId.startsWith("set_")) {
        const chosenDate = choiceId.slice(4);
        ann.effectiveDate = chosenDate;
        ann.effectiveDateLabel = chosenDate;
        ann.confidence = 86;
        ann.enteredPlan = true;
        const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
        const built = buildDeterministicPlan({
          student: state.student,
          energyByDate: state.student.energyByDate ?? {},
          lessonStates: state.lessonStates,
          sources: state.sources,
          exams: state.exams,
          todayIso: state.todayIso,
          nextVersion,
          existingCompletedToday: completedToday,
          existingPinnedDates: pinnedDates,
          carryOver: collectCarryOver(state, state.todayIso),
          thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
        });
        state.currentPlan = built.plan;
        emittedDecision = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { announcementId, chosenDate },
            ruleFired: "RULE_ANNOUNCEMENT_CONFIRMED",
            summary: `أضفنا ميعاد ${ann.teacherName} (${chosenDate}) في الخطة`,
            reason: "أكدت الميعاد بنفسك فدخل الحسابات الرسمية للخطة",
            undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          },
          prevVersion,
          nextVersion,
        );
        ann.decisionId = emittedDecision.id;
      }
    } else if (rawText) {
      const parsedAnn = parseTeacherAnnouncement(rawText, state.todayIso);
      const teacher =
        CATALOG_TEACHERS.find((t) => t.id === teacherId) ??
        CATALOG_TEACHERS.find((t) => t.subjectId === subjectId) ??
        CATALOG_TEACHERS[0];
      const subName = CATALOG_SUBJECTS.find((s) => s.id === teacher.subjectId)?.nameAr ?? "اللغة العربية";
      const newAnnId = `ann_${Date.now()}`;
      const newQId = parsedAnn.needsConfirmationQuestion ? `q_${newAnnId}` : null;

      state.announcements.unshift({
        id: newAnnId,
        teacherId: teacher.id,
        teacherName: teacher.nameAr,
        subjectId: teacher.subjectId,
        subjectName: subName,
        kind: parsedAnn.kind,
        originalText: rawText,
        effectiveDate: parsedAnn.effectiveDateIso,
        effectiveDateLabel: parsedAnn.effectiveDateLabel,
        lessonIds: [],
        enteredPlan: !parsedAnn.needsConfirmationQuestion,
        decisionId: null,
        questionId: newQId,
        expiresAt: addDaysIso(state.todayIso, 90) + "T10:00:00.000Z",
        source: `إعلان ${teacher.nameAr}`,
        confidence: parsedAnn.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });

      if (parsedAnn.needsConfirmationQuestion && newQId) {
        emittedQuestion = {
          id: newQId,
          kind: "announcement_date",
          targetId: newAnnId,
          text: `${teacher.nameAr} بعت إعلان من غير تاريخ محدد ("${rawText.slice(0, 60)}") — تحب نسجل ميعاده إمتى؟`,
          contextLabel: "إعلان محتاج تأكيد واحد",
          choices: [
            { id: `set_${addDaysIso(state.todayIso, 3)}`, label: "بعد 3 أيام" },
            { id: `set_${addDaysIso(state.todayIso, 6)}`, label: "الأسبوع الجاي" },
            { id: "unsure", label: "مش متأكد" },
          ],
          askedAt: new Date().toISOString(),
        };
        /* One live question at a time: a new «مش فاهم» supersedes the previous
           one instead of queueing behind it, so the sheet never comes back
           asking about a lesson the student left behind. */
        for (const older of state.questions) {
          if (older.kind === "not_understood_source" && !older.answeredChoiceId && !older.dismissed) {
            older.dismissed = true;
          }
        }
        state.questions.unshift(emittedQuestion);
        // Unconfirmed announcement NEVER enters plan calculations
        state.processedIdempotencyKeys[event.idempotencyKey] = {
          at: new Date().toISOString(),
          status: 200,
          summary: "stored_unconfirmed_announcement",
        };
        return { state, question: emittedQuestion, deduped: false };
      } else {
        const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
        const built = buildDeterministicPlan({
          student: state.student,
          energyByDate: state.student.energyByDate ?? {},
          lessonStates: state.lessonStates,
          sources: state.sources,
          exams: state.exams,
          todayIso: state.todayIso,
          nextVersion,
          existingCompletedToday: completedToday,
          existingPinnedDates: pinnedDates,
          carryOver: collectCarryOver(state, state.todayIso),
        });
        state.currentPlan = built.plan;
        emittedDecision = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { announcementId: newAnnId },
            ruleFired: "RULE_ANNOUNCEMENT_PARSED",
            summary: `حدّثنا الخطة بناءً على إعلان ${teacher.nameAr}`,
            reason: `الإعلان حمل تاريخ محدد (${parsedAnn.effectiveDateLabel}) ودخل الخطة`,
            undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          },
          prevVersion,
          nextVersion,
        );
      }
    }
  } else if (event.type === "content.review.published" || event.type === "content.lecture.published") {
    const src = state.sources.find((s) => s.id === event.payload.sourceId);
    if (!src) throw new CoreBoundaryError("المصدر المطلوب غير موجود في الفهرس", 404);
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    });
    state.currentPlan = built.plan;
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { sourceId: src.id },
        ruleFired: src.kind === "review" ? "RULE_REVIEW_PUBLISHED" : "RULE_LECTURE_PUBLISHED",
        summary: `أعدنا ترتيب خطوتك بعد نشر ${src.label}`,
        reason: `المصدر يغطي ${formatLessonsCountAr(src.lessonIds.length)} وبيدخل حسب قواعد المراجعة والشرح`,
        affectedSubjectId: src.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      prevVersion,
      nextVersion,
    );
  } else if (event.type === "exam.scheduled") {
    let exam = state.exams.find((e) => e.id === event.payload.examId);
    if (!exam) {
      exam = {
        id: event.payload.examId,
        type: "monthly",
        subjectId: "ARB_G2_BAC",
        subjectName: "اللغة العربية",
        lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
        date: event.payload.date ?? addDaysIso(state.todayIso, 10),
        dateLabel: event.payload.date ?? addDaysIso(state.todayIso, 10),
        confirmed: event.payload.confirmed ?? false,
        dateSource: event.payload.confirmed ? "تأكيد الطالب" : "إعلان المدرس",
        source: event.payload.confirmed ? "تأكيد الطالب" : "إعلان المدرس",
        confidence: event.payload.confirmed ? 95 : 72,
        created_at: new Date().toISOString(),
        version: nextVersion,
      };
      state.exams.unshift(exam);
    } else {
      if (event.payload.date) {
        exam.date = event.payload.date;
        exam.dateLabel = event.payload.date;
      }
      if (typeof event.payload.confirmed === "boolean") {
        exam.confirmed = event.payload.confirmed;
        exam.confidence = event.payload.confirmed ? 96 : 72;
      }
    }
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    });
    state.currentPlan = built.plan;
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { examId: exam.id, date: exam.date },
        ruleFired: "RULE_EXAM_RERANK",
        summary: `ظبطنا الخطة على ميعاد امتحان ${exam.subjectName} مع يوم احتياطي قبله`,
        reason: exam.confirmed
          ? "رتّبنا المراجعة قبل الامتحان المؤكد ومن غير محتوى جديد في آخر 24 ساعة"
          : "الامتحان لسه متوقع من إعلان، فرتّبنا الخطة مع يوم احتياطي تحسّبًا له",
        affectedSubjectId: exam.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      prevVersion,
      nextVersion,
    );
  } else if (event.type === "student.completed") {
    const { nodeId, actualMin } = event.payload;
    let targetNode: PlanNode | undefined;
    for (const day of state.currentPlan.days) {
      const found = day.nodes.find((n) => n.id === nodeId);
      if (found) {
        targetNode = found;
        break;
      }
    }
    if (!targetNode) throw new CoreBoundaryError("الخطوة المطلوبة مش موجودة في الخطة الحالية", 404);

    targetNode.status = "done";
    /* His own task keeps its state in one place: the node on the day is the
       row, and the task behind it is what survives the next replan. */
    const completedTaskId = manualTaskIdOf(nodeId);
    if (completedTaskId) {
      const task = (state.manualTasks ?? []).find((t) => t.id === completedTaskId);
      if (task) task.doneAt = new Date().toISOString();
    }
    const dur = actualMin ?? targetNode.estimatedMinutes;
    state.actualSessionDurationsMin.push(dur);
    /* الوقت الفعلي بيتسجل على الدرس نفسه، عشان التقدير يتعلم من جلساته هو
       مش من رقم نظري. متوسط متحرك: مجموع الدقايق ÷ عدد المرات. */
    for (const lessonId of targetNode.linkedLessonIds ?? []) {
      const prev = state.student.lessonActualMin?.[lessonId] ?? { total: 0, count: 0 };
      state.student.lessonActualMin = {
        ...(state.student.lessonActualMin ?? {}),
        [lessonId]: { total: prev.total + Math.max(1, Math.round(dur)), count: prev.count + 1 },
      };
    }

    // A node that names no lesson still covers one: the lesson its label names,
    // or the first uncovered lesson of its subject. Without this a plan whose
    // nodes arrive unlinked records minutes and no coverage, and the student
    // reads "0 of 118" after finishing their first thing.
    // A step covers the lessons it names, and only those. A step that names
    // none, or names something outside the curriculum, records its minutes and
    // is logged: it never marks a lesson it does not belong to.
    const completedLessonIds = targetNode.linkedLessonIds.filter((lid) =>
      CATALOG_LESSONS.some((l) => l.id === lid),
    );
    if (completedLessonIds.length === 0 && targetNode.linkedLessonIds.length > 0) {
      console.warn(
        `[coverage] node ${targetNode.id} links ${targetNode.linkedLessonIds.join(",")} which are not curriculum lessons: minutes counted, coverage not`,
      );
    }
    for (const lid of completedLessonIds) {
      // A lesson the student has never touched has no state row yet. Writing
      // only when one existed meant the first completed step recorded nothing
      // and the coverage counter read one short, every time.
      const cur =
        state.lessonStates[lid] ??
        (state.lessonStates[lid] = {
          lessonId: lid,
          exposures: 0,
          covered: false,
          confirmedCompletion: false,
          lastExposureAt: null,
          lastSourceId: null,
          confidence: 60,
          needsExplanation: false,
          failedSourceIds: [],
        });
      cur.exposures += 1;
      cur.covered = true;
      // Split part 1 doesn't finalize full lesson confirmation until part 2 completes
      if (!targetNode.partTotal || targetNode.partIndex === targetNode.partTotal) {
        cur.confirmedCompletion = true;
      }
      cur.lastExposureAt = new Date().toISOString();
      cur.lastSourceId = targetNode.selectedSourceId;
      cur.needsExplanation = false;
      state.evidences.unshift({
        id: `ev_${Date.now()}_${lid}`,
        lessonId: lid,
        nodeId,
        studentConfirmation: true,
        actualTimeSpentMin: dur,
        quizResultPct: null,
        absentDay: false,
        understood: true,
        source: "تأكيد الطالب من المحور",
        confidence: 78,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });
    }

    /* المراجعة بتتسجل على الدرس نفسه: المراجعة الجاية بتتحسب من تاريخها، ومش
       كل مرة نفس الدرس يرجع. العدد هو اللي بيوقف السلسلة (فترتين، وبعدها
       الدرس بيخرج من قايمة المراجعة). */
    if (targetNode.kind === "review") {
      const at = new Date().toISOString();
      for (const lid of targetNode.linkedLessonIds ?? []) {
        const cur = state.lessonStates[lid];
        if (!cur) continue;
        cur.reviewedAt = [...(cur.reviewedAt ?? []), at];
      }
    }

    // Advance next upcoming study node to active
    let activatedNext = false;
    for (const day of state.currentPlan.days) {
      for (const n of day.nodes) {
        if (n.status === "done" || n.kind === "buffer" || n.kind === "exam") continue;
        if (!activatedNext) {
          n.status = "active";
          activatedNext = true;
        }
      }
    }
    state.currentPlan.version = nextVersion;
    state.currentPlan.generatedAt = new Date().toISOString();
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { nodeId, actualMin: dur },
        ruleFired: "RULE_STUDENT_COMPLETED",
        summary: `سجّلنا إنهاء ${targetNode.title}`,
        reason: "تأكيدك دخل سجل التغطية والخطوة الجاية اتفتحت",
        nodeId,
        affectedSubjectId: targetNode.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      prevVersion,
      nextVersion,
    );
    emittedQuestion = checkBehavioralCapCalibration(state) ?? undefined;
  } else if (event.type === "student.absent") {
    if (!state.recentAbsentDates.includes(event.payload.date)) {
      state.recentAbsentDates.push(event.payload.date);
    }
    // Replan cleanly when 3+ absent days accumulate within 14 days
    if (state.recentAbsentDates.length >= 3) {
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      const built = buildDeterministicPlan({
        student: state.student,
        energyByDate: state.student.energyByDate ?? {},
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        carryOver: collectCarryOver(state, state.todayIso),
        thinForWindowDays: 5,
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
      });
      state.currentPlan = built.plan;
      const dropped = built.plan.droppedNodeTitles;
      const reasonText =
        dropped.length > 0
          ? `خففنا ${dropped.slice(0, 2).join(" و")} عشان الخطة تناسب الأيام الجاية من غير تكديس`
          : "الخطة دلوقتي متوزعة على أيام أكتر عشان تمشي في نفس وقتك اليومي";
      emittedDecision = recordDecision(
        state,
        {
          authority: "autonomous",
          eventId: event.idempotencyKey,
          eventType: event.type,
          inputs: { absentDates: state.recentAbsentDates },
          ruleFired: "RULE_ABSENT_3D_REPLAN",
          summary: "الخطة دلوقتي متوزعة بهدوء على الأيام الجاية، وخطوة النهارده جاهزة",
          reason: reasonText,
          nodeId: built.plan.days[0]?.nodes[0]?.id,
          undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        },
        prevVersion,
        nextVersion,
      );
    } else {
      state.currentPlan.version = nextVersion;
    }
  } else if (event.type === "plan.missed") {
    const { nodeId, cause } = event.payload;
    let targetNode: PlanNode | undefined;
    for (const day of state.currentPlan.days) {
      const found = day.nodes.find((n) => n.id === nodeId);
      if (found) {
        targetNode = found;
        break;
      }
    }
    if (!targetNode) throw new CoreBoundaryError("الخطوة مش موجودة في الخطة", 404);

    // Rate limit 1 replan per subject per day unless student explicitly clicked "مش فاهم"
    const subId = targetNode.subjectId;
    if (cause === "not_understood") {
      for (const lid of targetNode.linkedLessonIds) {
        const ls = state.lessonStates[lid];
        if (ls) {
          ls.needsExplanation = true;
          if (targetNode.selectedSourceId && !ls.failedSourceIds.includes(targetNode.selectedSourceId)) {
            ls.failedSourceIds.push(targetNode.selectedSourceId);
          }
        }
      }
      /* العنصر نفسه بيتعلّم «محتاج توضيح» في كل الحالات — مش بس لما مايكونش
         وراه درس. الشرط القديم (`flagged === 0`) كان بيخلي «مش فاهم» على واجب
         زرار من غير أثر: الواجب مالوش درس يتعلّم، فالعدّاد يفضل صفر... إلا إن
         الريفريش بيعيد بناء الخطة، والعنصر بيرجع «upcoming». العنصر بيفضل في
         مكانه: «مش فاهم» مش خروج من المهمة. */

      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      const built = buildDeterministicPlan({
        student: state.student,
        energyByDate: state.student.energyByDate ?? {},
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        carryOver: collectCarryOver(state, state.todayIso),
        thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
      });
      state.currentPlan = built.plan;

      /* The plan was just rebuilt, so the flag is applied to the node in the new
         plan, not to the copy the rebuild threw away. A homework item with no
         lesson behind it would otherwise get a «مش فاهم» that does nothing. */
      {
        for (const day of state.currentPlan.days) {
          const again = day.nodes.find((n) => n.id === nodeId);
          if (!again) continue;
          again.status = "needs_explanation";
          again.reason = "الطالب قال إنه مش فاهم — محتاج شرح قبل ما يتنفذ";
          again.reasonRuleId = "student_not_understood";
          break;
        }
      }

      const qNeed = built.questionsNeeded[0];
      if (qNeed) {
        emittedQuestion = {
          id: `q_explain_${nodeId}_${Date.now()}`,
          kind: "not_understood_source",
          targetId: nodeId,
          text: `مفيش شرح بديل تاني جاهز لدرس "${targetNode.title}" — إيه أكتر حاجة وقفت معاك؟`,
          contextLabel: "تحديد نوع الشرح المناسب",
          choices: [
            { id: "need_examples", label: "محتاج أمثلة وحل خطوة بخطوة" },
            { id: "fast_pace", label: "المدرس كان سريع ومحتاج تأسيس أهدى" },
            { id: "unsure", label: "مش متأكد" },
          ],
          askedAt: new Date().toISOString(),
        };
        /* One live question at a time: a new «مش فاهم» supersedes the previous
           one instead of queueing behind it, so the sheet never comes back
           asking about a lesson the student left behind. */
        for (const older of state.questions) {
          if (older.kind === "not_understood_source" && !older.answeredChoiceId && !older.dismissed) {
            older.dismissed = true;
          }
        }
        state.questions.unshift(emittedQuestion);
      }

      emittedDecision = recordDecision(
        state,
        {
          authority: "autonomous",
          eventId: event.idempotencyKey,
          eventType: event.type,
          inputs: { nodeId, cause, excludedSource: targetNode.selectedSourceId },
          ruleFired: qNeed ? "RULE_EXPLAIN_4_NEEDS_QUESTION" : "RULE_EXPLAIN_4_ALT_TEACHER",
          summary: qNeed
            ? `علّمنا "${targetNode.title}" كمحتاج توضيح وسألناك سؤال واحد`
            : `غيّرنا مصدر "${targetNode.title}" لشرح مدرس تاني أسهل في النقطة دي`,
          reason: "الشرح اللي فات ما كانش واضح، فمستحيل نكرره بنفس الطريقة",
          nodeId,
          affectedSubjectId: subId,
          undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        },
        prevVersion,
        nextVersion,
      );
    } else {
      // no_time / estimate_too_big -> defer cleanly to tomorrow without guilt
      const tomorrowIso = addDaysIso(state.todayIso, 1);
      for (const lid of targetNode.linkedLessonIds) {
        const d: Decision = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { nodeId, cause, lessonId: lid, targetDate: tomorrowIso },
            ruleFired: cause === "estimate_too_big" ? "RULE_SPLIT_BIG_NODE" : "RULE_DEFER_NO_TIME",
            summary: `أجلنا "${targetNode.title}" لبكرة في حدود ميزانيتك`,
            reason: cause === "estimate_too_big" ? "الوقت المقدر كان أكبر من المتاح فقسمناه" : "ما كانش فيه وقت النهارده فنقلناها لليوم الجاي",
            nodeId,
            affectedSubjectId: subId,
            undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          },
          prevVersion,
          nextVersion,
        );
        emittedDecision = d;
        break;
      }
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      pinnedDates[targetNode.linkedLessonIds[0]] = tomorrowIso;
      const built = buildDeterministicPlan({
        student: state.student,
        energyByDate: state.student.energyByDate ?? {},
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        carryOver: collectCarryOver(state, state.todayIso),
      });
      state.currentPlan = built.plan;
    }
  } else if (event.type === "student.rescheduled") {
    const { nodeId, targetDate } = event.payload;
    let foundNode: PlanNode | undefined;
    for (const day of state.currentPlan.days) {
      const f = day.nodes.find((n) => n.id === nodeId);
      if (f) {
        foundNode = f;
        break;
      }
    }
    if (!foundNode) throw new CoreBoundaryError("الخطوة مش موجودة في الخطة", 404);
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    pinnedDates[foundNode.linkedLessonIds[0]] = targetDate;

    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
    });
    state.currentPlan = built.plan;
    // Recorded cleanly in history, NO replan banner emitted per Master Prompt §2.6
    recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { nodeId, lessonId: foundNode.linkedLessonIds[0], targetDate },
        ruleFired: "RULE_STUDENT_RESCHEDULED",
        summary: `نقلت "${foundNode.title}" ليوم ${targetDate}`,
        reason: "قرارك محفوظ واتنفذ في الخطة",
        nodeId,
        affectedSubjectId: foundNode.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      prevVersion,
      nextVersion,
    );
    suppressReplanCard = true;
  } else if (event.type === "student.task_added") {
    const { title, subjectId, minutes, date, lessonId } = event.payload;
    const subject = CATALOG_SUBJECTS.find((s) => s.id === subjectId);
    if (!subject) throw new CoreBoundaryError("المادة مش معروفة", 400);
    const lesson = lessonId ? CATALOG_LESSONS.find((l) => l.id === lessonId) : undefined;
    if (lessonId && !lesson) throw new CoreBoundaryError("المحاضرة مش موجودة في المنهج", 404);
    /* A task on a day the plan does not hold has nowhere to show: refusing it is
       better than storing something he can never see. */
    if (!state.currentPlan.days.some((day) => day.date === date)) {
      throw new CoreBoundaryError("اليوم ده مش جوه خطة الأيام الجاية", 400);
    }
    const task: ManualTask = {
      id: `mt_${Date.now()}_${(state.manualTasks?.length ?? 0) + 1}`,
      title: lesson ? lesson.titleAr : title,
      subjectId: subject.id,
      subjectName: subject.nameAr,
      minutes,
      date,
      lessonId: lesson?.id ?? null,
      createdAt: new Date().toISOString(),
      doneAt: null,
    };
    state.manualTasks = [...(state.manualTasks ?? []), task];
    state.currentPlan.version = nextVersion;
    materializeManualTasks(state);
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { taskId: task.id, title: task.title, date, minutes },
        ruleFired: "RULE_STUDENT_ADDED_TASK",
        summary: `أضفت "${task.title}" على ${date}`,
        reason: "مهمتك اتسجلت في يومها، والأرقام فوق بتتحسب منها",
        nodeId: manualNodeId(task.id),
        affectedSubjectId: subject.id,
        undoUntil: null,
      },
      prevVersion,
      nextVersion,
    );
    suppressReplanCard = true;
  } else if (event.type === "student.task_renamed") {
    const { nodeId, title } = event.payload;
    const taskId = manualTaskIdOf(nodeId);
    const task = taskId ? (state.manualTasks ?? []).find((t) => t.id === taskId) : undefined;
    if (!task) throw new CoreBoundaryError("المهمة مش موجودة", 404);
    const before = task.title;
    task.title = title;
    state.currentPlan.version = nextVersion;
    materializeManualTasks(state);
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { taskId: task.id, before, title },
        ruleFired: "RULE_STUDENT_RENAMED_TASK",
        summary: `غيّرت اسم "${before}" لـ"${title}"`,
        reason: "الاسم الجديد بقى هو اللي على الخطة",
        nodeId,
        affectedSubjectId: task.subjectId,
        undoUntil: null,
      },
      prevVersion,
      nextVersion,
    );
    suppressReplanCard = true;
  } else if (event.type === "student.task_moved") {
    const { nodeId, date } = event.payload;
    const taskId = manualTaskIdOf(nodeId);
    const task = taskId ? (state.manualTasks ?? []).find((t) => t.id === taskId) : undefined;
    if (!task) throw new CoreBoundaryError("المهمة مش موجودة", 404);
    const before = task.date;
    task.date = date;
    state.currentPlan.version = nextVersion;
    materializeManualTasks(state);
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { taskId: task.id, from: before, to: date },
        ruleFired: "RULE_STUDENT_MOVED_TASK",
        summary: `نقلت "${task.title}" من ${before} لـ${date}`,
        reason: "نقلتها لليوم اللي اخترته",
        nodeId,
        affectedSubjectId: task.subjectId,
        undoUntil: null,
      },
      prevVersion,
      nextVersion,
    );
    suppressReplanCard = true;
  } else if (event.type === "student.task_deleted") {
    const { nodeId } = event.payload;
    const taskId = manualTaskIdOf(nodeId);
    const task = taskId ? (state.manualTasks ?? []).find((t) => t.id === taskId) : undefined;
    if (!task) throw new CoreBoundaryError("المهمة مش موجودة", 404);
    state.manualTasks = (state.manualTasks ?? []).filter((t) => t.id !== task.id);
    state.currentPlan.version = nextVersion;
    materializeManualTasks(state);
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { taskId: task.id, title: task.title, date: task.date },
        ruleFired: "RULE_STUDENT_DELETED_TASK",
        summary: `شلت "${task.title}" من ${task.date}`,
        reason: "المهمة اتشالت والخطة رجعت للي كانت عليه",
        nodeId,
        affectedSubjectId: task.subjectId,
        undoUntil: null,
      },
      prevVersion,
      nextVersion,
    );
    suppressReplanCard = true;
  } else if (event.type === "interview.answered") {
    const { answers, completed, step } = event.payload;
    state.isSeed = false;
    state.student.history.push({
      version: prevVersion,
      recordedAt: new Date().toISOString(),
      mode: state.student.planMode,
      capMin: state.student.dailyMinuteCap,
      studyWindow: state.student.studyWindow,
      selectedSubjectIds: [...state.student.enrolledSubjectIds],
      teacherBySubject: { ...state.student.teacherBySubject },
    });

    const parsedCap = parseCapOption(answers.capMin);
    if (parsedCap !== null) {
      state.student.dailyMinuteCap = parsedCap;
      state.student.effectiveCapMinutes = resolveEffectiveCap(state.student);
    }
    if (answers.mode === "time" || answers.mode === "task") {
      state.student.planMode = answers.mode;
    } else if (answers.capMin) {
      const det = selectDeterministicMode({
        student: state.student,
        exams: state.exams,
        todayIso: state.todayIso,
        adherenceVariancePct: state.adherenceVariancePct,
        remainingLoadMin: 300,
      });
      state.student.planMode = det.mode;
    }
    if (answers.studyWindow === "morning" || answers.studyWindow === "afternoon" || answers.studyWindow === "night") {
      state.student.studyWindow = answers.studyWindow as StudyWindow;
    }
    if (answers.nextExamDate && answers.nextExamDate !== "none") {
      const existing = state.exams[0];
      if (existing) {
        existing.date = answers.nextExamDate;
        existing.dateLabel = answers.nextExamDate;
        existing.confirmed = true;
        existing.confidence = 92;
        existing.dateSource = "تأكيد الطالب في الإعداد الأولي";
      }
    }
    if (answers.teachersJson) {
      try {
        const map = JSON.parse(answers.teachersJson) as Record<string, string>;
        state.student.teacherBySubject = { ...state.student.teacherBySubject, ...map };
      } catch {
        /* ignore invalid partial json */
      }
    }
    if (answers.subjectsCsv) {
      const subs = answers.subjectsCsv.split(",").map((s) => s.trim()).filter(Boolean);
      if (subs.length > 0) state.student.enrolledSubjectIds = subs;
    }
    state.student.interviewCompleted = completed;
    state.student.interviewStep = completed ? 6 : Math.max(state.student.interviewStep, step ?? 1);
    /* The interview can move the cap and the window, so the budget the plan is
       built from is recomputed before the plan is built. */
    refreshEffectiveCap(state);

    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    });
    state.currentPlan = built.plan;

    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { completed, step: state.student.interviewStep },
        ruleFired: completed ? "RULE_INTERVIEW_COMPLETED" : "RULE_INTERVIEW_PROVISIONAL",
        summary: completed
          ? "جهّزنا خطتك المبدئية بناءً على اختياراتك"
          : "عملنالك خطة مبدئية تقدر تبدأ بيها وتكمل الأسئلة بعدين",
        reason: `الوضع: ${state.student.planMode === "time" ? `بالوقت (${state.student.effectiveCapMinutes} د)` : "بالمهمة الواحدة"}`,
        undoUntil: null,
      },
      prevVersion,
      nextVersion,
    );
  } else if (event.type === "student.node_reopened") {
    const { nodeId } = event.payload;
    let targetNode: PlanNode | undefined;
    for (const day of state.currentPlan.days) {
      const found = day.nodes.find((n) => n.id === nodeId);
      if (found) {
        targetNode = found;
        break;
      }
    }
    if (!targetNode) throw new CoreBoundaryError("الخطوة المطلوبة مش موجودة في الخطة الحالية", 404);

    /* Undo the completion the same way it was written: the step goes back to
       «لسه», the minutes it recorded leave the session list, the evidence it
       wrote is dropped, and the lessons it covered are uncovered again. */
    targetNode.status = "upcoming";
    const reopenedTaskId = manualTaskIdOf(nodeId);
    if (reopenedTaskId) {
      const task = (state.manualTasks ?? []).find((t) => t.id === reopenedTaskId);
      if (task) task.doneAt = null;
    }
    state.actualSessionDurationsMin.pop();
    state.evidences = state.evidences.filter((evidence) => evidence.nodeId !== nodeId);
    for (const lid of targetNode.linkedLessonIds) {
      const cur = state.lessonStates[lid];
      if (!cur) continue;
      cur.covered = false;
      cur.confirmedCompletion = false;
      cur.exposures = Math.max(0, cur.exposures - 1);
    }
  } else if (event.type === "student.lesson_toggled") {
    const { lessonId, completed } = event.payload;
    const lesson = CATALOG_LESSONS.find((l) => l.id === lessonId);
    if (!lesson) {
      throw new CoreBoundaryError("الدرس ده مش موجود في المنهج الحالي", 404);
    }
    state.isSeed = false;
    /* A lesson he ticks has no state row until something writes one, and the
       tick used to update only a row that already existed: marking a fresh
       lesson recorded nothing, so the coverage counter never moved. */
    const cur =
      state.lessonStates[lessonId] ??
      (state.lessonStates[lessonId] = {
        lessonId,
        exposures: 0,
        covered: false,
        confirmedCompletion: false,
        lastExposureAt: null,
        lastSourceId: null,
        confidence: 60,
        needsExplanation: false,
        failedSourceIds: [],
      });
    if (completed) {
      cur.exposures = Math.max(1, cur.exposures + (cur.covered ? 0 : 1));
      cur.covered = true;
      cur.confirmedCompletion = true;
      cur.lastExposureAt = new Date().toISOString();
      cur.needsExplanation = false;
      cur.confidence = 95;
      /* His own tick is a statement, and it says so: `completionClaim` returns
         "stated" only when the row names its kind and carries the evidence.
         Without these two the tick counted as "none" and the roadmap read 0 of
         144 however many lessons he marked. */
      cur.progressKind = "stated";
      cur.progressEvidence = `علّم الدرس بنفسه في ${state.todayIso}`;
      cur.statedByStudent = true;
    } else {
      cur.covered = false;
      cur.confirmedCompletion = false;
      cur.confidence = 75;
      cur.progressKind = undefined;
      cur.progressEvidence = null;
      cur.statedByStudent = false;
    }

    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const filteredCompleted = completed
      ? completedToday
      : completedToday.filter((n) => !n.linkedLessonIds.includes(lessonId));
    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: filteredCompleted,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    });
    state.currentPlan = built.plan;

    const subName = CATALOG_SUBJECTS.find((s) => s.id === lesson.subjectId)?.nameAr ?? "المادة";
    emittedDecision = recordDecision(
      state,
      {
        authority: "ask_one_tap",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { lessonId, completed },
        ruleFired: completed ? "RULE_ROADMAP_LESSON_DONE" : "RULE_ROADMAP_LESSON_UNDONE",
        summary: completed
          ? `علّمنا درس "${lesson.titleAr}" كمكتمل في ${subName}`
          : `رجّعنا درس "${lesson.titleAr}" ضمن الدروس المتبقية`,
        reason: completed
          ? "حدثنا خريطة المنهج وشيلنا الدرس من خطة الأيام الجاية عشان وقتك يروح للمتبقي"
          : "رجّعنا الدرس لقائمة المتاح عشان نرتبه في وقته المناسب",
        affectedSubjectId: lesson.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      },
      prevVersion,
      nextVersion,
    );
  }

  /* A replan rebuilds the days from the planner's inputs, and his own tasks are
     not one of those inputs: they are written back here, after every event, so
     nothing he added disappears the next time the plan is built. */
  materializeManualTasks(state);

  state.processedIdempotencyKeys[event.idempotencyKey] = {
    at: new Date().toISOString(),
    status: 200,
    summary: emittedDecision?.ruleFired ?? "applied",
  };

  return {
    state,
    change:
      emittedDecision && !suppressReplanCard
        ? {
            id: emittedDecision.id,
            at: emittedDecision.created_at,
            summary: emittedDecision.summary,
            reason: emittedDecision.reason,
            autonomous: emittedDecision.authority === "autonomous",
            undoUntil: emittedDecision.undoUntil,
            nodeId: emittedDecision.nodeId,
          }
        : directChange,
    question: emittedQuestion,
    deduped: false,
  };
}

export function switchSettingsAndReplan(
  state: CoreState,
  patch: Partial<{
    mode: PlanMode;
    capMin: CapOption;
    intensity: PlanIntensity;
    studyWindow: StudyWindow;
    studyStyle: StudyStyle;
    reviewSharePct: number;
    navPosition: NavDockPosition;
    teacherBySubject: Record<string, string>;
  }>,
  idempotencyKey: string,
): { state: CoreState; change?: CoreBootstrapSnapshot["changes"][number] } {
  if (state.processedIdempotencyKeys[idempotencyKey]) {
    return { state };
  }
  /* The onboarding step replaces a demo plan with the student's own, and it
     clears the plan first. A replan that has no previous plan to read is a
     first plan, not an error: a guest who answered the questions before
     signing up used to hit a 500 here, and his answers were never saved. */
  const prevVersion = state.currentPlan?.version ?? 0;
  const nextVersion = prevVersion + 1;
  saveUndoCheckpoint(state);

  const prevMode = state.student.planMode;
  const totalTrackedNodes = state.currentPlan
    ? state.currentPlan.days.reduce((a, d) => a + d.nodes.length, 0)
    : 0;
  const onlyNavChanged =
    patch.navPosition !== undefined &&
    patch.mode === undefined &&
    patch.capMin === undefined &&
    patch.intensity === undefined &&
    patch.studyWindow === undefined &&
    patch.studyStyle === undefined &&
    patch.reviewSharePct === undefined &&
    patch.teacherBySubject === undefined;

  if (patch.mode) state.student.planMode = patch.mode;
  if (patch.capMin !== undefined) {
    state.student.dailyMinuteCap = patch.capMin;
    state.student.effectiveCapMinutes = resolveEffectiveCap(state.student);
  }
  if (patch.intensity !== undefined) {
    state.student.planIntensity = patch.intensity;
  }
  if (patch.studyWindow) state.student.studyWindow = patch.studyWindow;
  if (patch.studyStyle) state.student.studyStyle = patch.studyStyle;
  if (patch.reviewSharePct !== undefined) {
    state.student.reviewSharePct = clampReviewSharePct(patch.reviewSharePct);
  }
  /* The budget follows the cap, the intensity and the window, so it is recomputed
     wherever any of them moves: the number a screen shows is the plan's number. */
  refreshEffectiveCap(state);
  if (patch.navPosition === "top" || patch.navPosition === "bottom") {
    state.student.navPosition = patch.navPosition;
  }
  if (patch.teacherBySubject) {
    state.student.teacherBySubject = { ...state.student.teacherBySubject, ...patch.teacherBySubject };
  }

  if (!onlyNavChanged) {
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      energyByDate: state.student.energyByDate ?? {},
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      carryOver: collectCarryOver(state, state.todayIso),
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams),
    isSeed: state.isSeed,
    todayFocusLessonId: state.todayFocus?.lessonId,
    scheduleCoverageOnly:
      state.scenarioName === "review_seen" ||
      state.scenarioName === "review_unseen" ||
      state.scenarioName === "not_understood",
    homework: state.isSeed ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    });
    state.currentPlan = built.plan;
    /* الخطة دي مبنية بالمنطق الحالي وبالكتالوج الحالي، فلازم تتختم بالنسختين.
       من غير الختم ده كان كل تحميل للصفحة بيعيد بناء الخطة من الأول: رقم
       الخطة بيزيد (١، ٢، ٣…) ونسخة جديدة بتتحفظ في التاريخ في كل مرة،
       والحالة بتكبر مع كل reload. */
    state.plannerVersion = PLANNER_VERSION;
    state.plannerNoticeVersion = PLANNER_VERSION;
    state.curriculumVersion = CURRICULUM_VERSION;
    state.capturedRevision = OMAR_CAPTURE_NOTES.capturedAt;
  } else {
    state.currentPlan.version = nextVersion;
  }

  const isModeSwitch = patch.mode && patch.mode !== prevMode;
  const summary = onlyNavChanged
    ? `نقلنا شريط التنقل العائم إلى ${state.student.navPosition === "bottom" ? "أسفل الشاشة" : "أعلى الشاشة"}`
    : isModeSwitch
      ? patch.mode === "time"
        ? `حوّلنا ${Math.max(1, totalTrackedNodes)} خطوة لخطة بالوقت، ومفيش حاجة اتمسحت`
        : `حوّلنا ${Math.max(1, totalTrackedNodes)} خطوة لوضع المهمة الواحدة، وكل التقدم محفوظ`
      : "حدّثنا إعداداتك وأعدنا ترتيب الخطة من غير فقدان أي إنجاز";

  const dec = recordDecision(
    state,
    {
      authority: "ask_one_tap",
      eventId: idempotencyKey,
      eventType: "interview.answered",
      inputs: patch,
      ruleFired: onlyNavChanged
        ? "RULE_NAV_DOCK_POSITION_UPDATED"
        : isModeSwitch
          ? "RULE_MODE_SWITCH_LOSSLESS"
          : "RULE_SETTINGS_UPDATED",
      summary,
      reason: onlyNavChanged
        ? "اختيارك لمكان شريط التنقل محفوظ لحسابك على طول"
        : "التبديل يحافظ على كل الدروس المنجزة ويعدل التوقيتات بس",
      undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    },
    prevVersion,
    nextVersion,
  );

  state.processedIdempotencyKeys[idempotencyKey] = {
    at: new Date().toISOString(),
    status: 200,
    summary: dec.ruleFired,
  };

  return {
    state,
    change: {
      id: dec.id,
      at: dec.created_at,
      summary: dec.summary,
      reason: dec.reason,
      autonomous: false,
      undoUntil: dec.undoUntil,
    },
  };
}

export function undoDecisionById(state: CoreState, changeId: string | undefined, idempotencyKey: string): CoreState {
  if (state.processedIdempotencyKeys[idempotencyKey]) return state;

  const targetDecision = changeId
    ? state.decisions.find((d) => d.id === changeId)
    : state.decisions.find((d) => !d.undoneAt && d.undoUntil && Date.parse(d.undoUntil) > Date.now());

  if (!targetDecision) {
    throw new CoreBoundaryError("مفيش تعديل متاح للتراجع عنه دلوقتي", 404);
  }
  if (targetDecision.undoUntil && Date.parse(targetDecision.undoUntil) < Date.now()) {
    throw new CoreBoundaryError("انتهت مهلة الـ 24 ساعة للتراجع عن التعديل ده", 400);
  }

  const prevPlan = state.planHistory[targetDecision.previousPlanVersion];
  const prevSubState = state.previousStatesForUndo[targetDecision.previousPlanVersion];
  if (prevPlan) {
    state.currentPlan = structuredClone(prevPlan);
  }
  if (prevSubState) {
    state.lessonStates = structuredClone(prevSubState.lessonStates);
    state.student = structuredClone(prevSubState.student);
  }
  targetDecision.undoneAt = new Date().toISOString();
  state.processedIdempotencyKeys[idempotencyKey] = {
    at: new Date().toISOString(),
    status: 200,
    summary: "undone",
  };
  return state;
}

/** Single source of truth snapshot read by ALL screens cleanly. */
import {
  buildNodeMethod,
  buildSignals,
  selectMethod,
} from "./ai/select";
import { CHOICE_TABLE, KIND_DEFAULTS, METHODS, getMethod, METHOD_LIBRARY_VERSION, lessonTypeOf, methodWhyAr, methodsFor, pickMethodId } from "./ai/methods";
import { selectFromTable } from "./ai/select-from-table";

/** المكتبة بصيغة v5 اللي المحرك بيقراها: نفس الداتا، شكل واحد للجدول. */
const V5_LIBRARY = {
  methods: METHODS.map((m) => ({
    id: m.id,
    nameAr: m.nameAr,
    nameEn: m.nameEn,
    energyCost: m.energyCost,
    subjectKinds: m.v5SubjectKinds ?? m.subjectKinds,
    full: { minutes: m.baseMinutes, steps: m.steps },
    quick: { minutes: m.quickMinutes, steps: m.quickSteps },
    stepsCount: m.stepsCount,
    whyMatrix: m.whyMatrix,
    avoidWhenAr: m.avoidWhenAr,
    evidence: m.evidence,
    whenToUse: m.whenToUse,
  })),
  selector: {
    version: 5,
    choiceTable: CHOICE_TABLE,
    kindResolution: { defaults: KIND_DEFAULTS },
  },
};
import { CUSTOM_METHOD_CAP, compressCustomSteps, customTotalMinutes, normalizeCustomName, normalizeCustomSteps, pickCustomFor } from "./ai/custom";

export function computeBootstrapSnapshot(state: CoreState, viewer?: AuthViewerInfo): CoreBootstrapSnapshot {
  const yearMap = computeYearMap(state);
  const viewerVal: AuthViewerInfo = viewer ?? {
    authenticated: false,
    userId: null,
    identifierMasked: null,
    displayName: null,
  };

  // Comparisons dictionary built cleanly from plan nodes
  const comparisons: Record<string, Comparison> = {};
  for (const day of state.currentPlan.days) {
    for (const node of day.nodes) {
      if (node.comparison) {
        comparisons[node.id] = { ...node.comparison, nodeId: node.id };
      }
    }
  }

  // Single-source-of-truth coverage & adherence math
  const enrolledLessons = CATALOG_LESSONS.filter((l) => state.student.enrolledSubjectIds.includes(l.subjectId));
  const coveredCount = enrolledLessons.filter((l) => state.lessonStates[l.id]?.covered).length;
  const coveragePct = enrolledLessons.length > 0 ? Math.round((coveredCount / enrolledLessons.length) * 100) : 0;

  // Real study time, once per sitting: a node that covers three lessons is
  // still one session, and it belongs to the day it was recorded. The screen
  // shows this per day and per subject, so both have to read the same numbers.
  const planNodesById = new Map<string, PlanNode>(
    state.currentPlan.days.flatMap((day) => day.nodes).map((node): [string, PlanNode] => [node.id, node]),
  );
  const sessionMinutesByDate = new Map<string, number>();
  const sessionMinutesBySubject = new Map<string, number>();
  const countedSessions = new Set<string>();
  // Both surfaces describe the same fourteen days, so neither can drift.
  const windowStart = addDaysIso(state.todayIso, -13);
  for (const evidence of state.evidences) {
    const minutes = typeof evidence.actualTimeSpentMin === "number" ? evidence.actualTimeSpentMin : 0;
    if (minutes <= 0) continue;
    const date = (evidence.created_at ?? "").slice(0, 10);
    if (!date || date < windowStart) continue;
    const sessionKey = `${evidence.nodeId ?? evidence.id}|${date}`;
    if (countedSessions.has(sessionKey)) continue;
    countedSessions.add(sessionKey);
    const subjectId =
      (evidence.nodeId ? planNodesById.get(evidence.nodeId)?.subjectId : undefined) ??
      CATALOG_LESSONS.find((lesson) => lesson.id === evidence.lessonId)?.subjectId;
    sessionMinutesByDate.set(date, (sessionMinutesByDate.get(date) ?? 0) + minutes);
    if (subjectId) sessionMinutesBySubject.set(subjectId, (sessionMinutesBySubject.get(subjectId) ?? 0) + minutes);
  }
  const hasRecordedSessions = countedSessions.size > 0;
  const demoHistory = !hasRecordedSessions && state.scenarioName !== "normal";

  const dayOffsets = Array.from({ length: 14 }, (_, idx) => idx - 13);
  const cap = resolveNumericCap(state.student.dailyMinuteCap);
  const daily14 = dayOffsets.map((offset, idx) => {
    const date = addDaysIso(state.todayIso, offset);
    const dObj = new Date(date + "T00:00:00Z");
    const dayShort = `${dObj.getUTCDate()}`;
    const isToday = offset === 0;
    let est = 0;
    let actual = 0;
    if (state.scenarioName !== "empty") {
      if (isToday) {
        est = state.currentPlan.days[0]?.loadMin ?? cap;
        actual = sessionMinutesByDate.get(date) ?? 0;
      } else if (state.recentAbsentDates.includes(date)) {
        est = 0;
        actual = 0;
      } else {
        est = cap;
        actual = demoHistory
          ? state.actualSessionDurationsMin[idx % Math.max(1, state.actualSessionDurationsMin.length)] ?? 0
          : sessionMinutesByDate.get(date) ?? 0;
      }
    }
    return { date, dayShort, estimatedMin: est, actualMin: actual, isToday };
  });

  const actual14Min = daily14.reduce((s, d) => s + d.actualMin, 0);
  const estimated14Min = daily14.reduce((s, d) => s + d.estimatedMin, 0);
  const adherencePct =
    state.scenarioName === "empty"
      ? 0
      : Math.min(100, Math.round((actual14Min / Math.max(1, estimated14Min)) * 100));

  // The exam factor is off unless a real exam date is close: no date, no weight.
  // Only a confirmed exam date may weigh on priority: a probable date stays probable
  // and the exam factor stays off until it is confirmed.
  const confirmedExams = state.exams.filter((exam) => exam.confidence >= 80);
  const daysToConfirmedExam = daysUntilExam(state.todayIso, confirmedExams);
  const examFactorActive = typeof daysToConfirmedExam === "number" && daysToConfirmedExam <= 14;
  const bySubject = state.student.enrolledSubjectIds.map((subId) => {
    const sub = CATALOG_SUBJECTS.find((s) => s.id === subId);
    /* One count in the whole app: the lessons that can actually enter the plan.
       A coverage-only lesson is never scheduled, so it is not in the denominator
       either — otherwise this screen says «٠ من ٥٠» while the roadmap says ١٣. */
    const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subId && !l.coverageOnly);
    const cov = lessons.filter((l) => state.lessonStates[l.id]?.covered).length;
    // Minutes come from the plan's own estimates and from what was actually
    // recorded; nothing here is a constant.
    const est = state.currentPlan.days.reduce(
      (sum, day) => sum + day.nodes.filter((n) => n.subjectId === subId).reduce((s2, n) => s2 + n.estimatedMinutes, 0),
      0,
    );
    // Same sessions as the daily series, so the two cannot disagree.
    const act = sessionMinutesBySubject.get(subId) ?? 0;
    const catalogTotal = catalogLessonCount(subId);
    return {
      subjectName: subjectNameAr(subId),
      coveredLessons: cov,
      totalLessons: lessons.length,
      catalogTotalLessons: catalogTotal,
      totalKnown: catalogTotal !== null || lessons.length > 0,
      actualMin: act,
      estimatedMin: est,
      reasonId: `prog_${subId}`,
    };
  });

  const overdueNodes = state.currentPlan.days.flatMap((d) =>
    d.nodes.filter((n) => n.status !== "done" && d.date < state.todayIso),
  );
  const droppedTitles = state.currentPlan.droppedNodeTitles ?? [];
  const overdueCount = overdueNodes.length > 0 ? overdueNodes.length : droppedTitles.length;
  const totalBacklogMinutes =
    overdueNodes.length > 0
      ? overdueNodes.reduce((sum, n) => sum + n.estimatedMinutes, 0)
      : droppedTitles.length * 35;
  const deferredLessonTitles =
    overdueNodes.length > 0 ? overdueNodes.map((n) => n.title) : droppedTitles.slice(0, 6);
  const backlog: BacklogSummary = {
    overdueCount,
    totalMinutes: totalBacklogMinutes,
    deferredLessonTitles,
    absentDaysCount: state.recentAbsentDates.length,
    suggestionAr:
      overdueCount > 0
        ? `نقدر نوزّع ${formatLessonsCountAr(overdueCount)} من المتراكم بهدوء على الأيام الفاضية من غير ما اليوم يتزحم`
        : state.recentAbsentDates.length > 0
          ? "جدولك اتظبط بعد أيام الراحة وتقدر تخفف ضغط اليوم بضغطة واحدة لو حابب"
          : "جدولك هادي دلوقتي ومفيش تراكم متجمع، وتقدر تعدل توزيع اليوم في أي وقت",
  };

  const roadmapSubjects: RoadmapSubjectFolder[] = state.student.enrolledSubjectIds.map((subId) => {
    const sub = CATALOG_SUBJECTS.find((s) => s.id === subId);
    const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subId).sort((a, b) => a.order - b.order);
    const preferredTeacherId = state.student.teacherBySubject[subId];
    const unitsMap = new Map<string, RoadmapSubjectFolder["units"][number]>();
    let subCompleted = 0;
    let subStated = 0;

    for (const l of lessons) {
      const st = state.lessonStates[l.id];
      const claim = completionClaim(st);
      /* A lesson the student marked himself counts. `claim` still says how the
         completion is known ("done" with evidence, "stated" by his word) and the
         row keeps that label, but the counter the student reads is "how many
         lessons did I mark", not "how many were graded elsewhere". */
      const completed = claim !== "none";
      const covered = Boolean(st?.covered);
      if (completed) subCompleted += 1;
      if (claim === "stated") subStated += 1;

      const matchedSrc =
        state.sources.find(
          (s) => l.sourceIds.includes(s.id) && (!preferredTeacherId || s.teacherId === preferredTeacherId),
        ) ?? state.sources.find((s) => l.sourceIds.includes(s.id));

      const unitTitle = l.chapterTitle || "الوحدة الأساسية";
      let grp = unitsMap.get(unitTitle);
      if (!grp) {
        grp = { title: unitTitle, completedCount: 0, totalCount: 0, lessons: [] };
        unitsMap.set(unitTitle, grp);
      }
      grp.totalCount += 1;
      if (completed) grp.completedCount += 1;
      grp.lessons.push({
        id: l.id,
        title: l.titleAr,
        chapterTitle: unitTitle,
        order: l.order,
        completed,
        claim,
        started: Boolean(st?.started) && claim === "none",
        startedPercent: st?.startedPercent ?? null,
        covered,
        needsExplanation: Boolean(st?.needsExplanation),
        estimatedMinutes: matchedSrc?.actualDurationMin ?? 40,
        sourceLabel: matchedSrc ? cleanSourceLabel(matchedSrc.label) : null,
      });
    }

    const schedulable = lessons.filter((l) => !l.coverageOnly);
    /* `subCompleted` is counted over every lesson above; the folder's own count
       has to be over the same set it divides by, or completed can pass total. */
    const schedulableCompleted = schedulable.filter((l) => {
      const st = state.lessonStates[l.id];
      return completionClaim(st) !== "none";
    }).length;
    const coverageOnly = lessons.filter((l) => l.coverageOnly);
    const coverageCompleted = coverageOnly.filter((l) => {
      const st = state.lessonStates[l.id];
      return st?.confirmedCompletion || st?.covered;
    }).length;
    const totalCount = schedulable.length;
    return {
      subjectId: subId,
      subjectName: subjectNameAr(subId),
      completedCount: schedulableCompleted,
      totalCount,
      pct: totalCount > 0 ? Math.round((schedulableCompleted / totalCount) * 100) : 0,
      statedCount: subStated,
      coverageTotal: coverageOnly.length,
      coverageCompleted,
      units: Array.from(unitsMap.values()),
    };
  });

  const overallCompleted = roadmapSubjects.reduce((s, f) => s + f.completedCount, 0);
  const overallTotal = roadmapSubjects.reduce((s, f) => s + f.totalCount, 0);
  const roadmapExams: RoadmapExamItem[] = state.exams
    .filter((e) => confidenceTier(e.confidence, e.source) !== "rejected")
    .map((e) => {
      const dl =
        e.date && e.date >= state.todayIso
          ? Math.max(
              0,
              Math.round((Date.parse(e.date + "T00:00:00Z") - Date.parse(state.todayIso + "T00:00:00Z")) / 86400000),
            )
          : null;
      return {
        id: e.id,
        subjectId: e.subjectId,
        subjectName: e.subjectName,
        title: `امتحان ${e.subjectName}`,
        date: e.date,
        dateLabel: arNum(e.dateLabel),
        confirmed: e.confirmed && e.confidence >= 60,
        dateStatus: e.confirmed && e.confidence >= 60 ? "confirmed" : "unconfirmed",
        confidence: toUIConfidence(e.confidence, e.source),
        daysLeft: dl,
        scopeCount: e.lessonIds.length,
        coveredCount: e.lessonIds.filter((lid) => state.lessonStates[lid]?.covered).length,
      };
    });

  const roadmap: RoadmapSnapshot = {
    overallCompleted,
    overallTotal,
    /* رقم واحد للشاشة وللمساعد: نفس الفلتر اللي بيحسب curriculumTaskCount. */
    curriculumTaskCount: CATALOG_LESSONS.filter(
      (lesson) => state.student.enrolledSubjectIds.includes(lesson.subjectId) && !lesson.coverageOnly,
    ).length,
    overallPct: overallTotal > 0 ? Math.round((overallCompleted / overallTotal) * 100) : 0,
    subjects: roadmapSubjects,
    exams: roadmapExams,
  };

  const storedQuestion = state.questions.find((q) => !q.answeredChoiceId && !q.dismissed) ?? null;
  /* Once a day, and only when nothing else is waiting for him: what is his
     energy? A derived guess is used until he says, and never shown as his. */
  const energyToday = state.student.energyByDate?.[state.todayIso];
  const energyQuestion: CoreQuestion | null =
    !storedQuestion && !energyToday
      ? {
          id: `q_energy_${state.todayIso}`,
          kind: "energy_checkin",
          targetId: state.todayIso,
          text: "طاقتك النهاردة إيه؟",
          contextLabel: "عشان نختار طريقة تناسب يومك",
          /* الخيار بيقول نتيجته بالرقم: «عالية» لوحدها مش معلومة. الرقم من
             نفس دالة القص اللي المحرك بيقصّ بيها اليوم. */
          choices: (["1", "2", "3"] as const).map((id) => ({
            id,
            label: `${id === "1" ? "واطية" : id === "2" ? "متوسطة" : "عالية"} · ${arNum(
              String(dayCapMinutes({ energy: Number(id) as 1 | 2 | 3, capMin: resolveEffectiveCap(state.student) })),
            )} دقيقة`,
          })),
          askedAt: new Date().toISOString(),
        }
      : null;
  const pendingQuestionObj = storedQuestion ?? energyQuestion;

  /* ---- the method layer: what to do with this lesson, not just what it is ----
     Deterministic — same signals, same method, same sentence — and derived on
     the server, so a second phone sees the same method for the same card.
     تُحسب لأسبوعين قدّام بس: أبعد من كده الحمولة بتتضاعف بلا فايدة. */
  const nearTermEndIso = new Date(Date.parse(`${state.todayIso}T00:00:00Z`) + 14 * 86400000)
    .toISOString()
    .slice(0, 10);
  const nowCairo = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const methodContext = {
    todayIso: state.todayIso,
    nowHour: nowCairo.getHours(),
    nowMinute: nowCairo.getMinutes(),
    settings: {
      capMin: typeof state.student.dailyMinuteCap === "number" ? state.student.dailyMinuteCap : 150,
      intensity: Number(state.student.planIntensity) || 3,
      studyWindow: state.student.studyWindow,
    },
    backlog: { overdueCount: backlog.overdueCount, totalMinutes: backlog.totalMinutes },
    daily14: daily14.map((d) => ({ date: d.date, actualMin: d.actualMin })),
    exams: state.exams.map((exam) => ({ subjectName: exam.subjectName, dateIso: exam.date })),
    markedLessonIds: state.lessonStates
      ? Object.entries(state.lessonStates)
          .filter(([, value]) => Boolean(value?.started) || Boolean(value?.covered))
          .map(([id]) => id)
      : [],
  };
  /* الدقايق الفاضلة النهاردة: بتحدد النسخة الكاملة ولا المضغوطة. */
  const todayNodes = state.currentPlan.days[0]?.nodes ?? [];
  const remainingTodayMin = todayNodes
    .filter((n) => n.status !== "done")
    .reduce((sum, n) => sum + Math.max(0, n.estimatedMinutes ?? 0), 0);

  /**
   * مجموع اليوم بالساعة، مش بالدقيقة: «ساعة وربع» · «ساعة وتلت» · «ساعة ونص».
   * الباقي بيتقرّب لأقرب (٠/١٥/٢٠/٣٠/٤٥) دقيقة، فمفيش «ساعة و٢٠ دقيقة».
   * المهمة الواحدة تفضل بالدقايق.
   */
  const arMinutes = (value: number): string => {
    const digits = (n: number) => String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
    const total = Math.max(0, Math.round(value));
    const whole = Math.floor(total / 60);
    const rest = total - whole * 60;
    const steps: { at: number; word: string }[] = [
      { at: 0, word: "" },
      { at: 15, word: "وربع" },
      { at: 20, word: "وتلت" },
      { at: 30, word: "ونص" },
      { at: 45, word: "وتلات أرباع" },
    ];
    const nearest = steps.reduce((best, step) => (Math.abs(step.at - rest) < Math.abs(best.at - rest) ? step : best), steps[0]);
    const carry = whole + (nearest.at === 0 && rest >= 53 ? 1 : 0);
    const word = nearest.at === 0 && rest >= 53 ? "" : nearest.word;
    if (carry === 0) {
      if (word === "وربع") return "ربع ساعة";
      if (word === "وتلت") return "تلت ساعة";
      if (word === "ونص") return "نص ساعة";
      if (word === "وتلات أرباع") return "تلات أرباع الساعة";
      return "صفر";
    }
    const head = carry === 1 ? "ساعة" : carry === 2 ? "ساعتين" : carry <= 10 ? `${digits(carry)} ساعات` : `${digits(carry)} ساعة`;
    return word ? `${head} ${word}` : head;
  };

  const methodForNode = (node: PlanNode, source: { watchState?: string | null } | null) => {
    const chosen = state.nodeMethods?.[node.id];
    /* اختار «غير محدد»: مفيش لوحة خطوات على الكارت ده. */
    if (chosen?.methodId === "none") return null;

    /* طريقتُه هو بتقدّم على المكتبة، وأي اختيار صريح بيقدّم على الاتنين. */
    const customMethods = state.customMethods ?? [];
    const ownDefault = pickCustomFor(customMethods, node.subjectName, node.kind);
    const resolveCustom = (methodId: string) => customMethods.find((m) => m.id === methodId) ?? null;

    const energy = ((state.student.energyByDate?.[state.todayIso] ?? 2) as 1 | 2 | 3) || 2;
    const minutesForMethod = Math.max(
      5,
      Math.min(node.estimatedMinutes ?? 30, remainingTodayMin > 0 ? remainingTodayMin : node.estimatedMinutes ?? 30),
    );
    /* v5: الاختيار من choiceTable بتاعة المكتبة نفسها، مش من جدول مكتوب هنا. */
    const selection = selectFromTable(V5_LIBRARY, {
      nodeKind: node.kind,
      title: node.title,
      subjectId: node.subjectId,
      subjectName: node.subjectName,
      unitName: node.lessonLabels?.[0] ?? null,
      minutes: minutesForMethod,
      energy,
    });

    const ticks = state.methodStepTicks?.[node.id] ?? {};
    const own = chosen?.methodId ? resolveCustom(chosen.methodId) : ownDefault;
    const libId = own ? null : chosen?.methodId ?? selection.methodId;
    const lib = libId ? getMethod(libId) : null;

    /* مفيش طريقة: واجب، أو مفيش تطابق — والكارت بيفضل من غير لوحة. */
    if (!own && !lib) return null;

    const variant: "full" | "quick" = own
      ? (selection.variant ?? "full")
      : chosen
        ? selection.variant ?? "full"
        : selection.variant ?? "full";

    const stepsSource = own
      ? own.steps
      : lib
        ? (variant === "quick" ? lib.quickSteps : lib.steps)
        : selection.steps;

    const whyAr = own
      ? `دي طريقتك إنت لـ${node.subjectName ?? "الدرس"}: الخطوات اللي تحت هي اللي كتبتها، وبتمشي عليها بالترتيب.`
      : lib
        ? methodWhyAr(lib, lessonTypeOf(node.kind), node.subjectName)
        : selection.whyAr;

    const decisionAr = own || !lib
      ? undefined
      : variant === "quick"
        ? remainingTodayMin > 0
          ? `معاك ${arMinutes(remainingTodayMin)}، فالطريقة مضغوطة.`
          : `مفيش وقت فاضل من يومك، فالطريقة مضغوطة.`
        : `فاضل من يومك ${arMinutes(remainingTodayMin)}، فالطريقة كاملة.`;

    const methodId = own ? own.id : lib!.id;

    return {
      methodId,
      nameAr: own ? own.nameAr : lib!.nameAr,
      nameEn: own ? undefined : lib!.nameEn,
      author: own ? undefined : lib!.author,
      source: chosen ? ("student" as const) : ("ai" as const),
      chosenAt: chosen?.chosenAt ?? new Date().toISOString(),
      whyAr,
      confidence: chosen ? ("confirmed" as const) : ("probable" as const),
      variant,
      fullMinutes: own ? own.steps.reduce((s, x) => s + x.minutes, 0) : lib!.baseMinutes,
      quickMinutes: own ? Math.min(10, own.steps.reduce((s, x) => s + x.minutes, 0)) : lib!.quickMinutes,
      availableMinutes: remainingTodayMin,
      decisionAr,
      isCustom: Boolean(own),
      sourceShort: own ? undefined : lib!.sourceShort,
      subjectKind: selection.subjectKind,
      lessonType: selection.lessonType,
      spacedFollowUp: own ? false : selection.spacedFollowUp,
      /* بدائل حقيقية من نفس خلية الجدول، مفلترة بالطاقة — عشان «غيّر الطريقة»
         يبقى ليه معنى. */
      alternates: own
        ? []
        : selection.alternates.map((alt) => ({ methodId: alt.methodId, nameAr: alt.nameAr, minutes: alt.minutes, energyCost: alt.energyCost })),
      steps: stepsSource.map((st, index) => {
        const id = `${methodId}_${variant}_${st.order ?? index + 1}`;
        const tick = ticks[id];
        return {
          id,
          order: st.order ?? index + 1,
          label: st.label,
          hint: (st as { hint?: string }).hint ?? (st as { action?: string }).action ?? "",
          minutes: st.minutes,
          done: tick ? tick.done : false,
          doneAt: tick ? tick.doneAt : null,
        };
      }),
      signals: null,
      libraryVersion: METHOD_LIBRARY_VERSION,
    };
  };

  return {
    isSeed: state.isSeed,
    markedLessonIds: Object.values(state.lessonStates)
      .filter((lesson) => lesson.covered)
      .map((lesson) => lesson.lessonId),
    followThrough: computeFollowThrough(state),
    dataOrigin: contentOriginOf(state),
    todayIso: state.todayIso,
    viewer: viewerVal,
    backlog,
    roadmap,
    /* نفس الرقم على السطح، عشان المساعد يقراه من مكان واحد بدل ما يقرا الإجمالي. */
    curriculumTaskCount: roadmap.curriculumTaskCount ?? 0,
    capturedLectures: capturedLectureGroups(state),
    platformFacts: state.isSeed ? OMAR_PLATFORM_FACTS : undefined,
    plan: {
      version: state.currentPlan.version,
      mode: state.currentPlan.mode,
      generatedAt: state.currentPlan.generatedAt,
      lastKnown: false,
      energyUnscheduled: state.currentPlan.energyUnscheduled ?? [],
      /* The plan's own statement of the debt: what earlier days left open and
         this plan is carrying. The board reads it instead of recounting. */
      /* الخطة المحفوظة ممكن تكون اتحسبت قبل الإصلاح، فبتفضل بتقول «العربي
         فاضي» وفيه خطوات عربي. نفس القاعدة بتتطبق وقت القراءة: مادة ليها
         خطوة في الخطة مش فاضية، حتى لو الرقم المخزّن بيقول غير كده. */
      emptySubjects: (state.currentPlan.emptySubjects ?? []).filter(
        (subjectId) => !state.currentPlan.days.some((day) => day.nodes.some((node) => node.subjectId === subjectId)),
      ),
      carryOver: state.currentPlan.carryOver ?? {
        count: 0,
        minutes: 0,
        nodeIds: [],
        titles: [],
        oldestMovedFrom: null,
      },
      days: state.currentPlan.days.map((day) => ({
        date: day.date,
        /* الليبل بيتحسب وقت القراءة، مش محفوظ مع الخطة: الخطة المخزّنة كانت
           شايلة ليبلات بأرقام لاتينية من بيلد قديم. */
        dayLabel: formatDayLabelAr(day.date, state.todayIso),
        capMin: day.capMin,
        loadMin: day.loadMin,
        /* هدف المهام جنب سقف الوقت: اللي يخلص الأول يوقف اليوم. */
        goalSteps: day.goalSteps ?? day.nodes.length,
        isBuffer: day.isBuffer,
        examIds: day.examIds,
        nodes: day.nodes.map((node) => {
          const matchedSource = node.selectedSourceId
            ? state.sources.find((x) => x.id === node.selectedSourceId)
            : undefined;
          const sourceObj = matchedSource
            ? {
                id: matchedSource.id,
                label: cleanSourceLabel(matchedSource.label),
                teacherName: matchedSource.teacherName,
                platform: matchedSource.platform,
                minutes: matchedSource.actualDurationMin,
                minutesKnown: matchedSource.durationKnown !== false,
                locked: matchedSource.locked,
                thumbnailUrl: matchedSource.thumbnailUrl,
                watchState: matchedSource.watchState,
                openedAt: matchedSource.openedAt ?? null,
              }
            : node.kind === "buffer" || node.kind === "exam"
              ? {
                  id: `src_ref_${node.id}`,
                  label: cleanSourceLabel(node.reasonSource || node.source),
                  teacherName: node.subjectName,
                  platform: "other" as const,
                  minutes: lessonDurationMin(node.title, ...(node.lessonLabels ?? [])) ?? 0,
                  locked: false,
                }
              : null;

          /* مهارات الدرس بتتحسب مرة، وبتستخدم في العرض وفي تقدير الوقت. */
          const skillsForNode = skillTitlesForLessons(node.linkedLessonIds);

          return {
            id: node.id,
            kind: node.kind,
            title: node.title,
            subjectName: node.subjectName,
            branch: branchForLesson(node.lessonLabels, node.title),
            lessonLabels: node.lessonLabels,
            /* اسم الوحدة الحقيقي من الكتالوج. الخطط المحفوظة قبل الإضافة دي
               مفيهاش الحقل، فبينزل null والشاشة بترجع لسلوكها القديم. */
            /* الخطط القديمة (والخطة اللي بناها الـAI) بتيجي بلا `linkedLessonIds`،
               فالمطابقة بالعنوان هي اللي بتلاقي الوحدة. */
            unitName:
              node.unitName ??
              CATALOG_LESSONS.find((l) => l.id === node.linkedLessonIds?.[0])?.chapterTitle ??
              CATALOG_LESSONS.find((l) => {
                const label = (node.lessonLabels?.[0] ?? "").trim();
                if (!label) return false;
                /* الخطة بتسمّي الدرس «الفرع: الدرس» والكتالوج بيسمّي الدرس
                   لوحده، فالمطابقة بالشكلين. */
                const t = l.titleAr.trim();
                const c = l.chapterTitle.trim();
                /* المقارنة بالنص مش بالفاصل: الخطة بتكتب «بلاغة: التشبيه»
                   والفاصل نفسه مش مضمون (نقطتين لاتيني ولا عربي ولا شرطة). */
                return (
                  t === label ||
                  (label.includes(t) && label.includes(c))
                );
              })?.chapterTitle ??
              null,
            /* مهارات الدروس المربوطة بالمهمة، بالاسم. بتتحسب هنا وقت الإرسال مش
               في الخطة المحفوظة، فالخطط القديمة بتعرضها من غير إعادة بناء. */
            skillTitles: skillsForNode,
            /* المحاضرات اللي بتغطي دروس المهمة. درس ملوش محاضرة بيطلع بقايمة
               فاضية، والشاشة بتقول «ذاكر من الكتاب» بدل خانة فاضية. */
            resources: lectureNumbersForLessons(node.linkedLessonIds).map((number) => ({
              kind: "lecture" as const,
              /* اسم المحاضرة ومواضيعها: «المحاضرة الثانية · نص العلم بين القانون
                 والضمير (ج١)»، مش «المحاضرة الثانية» وبس. */
              title: (() => {
                const lecture = OMAR_ARB_LECTURES.find((entry) => entry.index === number);
                return lecture ? arabicLectureTitle(lecture) : `المحاضرة ${number}`;
              })(),
              teacherName: "أ. محمد صلاح",
            })),
            /* المدة اللي الكارت بيتحسب بيها، ومن فين جت.
               الأولوية: مدة المنصة الحقيقية، وبعدها الدقايق اللي الخطة نفسها
               حسبت بيها الكارت (دي اللي اليوم اتبنى عليها)، وبعدها تقدير مشتق
               من حجم الدرس ومهاراته. الرقم بيتقال مصدره في `estimateStatus`،
               فالواجهة تكتب «٤٥ دقيقة» أو «حوالي ٤٥ دقيقة (تقدير)» أو «مش
               معروف» — بدل ما الصفر يتقري «مفيش وقت». */
            estimateMin: estimateForNode(node, skillsForNode.length),
            estimateStatus: estimateStatusForNode(node, skillsForNode.length),
            partIndex: node.partIndex,
            partTotal: node.partTotal,
            dueDate: node.dueDate,
            /* Set only when a test account reads the plan as of a later day:
               it says which day this item was carried over from. */
            /* The day this item was planned for and missed, when the plan carried
               it forward: a carried step is today's work and it is also late. */
            movedFrom: node.movedFrom ?? null,
            /* The earlier lesson that still has to be covered first, when the
               curriculum names one. Null means the step can start cleanly. */
            prerequisiteLessonId: node.prerequisiteLessonId ?? null,
            prerequisiteLessonTitle: node.prerequisiteLessonTitle ?? null,
            plannedStartMin: node.plannedStartMin ?? null,
            status: node.status,
            started: node.status !== "done" && node.linkedLessonIds.some((id) => Boolean(state.lessonStates[id]?.started)),
            startedPercent:
              node.status === "done"
                ? null
                : (node.linkedLessonIds
                    .map((id) => state.lessonStates[id]?.startedPercent)
                    .find((value) => typeof value === "number") ?? null),
            /* الطريقة بتتحسب للـ١٤ يوم الجايين بس. العقد البعيدة كانت شايلة
               طريقة وبدائل كاملة (١٥٧KB من ٢٥٩KB في خطة السنة)، والحجم ده
               هو اللي بيوقّع حفظ الحالة في D1. العقدة اللي يومها قرّب بتبقى
               عندها طريقتها في أول snapshot بعد كده — نفس الحساب، وقت الحاجة. */
            method: day.date <= nearTermEndIso ? methodForNode(node, sourceObj) : undefined,
            methodChoice: state.nodeMethods?.[node.id]?.methodId ?? null,
            reason: {
              text: guardReason(
                node.reason,
                fallbackReason({
                  kind: (node.kind as "lecture" | "review" | "exam" | "other") ?? "other",
                  teacherName: sourceObj?.teacherName ?? null,
                  actualDurationMin: node.estimatedMinutes ?? null,
                }),
              ),
              ruleId: node.reasonRuleId,
              source: sourceObj,
              confidence: toUIConfidence(node.confidence, node.source),
            },
            source: sourceObj,
          };
        }),
      })),
    },
    agentLog: state.agent?.log ?? [],
    /* إعادة التوليد بتتقال مرة واحدة، ومشتقّة من النسخة المتخزّنة مش من سطر
       محفوظ: تغيير صامت في خطة الطالب أسوأ من أي عيب تاني في الشاشة. */
    changes: [
      ...(state.plannerNoticeVersion === PLANNER_VERSION
        ? [
            {
              id: `planner_${PLANNER_VERSION}`,
              at: state.currentPlan.generatedAt ?? `${state.todayIso}T00:00:00.000Z`,
              summary: "حدّثنا طريقة بناء الخطة وأعدنا ترتيبها من غير فقدان أي إنجاز",
              reason: "طريقة التخطيط نفسها اتحدّثت، فالخطة اتبنت من جديد. كل اللي خلّصته محفوظ زي ما هو.",
              autonomous: true,
              undoUntil: null as string | null,
              nodeId: undefined as string | undefined,
            },
          ]
        : []),
      ...state.decisions
      .filter((d) => !d.undoneAt)
      .map((d) => ({
        id: d.id,
        at: d.created_at,
        summary: d.summary,
        reason: d.reason,
        autonomous: d.authority === "autonomous",
        undoUntil: d.undoUntil,
        nodeId: d.nodeId,
      })),
    ],
    yearMap,
    announcements: state.announcements
      .filter((a) => confidenceTier(a.confidence, a.source) !== "rejected")
      .map((a) => ({
        id: a.id,
        teacherName: a.teacherName,
        subjectName: a.subjectName,
        kind: a.kind,
        originalText: a.originalText,
        effectiveDateLabel: a.effectiveDateLabel,
        confidence: toUIConfidence(a.confidence, a.source),
        enteredPlan: a.enteredPlan,
        decisionId: a.decisionId,
        questionId: a.questionId,
        at: a.created_at,
      })),
    exams: state.exams
      .filter((e) => confidenceTier(e.confidence, e.source) !== "rejected")
      .filter((e) => e.type !== "final")
      .map((e) => ({
        id: e.id,
        type: e.type,
        // Three sources, three sections: a confirmed dated exam is official,
        // a platform exam carries a date from the platform, everything else is expected.
        /* A date the student typed is not a ministry date and not a platform
           date: it says whose it is, so nobody reads it as confirmed by anyone
           but him. */
        origin: (e.dateSource === "أدخله الطالب"
          ? "student"
          : e.confirmed && e.confidence >= 60 && Boolean(e.date)
            ? "official"
            : /منصة|المنصة|platform/i.test(`${e.source} ${e.dateSource}`)
              ? "platform"
              : "expected") as "official" | "platform" | "expected" | "student",
        dateIso: e.date,
        subjectName: e.subjectName,
        dateLabel: arNum(e.dateLabel),
        hasExactDate: Boolean(e.date),
        dateStatus: e.confirmed && e.confidence >= 60 ? ("confirmed" as const) : ("unconfirmed" as const),
        confirmed: e.confirmed && e.confidence >= 60,
        confidence: toUIConfidence(e.confidence, e.source),
        dateSourceLabel: e.dateSource,
        lessonsInScope: e.lessonIds.map(
          (lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid,
        ),
      })),
    // The year-end exam belongs to every subject at once, never to one subject card.
    yearEnd: {
      dateIso: state.student.finalExamApproxDate ?? null,
      confirmed: Boolean(state.student.finalExamConfirmed),
      papers: state.student.enrolledSubjectIds.map((subId) => {
        const subjectName = CATALOG_SUBJECTS.find((sub) => sub.id === subId)?.nameAr ?? subId;
        const paper = state.exams.find((e) => e.type === "final" && e.subjectId === subId);
        return { subjectName, dateLabel: paper?.dateLabel ? arNum(paper.dateLabel) : null };
      }),
    },
    progress: {
      metrics: [
        {
          metricId: "m_actual_est",
          label: "الوقت الفعلي مقابل المتوقع (14 يوم)",
          value: state.scenarioName === "empty" ? "0" : `${actual14Min}/${estimated14Min}`,
          unit: "دقيقة",
          reasonId: "why_actual_est",
          reasonText: `مجموع الدقائق المسجلة في آخر 14 يوم (${actual14Min} دقيقة) مقارنة بالميزانية المتوقعة (${estimated14Min} دقيقة)`,
        },
        {
          metricId: "m_coverage",
          label: "التغطية من المنهج",
          value: `${coveragePct}`,
          unit: "%",
          reasonId: "why_coverage",
          reasonText: `${coveredCount} من ${enrolledLessons.length} درس مقرر اتغطوا بأدلة مسجلة`,
        },
        {
          metricId: "m_adherence",
          label: "الالتزام الهادئ",
          value: `${adherencePct}`,
          unit: "%",
          reasonId: "why_adherence",
          reasonText: "محسوب من جلساتك الفعلية من غير ما يحاسبك على أيام الراحة أو الظروف",
        },
      ],
      daily14,
      bySubject,
      programLectures: {
        total: OMAR_PROGRAM_LECTURES.length,
        done: OMAR_PROGRAM_LECTURES.filter((lecture) => lecture.done).length,
        units: OMAR_PROGRAM_UNITS.map((unit) => ({
          name: unit,
          lectures: OMAR_PROGRAM_LECTURES.map((lecture) => {
            const prerequisite = lecture.afterId
              ? OMAR_PROGRAM_LECTURES.find((candidate) => candidate.id === lecture.afterId) ?? null
              : null;
            const next = OMAR_PROGRAM_LECTURES.find((candidate) => candidate.afterId === lecture.id) ?? null;
            const blocked = prerequisite ? !prerequisite.done : false;
            return {
              id: lecture.id,
              order: lecture.order,
              title: lecture.title,
              state: lecture.done ? ("done" as const) : blocked ? ("locked" as const) : ("open" as const),
              after: prerequisite ? prerequisite.order : null,
              next: next ? next.order : null,
              // Importance sits on the item, not on the lecture: the lecture follows its number.
              children: lecture.children
                .map((child) => {
                // The student's own weight wins; otherwise three inputs only:
                // done, grades, exam focus. The reason is printed beside the colour.
                const explicit = state.priorityWeights?.[child.id];
                const level = explicit
                  ? explicit
                  : child.examFocus && examFactorActive
                  ? ("high" as const)
                  : child.done
                    ? ("low" as const)
                    : child.grade !== null
                      ? child.grade >= 80
                        ? ("high" as const)
                        : ("medium" as const)
                      : ("medium" as const);
                const reason = explicit
                  ? "الوزن اللي انت حددته"
                  : child.examFocus && examFactorActive
                  ? "الامتحان بيركز عليه"
                  : child.done
                    ? child.kind === "video"
                      ? "اتفرجت عليه"
                      : "خلصته"
                    : child.grade !== null
                      ? `عليه ${child.grade} درجة ولسه`
                      : child.kind === "video"
                        ? "لسه ما اتفرجتش عليه"
                        : "لسه ما فتحتوش";
                return {
                  id: child.id,
                  kind: child.kind,
                  title: child.title,
                  durationSec: child.durationSec,
                  grade: child.grade,
                  done: child.done,
                  priority: {
                    level,
                    label:
                      level === "high" ? "عالية" : level === "medium" ? "متوسطة" : level === "low" ? "منخفضة" : "مش معروفة",
                    reason,
                  },
                };
                })
                .sort((a, b) => {
                  const rank = { high: 0, medium: 1, low: 2, unknown: 3 } as const;
                  return rank[a.priority.level] - rank[b.priority.level];
                }),
            };
          }),
        })),
      },
    },
    pendingQuestion: pendingQuestionObj
      ? {
          id: pendingQuestionObj.id,
          kind: pendingQuestionObj.kind,
          text: pendingQuestionObj.text,
          contextLabel: pendingQuestionObj.contextLabel,
          choices: pendingQuestionObj.choices,
        }
      : null,
    settings: {
      mode: state.student.planMode,
      capMin: state.student.dailyMinuteCap,
      /* أرقام الطاقة من نفس الدالة اللي المحرك بيقصّ بيها اليوم، عشان الخيار
         يقول نتيجته بالدقيقة بدل كلمة «عالية» بس. */
      /* كل مهام المنهج للمواد المسجّلة — الكتالوج كامل، مش اللي بيدخل الخطة
         النهاردة: الشاشة الأولى بتوعد الطالب بمنهجه كله. */
      /* نسخة الكتالوج اللي الأرقام محسوبة عليها: الرد لازم يقول مصدره وتاريخه. */
      catalogRevision: CURRICULUM_VERSION,
      curriculumTaskCount: CATALOG_LESSONS.filter((lesson) => state.student.enrolledSubjectIds.includes(lesson.subjectId) && !lesson.coverageOnly).length,
      /* المهارات مش مهام: كل مهارة والدروس اللي بتتدرس فيها، عشان الرد يقدر
         يقول «النعت في الدرس الفلاني» من غير ما يخمّن. */
      arabicSkills: ARABIC_SKILLS.map((skill) => ({
        id: skill.id,
        title: skill.title,
        branch: skill.branch,
        partsCovered: skill.partsCovered,
        lessons: skill.lessons.map((lessonId) => ({
          lessonId,
          title: CATALOG_LESSONS.find((lesson) => lesson.id === lessonId)?.titleAr ?? lessonId,
        })),
      })),
      energyOptions: ([1, 2, 3] as const).map((level) => ({
        level,
        minutes: dayCapMinutes({ energy: level, capMin: resolveEffectiveCap(state.student) }),
      })),
      intensity: state.student.planIntensity ?? 3,
      studyWindow: state.student.studyWindow,
      studyStyle: state.student.studyStyle ?? "new_plus_review",
      reviewSharePct: state.student.reviewSharePct ?? 30,
      energyByDate: state.student.energyByDate ?? {},
      navPosition: state.student.navPosition ?? "top",
      interviewCompleted: state.student.interviewCompleted,
      interviewStep: state.student.interviewStep,
      teachers: state.student.enrolledSubjectIds.map((subId) => {
        const sub = CATALOG_SUBJECTS.find((s) => s.id === subId);
        const currentTid = state.student.teacherBySubject[subId];
        const currentTeacher = CATALOG_TEACHERS.find((t) => t.id === currentTid);
        const allForSub = CATALOG_TEACHERS.filter((t) => t.subjectId === subId && t.approved);
        return {
          subjectId: subId,
          subjectName: subjectNameAr(subId),
          teacherName: currentTeacher?.nameAr ?? "",
          availableTeachers: allForSub.map((t) => ({ name: t.nameAr, brand: t.brandName || null })),
        };
      }),
      memory: formatMemoryForUI(state.memoryItems, new Date().toISOString()),
    },
    comparisons,
  };
}

/**
 * The lessons a node covers when the plan did not link it to any: the lesson
 * whose title its labels name, else the first uncovered lesson in its subject.
 * A step the student finished always moves coverage somewhere real.
 */
