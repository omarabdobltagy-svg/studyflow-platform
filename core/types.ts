import { z } from "zod";

import type { CustomMethodDef } from "./ai/custom";

export type ConfidenceTier = "confirmed" | "probable" | "unconfirmed" | "rejected";
export type UIConfidence = Exclude<ConfidenceTier, "rejected">;

export type PlanMode = "time" | "task" | "mix";
export const CAP_OPTIONS = [30, 45, 60, 90, 120, 150, "variable", "shifts", "split", "after_school", "weekend"] as const;
export type CapOption = (typeof CAP_OPTIONS)[number];

export function parseCapOption(raw: unknown): CapOption | null {
  if (typeof raw === "number") {
    return (CAP_OPTIONS as readonly (number | string)[]).includes(raw) ? (raw as CapOption) : null;
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if ((CAP_OPTIONS as readonly (number | string)[]).includes(trimmed)) return trimmed as CapOption;
  const asNumber = Number(trimmed);
  return (CAP_OPTIONS as readonly (number | string)[]).includes(asNumber) ? (asNumber as CapOption) : null;
}

export type PlanIntensity = 1 | 2 | 3 | 4 | 5 | 6;
export const PLAN_INTENSITY_LEVELS: PlanIntensity[] = [1, 2, 3, 4, 5, 6];
export type StudyWindow = "morning" | "afternoon" | "night";
/**
 * How a day is built. «جديد بس» is the planner's own order: the next uncovered
 * lesson. «جديد + مراجعة» splits the day between a new part of the curriculum
 * and review of what was already covered, in the share `reviewSharePct` names.
 */
export type StudyStyle = "new_only" | "new_plus_review";
export const STUDY_STYLES: StudyStyle[] = ["new_only", "new_plus_review"];
/** The review share a student gets until they choose one. */
export const DEFAULT_REVIEW_SHARE_PCT = 30;
export type PlatformKind = "youtube" | "telegram" | "center" | "book" | "other";
export type NodeKind = "lesson" | "review" | "practice" | "buffer" | "exam";
export type NodeStatus = "upcoming" | "active" | "done" | "overdue" | "needs_explanation";
export type MissCause = "no_time" | "estimate_too_big" | "not_understood";
export type AuthorityLevel = "autonomous" | "ask_one_tap" | "explicit_approval";
export type AnnouncementKind = "postponement" | "time_change" | "review_published" | "exam";
export type ExamType = "monthly" | "final" | "quiz";
export type ReviewType = "monthly" | "final" | "exam_practice";

export interface Provenance {
  source: string;
  confidence: number; // 0..100 (<0 rejected)
  created_at: string;
  version: number;
}

export function confidenceTier(score: number, source?: string): ConfidenceTier {
  if (!source || !source.trim() || score < 0) return "rejected";
  if (score >= 80) return "confirmed";
  if (score >= 60) return "probable";
  return "unconfirmed";
}

export interface StudentSnapshot {
  version: number;
  recordedAt: string;
  mode: PlanMode;
  capMin: CapOption;
  studyWindow: StudyWindow;
  selectedSubjectIds: string[];
  teacherBySubject: Record<string, string>;
}

export type NavDockPosition = "top" | "bottom";

export interface Student extends Provenance {
  /** متوسط الوقت الفعلي لكل درس، من جلساته هو: منه يتعلّم التقدير. */
  lessonActualMin?: Record<string, { total: number; count: number }>;

  id: string;
  displayName?: string;
  navPosition?: NavDockPosition;
  /** Copied from `accounts.personal_scope` when the state is loaded. */
  personalScope?: boolean;
  trackId: "BAC_ENG_CS";
  trackNameAr: string;
  enrolledSubjectIds: string[];
  finalExamApproxDate: string; // e.g. 2027-06-05 (unconfirmed until official decree)
  finalExamConfirmed: boolean;
  dailyMinuteCap: CapOption;
  effectiveCapMinutes: number; // resolved numeric budget (45 default)
  planIntensity: PlanIntensity; // 1..6, how hard the plan pushes (3 = balanced)
  planMode: PlanMode;
  studyWindow: StudyWindow;
  /**
   * أيام المذاكرة في الأسبوع (٣–٧) زي ما الطالب اختارها في «أيامك ووقتك».
   * غيابه = ستة أيام، والجمعة راحة — نفس افتراضي التطبيق.
   */
  studyDaysPerWeek?: number;
  /**
   * الوقت اللي اختاره الطالب في اليوم بالدقايق. ده الوتيرة اللي السنة بتتوزّع
   * عليها؛ السقف (`effectiveCapMinutes`) يفضل حدًا أقصى مش هدفًا.
   */
  chosenDailyMinutes?: number;
  /** How the day is built. Absent on a stored state that predates it: read as «جديد + مراجعة». */
  studyStyle?: StudyStyle;
  /** Minutes of every hundred that review takes in «جديد + مراجعة». 0..100. */
  reviewSharePct?: number;
  timezone: "Africa/Cairo";
  constraints: Constraint[];
  teacherBySubject: Record<string, string>;
  interviewCompleted: boolean;
  interviewStep: number;
  /** What he said his energy was, per day. 1 low, 2 medium, 3 high. */
  energyByDate?: Record<string, 1 | 2 | 3>;
  history: StudentSnapshot[];
}

export interface Subject extends Provenance {
  id: string;
  nameAr: string;
  responsibleTeacherIds: string[];
  lessonCount: number;
  examWeight: number | null; // never guessed when unknown
}

export interface SubjectPacingMonth {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  expectedMin: number | null;
  expectedMax: number | null;
  confidence: number;
  teacherReached: number;
  teacherSourceLabel: string;
  monthRole: string;
}

export interface SubjectPacing extends Provenance {
  subjectId: string;
  subjectName: string;
  teacherFinishMonthLabel: string;
  revisionStartMonthLabel: string;
  months: SubjectPacingMonth[];
}

/**
 * Where the content a screen is showing came from. "official" is the ministry's
 * own textbook, "student" is a lecture the student captured from his teacher's
 * platform, and "demo" is anything the app made up. The badge reads this, so it
 * cannot go quiet while something underneath it is invented.
 */
export type ContentOrigin = "official" | "student" | "demo";

export interface Lesson extends Provenance {
  id: string;
  subjectId: string;
  chapterTitle: string;
  titleAr: string;
  order: number;
  prerequisites: string[];
  sourceIds: string[];
  optionalDepth?: boolean;
  origin?: ContentOrigin;
  /** The ministry book this lesson is printed in, and the page. Never shown to a student. */
  bookId?: string;
  bookUrl?: string;
  page?: number | null;
  unitNumber?: number;
  /**
   * Counted as coverage, never scheduled. The Arabic book's eighteen texts sit
   * behind thirteen platform lectures: the texts are what has been covered, the
   * lectures are what he opens.
   */
  coverageOnly?: boolean;
  /** The topics a lecture names, in the platform's own words. Empty until captured. */
  topics?: string[];
  /**
   * مهارات اللغة اللي الدرس ده بيدرّسها، بأيديهن من ARABIC_SKILLS. وسوم على
   * الدرس، مش مهام: مبتتحسبش في عدّ الخطة.
   */
  skillIds?: string[];
  /** أرقام محاضرات بسطتهالك اللي بتغطي الدرس ده. فاضي = مفيش محاضرة، ذاكر من الكتاب. */
  lectureNumbers?: number[];
}

export interface Lecture extends Provenance {
  id: string;
  kind: "lecture";
  subjectId: string;
  teacherId: string;
  teacherName: string;
  label: string;
  lessonIds: string[];
  /** 0 when the platform did not give a duration; `durationKnown` says which. */
  actualDurationMin: number;
  /** False when the duration was never reported, so nothing may treat 0 as a real length. */
  durationKnown?: boolean;
  coverageRatio: number; // 0..1
  publishDate: string | null;
  platform: PlatformKind;
  locked: boolean;
  curriculumVersion: string;
  thumbnailUrl?: string;
  /** Who the lecture record belongs to: the app's own seed, or a lecture the student captured. */
  origin?: ContentOrigin;
  /**
   * What the platform actually said about this lecture. An opened page is not a
   * watched lecture, so the interface says "opened" with its date and never
   * renders it as done.
   */
  watchState?: "opened" | "completed" | "unknown";
  openedAt?: string | null;
  stateNote?: string;
  /** The book lesson title that proved this lecture's link, kept so the link can be audited. */
  matchEvidence?: string;
}

export interface Review extends Provenance {
  id: string;
  kind: "review";
  subjectId: string;
  teacherId: string;
  teacherName: string;
  label: string;
  lessonIds: string[];
  actualDurationMin: number;
  durationKnown?: boolean;
  coverageRatio: number; // 0..1
  publishDate: string | null;
  platform: PlatformKind;
  locked: boolean;
  curriculumVersion: string;
  reviewType: ReviewType;
  compressionLevel: "normal" | "compressed" | "high";
  thumbnailUrl?: string;
  origin?: ContentOrigin;
  matchEvidence?: string;
  watchState?: "opened" | "completed" | "unknown";
  openedAt?: string | null;
  stateNote?: string;
}

export type StudySource = Lecture | Review;

export interface Teacher extends Provenance {
  id: string;
  nameAr: string;
  brandName: string;
  subjectId: string;
  channels: { platform: PlatformKind; label: string; url?: string }[];
  publishingRhythm: string;
  reliabilityLevel: number; // 0..100
  approved: boolean;
}

export interface Announcement extends Provenance {
  id: string;
  teacherId: string;
  teacherName: string;
  subjectId: string;
  subjectName: string;
  kind: AnnouncementKind;
  originalText: string;
  effectiveDate: string | null;
  effectiveDateLabel: string | null;
  lessonIds: string[];
  enteredPlan: boolean;
  decisionId: string | null;
  questionId: string | null;
  expiresAt: string; // raw announcement text expires after 90 days
}

export interface Exam extends Provenance {
  id: string;
  type: ExamType;
  subjectId: string;
  subjectName: string;
  lessonIds: string[];
  date: string | null; // YYYY-MM-DD when confirmed or probable
  dateLabel: string;
  confirmed: boolean;
  dateSource: string;
  /**
   * The date is a working assumption, not a school-confirmed one: the plan may
   * lean on it, and nothing may present it to the student as fact. Nothing sets
   * it today — Omar confirmed there are no graded exams before May 2027, so the
   * field waits for a date that actually exists.
   */
  provisional?: boolean;
}

/**
 * A task the student wrote themselves. It lives beside the plan instead of
 * inside the planner's inputs: the planner is the book's order, and this is
 * his own addition to a day he chose.
 */
export interface ManualTask {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  minutes: number;
  /** The day he put it on. */
  date: string;
  /** The lecture it stands for, when it came from the curriculum list. */
  lessonId?: string | null;
  createdAt: string;
  /** Set when he ticks it off; the node keeps its place and reads as done. */
  doneAt?: string | null;
}

/** وسيلة شرح مربوطة بالمهمة: محاضرة بسطتهالك، فيديو، ملف. */
export interface PlanResource {
  kind: "lecture" | "video" | "file";
  title: string;
  teacherName?: string | null;
  url?: string | null;
}

export interface PlanNode extends Provenance {
  id: string;
  /** The plan only ever estimates; a real class time has to be stated as one. */
  timeSource?: TimetableBlockSource;
  kind: NodeKind;
  title: string;
  subjectId: string;
  subjectName: string;
  linkedLessonIds: string[];
  lessonLabels: string[];
  /** الوحدة اللي الدرس جواها، من الكتالوج. مش اسم الدرس. */
  unitName?: string | null;
  estimatedMinutes: number;
  partIndex?: number;
  partTotal?: number;
  dueDate: string; // YYYY-MM-DD
  status: NodeStatus;
  reason: string;
  reasonRuleId: string;
  reasonSource: string;
  selectedSourceId: string | null;
  rejectedSourceIds?: string[];
  comparison?: Comparison;
  optionalDepth?: boolean;
  /**
   * The earlier lesson in the curriculum that has to be covered first. Set only
   * when one is named and still uncovered, so a null means nothing is missing.
   */
  prerequisiteLessonId?: string | null;
  prerequisiteLessonTitle?: string | null;
  /**
   * The day this step was planned for and did not finish. Set when the planner
   * carried it forward: the step is today's work and it is also late.
   */
  movedFrom?: string | null;
  /** Where the step starts inside the day's study window, in minutes from midnight. */
  plannedStartMin?: number | null;
  /** موجودة وفاضية لحد ما بيانات المحاضرات توصل؛ الشاشة مش بتعرضها فاضية. */
  resources?: PlanResource[];
  /** مهارات دروس المهمة بالاسم. مش خطوة: بتظهر جوه المهمة، ومش في عدّ اليوم. */
  skillTitles?: string[];
}

export interface Evidence extends Provenance {
  id: string;
  lessonId: string;
  nodeId?: string;
  studentConfirmation: boolean;
  actualTimeSpentMin: number | null;
  quizResultPct: number | null;
  absentDay: boolean;
  understood: boolean | null;
}

export interface Constraint extends Provenance {
  id: string;
  kind: "school" | "unavailable_day" | "minute_cap" | "focus_window";
  label: string;
  unavailableDays?: number[]; // 0=Sun..6=Sat
  maxHourLocal?: number; // e.g. 23 -> cannot focus after 11pm
}

export interface CriterionScore {
  criterion: "coverage" | "exposure" | "time" | "proximity" | "recency" | "curriculum";
  label: string;
  chosenScore: number;
  maxScore: number;
  bestAltScore: number;
}

export interface SourceRef {
  id: string;
  label: string;
  teacherName: string;
  platform: PlatformKind;
  minutes: number;
  /** False when the platform never reported a duration, so the interface does not show 0. */
  minutesKnown?: boolean;
  locked: boolean;
  thumbnailUrl?: string;
  /** What the platform said: an opened page is not a finished lecture. */
  watchState?: "opened" | "completed" | "unknown";
  openedAt?: string | null;
  /**
   * Where this teacher actually publishes, with the link. It is the farthest a
   * card can take a student today: the catalog carries no per-lecture URL, so
   * the teacher's channel is the real destination.
   */
  channels?: { platform: PlatformKind; label: string; url?: string }[];
}

export interface Comparison {
  nodeId: string;
  chosen: SourceRef;
  chosenTotal: number;
  criteria: CriterionScore[];
  alternatives: {
    source: SourceRef;
    total: number;
    rejectedBecause?: string;
  }[];
}

export interface Decision extends Provenance {
  id: string;
  authority: AuthorityLevel;
  eventId: string;
  eventType: CoreEvent["type"];
  inputs: Record<string, unknown>;
  ruleFired: string;
  summary: string;
  reason: string;
  nodeId?: string;
  affectedSubjectId?: string;
  previousPlanVersion: number;
  newPlanVersion: number;
  undoUntil: string | null; // 24h ISO timestamp
  undoneAt?: string | null;
}

/**
 * How a completion is known. The kind is a rule about what may be claimed, not
 * a label for display: graded and captured may show as done, stated may show as
 * done only next to «قال إنه خلصه», and provisional claims nothing at all.
 */
export type ProgressKind = "graded" | "captured" | "stated" | "started" | "provisional";

export interface LessonProgressState {
  lessonId: string;
  exposures: number;
  covered: boolean;
  confirmedCompletion: boolean;
  lastExposureAt: string | null;
  lastSourceId: string | null;
  confidence: number;
  needsExplanation: boolean;
  failedSourceIds: string[];
  /** Done by his own account in his own words, not by a capture. Shown as such. */
  statedByStudent?: boolean;
  /**
   * He began it and did not finish. A started lesson is neither done nor
   * untouched: the plan resumes it before it opens anything new in that subject.
   */
  started?: boolean;
  /**
   * How far in, 0-100. Only set when a source actually said a number; null means
   * "began, amount unknown", which is a different thing from zero.
   */
  startedPercent?: number | null;
  /** How this completion is known. No kind means no claim. */
  progressKind?: ProgressKind;
  /** The thing that proves it: an exam, a captured source, or the statement itself. */
  progressEvidence?: string | null;
  /**
   * تواريخ المراجعات اللي اتعملت للدرس ده (ISO). الغياب معناه لسه ما اتراجعش.
   * العدد هو اللي بيقول المراجعة الجاية امتى: ٧ أيام بعد الإكمال، وبعدين ٣٠،
   * وبعدها الدرس بيخرج من قايمة المراجعة.
   */
  reviewedAt?: string[];
}

export interface MemoryItem {
  id: string;
  category: "curriculum" | "behavior" | "preference" | "constraint" | "announcement_text" | "free_text";
  label: string;
  valueSummary: string;
  recordedAt: string;
  expiresAt: string | null;
  confidence: number;
  deletable: boolean;
}

export interface CoreQuestion {
  id: string;
  kind: "announcement_date" | "not_understood_source" | "cap_calibration" | "energy_checkin";
  targetId: string;
  text: string;
  contextLabel?: string;
  choices: { id: string; label: string }[];
  askedAt: string;
  answeredChoiceId?: string;
  dismissed?: boolean;
}

export interface PlanDay {
  date: string;
  dayLabel: string;
  capMin: number;
  loadMin: number;
  /** هدف اليوم بعدد الخطوات: اللي يخلص الأول (الهدف أو السقف) يوقف اليوم. */
  goalSteps?: number;
  nodes: PlanNode[];
  isBuffer: boolean;
  examIds: string[];
  /** يوم راحة في وتيرة الطالب: مفيش فيه دروس جديدة، لكن امتحان يومه بيفضل ظاهر. */
  rest?: boolean;
  /** The study window the day was laid out in, in minutes from midnight. */
  windowStartMin?: number;
  windowEndMin?: number;
}

/**
 * What the days before today left undone and this plan is carrying. It is the
 * plan's own statement of the debt, so the board can show it without recounting.
 */
export interface PlanCarryOver {
  count: number;
  minutes: number;
  nodeIds: string[];
  titles: string[];
  /** The earliest day a still-open step was planned for. */
  oldestMovedFrom: string | null;
}

export interface PlanVersion {
  version: number;
  mode: PlanMode;
  generatedAt: string;
  days: PlanDay[];
  /** What the earlier days left undone and this plan is carrying. */
  carryOver?: PlanCarryOver;
  /**
   * Subjects the student is enrolled in that have no lesson to plan at all:
   * their index was never loaded. Named on the plan so a screen can say so
   * instead of drawing an empty branch.
   */
  emptySubjects?: string[];
  /** اللي مش هيلحق قبل آخر الخطة بسبب طاقة يوم اتقصّر — بيقولها للطالب صريح. */
  energyUnscheduled?: { id: string; title: string; minutes: number; fromDate: string }[];
  droppedNodeTitles: string[];
}

// Strict 9 allowed event schemas (Master Prompt §2.3)
/** A method the student picked himself. Kept so a rebuild never overwrites it. */
export interface StoredNodeMethod {
  methodId: string;
  source: "student";
  chosenAt: string;
  whyAr: string;
  /** كاملة أو مضغوطة: اختياره هو، وبيتغيّر بالسويتش. */
  variant?: "full" | "quick";
}

/** One step he ticked, kept per node so a new method starts clean. */
export interface MethodStepTick {
  done: boolean;
  doneAt: string | null;
}

export const CoreEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("teacher.announcement"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      announcementId: z.string().optional(),
      teacherId: z.string().optional(),
      subjectId: z.string().optional(),
      rawText: z.string().max(1500).optional(),
      choiceId: z.string().optional(),
    }),
  }),
  z.object({
    type: z.literal("content.lecture.published"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      sourceId: z.string().min(1),
    }),
  }),
  z.object({
    type: z.literal("content.review.published"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      sourceId: z.string().min(1),
    }),
  }),
  z.object({
    type: z.literal("exam.scheduled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      examId: z.string().min(1),
      date: z.string().optional(),
      confirmed: z.boolean().optional(),
    }),
  }),
  z.object({
    type: z.literal("student.completed"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      actualMin: z.number().int().min(1).max(360).optional(),
    }),
  }),
  z.object({
    type: z.literal("student.method_chosen"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      methodId: z.string().min(1),
      variant: z.enum(["full", "quick"]).optional(),
    }),
  }),
  z.object({
    type: z.literal("student.custom_method_saved"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      method: z.object({
        id: z.string().min(1),
        nameAr: z.string().min(1),
        steps: z.array(
          z.object({
            label: z.string().min(1),
            hint: z.string().optional(),
            minutes: z.number().optional(),
          }),
        ).min(1).max(4),
        subjectKinds: z.array(z.string()).optional(),
        nodeKinds: z.array(z.string()).optional(),
      }),
    }),
  }),
  z.object({
    type: z.literal("student.custom_method_deleted"),
    idempotencyKey: z.string().min(1),
    payload: z.object({ methodId: z.string().min(1) }),
  }),
  z.object({
    type: z.literal("student.method_step_toggled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      stepId: z.string().min(1),
      done: z.boolean(),
    }),
  }),
  z.object({
    type: z.literal("student.energy_checkin"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }),
  }),
  z.object({
    type: z.literal("student.absent"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
  }),
  z.object({
    type: z.literal("plan.missed"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      cause: z.enum(["no_time", "estimate_too_big", "not_understood"]),
    }),
  }),
  z.object({
    type: z.literal("student.rescheduled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
  }),
  z.object({
    type: z.literal("interview.answered"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      answers: z.record(z.string(), z.string()),
      completed: z.boolean(),
      step: z.number().int().min(0).max(6).optional(),
    }),
  }),
  z.object({
    /* A finished step can be taken back: the row keeps its control, and this
       event is what undoes the completion on the server. */
    type: z.literal("student.node_reopened"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
    }),
  }),
  z.object({
    type: z.literal("student.task_added"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      title: z.string().trim().min(1).max(120),
      subjectId: z.string().min(1),
      minutes: z.number().int().min(5).max(240),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      lessonId: z.string().min(1).nullable().optional(),
    }),
  }),
  z.object({
    type: z.literal("student.task_renamed"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      title: z.string().trim().min(1).max(120),
    }),
  }),
  z.object({
    type: z.literal("student.task_moved"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
  }),
  z.object({
    type: z.literal("student.task_deleted"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
    }),
  }),
  z.object({
    type: z.literal("student.lesson_toggled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      lessonId: z.string().min(1),
      completed: z.boolean(),
    }),
  }),
]);

