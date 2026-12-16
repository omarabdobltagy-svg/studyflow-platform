import { z } from "zod";

export type ConfidenceTier = "confirmed" | "probable" | "unconfirmed" | "rejected";
export type UIConfidence = Exclude<ConfidenceTier, "rejected">;

export type PlanMode = "time" | "task";
export type CapOption = 30 | 45 | 60 | "variable";
export type StudyWindow = "morning" | "afternoon" | "night";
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
  id: string;
  displayName?: string;
  navPosition?: NavDockPosition;
  trackId: "BAC_ENG_CS";
  trackNameAr: string;
  enrolledSubjectIds: string[];
  finalExamApproxDate: string; // e.g. 2027-06-05 (unconfirmed until official decree)
  finalExamConfirmed: boolean;
  dailyMinuteCap: CapOption;
  effectiveCapMinutes: number; // resolved numeric budget (45 default)
  planMode: PlanMode;
  studyWindow: StudyWindow;
  timezone: "Africa/Cairo";
  constraints: Constraint[];
  teacherBySubject: Record<string, string>;
  interviewCompleted: boolean;
  interviewStep: number;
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

export interface Lesson extends Provenance {
  id: string;
  subjectId: string;
  chapterTitle: string;
  titleAr: string;
  order: number;
  prerequisites: string[];
  sourceIds: string[];
  optionalDepth?: boolean;
}

export interface Lecture extends Provenance {
  id: string;
  kind: "lecture";
  subjectId: string;
  teacherId: string;
  teacherName: string;
  label: string;
  lessonIds: string[];
  actualDurationMin: number;
  coverageRatio: number; // 0..1
  publishDate: string;
  platform: PlatformKind;
  locked: boolean;
  curriculumVersion: string;
  thumbnailUrl?: string;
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
  coverageRatio: number; // 0..1
  publishDate: string;
  platform: PlatformKind;
  locked: boolean;
  curriculumVersion: string;
  reviewType: ReviewType;
  compressionLevel: "normal" | "compressed" | "high";
  thumbnailUrl?: string;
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
}

export interface PlanNode extends Provenance {
  id: string;
  kind: NodeKind;
  title: string;
  subjectId: string;
  subjectName: string;
  linkedLessonIds: string[];
  lessonLabels: string[];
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
  locked: boolean;
  thumbnailUrl?: string;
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
  kind: "announcement_date" | "not_understood_source" | "cap_calibration";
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
  nodes: PlanNode[];
  isBuffer: boolean;
  examIds: string[];
}

export interface PlanVersion {
  version: number;
  mode: PlanMode;
  generatedAt: string;
  days: PlanDay[];
  droppedNodeTitles: string[];
}

// Strict 9 allowed event schemas (Master Prompt §2.3)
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
    type: z.literal("student.lesson_toggled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      lessonId: z.string().min(1),
      completed: z.boolean(),
    }),
  }),
]);

export type CoreEvent = z.infer<typeof CoreEventSchema>;


/**
 * Guest onboarding profile deliberately mirrors the legacy studentProfile.complete
 * payload. It can be copied into the authenticated student profile without reshaping.
 */
export type LegacyTeacherRequirementState = "yes" | "no" | "varies" | "unknown";
export type LegacyTeacherAccessRequirement =
  | "homework_and_exam"
  | "homework_only"
  | "exam_only"
  | "none"
  | "unknown";
export type LegacyTeacherScheduleSlot = { dayOfWeek: number; startTime: string };
export interface LegacyStudentOnboardingProfile {
  version: 1;
  studentName: string;
  phone: string;
  age: number;
  educationSystem: "" | "baccalaureate" | "general_secondary";
  gradeYear: string;
  track: string;
  subjects: string[];
  teacherSelections: Record<string, string>;
  completed: boolean;
  currentStep: number;
  updatedAt: string;
  selection: {
    packageVersion: string;
    systemId: string;
    academicYear: string;
    age: number;
    gradeYear: string;
    gradeId: string;
    trackId: string;
    electiveSubjectId: string | null;
    subjectIds: string[];
    teacherChoices: Record<string, string>;
    courseModes: Record<string, "center" | "online">;
    learningCourseProgress: Record<string, Record<string, unknown>>;
    customTeacherNames: Record<string, string>;
    customTeacherProfiles: Record<string, {
      nameAr: string;
      brandName: string;
      sourceUrl: string;
      availableModes: Array<"center" | "online">;
      confidence: "low" | "medium" | "high";
      evidence: Array<{ title: string; url: string; source: string }>;
      notes?: string;
    }>;
    teacherSchedules: Record<string, LegacyTeacherScheduleSlot[]>;
    teacherScheduleUnfixedSubjectIds: string[];
    teacherAccessRequirements: Record<string, LegacyTeacherAccessRequirement>;
    teacherHomeworkPolicy: Record<string, LegacyTeacherRequirementState>;
    teacherHomeworkRequiredBeforeNextLecture: Record<string, LegacyTeacherRequirementState>;
    teacherPreLectureExamRequired: Record<string, LegacyTeacherRequirementState>;
    teacherProgressState: Record<string, Record<string, unknown>>;
    teacherFrontiers: Record<string, string>;
    teacherProgressEvents: Array<Record<string, unknown>>;
    completedAt?: string;
  };
}

export interface CoreState {
  schemaVersion: 2;
  /** Full guest setup, persisted in sie_sid and shaped for legacy account-profile handoff. */
  onboardingProfile?: LegacyStudentOnboardingProfile;
  isSeed: boolean;
  scenarioName: string;
  todayIso: string; // e.g. 2026-12-15 in Africa/Cairo
  student: Student;
  lessonStates: Record<string, LessonProgressState>;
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
}

// Single unified UI payload computed strictly by CoreEngine (never computed in React)
export interface AuthViewerInfo {
  authenticated: boolean;
  userId: string | null;
  identifierMasked: string | null;
  displayName: string | null;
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
  overallPct: number;
  subjects: RoadmapSubjectFolder[];
  exams: RoadmapExamItem[];
}

export interface CoreBootstrapSnapshot {
  isSeed: boolean;
  todayIso: string;
  viewer: AuthViewerInfo;
  backlog: BacklogSummary;
  roadmap: RoadmapSnapshot;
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
        estimateMin: number;
        partIndex?: number;
        partTotal?: number;
        dueDate: string;
        status: NodeStatus;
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
    subjectName: string;
    dateLabel: string;
    confirmed: boolean;
    confidence: UIConfidence;
    dateSourceLabel: string;
    lessonsInScope: string[];
  }[];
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
  };
  pendingQuestion: {
    id: string;
    text: string;
    contextLabel?: string;
    choices: { id: string; label: string }[];
  } | null;
  settings: {
    mode: PlanMode;
    capMin: CapOption;
    studyWindow: StudyWindow;
    navPosition: NavDockPosition;
    interviewCompleted: boolean;
    interviewStep: number;
    teachers: { subjectId: string; subjectName: string; teacherName: string; availableTeachers: string[] }[];
    memory: { id: string; label: string; valueSummary: string; expiresIn: string | null; deletable: boolean }[];
  };
  comparisons: Record<string, Comparison>;
}
