export const STUDENT_LESSON_STATES = ["not_recorded", "not_watched", "watched_only", "studied", "needs_review"] as const;
export type StudentLessonState = typeof STUDENT_LESSON_STATES[number];

export const CANONICAL_LESSON_PROGRESS_STATES = [
  "not_started",
  "in_progress",
  "completed",
  "blocked",
  "awaiting_homework",
  "awaiting_exam",
  "confirmed_mastery",
] as const;
export type CanonicalLessonProgressState = typeof CANONICAL_LESSON_PROGRESS_STATES[number];

export type SavedStudentLessonState = {
  state?: StudentLessonState;
  canonicalState?: CanonicalLessonProgressState;
  homeworkCompleted?: boolean;
  examPassed?: boolean;
  masteryConfirmed?: boolean;
  blocked?: boolean;
  blockerReason?: string | null;
  awaitingHomework?: boolean;
  awaitingExam?: boolean;
  updatedAt?: string;
  source?: "student_self_report" | "teacher_class_followup" | "legacy_migration";
};

export function isStudentLessonState(value: unknown): value is StudentLessonState {
  return typeof value === "string" && (STUDENT_LESSON_STATES as readonly string[]).includes(value);
}

export function isCanonicalLessonProgressState(value: unknown): value is CanonicalLessonProgressState {
  return typeof value === "string" && (CANONICAL_LESSON_PROGRESS_STATES as readonly string[]).includes(value);
}

/**
 * The student frontier means "the last lesson reached in the teacher's explanation".
 * A lesson position only proves that its explanation was reached; it does not prove
 * the student studied or understood it. Every unconfirmed lesson at or before the
 * frontier therefore remains watched-only until the student reports otherwise.
 */
export function getEffectiveStudentLessonState(input: {
  choices: Array<{ nodeId: string }>;
  nodeId: string;
  studentFrontierId?: string | null;
  lessonStateModelVersion?: number;
  saved?: SavedStudentLessonState | null;
}): StudentLessonState {
  if (isStudentLessonState(input.saved?.state)) return input.saved.state;
  const index = input.choices.findIndex(choice => choice.nodeId === input.nodeId);
  if (index < 0) return "not_recorded";
  const frontier = input.studentFrontierId;
  if (!frontier || frontier === "__UNKNOWN__" || frontier === "__DEFERRED__" || frontier === "__NONE__") {
    return "not_recorded";
  }
  const frontierIndex = frontier === "__NOT_STARTED__"
    ? -1
    : input.choices.findIndex(choice => choice.nodeId === frontier);
  if (frontierIndex < 0 && frontier !== "__NOT_STARTED__") return "not_recorded";
  if (frontierIndex < index) return "not_watched";
  return "watched_only";
}

export function isStudentLessonStudyComplete(state: StudentLessonState): boolean {
  return state === "studied";
}

export function isCanonicalLessonComplete(state: CanonicalLessonProgressState): boolean {
  return state === "completed" || state === "confirmed_mastery";
}

export function getStudentLessonStateLabel(state: StudentLessonState): string {
  switch (state) {
    case "not_recorded": return "لم يحدد حالته بعد";
    case "not_watched": return "لم يشاهد الشرح";
    case "watched_only": return "شاهد الشرح فقط";
    case "studied": return "ذاكر وفهم";
    case "needs_review": return "ذاكر ويحتاج مراجعة";
  }
}

export function getCanonicalLessonProgressLabel(state: CanonicalLessonProgressState): string {
  switch (state) {
    case "not_started": return "لم يبدأ";
    case "in_progress": return "قيد الدراسة";
    case "completed": return "مكتمل";
    case "blocked": return "متوقف";
    case "awaiting_homework": return "بانتظار الواجب";
    case "awaiting_exam": return "بانتظار الاختبار";
    case "confirmed_mastery": return "إتقان مؤكد";
  }
}

export type CanonicalLessonProgressInput = {
  legacyState?: StudentLessonState | string | null;
  homeworkCompleted?: boolean | null;
  examPassed?: boolean | null;
  masteryConfirmed?: boolean | null;
  blocked?: boolean | null;
  blockerReason?: string | null;
  awaitingHomework?: boolean | null;
  awaitingExam?: boolean | null;
};

/**
 * Maps legacy 5-state lesson data + explicit teacher/student gates into the
 * canonical 7-state progress model without fabricating mastery or completion.
 */
export function toCanonicalLessonProgressState(
  input: CanonicalLessonProgressInput,
): CanonicalLessonProgressState {
  const hasBlockerReason =
    typeof input.blockerReason === "string" && input.blockerReason.trim().length > 0;
  if (input.blocked === true || (input.blocked !== false && hasBlockerReason)) {
    return "blocked";
  }
  if (input.awaitingHomework === true && input.homeworkCompleted !== true) {
    return "awaiting_homework";
  }
  if (input.awaitingExam === true && input.examPassed !== true) {
    return "awaiting_exam";
  }

  const legacy = isStudentLessonState(input.legacyState) ? input.legacyState : "not_recorded";
  if (legacy === "studied") {
    return input.masteryConfirmed === true ? "confirmed_mastery" : "completed";
  }
  if (legacy === "watched_only" || legacy === "needs_review") {
    return "in_progress";
  }
  return "not_started";
}

export function toLegacyStudentLessonState(state: CanonicalLessonProgressState): StudentLessonState {
  switch (state) {
    case "not_started":
      return "not_watched";
    case "in_progress":
    case "awaiting_homework":
    case "awaiting_exam":
      return "watched_only";
    case "blocked":
      return "needs_review";
    case "completed":
    case "confirmed_mastery":
      return "studied";
  }
}

export function summarizeStudentLessonStates(states: StudentLessonState[]) {
  return {
    total: states.length,
    notRecorded: states.filter(state => state === "not_recorded").length,
    notWatched: states.filter(state => state === "not_watched").length,
    watchedOnly: states.filter(state => state === "watched_only").length,
    studied: states.filter(state => state === "studied").length,
    needsReview: states.filter(state => state === "needs_review").length,
  };
}

export function summarizeCanonicalLessonStates(states: CanonicalLessonProgressState[]) {
  return {
    total: states.length,
    notStarted: states.filter(state => state === "not_started").length,
    inProgress: states.filter(state => state === "in_progress").length,
    completed: states.filter(state => state === "completed").length,
    blocked: states.filter(state => state === "blocked").length,
    awaitingHomework: states.filter(state => state === "awaiting_homework").length,
    awaitingExam: states.filter(state => state === "awaiting_exam").length,
    confirmedMastery: states.filter(state => state === "confirmed_mastery").length,
  };
}