export type CoreEvent = z.infer<typeof CoreEventSchema>;

export interface AgentLogLine {
  at: string;
  action: "read_state" | "replan" | "complete_step" | "propose_change" | "ask_one_question";
  before: string[];
  after: string[];
  why: string;
}

export interface CoreState {
  schemaVersion: 2;
  /** The lesson list this plan was built against. A stored plan on an older one is rebuilt on load. */
  curriculumVersion?: string;
  /** Which capture of his own platform lectures this state already holds. */
  capturedRevision?: string;
  /**
   * رقم منطق التوليد اللي الخطة المتخزّنة دي اتبنت بيه (PLANNER_VERSION).
   * أقل من الرقم اللي في الكود = الخطة بتتعاد توليدها عند أول تحميل.
   */
  plannerVersion?: number;
  /** آخر نسخة مخطط الطالب اتبلّغ بتحديثها في «التغييرات» — مرة واحدة لكل نسخة. */
  plannerNoticeVersion?: number;
  /**
   * تقدّم دروس خرجت من الكتالوج: بيتحفظ هنا مش بيتمسح، فلو الدرس رجع ترجّع
   * حالته معاه.
   */
  archivedLessonStates?: Record<string, LessonProgressState>;
  /** Bumped when stored progress is re-checked against what was actually captured. */
  progressProvenanceVersion?: number;
  /** Bumped when his own first-person account of where he is has been applied. */
  statedProgressVersion?: number;
  /** Bumped when a "he began it but did not finish" statement has been applied. */
  startedProgressVersion?: number;
  /**
   * What each finished day looked like, written when the day rolls over. The
   * live plan only holds today and forward, so this is the only place a streak
   * or a week's record can be read from.
   */
  dailyLog?: Record<string, { planned: number; completed: number }>;
  /** His own words for this week, written by him, never generated. */
  weeklyCommitment?: { text: string; weekStart: string; at: string } | null;
  /** Bumped when his graded platform work has been applied with its evidence. */
  gradedProgressVersion?: number;
  /** Bumped when the inputs the plan is built from change shape (focus, homework). */
  planInputsVersion?: number;
  /** Set once the stored exam dates have been reconciled with the catalogue. */
  examDatesVersion?: number;
  /** Set once his study window has been applied to the stored account. */
  studyWindowVersion?: number;
  /** What he is on today, in his own words. The plan starts here, not at catalog order. */
  todayFocus?: { lessonId: string; sourceLabel: string; note: string } | null;
  /** What the agent did, newest last. Bounded by AGENT_LOG_CAP. */
  agent?: { lastRunAt?: string; log?: AgentLogLine[] };
  isSeed: boolean;
  scenarioName: string;
  todayIso: string; // e.g. 2026-12-15 in Africa/Cairo
  student: Student;
  lessonStates: Record<string, LessonProgressState>;
  /** The method he picked for a card, by node id. */
  nodeMethods?: Record<string, StoredNodeMethod>;
  /** The steps he ticked, by node id then step id. */
  methodStepTicks?: Record<string, Record<string, MethodStepTick>>;
  /** طرق المذاكرة اللي هو كتبها بنفسه، على السيرفر مش على الجهاز. */
  customMethods?: CustomMethodDef[];
  sources: StudySource[];
  announcements: Announcement[];
  exams: Exam[];
  evidences: Evidence[];
  decisions: Decision[];
  questions: CoreQuestion[];
  memoryItems: MemoryItem[];
  currentPlan: PlanVersion;
  planHistory: Record<number, PlanVersion>; // keyed by version for exact 24h undo
  previousStatesForUndo: Record<number, { lessonStates: Record<string, LessonProgressState>; student: Student }>;
  processedIdempotencyKeys: Record<string, { at: string; status: number; summary: string }>;
  replanCountTodayBySubject: Record<string, number>;
  recentAbsentDates: string[];
  adherenceVariancePct: number;
  actualSessionDurationsMin: number[];
  weeksTracked: number;
  guestProfile?: GuestProfile | null;
  /* The answers as the student gives them, step by step, so closing the tab
     between step 2 and step 5 does not send them back to the beginning. */
  onboardingDraft?: Record<string, unknown> | null;
  /** The student's own priority for a curriculum item, overriding the default
   *  rule. Keyed by item id (a lecture child), persisted with the plan. */
  priorityWeights?: Record<string, "low" | "medium" | "high">;
  /** What he added himself: free tasks and lectures he pulled onto a day. */
  manualTasks?: ManualTask[];
}

/** What the student typed in onboarding, kept so a guest session can transfer to a real account. */
export interface GuestProfile {
  studentName: string | null;
  phone: string | null;
  /** ذكر ولا أنثى كما اختاره الطالب. null = لسه ما اتسألش أو ما جاوبش.
      مش بيتخمّن: الحقل الغايب بيفضل غايب، والنصوص بترجع للافتراضي. */
  gender?: "m" | "f" | null;
  age: number | null;
  systemId: string | null;
  gradeYear: string | null;
  trackId: string | null;
  electiveSubjectIds: string[];
  subjectIds: string[];
  courseModes: Record<string, unknown>;
  teacherSchedules: Record<string, unknown>;
  teacherScheduleUnfixed: Record<string, unknown>;
  savedAt: string;
}

// Single unified UI payload computed strictly by CoreEngine (never computed in React)
export interface AuthViewerInfo {
  authenticated: boolean;
  userId: string | null;
  /** `accounts.personal_scope`: the plan may use this student's own book. */
  personalScope?: boolean;
  /** The terms version this account accepted, or null when it never did. */
  termsVersion?: string | null;
  /** When the free week ends. NULL on an account from before it existed. */
  trialEndsAt?: string | null;
  /** 'device_limit' = الجهاز ده خد تجاربه، فالحساب ده شغال من غير تجربة. */
  trialStatus?: "active" | "device_limit" | null;
  /** A track the product does not serve yet: he is on the list, not refused. */
  waitlistTrack?: string | null;
  identifierMasked: string | null;
  displayName: string | null;
  /** A qa.* account: the only viewer allowed to read a snapshot «asOf» a date.
      The auth layer has always set it (core/auth.ts:355); the type had not. */
  testAccount?: boolean;
}

export interface BacklogSummary {
  overdueCount: number;
  totalMinutes: number;
  deferredLessonTitles: string[];
  absentDaysCount: number;
  suggestionAr: string;
}

export interface RoadmapLessonItem {
  id: string;
  title: string;
  chapterTitle: string;
  order: number;
  completed: boolean;
  /** What this lesson may claim. A renderer switches on this, not on `completed`. */
  claim: "done" | "stated" | "none";
  /** Began, not finished. Shown as «بدأت», with a percent only when one was said. */
  started: boolean;
  startedPercent: number | null;
  covered: boolean;
  needsExplanation: boolean;
  estimatedMinutes: number;
  sourceLabel: string | null;
}

export interface RoadmapUnitGroup {
  title: string;
  completedCount: number;
  totalCount: number;
  lessons: RoadmapLessonItem[];
}

export interface RoadmapSubjectFolder {
  subjectId: string;
  subjectName: string;
  completedCount: number;
  totalCount: number;
  pct: number;
  /** How many of the completed lessons rest on his own account rather than a capture. */
  statedCount?: number;
  /**
   * What the subject's lectures cover, counted separately and never added to the
   * schedulable total: thirteen lectures carry eighteen Arabic texts, and one
   * number over both would be a lie in either direction.
   */
  coverageTotal?: number;
  coverageCompleted?: number;
  units: RoadmapUnitGroup[];
}

export interface RoadmapExamItem {
  id: string;
  subjectId: string;
  subjectName: string;
  title: string;
  date: string | null;
  dateLabel: string;
  confirmed: boolean;
  confidence: "confirmed" | "probable" | "unconfirmed";
  daysLeft: number | null;
  scopeCount: number;
  coveredCount: number;
}

export interface RoadmapSnapshot {
  overallCompleted: number;
  overallTotal: number;
  /**
   * نفس رقم `settings.curriculumTaskCount` بالحرف: كل مهام المنهج للمواد
   * المسجّلة. موجود هنا كمان عشان أي قارئ للـroadmap يلاقيه جنب الإجمالي
   * بدل ما يقرا الإجمالي لوحده ويطلع برقم تاني.
   */
  curriculumTaskCount?: number;
  overallPct: number;
  subjects: RoadmapSubjectFolder[];
  exams: RoadmapExamItem[];
}

/** Where the numbers on screen come from: the official curriculum, the student's own captured lectures, or demo content. */
export type DataOrigin = ContentOrigin;

/** Whether an exam date is confirmed by a real source or still unconfirmed. */
export type ExamDateStatus = "confirmed" | "unconfirmed";

/** Whether a timetable block is a plan estimate or a real class time. */
export type TimetableBlockSource = "plan_estimate" | "class_time";

export interface CapturedLecture {
  id: string;
  label: string;
  teacherName: string;
  platform: PlatformKind;
  watchState: "opened" | "completed" | "unknown";
  openedAt: string | null;
  /** The book lesson this lecture proves it covers, when its own title proves one. */
  lessonId: string | null;
  lessonTitle: string | null;
  matchEvidence: string | null;
}

export interface CapturedLectureGroup {
  subjectId: string;
  subjectName: string;
  teacherNames: string[];
  lectures: CapturedLecture[];
}

export interface CoreBootstrapSnapshot {
  /** رقم واحد للمنهج: نفس اللي على شاشة المنهج، ونفس اللي في settings وroadmap. */
  curriculumTaskCount?: number;
  isSeed: boolean;
  /** The lessons the state counts as covered, so a screen can show a mark that
   *  matches the coverage number instead of guessing from a platform list. */
  markedLessonIds: string[];
  /** Following through: streak, misses, the week, and what was prepared and not sent. */
  followThrough: import("./followthrough").FollowThrough;
  agentLog: AgentLogLine[];
  dataOrigin: DataOrigin;
  todayIso: string;
  viewer: AuthViewerInfo;
  backlog: BacklogSummary;
  roadmap: RoadmapSnapshot;
  /**
   * The lectures he actually has, in the order his own platform lists them.
   * Kept apart from the plan on purpose: these are his, the plan is the book's,
   * and a lecture is only tied to a lesson where its own title proved the link.
   */
  capturedLectures: CapturedLectureGroup[];
  /**
   * The platforms' own numbers, when a platform could be read. Absent for an
   * account with no capture behind it, so nothing invents one.
   */
  platformFacts?: import("./seed/omar-platform-facts").PlatformFacts;
  plan: {
    version: number;
    mode: PlanMode;
    generatedAt: string;
    days: {
      date: string;
      dayLabel: string;
      capMin: number;
      loadMin: number;
      isBuffer: boolean;
      examIds: string[];
      nodes: {
        id: string;
        kind: NodeKind;
        title: string;
        subjectName: string;
        lessonLabels: string[];
        /** الوحدة اللي الدرس جواها، من الكتالوج. مش اسم الدرس. */
        unitName?: string | null;
        /** مهارات الدرس بالاسم، عشان الشاشة تعرضها جوه المهمة من غير ما تعرف الكتالوج. */
        skillTitles?: string[];
        /** محاضرات المستر اللي بتغطي المهمة. فاضية = مفيش محاضرة، والشاشة مش بتعرض خانة. */
        resources?: { kind: "lecture" | "video" | "file"; title: string; teacherName?: string | null }[];
        estimateMin: number;
        /**
         * من فين الرقم جه. `known` = المنصة قالت المدة بنفسها، `derived` = تقدير
         * مشتق من حجم الدرس ومهاراته، `unknown` = مفيش رقم والشاشة تقول «مش
         * معروف». الصفر لوحده مش معناها «مفيش وقت».
         */
        estimateStatus?: "known" | "derived" | "unknown";
        /** How to study this card, chosen by the engine or by him. */
        method?: {
          methodId: string;
          nameAr: string;
          source: "ai" | "student";
          chosenAt: string;
          whyAr: string;
          confidence: "confirmed" | "probable";
          steps: { id: string; order: number; label: string; hint: string; minutes: number; done: boolean; doneAt: string | null }[];
          /** The other methods that fit this card, best first. */
          alternatives?: { methodId: string; nameAr: string; minutes: number }[];
          libraryVersion: number;
        } | null;
        partIndex?: number;
        partTotal?: number;
        dueDate: string;
        /** The day it was planned for and missed, when the plan carried it forward. */
        movedFrom?: string | null;
        /** The earlier lesson that has to be covered first, when one is still missing. */
        prerequisiteLessonId?: string | null;
        prerequisiteLessonTitle?: string | null;
        /** Where it starts inside the day's window, in minutes from midnight. */
        plannedStartMin?: number | null;
        status: NodeStatus;
        /** A lesson he began, shown on the row as «بدأت» — not a new place, a state. */
        started: boolean;
        /** Only when a source said how far. Null means "began, amount unknown". */
        startedPercent: number | null;
        reason: {
          text: string;
          ruleId: string;
          source: SourceRef | null;
          confidence: UIConfidence;
        };
        source: SourceRef | null;
      }[];
    }[];
    lastKnown: boolean;
    /** What the earlier days left undone and this plan is carrying. */
    carryOver?: PlanCarryOver;
    /** Enrolled subjects with no lesson to plan: their index is not loaded. */
    emptySubjects?: string[];
    /** اللي مش هيلحق بسبب طاقة يوم اتقصّر — بالاسم، عشان الطالب يشوفه. */
    energyUnscheduled?: { id: string; title: string; minutes: number; fromDate: string }[];
  };
  changes: {
    id: string;
    at: string;
    summary: string;
    reason: string;
    autonomous: boolean;
    undoUntil: string | null;
    nodeId?: string;
  }[];
  yearMap: {
    monthRole: string;
    examDateApprox: boolean;
    subjects: {
      subjectName: string;
      months: string[];
      studentAt: number;
      expected: { min: number; max: number; confidence: UIConfidence } | null;
      teachersAt: { value: number; sourceLabel: string } | null;
      lessonTotal: number;
      chaptersSummary: { title: string; covered: number; total: number }[];
    }[];
  };
  announcements: {
    id: string;
    teacherName: string;
    subjectName: string;
    kind: AnnouncementKind;
    originalText: string;
    effectiveDateLabel: string | null;
    confidence: UIConfidence;
    enteredPlan: boolean;
    decisionId: string | null;
    questionId?: string | null;
    at: string;
  }[];
  exams: {
    id: string;
    type: ExamType;
    origin: "official" | "platform" | "expected" | "student";
    subjectName: string;
    dateLabel: string;
    /** The date as stored, so the student can edit the one they entered. */
    dateIso: string | null;
    hasExactDate: boolean;
    confirmed: boolean;
    dateStatus: ExamDateStatus;
    confidence: UIConfidence;
    dateSourceLabel: string;
    lessonsInScope: string[];
  }[];
  yearEnd: {
    dateIso: string | null;
    confirmed: boolean;
    papers: { subjectName: string; dateLabel: string | null }[];
  };
  progress: {
    metrics: {
      metricId: string;
      label: string;
      value: string;
      unit: string;
      reasonId: string;
      reasonText: string;
    }[];
    daily14: {
      date: string;
      dayShort: string;
      estimatedMin: number;
      actualMin: number;
      isToday: boolean;
    }[];
    bySubject: {
      subjectName: string;
      coveredLessons: number;
      totalLessons: number;
      actualMin: number;
      estimatedMin: number;
      reasonId: string;
    }[];
    programLectures: {
      total: number;
      done: number;
      units: {
        name: string;
        lectures: {
          id: string;
          order: number;
          title: string | null;
          state: "locked" | "open" | "done";
          after: number | null;
          next: number | null;
          children: {
            id: string;
            kind: "quiz" | "homework" | "video" | "file";
            title: string;
            durationSec: number | null;
            grade: number | null;
            done: boolean;
            priority: { level: "high" | "medium" | "low" | "unknown"; label: string; reason: string };
          }[];
        }[];
      }[];
    };
  };
  pendingQuestion: {
    id: string;
    kind: CoreQuestion["kind"];
    text: string;
    contextLabel?: string;
    choices: { id: string; label: string }[];
  } | null;
  settings: {
    mode: PlanMode;
    capMin: CapOption;
    intensity: PlanIntensity;
    studyStyle: StudyStyle;
    reviewSharePct: number;
    /** نسخة الكتالوج اللي كل رقم محسوب عليها. */
    catalogRevision?: string;
    /** كل مهام المنهج للمواد المسجّلة، من الكتالوج كامل. */
    curriculumTaskCount?: number;
    /** Minutes each energy level gives the day, from the planner's own rule. */
    energyOptions?: { level: 1 | 2 | 3; minutes: number }[];
    /**
     * مهارات العربي: كل مهارة والدروس اللي بتتدرس فيها. وسوم على الدروس، مش
     * مهام — ومش داخلة عدّ الخطة.
     */
    arabicSkills?: {
      id: string;
      title: string;
      branch: string;
      partsCovered: number[];
      lessons: { lessonId: string; title: string }[];
    }[];
    studyWindow: StudyWindow;
    energyByDate: Record<string, 1 | 2 | 3>;
    navPosition: NavDockPosition;
    interviewCompleted: boolean;
    interviewStep: number;
    teachers: {
      subjectId: string;
      subjectName: string;
      teacherName: string;
      availableTeachers: { name: string; brand: string | null }[];
    }[];
    memory: { id: string; label: string; valueSummary: string; expiresIn: string | null; deletable: boolean }[];
  };
  comparisons: Record<string, Comparison>;
}
