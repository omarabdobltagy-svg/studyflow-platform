import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { getCalendarDaysBetween, getDateKeyInTimeZone } from "@shared/date-time";
import { getCairoSecondYearBaccalaureateExams } from "@shared/cairo-baccalaureate-exam-calendar";
import { getMonthlyExamScopeRecord } from "@shared/monthly-exam-scope";
import {
  getSIECheckpointChoices,
  getSIECheckpointProgressBranches,
  getSIESubject,
  getSIETeacher,
  matchSIECheckpointTask,
  normalizeSIECheckpointFrontier,
  type SIECheckpointTaskMatch,
} from "@shared/sie-catalog";
import { calculateLearningGap } from "@shared/sie-learning-progress";
import {
  getEffectiveStudentLessonState,
  isCanonicalLessonComplete,
  isStudentLessonState,
  isStudentLessonStudyComplete,
  toCanonicalLessonProgressState,
  type CanonicalLessonProgressState,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import { getPlannerLearningStatePriority } from "../plannerEngine";
import { buildLessonStudyMethod, type TeacherRequirementState } from "../study-method";
import type { GeneratedPlan } from "../planGenerator";

/**
 * Local mirror of planGenerator's planSchema so planningEngine has zero runtime
 * circular dependency on planGenerator while guaranteeing 100% schema validity.
 */
const deterministicPlanSchema = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(1_500),
  executionStrategy: z.object({
    objective: z.string().trim().min(10).max(900),
    rationale: z.string().trim().min(10).max(900),
    phases: z.array(z.object({
      id: z.enum(["exam_focus", "backlog", "teacher_sync", "steady", "review_later"]),
      title: z.string().trim().min(3).max(140),
      purpose: z.string().trim().min(8).max(500),
      actions: z.array(z.string().trim().min(3).max(300)).max(8).default([]),
      completionCriteria: z.string().trim().min(5).max(400),
    })).max(5).optional(),
  }).optional(),
  durationLabel: z.string().trim().min(2).max(100),
  steps: z.array(z.object({
    day: z.string().trim().max(60).default(""),
    title: z.string().trim().min(2).max(180),
    detail: z.string().trim().min(5).max(1_200),
    phaseId: z.enum(["exam_focus", "backlog", "teacher_sync", "steady", "review_later"]).optional(),
    examFocus: z.boolean().optional(),
    examFocusDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    studyMethod: z.object({
      stages: z.array(z.object({
        title: z.string().trim().min(2).max(120),
        instruction: z.string().trim().min(5).max(700),
        reason: z.string().trim().min(5).max(500),
        optional: z.boolean().optional(),
      })).max(10),
      completionCriteria: z.string().trim().min(5).max(500),
      teacherPolicyNote: z.string().trim().max(500).optional(),
    }).optional(),
    minutes: z.number().int().min(0).max(480).default(0),
    category: z.string().trim().min(2).max(80),
    curriculumNodeIds: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
    existingTask: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(220),
      status: z.enum(["todo", "done"]),
      confidence: z.enum(["exact", "strong"]),
      dueAt: z.string().datetime().nullable().optional(),
    }).optional(),
    priority: z.enum(["critical", "high", "medium", "low"]).default("medium"),
    difficulty: z.enum(["easy", "medium", "hard", "unknown"]).default("unknown"),
    lessonSize: z.enum(["small", "medium", "large", "unknown"]).default("unknown"),
    difficultyBasis: z.enum(["student_report", "curriculum_profile", "unknown"]).default("unknown"),
    difficultyConfidence: z.enum(["low", "medium", "high"]).default("low"),
    priorityScore: z.number().min(0).max(100).optional(),
    priorityReason: z.string().trim().max(500).optional(),
    priorityEvidenceConfidence: z.enum(["low", "medium", "high"]).optional(),
    aiReviewBrief: z.object({
      summaryAr: z.string().trim().min(10).max(1_800),
      topicsNotCovered: z.array(z.string().trim().min(1).max(180)).max(12).default([]),
    }).optional(),
    resourceRecommendation: z.object({
      title: z.string().trim().min(2).max(240),
      url: z.string().trim().url().max(1_000).refine(value => value.startsWith("https://")),
      teacherName: z.string().trim().max(120).optional(),
      reason: z.string().trim().min(5).max(500),
    }).optional(),
    subtasks: z.array(z.object({
      id: z.string().trim().min(1).max(180),
      title: z.string().trim().min(2).max(160),
      detail: z.string().trim().min(5).max(900),
      curriculumNodeIds: z.array(z.string().trim().min(1).max(120)).max(8).default([]),
      startSeconds: z.number().int().min(0).max(86_400),
    })).max(12).optional(),
    printedPageRange: z.tuple([z.number().int().positive().max(5_000), z.number().int().positive().max(5_000)]).nullish().transform(range => range ?? undefined),
    sourcePages: z.array(z.number().int().positive().max(5_000)).max(20).default([]),
    scheduleState: z.enum(["scheduled", "deferred"]).optional(),
    dayIndex: z.number().int().positive().nullable().optional(),
    dateOffsetDays: z.number().int().nonnegative().nullable().optional(),
    scheduleNote: z.string().trim().max(500).optional(),
    sourceTitle: z.string().trim().max(180).optional(),
    sourceStepIndex: z.number().int().nonnegative().optional(),
    segmentIndex: z.number().int().positive().optional(),
    segmentCount: z.number().int().positive().optional(),
    plannerTaskId: z.number().int().positive().optional(),
    plannerTaskStatus: z.enum(["todo", "done"]).optional(),
  })).min(1).max(240),
  quality: z.object({
    score: z.number().int().min(0).max(100),
    status: z.enum(["ready", "partial", "blocked"]),
    blockers: z.array(z.string().max(300)).max(30),
    warnings: z.array(z.string().max(500)).max(30),
    stats: z.object({
      availableStudyDays: z.number().int().nonnegative(),
      studyDaysUsed: z.number().int().nonnegative(),
      scheduledMinutes: z.number().int().nonnegative(),
      deferredMinutes: z.number().int().nonnegative(),
      deferredSteps: z.number().int().nonnegative(),
      maxDailyLoadMinutes: z.number().int().nonnegative(),
      maxSessionMinutes: z.number().int().positive(),
    }),
  }).optional(),
  memorySnapshot: z.any().optional(),
  habits: z.array(z.object({ title: z.string().trim().min(2).max(160), cue: z.string().trim().min(2).max(240) })).max(5).default([]),
});

export type ExistingTaskInput = {
  id: number;
  title: string;
  notes?: string | null;
  category?: string;
  priority?: "low" | "medium" | "high";
  status: "todo" | "done";
  dueAt?: Date | string | null;
};

export type ExistingCurriculumTaskInput = SIECheckpointTaskMatch & {
  taskId: number;
  taskTitle: string;
  status: "todo" | "done";
  dueAt?: Date | string | null;
};

export type LessonProgressRecordInput = {
  subjectId: string;
  branchId: string;
  nodeId: string;
  state: CanonicalLessonProgressState;
  legacyState?: string | null;
  homeworkCompleted?: boolean;
  examPassed?: boolean;
  masteryConfirmed?: boolean;
  blockerReason?: string | null;
};

export type TeacherFactsInput = {
  homeworkPolicy?: TeacherRequirementState;
  homeworkRequiredBeforeNextLecture?: TeacherRequirementState;
  preLectureExamRequired?: TeacherRequirementState;
};

export type DeterministicPlanProfileInput = {
  studentName?: string | null;
  educationSystem?: string | null;
  gradeYear?: string | null;
  track?: string | null;
  subjectIds?: string[] | null;
  teacherSelections?: Record<string, string> | null;
  backlog?: Record<string, number> | null;
  obstacle?: string | null;
  selection?: Record<string, unknown> | null;
} | null;

export type DeterministicPlanInput = {
  profile: DeterministicPlanProfileInput;
  prompt?: string;
  existingTasks?: ExistingTaskInput[];
  existingCurriculumTasks?: ExistingCurriculumTaskInput[];
  snapshot?: unknown;
  lessonProgressRecords?: LessonProgressRecordInput[];
  teacherFactsBySubject?: Record<string, TeacherFactsInput>;
  planningMode?: "smart" | "backlog" | "teacher_sync";
  scope?: "daily" | "annual";
  pace?: "relaxed" | "balanced" | "intensive";
  horizonDays?: 7 | 14;
  startDate?: string;
  customCapacity?: boolean;
  dailyMinutes?: number;
  daysPerWeek?: 5 | 6 | 7;
  now?: Date;
};

type CurriculumDependencyEdge = {
  subjectId: string;
  fromNodeId: string;
  toNodeId: string;
  relationType: "prerequisite" | "curriculum_sequence" | "historical_context" | "same_unit_context";
  strength: "strong" | "medium" | "soft";
  confidence: "high" | "medium" | "low";
  hardBlock: boolean;
  reason: string;
};

type CurriculumLessonMeta = {
  nodeId: string;
  pages?: [number, number];
  size: "small" | "medium" | "large" | "unknown";
  difficulty: "easy" | "medium" | "hard" | "unknown";
  difficultyConfidence: "low" | "medium" | "high";
};

type CurriculumIntelligenceData = {
  dependencyEdges: CurriculumDependencyEdge[];
  lessonMetaByNode: Map<string, CurriculumLessonMeta>;
  coreBranchesBySubject: Map<string, Set<string>>;
};

let cachedIntelligence: CurriculumIntelligenceData | null = null;

function loadCurriculumIntelligence(): CurriculumIntelligenceData {
  if (cachedIntelligence) return cachedIntelligence;
  const candidatePaths = [
    join(process.cwd(), "server", "curriculum-data", "curriculum-intelligence-part1.json"),
    join(import.meta.dirname, "..", "curriculum-data", "curriculum-intelligence-part1.json"),
  ];
  let parsed: Record<string, any> | null = null;
  for (const filePath of candidatePaths) {
    try {
      parsed = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, any>;
      break;
    } catch {
      continue;
    }
  }
  const dependencyEdges: CurriculumDependencyEdge[] = Array.isArray(parsed?.dependencyGraph?.edges)
    ? parsed.dependencyGraph.edges
    : [];
  const lessonMetaByNode = new Map<string, CurriculumLessonMeta>();
  const coreBranchesBySubject = new Map<string, Set<string>>();

  const guidance = parsed?.subjectPlanningGuidance;
  if (guidance && typeof guidance === "object") {
    for (const [subjectId, item] of Object.entries(guidance as Record<string, any>)) {
      const coreSet = new Set<string>();
      for (const [branchId, branchMeta] of Object.entries((item?.priorityBranches ?? {}) as Record<string, any>)) {
        if (branchMeta?.tier === "core") coreSet.add(branchId);
      }
      coreBranchesBySubject.set(subjectId, coreSet);
    }
  }

  const subjects = parsed?.subjects;
  if (subjects && typeof subjects === "object") {
    for (const subject of Object.values(subjects as Record<string, any>)) {
      const units = Array.isArray(subject?.units) ? subject.units : [];
      for (const unit of units) {
        const lessons = Array.isArray(unit?.lessons) ? unit.lessons : [];
        for (const entry of lessons) {
          if (!entry || typeof entry !== "object") continue;
          const nodeId = entry.catalogMapping?.nodeId ?? entry.nodeId ?? entry.id;
          if (typeof nodeId !== "string" || !nodeId) continue;
          const pages = Array.isArray(entry.pages)
            && entry.pages.length === 2
            && Number.isInteger(entry.pages[0])
            && Number.isInteger(entry.pages[1])
            && entry.pages[0] > 0
            && entry.pages[1] >= entry.pages[0]
            ? [entry.pages[0], entry.pages[1]] as [number, number]
            : undefined;
          const size = entry.size === "small" || entry.size === "medium" || entry.size === "large"
            ? entry.size
            : "unknown";
          const difficulty = entry.difficulty === "easy" || entry.difficulty === "medium" || entry.difficulty === "hard"
            ? entry.difficulty
            : "unknown";
          const difficultyConfidence = entry.difficultyConfidence === "high" || entry.difficultyConfidence === "medium"
            ? entry.difficultyConfidence
            : "low";
          lessonMetaByNode.set(nodeId, { nodeId, pages, size, difficulty, difficultyConfidence });
        }
      }
    }
  }

  cachedIntelligence = { dependencyEdges, lessonMetaByNode, coreBranchesBySubject };
  return cachedIntelligence;
}

const PROHIBITED_ASSESSMENT_CATEGORIES = new Set([
  "اختبار", "تقييم", "كويز", "quiz", "test", "assessment",
]);

const GENERATED_ASSESSMENT_PATTERNS = [
  /اختبر\s+نفسك/u,
  /اختبار\s+(?:ذاتي|قصير|تجريبي|تشخيصي)/u,
  /(?:كويز|quiz)\b/iu,
  /\b(?:self[- ]?test|mock\s+(?:test|exam)|practice\s+test|diagnostic\s+test)\b/iu,
  /(?:سؤال|أسئلة)\s+(?:مراجعة|استرجاع|تحقق|تقييم)/u,
  /(?:حل|أجب عن)\s+(?:(?:مجموعة|بعض)\s+)?(?:الأسئلة|أسئلة|تدريبات|تمارين)/u,
  /(?:راجع|حل)\s+(?:هذه\s+)?(?:الأسئلة|تدريبات|تمارين)/u,
  /(?:أجب|اكتب)\s+(?:عن\s+)?(?:السؤال|الأسئلة)/u,
  /(?:قياس|تقييم)\s+(?:الإتقان|المستوى|المهارات)/u,
];

function getPlanningBranches(subjectId: string) {
  return getSIECheckpointProgressBranches(subjectId).map(branch =>
    subjectId === "ARB_G2_BAC" && branch.branchId === "ARB_READING"
      ? {
          ...branch,
          branchTitle: "نصوص الوحدة",
          choices: branch.choices.map(choice => ({ ...choice, branchTitle: "نصوص الوحدة" })),
        }
      : branch
  );
}

function normalizeText(value: string): string {
  const stopWords = new Set(["من", "في", "عن", "على", "الي", "الى", "مع", "ثم", "و", "او", "هذا", "هذه"]);
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("ar")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^A-Za-z0-9ء-ي٠-٩]+/g, " ")
    .replace(/  +/g, " ")
    .trim()
    .split(" ")
    .filter(token => token && !stopWords.has(token))
    .join(" ");
}

function mentionsLessonTitle(text: string, lessonTitle: string): boolean {
  const haystack = " " + normalizeText(text) + " ";
  const words = normalizeText(lessonTitle).split(" ").filter(Boolean);
  if (words.length < 2) return false;
  for (let size = 2; size <= words.length; size += 1) {
    for (let start = 0; start + size <= words.length; start += 1) {
      const phrase = words.slice(start, start + size).join(" ");
      if (phrase.split(" ").join("").length >= 9 && haystack.includes(" " + phrase + " ")) {
        return true;
      }
    }
  }
  return false;
}

function mergeLessonProgress(legacyValue: unknown, currentValue: unknown): Record<string, Record<string, any>> {
  const legacy = legacyValue && typeof legacyValue === "object" && !Array.isArray(legacyValue)
    ? legacyValue as Record<string, Record<string, any>>
    : {};
  const current = currentValue && typeof currentValue === "object" && !Array.isArray(currentValue)
    ? currentValue as Record<string, Record<string, any>>
    : {};
  const merged: Record<string, Record<string, any>> = {};
  for (const subjectId of new Set([...Object.keys(legacy), ...Object.keys(current)])) {
    const legacyRecords = legacy[subjectId] && typeof legacy[subjectId] === "object" ? legacy[subjectId] : {};
    const currentRecords = current[subjectId] && typeof current[subjectId] === "object" ? current[subjectId] : {};
    merged[subjectId] = { ...legacyRecords, ...currentRecords };
  }
  return merged;
}

function parseIsoDateOrNull(dueAt: Date | string | null | undefined): string | null {
  if (!dueAt) return null;
  const parsed = dueAt instanceof Date ? dueAt : new Date(String(dueAt));
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function formatStudyDayAr(date: Date): string {
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Cairo",
  }).format(date);
}

function getCalendarOffset(studyDayIndex: number, daysPerWeek: number): number {
  return studyDayIndex + Math.floor(studyDayIndex / daysPerWeek) * (7 - daysPerWeek);
}

function getAvailableStudyDays(horizonDays: 7 | 14, daysPerWeek: 5 | 6 | 7): number {
  const weeks = Math.floor(horizonDays / 7);
  const remaining = horizonDays % 7;
  return weeks * daysPerWeek + Math.min(daysPerWeek, remaining);
}

function resolveStudentFocusWeight(
  subjectId: string | null | undefined,
  branchId: string | null | undefined,
  labelText = "",
  isConfirmedTask = false,
): number {
  if (isConfirmedTask) return 1;
  const isStory = (subjectId === "ARB_G2_BAC" && branchId === "ARB_LITERATURE")
    || (subjectId === "ENG1_G2_BAC" && branchId === "ENG_STORY");
  const isGrePractice = (branchId ?? "").toUpperCase().includes("GRE") || /\bGRE\b/i.test(labelText);
  const isTeacherObligation = /واجب|تسليم|امتحان|اختبار|تكليف|ورقة عمل/i.test(labelText);
  return isTeacherObligation ? 1 : (isStory || isGrePractice ? 0.42 : 1);
}

type ResolvedLessonInfo = {
  subjectId: string;
  subjectName: string;
  branchId: string;
  branchTitle: string;
  nodeId: string;
  title: string;
  curriculumIndex: number;
  learningState: StudentLessonState;
  canonicalState: CanonicalLessonProgressState;
  explicitlyReported: boolean;
  isCompleted: boolean;
  isBlocked: boolean;
  blockerReason: string | null;
  awaitingHomework: boolean;
  awaitingExam: boolean;
  homeworkCompleted: boolean;
  examPassed: boolean;
  masteryConfirmed: boolean;
  isNextInBranch: boolean;
  insideTeacherCoverage: boolean;
  studentDifficulty: "easy" | "medium" | "hard" | "unknown";
  reportedMinutes: number | null;
  hasTeacherSchedule: boolean;
  teacherSelected: boolean;
  teacherName?: string;
};

type SubjectGateRequirement = {
  subjectId: string;
  subjectName: string;
  homeworkPolicy: TeacherRequirementState;
  homeworkRequiredBeforeNextLecture: TeacherRequirementState;
  preLectureExamRequired: TeacherRequirementState;
  hasSchedule: boolean;
  teacherName?: string;
};

type ResolvedPlanningContext = {
  subjectIds: string[];
  completedNodeIds: Set<string>;
  completedTitles: Array<{ nodeId: string; title: string }>;
  eligibleNodeIds: Set<string>;
  validCatalogNodeIds: Set<string>;
  lessonsByNode: Map<string, ResolvedLessonInfo>;
  orderedEligibleLessons: ResolvedLessonInfo[];
  subjectGates: Map<string, SubjectGateRequirement>;
  urgentExam: {
    subjectId: string;
    subjectName: string;
    date: string;
    daysUntil: number;
    includedNodeIds: Set<string>;
    scopeSource: "school_confirmed" | "student_reported" | null;
    schoolConfirmed: boolean;
  } | null;
  customCapacity: boolean;
  dailyMinutes: number;
  daysPerWeek: 5 | 6 | 7;
  unavailableCurriculumSubjects: string[];
  unknownFrontierSubjects: string[];
};

function isOperationalSnapshotShape(value: unknown): value is {
  subjects: Array<{
    subjectId: string;
    nameAr?: string;
    teacherId?: string | null;
    teacherName?: string | null;
    homeworkPolicy?: TeacherRequirementState;
    homeworkRequiredBeforeNextLecture?: TeacherRequirementState;
    preLectureExamRequired?: TeacherRequirementState;
    scheduleSlots?: Array<{ dayOfWeek: number; startTime: string; confirmed?: boolean }>;
    branches: Array<{
      branchId: string;
      branchTitle: string;
      studentFrontierId?: string | null;
      referenceFrontierId?: string | null;
      lessons: Array<{
        nodeId: string;
        title: string;
        canonicalState: CanonicalLessonProgressState;
        legacyState?: StudentLessonState;
        blocked?: boolean;
        blockerReason?: string | null;
        awaitingHomework?: boolean;
        awaitingExam?: boolean;
        homeworkCompleted?: boolean;
        examPassed?: boolean;
        masteryConfirmed?: boolean;
      }>;
    }>;
  }>;
  planningMode?: "task_based" | "custom_capacity";
  customDailyMinutes?: number | null;
  upcomingExams?: Array<{
    subjectId?: string;
    title: string;
    dateKey: string;
    status: "confirmed" | "estimated";
    scopeDefined: boolean;
    includedNodeIds: string[];
  }>;
} {
  return Boolean(
    value
    && typeof value === "object"
    && Array.isArray((value as Record<string, unknown>).subjects),
  );
}

function isPlannerProgressSnapshotShape(value: unknown): value is {
  branches: Map<string, {
    studentFrontierId: string | null;
    studentPosition: number | null;
    referencePosition: number | null;
    nextEligiblePosition: number | null;
    completedChoices: Array<{ nodeId: string; title: string }>;
    eligibleChoices: Array<{ nodeId: string; title: string; learningState?: StudentLessonState; explicitlyReported?: boolean }>;
  }>;
  completedNodeIds: Set<string>;
  eligibleNodeIds: Set<string>;
  completedChoices: Array<{ nodeId: string; title: string }>;
} {
  return Boolean(
    value
    && typeof value === "object"
    && (value as Record<string, unknown>).branches instanceof Map
    && (value as Record<string, unknown>).completedNodeIds instanceof Set,
  );
}

function resolvePlanningContext(input: DeterministicPlanInput): ResolvedPlanningContext {
  const profile = input.profile;
  const selection = ((profile?.selection && typeof profile.selection === "object")
    ? profile.selection
    : {}) as Record<string, any>;
  const studyConditions = (selection.studyConditions && typeof selection.studyConditions === "object")
    ? selection.studyConditions as Record<string, any>
    : {};

  const opSnapshot = isOperationalSnapshotShape(input.snapshot) ? input.snapshot : null;
  const progressSnapshot = isPlannerProgressSnapshotShape(input.snapshot) ? input.snapshot : null;

  const subjectIds = Array.isArray(profile?.subjectIds) && profile!.subjectIds!.length > 0
    ? [...new Set(profile!.subjectIds!)]
    : opSnapshot
      ? [...new Set(opSnapshot.subjects.map(s => s.subjectId))]
      : [];

  const customCapacity = Boolean(
    input.customCapacity
    || opSnapshot?.planningMode === "custom_capacity"
    || studyConditions.enforceDailyHours === true,
  );
  const rawMinutes = Number(
    input.dailyMinutes
    ?? opSnapshot?.customDailyMinutes
    ?? studyConditions.dailyMinutes
    ?? 120,
  );
  const dailyMinutes = Number.isFinite(rawMinutes)
    ? Math.max(20, Math.min(600, Math.trunc(rawMinutes)))
    : 120;
  const rawDays = Number(input.daysPerWeek ?? studyConditions.daysPerWeek ?? 6);
  const daysPerWeek: 5 | 6 | 7 = rawDays === 5 || rawDays === 6 || rawDays === 7 ? rawDays : 6;

  const now = input.now ?? new Date();
  const todayCairo = input.startDate ?? getDateKeyInTimeZone(now, "Africa/Cairo");
  const scope = input.scope ?? "daily";
  const includeFullUnknown = scope === "annual";

  // Build lookup of explicit lessonProgressRecords
  const dbRecordByNode = new Map<string, LessonProgressRecordInput>();
  for (const rec of input.lessonProgressRecords ?? []) {
    dbRecordByNode.set(rec.subjectId + "::" + rec.nodeId, rec);
  }
  const opLessonByNode = new Map<string, NonNullable<typeof opSnapshot>["subjects"][number]["branches"][number]["lessons"][number]>();
  const opSubjectById = new Map<string, NonNullable<typeof opSnapshot>["subjects"][number]>();
  if (opSnapshot) {
    for (const subj of opSnapshot.subjects) {
      opSubjectById.set(subj.subjectId, subj);
      for (const branch of subj.branches ?? []) {
        for (const lesson of branch.lessons ?? []) {
          opLessonByNode.set(subj.subjectId + "::" + lesson.nodeId, lesson);
        }
      }
    }
  }

  const courseProgress = (selection.learningCourseProgress ?? {}) as Record<string, any>;
  const teacherFrontiers = (selection.teacherFrontiers ?? {}) as Record<string, string>;
  const teacherStates = (selection.teacherProgressState ?? {}) as Record<string, Record<string, any>>;
  const lessonProgress = mergeLessonProgress(selection.subjectLessonProgress, selection.sq3rProgress);
  const teacherChoices = (selection.teacherChoices ?? profile?.teacherSelections ?? {}) as Record<string, string>;
  const teacherSchedules = (selection.teacherSchedules ?? {}) as Record<string, Array<{ dayOfWeek: number; startTime: string }>>;
  const homeworkPolicyBySubject = (selection.teacherHomeworkPolicy ?? {}) as Record<string, TeacherRequirementState>;
  const homeworkRequiredBySubject = (selection.teacherHomeworkRequiredBeforeNextLecture ?? {}) as Record<string, TeacherRequirementState>;
  const examRequiredBySubject = (selection.teacherPreLectureExamRequired ?? {}) as Record<string, TeacherRequirementState>;
  const legacyRequirements = (selection.teacherAccessRequirements ?? {}) as Record<string, string>;

  const completedNodeIds = new Set<string>(progressSnapshot?.completedNodeIds ?? []);
  const completedTitlesMap = new Map<string, string>();
  for (const c of progressSnapshot?.completedChoices ?? []) {
    completedTitlesMap.set(c.nodeId, c.title);
  }
  const eligibleNodeIds = new Set<string>();
  const validCatalogNodeIds = new Set<string>();
  const lessonsByNode = new Map<string, ResolvedLessonInfo>();
  const orderedEligibleLessons: ResolvedLessonInfo[] = [];
  const subjectGates = new Map<string, SubjectGateRequirement>();
  const unavailableCurriculumSubjects: string[] = [];
  const unknownFrontierSubjects: string[] = [];

  for (const subjectId of subjectIds) {
    const subjectMeta = getSIESubject(subjectId);
    const subjectName = subjectMeta?.nameAr ?? opSubjectById.get(subjectId)?.nameAr ?? subjectId;
    const rawChoices = getSIECheckpointChoices(subjectId);
    for (const c of rawChoices) validCatalogNodeIds.add(c.nodeId);

    const branches = getPlanningBranches(subjectId);
    if (!subjectMeta?.curriculumAvailable || branches.every(b => b.choices.length === 0)) {
      unavailableCurriculumSubjects.push(subjectName);
    }

    const opSubj = opSubjectById.get(subjectId);
    const facts = input.teacherFactsBySubject?.[subjectId];
    const legacyReq = legacyRequirements[subjectId];
    const teacherId = teacherChoices[subjectId] ?? opSubj?.teacherId ?? undefined;
    const teacher = teacherId && teacherId !== "__SKIP__" ? getSIETeacher(teacherId) : undefined;
    const teacherSelected = Boolean(teacherId && teacherId !== "__SKIP__");
    const scheduleSlots = opSubj?.scheduleSlots ?? teacherSchedules[subjectId] ?? [];
    const hasSchedule = Array.isArray(scheduleSlots) && scheduleSlots.length > 0;

    const homeworkPolicy: TeacherRequirementState =
      facts?.homeworkPolicy
      ?? opSubj?.homeworkPolicy
      ?? homeworkPolicyBySubject[subjectId]
      ?? (legacyReq === "homework_and_exam" || legacyReq === "homework_only" ? "yes"
        : legacyReq === "none" || legacyReq === "exam_only" ? "no" : "unknown");

    const homeworkRequiredBeforeNextLecture: TeacherRequirementState =
      facts?.homeworkRequiredBeforeNextLecture
      ?? opSubj?.homeworkRequiredBeforeNextLecture
      ?? homeworkRequiredBySubject[subjectId]
      ?? (legacyReq === "homework_and_exam" || legacyReq === "homework_only" ? "yes"
        : legacyReq === "none" || legacyReq === "exam_only" ? "no" : "unknown");

    const preLectureExamRequired: TeacherRequirementState =
      facts?.preLectureExamRequired
      ?? opSubj?.preLectureExamRequired
      ?? examRequiredBySubject[subjectId]
      ?? (legacyReq === "homework_and_exam" || legacyReq === "exam_only" ? "yes"
        : legacyReq === "none" || legacyReq === "homework_only" ? "no" : "unknown");

    subjectGates.set(subjectId, {
      subjectId,
      subjectName,
      homeworkPolicy,
      homeworkRequiredBeforeNextLecture,
      preLectureExamRequired,
      hasSchedule,
      teacherName: teacher?.nameAr ?? opSubj?.teacherName ?? undefined,
    });

    const reported = courseProgress[subjectId] || {};
    const courseMode = selection.courseModes?.[subjectId] ?? reported.courseMode ?? "online";
    const branchRecords = (reported.branches || {}) as Record<string, Record<string, any>>;
    const teacherState = teacherStates[subjectId] || {};
    const legacyFrontier = teacherFrontiers[subjectId] || teacherState.studentAttendedFrontier || null;
    const subjectLessonRecords = lessonProgress[subjectId] || {};
    const reportedMinutes = Number.isFinite(Number(reported.estimatedMinutesPerLesson))
      ? Math.max(15, Math.min(90, Math.trunc(Number(reported.estimatedMinutesPerLesson))))
      : null;

    let subjectHasUnknownFrontier = false;

    for (const branch of branches) {
      for (const c of branch.choices) validCatalogNodeIds.add(c.nodeId);

      const snapshotBranch = progressSnapshot?.branches.get(`${subjectId}:${branch.branchId}`);
      const legacyArabicReadingRecord = subjectId === "ARB_G2_BAC" && branch.branchId === "ARB_READING"
        ? Object.entries(branchRecords)
          .filter(([key]) => /^ARB_U[123]$/.test(key))
          .map(([, rec]) => rec)
          .find((rec: any) => branch.choices.some(choice =>
            [rec.lastCompletedLessonId, rec.teacherTeachingFrontierId, rec.schoolClassFrontierId].includes(choice.nodeId)
          ))
        : undefined;
      const saved = branchRecords[branch.branchId] || legacyArabicReadingRecord || {};
      const belongsToBranch = (value: unknown) =>
        typeof value === "string" &&
        (value === "__NOT_STARTED__" || branch.choices.some(choice =>
          choice.nodeId === normalizeSIECheckpointFrontier(subjectId, branch.branchId, value)
        ));

      const savedStudentFrontierValue = saved.lastCompletedLessonId;
      const savedStudentFrontier = belongsToBranch(savedStudentFrontierValue)
        ? savedStudentFrontierValue
        : savedStudentFrontierValue === "__UNKNOWN__" && saved.studentFrontierConfirmedAt
          ? "__UNKNOWN__"
          : undefined;
      const resolvedStudentFrontier = savedStudentFrontier !== undefined
        ? savedStudentFrontier
        : belongsToBranch(reported.lastCompletedLessonId)
          ? reported.lastCompletedLessonId
          : belongsToBranch(legacyFrontier) ? legacyFrontier : "__UNKNOWN__";
      const studentFrontier = snapshotBranch?.studentFrontierId
        ?? normalizeSIECheckpointFrontier(subjectId, branch.branchId, resolvedStudentFrontier);

      if (studentFrontier === "__UNKNOWN__") subjectHasUnknownFrontier = true;

      const savedTeacherFrontierValue = saved.teacherTeachingFrontierId;
      const savedTeacherFrontier = belongsToBranch(savedTeacherFrontierValue)
        ? savedTeacherFrontierValue
        : savedTeacherFrontierValue === "__UNKNOWN__" && saved.teacherFrontierConfirmedAt
          ? "__UNKNOWN__"
          : undefined;
      const resolvedTeacherFrontier = savedTeacherFrontier !== undefined
        ? savedTeacherFrontier
        : belongsToBranch(reported.teacherTeachingFrontierId) ? reported.teacherTeachingFrontierId : "__UNKNOWN__";
      const teacherFrontier = normalizeSIECheckpointFrontier(subjectId, branch.branchId, resolvedTeacherFrontier);

      const savedSchoolFrontierValue = saved.schoolClassFrontierId;
      const savedSchoolFrontier = belongsToBranch(savedSchoolFrontierValue)
        ? savedSchoolFrontierValue
        : savedSchoolFrontierValue === "__UNKNOWN__" && saved.schoolFrontierConfirmedAt
          ? "__UNKNOWN__"
          : undefined;
      const resolvedSchoolFrontier = savedSchoolFrontier !== undefined
        ? savedSchoolFrontier
        : belongsToBranch(reported.schoolClassFrontierId) ? reported.schoolClassFrontierId : "__UNKNOWN__";
      const schoolFrontier = courseMode === "center"
        ? normalizeSIECheckpointFrontier(subjectId, branch.branchId, resolvedSchoolFrontier)
        : "__UNKNOWN__";

      const gap = calculateLearningGap(branch.choices, {
        studentFrontierId: studentFrontier,
        teacherTeachingFrontierId: teacherFrontier,
        schoolClassFrontierId: schoolFrontier,
      });

      const lessonStates = (saved.lessonStates ?? {}) as Record<string, Record<string, any>>;
      const lessonStateModelVersion = Number(saved.lessonStateModelVersion ?? 0);
      const studentFrontierConfirmed = Boolean(
        saved.studentFrontierConfirmedAt ?? reported.studentFrontierConfirmedAt,
      );
      const includeUnknownCurriculumForCoverage = Boolean(
        includeFullUnknown && studentFrontier === "__UNKNOWN__" && !studentFrontierConfirmed,
      );

      const unknownFallbackNodeId = studentFrontier === "__UNKNOWN__"
        && !studentFrontierConfirmed
        && !includeUnknownCurriculumForCoverage
        ? branch.choices.find(choice => {
            const record = subjectLessonRecords[choice.nodeId];
            const completedBySq3r = Array.isArray(record?.completedSteps) && new Set(record.completedSteps).size === 5;
            const savedState = lessonStates[choice.nodeId]?.state;
            const dbRec = dbRecordByNode.get(subjectId + "::" + choice.nodeId);
            const opRec = opLessonByNode.get(subjectId + "::" + choice.nodeId);
            const canonical = dbRec?.state ?? opRec?.canonicalState;
            return !completedBySq3r
              && savedState !== "studied"
              && (!canonical || !isCanonicalLessonComplete(canonical));
          })?.nodeId ?? null
        : null;

      let firstEligibleAssigned = false;

      branch.choices.forEach((choice, index) => {
        const sq3rRecord = subjectLessonRecords[choice.nodeId];
        const completedBySq3r = Array.isArray(sq3rRecord?.completedSteps)
          && new Set(sq3rRecord.completedSteps).size === 5;
        const savedLessonObj = lessonStates[choice.nodeId] ?? {};
        const dbRec = dbRecordByNode.get(subjectId + "::" + choice.nodeId);
        const opRec = opLessonByNode.get(subjectId + "::" + choice.nodeId);

        const reportedLegacy = getEffectiveStudentLessonState({
          choices: branch.choices,
          nodeId: choice.nodeId,
          studentFrontierId: studentFrontier,
          lessonStateModelVersion,
          saved: savedLessonObj as any,
        });
        const learningState: StudentLessonState = reportedLegacy === "not_recorded"
          && lessonStateModelVersion < 1
          && (studentFrontier !== "__UNKNOWN__" || studentFrontierConfirmed)
          ? "not_watched"
          : reportedLegacy;

        const homeworkCompleted = Boolean(
          dbRec?.homeworkCompleted ?? opRec?.homeworkCompleted ?? savedLessonObj.homeworkCompleted,
        );
        const examPassed = Boolean(
          dbRec?.examPassed ?? opRec?.examPassed ?? savedLessonObj.examPassed,
        );
        const masteryConfirmed = Boolean(
          dbRec?.masteryConfirmed ?? opRec?.masteryConfirmed ?? savedLessonObj.masteryConfirmed,
        );
        const blockerReason = dbRec?.blockerReason ?? opRec?.blockerReason ?? savedLessonObj.blockerReason ?? null;
        const isBlocked = Boolean(
          dbRec?.state === "blocked"
          || opRec?.canonicalState === "blocked"
          || opRec?.blocked === true
          || savedLessonObj.blocked === true
          || savedLessonObj.canonicalState === "blocked"
          || (typeof blockerReason === "string" && blockerReason.trim().length > 0),
        );
        const awaitingHomework = Boolean(
          dbRec?.state === "awaiting_homework"
          || opRec?.canonicalState === "awaiting_homework"
          || opRec?.awaitingHomework === true
          || savedLessonObj.canonicalState === "awaiting_homework"
          || savedLessonObj.awaitingHomework === true,
        ) && !homeworkCompleted;
        const awaitingExam = Boolean(
          dbRec?.state === "awaiting_exam"
          || opRec?.canonicalState === "awaiting_exam"
          || opRec?.awaitingExam === true
          || savedLessonObj.canonicalState === "awaiting_exam"
          || savedLessonObj.awaitingExam === true,
        ) && !examPassed;

        const explicitCanonical = dbRec?.state ?? opRec?.canonicalState
          ?? (typeof savedLessonObj.canonicalState === "string" ? savedLessonObj.canonicalState as CanonicalLessonProgressState : undefined);
        const canonicalState: CanonicalLessonProgressState = explicitCanonical
          ?? toCanonicalLessonProgressState({
            legacyState: learningState,
            homeworkCompleted,
            examPassed,
            masteryConfirmed,
            blocked: isBlocked,
            blockerReason,
            awaitingHomework,
            awaitingExam,
          });

        const snapshotEligibleEntry = snapshotBranch?.eligibleChoices.find(item => item.nodeId === choice.nodeId);
        const isCompleted = Boolean(
          completedNodeIds.has(choice.nodeId)
          || isStudentLessonStudyComplete(learningState)
          || completedBySq3r
          || isCanonicalLessonComplete(canonicalState),
        );

        if (isCompleted) {
          completedNodeIds.add(choice.nodeId);
          completedTitlesMap.set(choice.nodeId, choice.title);
          return;
        }

        const explicitlyReported = Boolean(
          isStudentLessonState(savedLessonObj.state)
          || dbRec
          || opRec
          || snapshotEligibleEntry?.explicitlyReported,
        );

        const isEligible = Boolean(
          snapshotEligibleEntry
          || learningState !== "not_recorded"
          || choice.nodeId === unknownFallbackNodeId
          || includeUnknownCurriculumForCoverage
          || explicitlyReported,
        );

        if (!isEligible) return;

        const referencePosition = snapshotBranch?.referencePosition ?? gap.referencePosition;
        const insideTeacherCoverage = referencePosition !== null && index < referencePosition;
        const isNextInBranch = !firstEligibleAssigned;
        firstEligibleAssigned = true;

        const studentDifficulty = (
          sq3rRecord?.difficulty === "easy" || sq3rRecord?.difficulty === "medium" || sq3rRecord?.difficulty === "hard"
            ? sq3rRecord.difficulty
            : "unknown"
        ) as "easy" | "medium" | "hard" | "unknown";

        eligibleNodeIds.add(choice.nodeId);
        const resolved: ResolvedLessonInfo = {
          subjectId,
          subjectName,
          branchId: branch.branchId,
          branchTitle: branch.branchTitle,
          nodeId: choice.nodeId,
          title: choice.title,
          curriculumIndex: index,
          learningState: snapshotEligibleEntry?.learningState ?? learningState,
          canonicalState,
          explicitlyReported,
          isCompleted: false,
          isBlocked,
          blockerReason,
          awaitingHomework,
          awaitingExam,
          homeworkCompleted,
          examPassed,
          masteryConfirmed,
          isNextInBranch,
          insideTeacherCoverage,
          studentDifficulty,
          reportedMinutes,
          hasTeacherSchedule: hasSchedule,
          teacherSelected,
          teacherName: teacher?.nameAr ?? opSubj?.teacherName ?? undefined,
        };
        lessonsByNode.set(choice.nodeId, resolved);
        orderedEligibleLessons.push(resolved);
      });
    }

    if (subjectHasUnknownFrontier) unknownFrontierSubjects.push(subjectName);
  }

  for (const nodeId of completedNodeIds) {
    eligibleNodeIds.delete(nodeId);
    lessonsByNode.delete(nodeId);
  }

  // Resolve urgent exam (today or tomorrow) ONLY when backed by real exam calendar or snapshot
  let urgentExam: ResolvedPlanningContext["urgentExam"] = null;
  const cairoExams = profile
    ? getCairoSecondYearBaccalaureateExams({
        educationSystem: profile.educationSystem,
        gradeYear: profile.gradeYear,
        subjectIds,
      }).filter(exam => exam.date >= todayCairo)
    : [];
  const nearestCairoExam = cairoExams.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const nearestCairoDays = nearestCairoExam
    ? Math.max(0, getCalendarDaysBetween(todayCairo, nearestCairoExam.date))
    : Number.POSITIVE_INFINITY;

  if (nearestCairoExam && nearestCairoDays <= 1) {
    const scopeRec = getMonthlyExamScopeRecord(
      (selection.monthlyExamScopes ?? {}) as Record<string, unknown>,
      nearestCairoExam.subjectId,
      nearestCairoExam.date,
    );
    urgentExam = {
      subjectId: nearestCairoExam.subjectId,
      subjectName: nearestCairoExam.subjectName,
      date: nearestCairoExam.date,
      daysUntil: nearestCairoDays,
      includedNodeIds: new Set(scopeRec?.includedNodeIds ?? []),
      scopeSource: scopeRec?.source ?? null,
      schoolConfirmed: nearestCairoExam.schoolConfirmed,
    };
  } else if (opSnapshot?.upcomingExams?.length) {
    const candidate = opSnapshot.upcomingExams
      .filter(exam => exam.subjectId && exam.dateKey >= todayCairo)
      .map(exam => ({ exam, daysUntil: Math.max(0, getCalendarDaysBetween(todayCairo, exam.dateKey)) }))
      .filter(item => item.daysUntil <= 1)
      .sort((a, b) => a.daysUntil - b.daysUntil)[0];
    if (candidate && candidate.exam.subjectId) {
      urgentExam = {
        subjectId: candidate.exam.subjectId,
        subjectName: getSIESubject(candidate.exam.subjectId)?.nameAr ?? candidate.exam.title,
        date: candidate.exam.dateKey,
        daysUntil: candidate.daysUntil,
        includedNodeIds: new Set(candidate.exam.includedNodeIds ?? []),
        scopeSource: candidate.exam.scopeDefined ? "student_reported" : null,
        schoolConfirmed: candidate.exam.status === "confirmed",
      };
    }
  }

  return {
    subjectIds,
    completedNodeIds,
    completedTitles: [...completedTitlesMap.entries()].map(([nodeId, title]) => ({ nodeId, title })),
    eligibleNodeIds,
    validCatalogNodeIds,
    lessonsByNode,
    orderedEligibleLessons: orderedEligibleLessons.filter(item => !completedNodeIds.has(item.nodeId)),
    subjectGates,
    urgentExam,
    customCapacity,
    dailyMinutes,
    daysPerWeek,
    unavailableCurriculumSubjects,
    unknownFrontierSubjects,
  };
}

type PlanStep = GeneratedPlan["steps"][number];

type GateMetadata = {
  gateForNodeId?: string;
  gateKind?: "homework" | "exam";
  subjectId?: string;
};

type InternalCandidateStep = {
  step: PlanStep;
  subjectId?: string;
  branchId?: string;
  curriculumIndex: number;
  band: number;
  score: number;
  gateMeta?: GateMetadata;
};

function orderCandidatesByDependenciesAndGates(
  candidates: InternalCandidateStep[],
  edges: CurriculumDependencyEdge[],
): InternalCandidateStep[] {
  if (candidates.length < 2) return candidates;

  // Separate gate steps temporarily so we can topologically order curriculum nodes
  // and re-attach every gate step directly BEFORE the lesson it gates.
  const gatesByTargetNode = new Map<string, InternalCandidateStep[]>();
  const nonGateSteps: InternalCandidateStep[] = [];
  for (const candidate of candidates) {
    if (candidate.gateMeta?.gateForNodeId) {
      const list = gatesByTargetNode.get(candidate.gateMeta.gateForNodeId) ?? [];
      list.push(candidate);
      gatesByTargetNode.set(candidate.gateMeta.gateForNodeId, list);
    } else {
      nonGateSteps.push(candidate);
    }
  }

  if (edges.length > 0 && nonGateSteps.length >= 2) {
    const nodeToIndexes = new Map<string, number[]>();
    nonGateSteps.forEach((item, index) => {
      for (const nodeId of item.step.curriculumNodeIds ?? []) {
        const list = nodeToIndexes.get(nodeId) ?? [];
        list.push(index);
        nodeToIndexes.set(nodeId, list);
      }
    });

    const adjacency = Array.from({ length: nonGateSteps.length }, () => new Set<number>());
    const indegree = Array.from({ length: nonGateSteps.length }, () => 0);

    for (const edge of edges) {
      if (edge.relationType === "same_unit_context") continue;
      const fromIndexes = nodeToIndexes.get(edge.fromNodeId) ?? [];
      const toIndexes = nodeToIndexes.get(edge.toNodeId) ?? [];
      for (const fromIdx of fromIndexes) {
        for (const toIdx of toIndexes) {
          if (fromIdx === toIdx || adjacency[fromIdx].has(toIdx)) continue;
          adjacency[fromIdx].add(toIdx);
          indegree[toIdx] += 1;
        }
      }
    }

    const orderedIndexes: number[] = [];
    const available = new Set<number>();
    for (let i = 0; i < indegree.length; i += 1) {
      if (indegree[i] === 0) available.add(i);
    }
    while (available.size > 0) {
      const next = Math.min(...available);
      available.delete(next);
      orderedIndexes.push(next);
      for (const target of adjacency[next]) {
        indegree[target] -= 1;
        if (indegree[target] === 0) available.add(target);
      }
    }

    if (orderedIndexes.length === nonGateSteps.length) {
      const sortedNonGate = orderedIndexes.map(idx => nonGateSteps[idx]);
      nonGateSteps.splice(0, nonGateSteps.length, ...sortedNonGate);
    }
  }

  const combined: InternalCandidateStep[] = [];
  const emittedGateTargets = new Set<string>();
  for (const item of nonGateSteps) {
    for (const nodeId of item.step.curriculumNodeIds ?? []) {
      const gates = gatesByTargetNode.get(nodeId);
      if (gates && !emittedGateTargets.has(nodeId)) {
        emittedGateTargets.add(nodeId);
        combined.push(...gates);
      }
    }
    combined.push(item);
  }
  // Emit any remaining gates whose target lesson was not in nonGateSteps (if any)
  for (const [targetId, gates] of gatesByTargetNode) {
    if (!emittedGateTargets.has(targetId)) combined.unshift(...gates);
  }
  return combined;
}

function buildGateTitle(kind: "homework" | "exam", subjectName: string, lessonTitle: string): string {
  return kind === "homework"
    ? `متطلب ما قبل المحاضرة في ${subjectName}: إتمام واجب المدرس قبل «${lessonTitle}»`.slice(0, 180)
    : `متطلب ما قبل المحاضرة في ${subjectName}: تأدية امتحان المدرس قبل «${lessonTitle}»`.slice(0, 180);
}

function buildGateDetail(kind: "homework" | "exam", subjectName: string, lessonTitle: string, teacherName?: string): string {
  const teacherSuffix = teacherName ? ` مع أ. ${teacherName}` : "";
  if (kind === "homework") {
    return `يشترط المدرس${teacherSuffix} إتمام الواجب المسجل في ${subjectName} قبل متابعة درس «${lessonTitle}». نفّذ الواجب الذي حدده المدرس فقط وسجّل إكماله؛ النظام لا يؤلف واجبات أو أسئلة.`;
  }
  return `يشترط المدرس${teacherSuffix} تأدية الامتحان المسبق في ${subjectName} قبل دخول درس «${lessonTitle}». أتمم الامتحان الفعلي لدى المدرس وسجّل اجتيازه للمتابعة؛ النظام لا ينشئ امتحانات.`;
}

function estimateCustomStepMinutes(
  lesson: ResolvedLessonInfo,
  meta: CurriculumLessonMeta | undefined,
): number {
  if (lesson.reportedMinutes) return lesson.reportedMinutes;
  if (meta?.size === "small") return 30;
  if (meta?.size === "large") return 60;
  return 45;
}

function computePriorityScore(
  lesson: ResolvedLessonInfo,
  planningMode: "smart" | "backlog" | "teacher_sync",
  coreBranches: Set<string> | undefined,
  isUrgentExamNode: boolean,
): number {
  if (isUrgentExamNode) return 100;
  const focusWeight = resolveStudentFocusWeight(lesson.subjectId, lesson.branchId, lesson.title);
  const coreBoost = coreBranches?.has(lesson.branchId) ? 8 : 0;
  const teacherGapBoost = lesson.insideTeacherCoverage ? 14 : 0;
  const nextBoost = lesson.isNextInBranch ? 10 : 0;
  const teacherSyncBoost = planningMode === "teacher_sync" && lesson.hasTeacherSchedule ? 10 : 0;
  const backlogBoost = planningMode === "backlog" && lesson.insideTeacherCoverage ? 10 : 0;

  let base = 55;
  if (lesson.isBlocked) base = 84;
  else if (lesson.learningState === "not_watched") base = 74;
  else if (lesson.learningState === "not_recorded") base = 60;
  else if (lesson.learningState === "watched_only" || lesson.learningState === "needs_review") base = 28;

  return Math.max(5, Math.min(99, Math.round((base + coreBoost + teacherGapBoost + nextBoost + teacherSyncBoost + backlogBoost) * focusWeight)));
}

function scheduleDeterministicSteps(
  ordered: InternalCandidateStep[],
  options: {
    scope: "daily" | "annual";
    pace: "relaxed" | "balanced" | "intensive";
    horizonDays: 7 | 14;
    daysPerWeek: 5 | 6 | 7;
    startDate: string;
    customCapacity: boolean;
    dailyMinutes: number;
  },
): {
  steps: PlanStep[];
  quality: NonNullable<GeneratedPlan["quality"]>;
  studyDaysUsed: number;
  deferredCount: number;
} {
  const availableStudyDays = getAvailableStudyDays(options.horizonDays, options.daysPerWeek);

  if (options.scope === "annual") {
    const tasksPerDay = options.pace === "relaxed" ? 2 : options.pace === "intensive" ? 4 : 3;
    let studyDay = 1;
    let tasksOnDay = 0;
    let usedMinutes = 0;
    const effectiveDailyCap = Math.max(20, Math.floor(options.dailyMinutes * 0.85));

    const steps = ordered.map((item, idx) => {
      const isHeavy = item.step.difficulty === "hard" || item.step.lessonSize === "large";
      if (options.customCapacity) {
        const mins = Math.max(15, item.step.minutes || 45);
        if (usedMinutes > 0 && (usedMinutes + mins > effectiveDailyCap || (isHeavy && usedMinutes > 0))) {
          studyDay += 1;
          usedMinutes = 0;
          tasksOnDay = 0;
        }
        usedMinutes += mins;
        tasksOnDay += 1;
      } else {
        if (tasksOnDay > 0 && (tasksOnDay >= tasksPerDay || isHeavy)) {
          studyDay += 1;
          tasksOnDay = 0;
        }
        tasksOnDay += 1;
      }
      const week = Math.max(1, Math.ceil(studyDay / options.daysPerWeek));
      const scheduled: PlanStep = {
        ...item.step,
        day: `الأسبوع ${week}`,
        scheduleState: "scheduled",
        dayIndex: studyDay,
        dateOffsetDays: getCalendarOffset(studyDay - 1, options.daysPerWeek),
        sourceStepIndex: idx,
        segmentIndex: 1,
        segmentCount: 1,
      };
      if (isHeavy) {
        tasksOnDay = tasksPerDay; // isolate heavy topic on its day
        usedMinutes = effectiveDailyCap;
      }
      return scheduled;
    });

    const totalMinutes = steps.reduce((sum, s) => sum + s.minutes, 0);
    return {
      steps,
      studyDaysUsed: studyDay,
      deferredCount: 0,
      quality: {
        score: 100,
        status: "ready",
        blockers: [],
        warnings: [],
        stats: {
          availableStudyDays,
          studyDaysUsed: studyDay,
          scheduledMinutes: totalMinutes,
          deferredMinutes: 0,
          deferredSteps: 0,
          maxDailyLoadMinutes: options.customCapacity ? effectiveDailyCap : 0,
          maxSessionMinutes: options.customCapacity ? Math.min(90, effectiveDailyCap) : 45,
        },
      },
    };
  }

  // Daily / operational horizon (7 or 14 days)
  const start = new Date(options.startDate + "T12:00:00.000Z");
  const topicLimitPerDay = options.pace === "relaxed" ? 2 : options.pace === "intensive" ? 4 : 3;
  const effectiveDailyCap = Math.max(20, Math.floor(options.dailyMinutes * 0.85));

  let studyDayIndex = 0;
  let topicsUsedToday = 0;
  let minutesUsedToday = 0;
  let scheduledMinutes = 0;
  let deferredMinutes = 0;
  let deferredSteps = 0;
  const dayIndexesUsed = new Set<number>();
  const dayMinuteLoads = new Map<number, number>();

  const steps: PlanStep[] = ordered.map((item, sourceStepIndex) => {
    const existingDueAt = item.step.existingTask?.dueAt ? new Date(item.step.existingTask.dueAt) : null;
    if (existingDueAt && Number.isFinite(existingDueAt.getTime())) {
      const existingKey = getDateKeyInTimeZone(existingDueAt, "Africa/Cairo");
      const offset = Math.max(0, getCalendarDaysBetween(options.startDate, existingKey));
      const dueDate = new Date(start);
      dueDate.setUTCDate(dueDate.getUTCDate() + offset);
      const dayIdx = Math.max(1, Math.floor(offset / 7) * options.daysPerWeek + Math.min(options.daysPerWeek, offset % 7 + 1));
      dayIndexesUsed.add(dayIdx);
      scheduledMinutes += item.step.minutes;
      dayMinuteLoads.set(dayIdx, (dayMinuteLoads.get(dayIdx) ?? 0) + item.step.minutes);
      return {
        ...item.step,
        day: formatStudyDayAr(dueDate),
        scheduleState: "scheduled",
        dayIndex: dayIdx,
        dateOffsetDays: offset,
        sourceTitle: item.step.title,
        sourceStepIndex,
        segmentIndex: 1,
        segmentCount: 1,
      };
    }

    const isGate = Boolean(item.gateMeta?.gateForNodeId);
    const isHeavy = !isGate && (item.step.difficulty === "hard" || item.step.lessonSize === "large");

    if (options.customCapacity) {
      const mins = Math.max(15, item.step.minutes || 45);
      if (
        (minutesUsedToday > 0 && minutesUsedToday + mins > effectiveDailyCap)
        || (isHeavy && topicsUsedToday > 0)
      ) {
        studyDayIndex += 1;
        topicsUsedToday = 0;
        minutesUsedToday = 0;
      }
      if (studyDayIndex >= availableStudyDays) {
        deferredMinutes += mins;
        deferredSteps += 1;
        return {
          ...item.step,
          day: "بعد الفترة المحددة",
          scheduleState: "deferred",
          dayIndex: null,
          dateOffsetDays: null,
          scheduleNote: "تتجاوز السعة اليومية المتاحة داخل الأفق؛ أُجّلت تلقائيًا دون حذفها.",
          sourceTitle: item.step.title,
          sourceStepIndex,
          segmentIndex: 1,
          segmentCount: 1,
        };
      }
      const dayIdx = studyDayIndex + 1;
      const offset = getCalendarOffset(studyDayIndex, options.daysPerWeek);
      const dueDate = new Date(start);
      dueDate.setUTCDate(dueDate.getUTCDate() + offset);
      minutesUsedToday += mins;
      topicsUsedToday += 1;
      scheduledMinutes += mins;
      dayIndexesUsed.add(dayIdx);
      dayMinuteLoads.set(dayIdx, (dayMinuteLoads.get(dayIdx) ?? 0) + mins);
      if (isHeavy && studyDayIndex < availableStudyDays) {
        studyDayIndex += 1;
        topicsUsedToday = 0;
        minutesUsedToday = 0;
      }
      return {
        ...item.step,
        day: formatStudyDayAr(dueDate),
        scheduleState: "scheduled",
        dayIndex: dayIdx,
        dateOffsetDays: offset,
        sourceTitle: item.step.title,
        sourceStepIndex,
        segmentIndex: 1,
        segmentCount: 1,
      };
    }

    // Task-based topic scheduling (default: minutes = 0)
    // Keep a gate and its immediately following lesson on the same day when possible
    if (
      (topicsUsedToday >= topicLimitPerDay)
      || (isHeavy && topicsUsedToday > 0 && !ordered[sourceStepIndex - 1]?.gateMeta?.gateForNodeId)
    ) {
      studyDayIndex += 1;
      topicsUsedToday = 0;
    }
    if (studyDayIndex >= availableStudyDays) {
      deferredSteps += 1;
      return {
        ...item.step,
        minutes: 0,
        day: "بعد الفترة المحددة",
        scheduleState: "deferred",
        dayIndex: null,
        dateOffsetDays: null,
        scheduleNote: `لم تتسع نافذة ${options.horizonDays} أيام لهذه الخطوة وفق إيقاعك؛ احتُفظ بها للدورة التالية بدل تكديس الجدول.`,
        sourceTitle: item.step.title,
        sourceStepIndex,
        segmentIndex: 1,
        segmentCount: 1,
      };
    }
    const dayIdx = studyDayIndex + 1;
    const offset = getCalendarOffset(studyDayIndex, options.daysPerWeek);
    const dueDate = new Date(start);
    dueDate.setUTCDate(dueDate.getUTCDate() + offset);
    topicsUsedToday += isGate ? 0.5 : 1;
    dayIndexesUsed.add(dayIdx);
    if (isHeavy) {
      topicsUsedToday = topicLimitPerDay;
    }
    return {
      ...item.step,
      minutes: 0,
      day: formatStudyDayAr(dueDate),
      scheduleState: "scheduled",
      dayIndex: dayIdx,
      dateOffsetDays: offset,
      sourceTitle: item.step.title,
      sourceStepIndex,
      segmentIndex: 1,
      segmentCount: 1,
    };
  });

  const warnings: string[] = [];
  if (deferredSteps > 0) {
    warnings.push(`توجد ${deferredSteps} خطوات خارج نافذة ${options.horizonDays} أيام؛ احتُفظ بها دون ضغط الجدول.`);
  }
  const maxDailyLoadMinutes = dayMinuteLoads.size ? Math.max(...dayMinuteLoads.values()) : 0;
  const status: NonNullable<GeneratedPlan["quality"]>["status"] = deferredSteps > 0 ? "partial" : "ready";
  const scheduledCount = Math.max(0, steps.length - deferredSteps);
  const score = steps.length > 0
    ? Math.max(45, Math.min(100, Math.round((scheduledCount / steps.length) * 100) - (deferredSteps > 0 ? 5 : 0)))
    : 100;

  return {
    steps,
    studyDaysUsed: dayIndexesUsed.size,
    deferredCount: deferredSteps,
    quality: {
      score,
      status,
      blockers: [],
      warnings,
      stats: {
        availableStudyDays,
        studyDaysUsed: dayIndexesUsed.size,
        scheduledMinutes,
        deferredMinutes,
        deferredSteps,
        maxDailyLoadMinutes,
        maxSessionMinutes: options.customCapacity ? Math.min(90, effectiveDailyCap) : 45,
      },
    },
  };
}

/**
 * Deterministic Task-Based Academic Planner (Zero-Cost Local Engine).
 * Builds a strictly planSchema-valid GeneratedPlan grounded in official curriculum
 * branches, 7 canonical progress states, teacher gates, exam dates/scopes, and
 * existing open tasks — with zero external API keys and zero fabricated content.
 */
export function buildDeterministicAcademicPlan(input: DeterministicPlanInput): GeneratedPlan {
  const intelligence = loadCurriculumIntelligence();
  const planningMode = input.planningMode ?? "smart";
  const scope = input.scope ?? "daily";
  const pace = input.pace ?? "balanced";
  const horizonDays = input.horizonDays ?? 7;
  const now = input.now ?? new Date();
  const startDate = input.startDate ?? getDateKeyInTimeZone(now, "Africa/Cairo");

  const ctx = resolvePlanningContext(input);
  const profile = input.profile;
  const selection = ((profile?.selection && typeof profile.selection === "object")
    ? profile.selection
    : {}) as Record<string, any>;
  const legacyRequirements = (selection.teacherAccessRequirements ?? {}) as Record<string, string>;

  const existingTasks = input.existingTasks ?? [];
  const existingCurriculumTasks = input.existingCurriculumTasks ?? [];

  // Map existing tasks by nodeId (prefer todo over done)
  const existingTaskByNode = new Map<string, {
    id: number;
    title: string;
    status: "todo" | "done";
    confidence: "exact" | "strong";
    dueAt: string | null;
  }>();
  for (const item of existingCurriculumTasks) {
    const current = existingTaskByNode.get(item.nodeId);
    if (!current || (current.status === "done" && item.status === "todo")) {
      existingTaskByNode.set(item.nodeId, {
        id: item.taskId,
        title: item.taskTitle,
        status: item.status,
        confidence: item.confidence,
        dueAt: parseIsoDateOrNull(item.dueAt),
      });
    }
  }

  const openTasks = existingTasks
    .filter(task => task.status !== "done")
    .slice()
    .sort((a, b) => {
      const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
      const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
      if (aDue !== bDue) return aDue - bDue;
      const rank = (p?: string) => p === "high" ? 3 : p === "medium" ? 2 : 1;
      return rank(b.priority) - rank(a.priority);
    });

  // Match open existing tasks to eligible curriculum nodes if not already mapped
  const matchedOpenTaskIds = new Set<number>();
  for (const existing of existingTaskByNode.values()) {
    matchedOpenTaskIds.add(existing.id);
  }
  for (const task of openTasks) {
    if (matchedOpenTaskIds.has(task.id)) continue;
    const match = matchSIECheckpointTask(ctx.subjectIds, [task.title, task.notes ?? ""].join(" "));
    if (match && ctx.eligibleNodeIds.has(match.nodeId) && !existingTaskByNode.has(match.nodeId)) {
      existingTaskByNode.set(match.nodeId, {
        id: task.id,
        title: task.title,
        status: task.status,
        confidence: match.confidence,
        dueAt: parseIsoDateOrNull(task.dueAt),
      });
      matchedOpenTaskIds.add(task.id);
    }
  }

  // Track which open tasks match subject-level pre-lecture homework/exam gates
  const findExistingGateTask = (subjectId: string, subjectName: string, kind: "homework" | "exam") => {
    const keywordRegex = kind === "homework" ? /واجب|homework|assignment|تكليف/i : /امتحان|exam|قبل\s*المحاضرة/i;
    return openTasks.find(task => {
      if (matchedOpenTaskIds.has(task.id)) return false;
      const text = [task.title, task.notes ?? "", task.category ?? ""].join(" ");
      return keywordRegex.test(text) && (text.includes(subjectName) || text.includes(subjectId));
    });
  };

  const candidates: InternalCandidateStep[] = [];
  const gateInsertedForSubject = new Set<string>();
  const usedTitles = new Set<string>();

  // 1. Build lesson candidates + pre-lecture homework/exam gates
  for (const lesson of ctx.orderedEligibleLessons) {
    const gateConfig = ctx.subjectGates.get(lesson.subjectId);
    const curriculumMeta = intelligence.lessonMetaByNode.get(lesson.nodeId);
    const coreBranches = intelligence.coreBranchesBySubject.get(lesson.subjectId);
    const isUrgentExamNode = Boolean(
      ctx.urgentExam
      && ctx.urgentExam.subjectId === lesson.subjectId
      && (ctx.urgentExam.includedNodeIds.size > 0
        ? ctx.urgentExam.includedNodeIds.has(lesson.nodeId)
        : lesson.insideTeacherCoverage),
    );

    const needsHomeworkGate = Boolean(
      lesson.awaitingHomework
      || (
        gateConfig?.homeworkRequiredBeforeNextLecture === "yes"
        && lesson.isNextInBranch
        && !lesson.homeworkCompleted
        && !gateInsertedForSubject.has(lesson.subjectId + ":homework")
      ),
    );
    const needsExamGate = Boolean(
      lesson.awaitingExam
      || (
        gateConfig?.preLectureExamRequired === "yes"
        && lesson.isNextInBranch
        && !lesson.examPassed
        && !gateInsertedForSubject.has(lesson.subjectId + ":exam")
      ),
    );

    if (needsHomeworkGate) {
      gateInsertedForSubject.add(lesson.subjectId + ":homework");
      const matchedGateTask = findExistingGateTask(lesson.subjectId, lesson.subjectName, "homework");
      if (matchedGateTask) matchedOpenTaskIds.add(matchedGateTask.id);
      const gateTitle = matchedGateTask
        ? matchedGateTask.title.slice(0, 180)
        : buildGateTitle("homework", lesson.subjectName, lesson.title);
      usedTitles.add(normalizeText(gateTitle));
      candidates.push({
        subjectId: lesson.subjectId,
        branchId: lesson.branchId,
        curriculumIndex: lesson.curriculumIndex,
        band: isUrgentExamNode ? 0 : 1,
        score: 98,
        gateMeta: { gateForNodeId: lesson.nodeId, gateKind: "homework", subjectId: lesson.subjectId },
        step: {
          day: "",
          title: gateTitle,
          detail: matchedGateTask?.notes?.trim()
            ? matchedGateTask.notes.trim().slice(0, 1_200)
            : buildGateDetail("homework", lesson.subjectName, lesson.title, gateConfig?.teacherName),
          phaseId: "teacher_sync",
          minutes: ctx.customCapacity ? 30 : 0,
          category: `${lesson.subjectName} · متطلب ما قبل المحاضرة`,
          curriculumNodeIds: [],
          ...(matchedGateTask ? {
            existingTask: {
              id: matchedGateTask.id,
              title: matchedGateTask.title,
              status: matchedGateTask.status,
              confidence: "strong" as const,
              dueAt: parseIsoDateOrNull(matchedGateTask.dueAt),
            },
          } : {}),
          priority: "critical",
          difficulty: "unknown",
          lessonSize: "small",
          difficultyBasis: "unknown",
          difficultyConfidence: "low",
          priorityScore: 98,
          priorityReason: "واجب ما قبل المحاضرة مطلوب قبل الدرس التالي.",
          priorityEvidenceConfidence: "high",
          printedPageRange: undefined,
          sourcePages: [],
        },
      });
    }

    if (needsExamGate) {
      gateInsertedForSubject.add(lesson.subjectId + ":exam");
      const matchedGateTask = findExistingGateTask(lesson.subjectId, lesson.subjectName, "exam");
      if (matchedGateTask) matchedOpenTaskIds.add(matchedGateTask.id);
      const gateTitle = matchedGateTask
        ? matchedGateTask.title.slice(0, 180)
        : buildGateTitle("exam", lesson.subjectName, lesson.title);
      usedTitles.add(normalizeText(gateTitle));
      candidates.push({
        subjectId: lesson.subjectId,
        branchId: lesson.branchId,
        curriculumIndex: lesson.curriculumIndex,
        band: isUrgentExamNode ? 0 : 1,
        score: 97,
        gateMeta: { gateForNodeId: lesson.nodeId, gateKind: "exam", subjectId: lesson.subjectId },
        step: {
          day: "",
          title: gateTitle,
          detail: matchedGateTask?.notes?.trim()
            ? matchedGateTask.notes.trim().slice(0, 1_200)
            : buildGateDetail("exam", lesson.subjectName, lesson.title, gateConfig?.teacherName),
          phaseId: "teacher_sync",
          minutes: ctx.customCapacity ? 30 : 0,
          category: `${lesson.subjectName} · متطلب ما قبل المحاضرة`,
          curriculumNodeIds: [],
          ...(matchedGateTask ? {
            existingTask: {
              id: matchedGateTask.id,
              title: matchedGateTask.title,
              status: matchedGateTask.status,
              confidence: "strong" as const,
              dueAt: parseIsoDateOrNull(matchedGateTask.dueAt),
            },
          } : {}),
          priority: "critical",
          difficulty: "unknown",
          lessonSize: "small",
          difficultyBasis: "unknown",
          difficultyConfidence: "low",
          priorityScore: 97,
          priorityReason: "امتحان ما قبل المحاضرة مطلوب قبل متابعة الدرس التالي.",
          priorityEvidenceConfidence: "high",
          printedPageRange: undefined,
          sourcePages: [],
        },
      });
    }

    const existingLinked = existingTaskByNode.get(lesson.nodeId);
    const focusWeight = resolveStudentFocusWeight(lesson.subjectId, lesson.branchId, lesson.title, Boolean(existingLinked));
    const isReviewLater = lesson.learningState === "watched_only" || lesson.learningState === "needs_review";
    const phaseId: PlanStep["phaseId"] = isUrgentExamNode
      ? "exam_focus"
      : isReviewLater
        ? "review_later"
        : lesson.teacherSelected && lesson.hasTeacherSchedule && focusWeight >= 1
          ? "teacher_sync"
          : "steady";

    const difficulty = lesson.studentDifficulty !== "unknown"
      ? lesson.studentDifficulty
      : curriculumMeta?.difficulty ?? "unknown";
    const difficultyBasis: PlanStep["difficultyBasis"] = lesson.studentDifficulty !== "unknown"
      ? "student_report"
      : curriculumMeta && curriculumMeta.difficulty !== "unknown"
        ? "curriculum_profile"
        : "unknown";
    const difficultyConfidence: PlanStep["difficultyConfidence"] = lesson.studentDifficulty !== "unknown"
      ? "high"
      : curriculumMeta?.difficultyConfidence ?? "low";
    const lessonSize = curriculumMeta?.size ?? "unknown";

    const priorityScore = computePriorityScore(lesson, planningMode, coreBranches, isUrgentExamNode);
    const priority: PlanStep["priority"] = isUrgentExamNode
      ? "critical"
      : lesson.isBlocked
        ? "high"
        : priorityScore >= 86
          ? "critical"
          : priorityScore >= 70
            ? "high"
            : priorityScore >= 48
              ? "medium"
              : "low";

    let detail = "";
    if (lesson.isBlocked) {
      detail = `هذا الدرس متوقف حاليًا${lesson.blockerReason ? ` (${lesson.blockerReason})` : ""}. عالج سبب التوقف أو راجع المدرس أولًا قبل الانتقال إلى موضوعات لاحقة.`;
    } else if (isUrgentExamNode && ctx.urgentExam) {
      const scopeDesc = ctx.urgentExam.scopeSource === "school_confirmed"
        ? "نطاق مؤكد من المدرسة"
        : ctx.urgentExam.includedNodeIds.size > 0
          ? "نطاق حدده الطالب بنفسه"
          : "متراكم المادة المتاح";
      detail = `ضمن ${scopeDesc} لامتحان ${ctx.urgentExam.subjectName} بتاريخ ${ctx.urgentExam.date}. راجع الشرح والمصدر المرتبط وحدّث حالة الدرس فور الاستعداد.`;
    } else if (lesson.learningState === "not_watched") {
      detail = "لم تشاهد شرح هذا الدرس بعد. ابدأ بمتابعة شرح المدرس، ثم اقرأه من المصدر ولخّصه لنفسك وسجّل تقدمك.";
    } else if (lesson.learningState === "watched_only") {
      detail = "شاهدت شرح هذا الدرس بالفعل لكنك لم تسجل مذاكرته بعد. ارجع للمصدر وذاكره بدون إعادة مشاهدة الشرح الكامل.";
    } else if (lesson.learningState === "needs_review") {
      detail = "ذاكرت هذا الدرس من قبل وسجلت أنه يحتاج مراجعة. ثبّت النقاط الأساسية من المصدر بعد إنهاء الدروس غير المشاهدة.";
    } else {
      detail = "حالة هذا الدرس غير مؤكدة في سجلك؛ راجع موضعك الفعلي فيه مع المدرس وحدّث الحالة قبل الانتقال للدرس التالي.";
    }

    const legacyReq = legacyRequirements[lesson.subjectId];
    const hwPolicy = gateConfig?.homeworkPolicy ?? "unknown";
    const hwReq = gateConfig?.homeworkRequiredBeforeNextLecture
      ?? (legacyReq === "homework_and_exam" || legacyReq === "homework_only" ? "yes" : "unknown");
    const exReq = gateConfig?.preLectureExamRequired
      ?? (legacyReq === "homework_and_exam" || legacyReq === "exam_only" ? "yes" : "unknown");

    const title = lesson.learningState === "not_recorded" && !lesson.explicitlyReported && !existingLinked
      ? `${lesson.subjectName} — ${lesson.branchTitle} — تأكيد موضع: ${lesson.title}`
      : `${lesson.subjectName} — ${lesson.branchTitle} — ${lesson.title}`;
    usedTitles.add(normalizeText(title));

    const band = isUrgentExamNode
      ? 0
      : planningMode === "backlog"
        ? (lesson.insideTeacherCoverage || lesson.isBlocked ? 1 : getPlannerLearningStatePriority(lesson.learningState) + 2)
        : planningMode === "teacher_sync"
          ? (lesson.hasTeacherSchedule && lesson.learningState === "not_watched" ? 1 : getPlannerLearningStatePriority(lesson.learningState) + 2)
          : getPlannerLearningStatePriority(lesson.learningState) + 1;

    candidates.push({
      subjectId: lesson.subjectId,
      branchId: lesson.branchId,
      curriculumIndex: lesson.curriculumIndex,
      band,
      score: priorityScore,
      step: {
        day: "",
        title: title.slice(0, 180),
        detail: detail.slice(0, 1_200),
        phaseId,
        ...(isUrgentExamNode && ctx.urgentExam ? { examFocus: true, examFocusDate: ctx.urgentExam.date } : {}),
        ...(lesson.learningState === "not_watched" || lesson.learningState === "not_recorded"
          ? {
              studyMethod: buildLessonStudyMethod({
                homeworkPolicy: hwPolicy,
                homeworkRequiredBeforeNextLecture: hwReq,
                preLectureExamRequired: exReq,
              }),
            }
          : {}),
        minutes: ctx.customCapacity ? estimateCustomStepMinutes(lesson, curriculumMeta) : 0,
        category: `${lesson.subjectName} · ${lesson.branchTitle}`.slice(0, 80),
        curriculumNodeIds: [lesson.nodeId],
        ...(existingLinked ? { existingTask: existingLinked } : {}),
        priority,
        difficulty,
        lessonSize,
        difficultyBasis,
        difficultyConfidence,
        priorityScore,
        priorityReason: lesson.isBlocked
          ? "درس متوقف يحتاج إزالة العائق المسجل."
          : isUrgentExamNode
            ? "ضمن أولوية الامتحان الأقرب."
            : lesson.insideTeacherCoverage
              ? "داخل الفجوة بين تقدم الطالب وموضع المدرس."
              : "مرتب حسب حالة التعلم وتسلسل المنهج.",
        priorityEvidenceConfidence: lesson.explicitlyReported || lesson.insideTeacherCoverage ? "high" : "medium",
        printedPageRange: curriculumMeta?.pages,
        sourcePages: [],
      },
    });
  }

  // 2. Add remaining open existing tasks without duplicating any task or curriculum node
  for (const task of openTasks) {
    if (matchedOpenTaskIds.has(task.id)) continue;
    const normalizedTaskTitle = normalizeText(task.title);
    if (normalizedTaskTitle && usedTitles.has(normalizedTaskTitle)) continue;
    matchedOpenTaskIds.add(task.id);
    if (normalizedTaskTitle) usedTitles.add(normalizedTaskTitle);

    const dueAtIso = parseIsoDateOrNull(task.dueAt);
    const isOverdue = Boolean(dueAtIso && getDateKeyInTimeZone(new Date(dueAtIso), "Africa/Cairo") < startDate);
    const baseScore = isOverdue ? 90 : task.priority === "high" ? 82 : task.priority === "medium" ? 62 : 42;
    candidates.push({
      curriculumIndex: Number.MAX_SAFE_INTEGER,
      band: planningMode === "backlog" ? 1 : isOverdue ? 1 : 2,
      score: baseScore,
      step: {
        day: "",
        title: task.title.slice(0, 180),
        detail: task.notes?.trim()
          ? task.notes.trim().slice(0, 1_200)
          : "مهمة مسجلة بالفعل في قائمتك؛ نفّذ المطلوب فيها كما سُجل دون إنشاء نسخة مكررة.",
        phaseId: "backlog",
        minutes: ctx.customCapacity ? 30 : 0,
        category: (task.category || "التزامات قائمة").slice(0, 80),
        curriculumNodeIds: [],
        existingTask: {
          id: task.id,
          title: task.title,
          status: task.status,
          confidence: "exact",
          dueAt: dueAtIso,
        },
        priority: isOverdue ? "high" : (task.priority ?? "medium"),
        difficulty: "unknown",
        lessonSize: "unknown",
        difficultyBasis: "unknown",
        difficultyConfidence: "low",
        priorityScore: baseScore,
        priorityReason: isOverdue ? "مهمة مفتوحة متأخرة عن موعدها." : "التزام مفتوح مسجل في قائمة مهامك.",
        priorityEvidenceConfidence: "high",
        printedPageRange: undefined,
        sourcePages: [],
      },
    });
  }

  // 3. Fallback when neither curriculum lessons nor open tasks exist (e.g., no profile yet)
  if (candidates.length === 0) {
    const promptPreview = (input.prompt ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
    const hasSubjects = ctx.subjectIds.length > 0;
    const title = hasSubjects
      ? "مراجعة وتحديث مواضع التقدم في المواد المختارة"
      : "إعداد الملف الدراسي وتحديد المواد المختارة";
    const detail = hasSubjects
      ? `لا تتوفر دروس مؤهلة منشورة حاليًا للمواد المختارة (${ctx.unavailableCurriculumSubjects.join("، ") || "المواد المسجلة"})؛ تأكد من تسجيل مواضع المنهج أو إضافة مهام المدرس الخاصة بك.${promptPreview ? ` هدف الطلب: ${promptPreview}` : ""}`
      : `أكمل تحديد المواد والنظام التعليمي في ملفك الدراسي ليبني المخطط الحتمي خطة مرتبطة بفهرس المنهج.${promptPreview ? ` طلبك: ${promptPreview}` : ""}`;
    candidates.push({
      curriculumIndex: 0,
      band: 1,
      score: 75,
      step: {
        day: "",
        title: title.slice(0, 180),
        detail: detail.slice(0, 1_200),
        phaseId: "steady",
        minutes: ctx.customCapacity ? 30 : 0,
        category: "تنظيم الدراسة",
        curriculumNodeIds: [],
        priority: "high",
        difficulty: "unknown",
        lessonSize: "unknown",
        difficultyBasis: "unknown",
        difficultyConfidence: "low",
        priorityScore: 75,
        priorityReason: "خطوة تأسيسية لعدم توفر نقاط منهج مؤهلة أو مهام مفتوحة بعد.",
        priorityEvidenceConfidence: "medium",
        printedPageRange: undefined,
        sourcePages: [],
      },
    });
  }

  // 4. Sort by band, subject interleaving, score, then preserve topological curriculum prerequisites
  const bandOrdered: InternalCandidateStep[] = [];
  const bands = [...new Set(candidates.map(c => c.band))].sort((a, b) => a - b);
  for (const band of bands) {
    const group = candidates.filter(c => c.band === band);
    // Keep gates attached to their subjects/curriculum index while interleaving across subjects
    group.sort((a, b) => {
      if (a.gateMeta?.gateForNodeId && a.gateMeta.gateForNodeId === b.step.curriculumNodeIds[0]) return -1;
      if (b.gateMeta?.gateForNodeId && b.gateMeta.gateForNodeId === a.step.curriculumNodeIds[0]) return 1;
      return b.score - a.score || a.curriculumIndex - b.curriculumIndex;
    });
    if (ctx.subjectIds.length > 1) {
      const queues = new Map<string, InternalCandidateStep[]>();
      const unlinked: InternalCandidateStep[] = [];
      for (const sid of ctx.subjectIds) queues.set(sid, []);
      for (const item of group) {
        if (item.subjectId && queues.has(item.subjectId)) queues.get(item.subjectId)!.push(item);
        else unlinked.push(item);
      }
      let pushed = true;
      while (pushed) {
        pushed = false;
        for (const sid of ctx.subjectIds) {
          const q = queues.get(sid)!;
          if (!q.length) continue;
          const next = q.shift()!;
          bandOrdered.push(next);
          // If we just pushed a pre-lecture gate, immediately push its target lesson too if in same band
          if (next.gateMeta?.gateForNodeId) {
            const targetIdx = q.findIndex(item => item.step.curriculumNodeIds.includes(next.gateMeta!.gateForNodeId!));
            if (targetIdx >= 0) {
              bandOrdered.push(...q.splice(targetIdx, 1));
            }
          }
          pushed = true;
        }
      }
      bandOrdered.push(...unlinked);
    } else {
      bandOrdered.push(...group);
    }
  }

  const dependencyOrdered = orderCandidatesByDependenciesAndGates(
    bandOrdered,
    intelligence.dependencyEdges,
  );

  // 5. Schedule across days / weeks
  const scheduled = scheduleDeterministicSteps(dependencyOrdered, {
    scope,
    pace,
    horizonDays,
    daysPerWeek: ctx.daysPerWeek,
    startDate,
    customCapacity: ctx.customCapacity,
    dailyMinutes: ctx.dailyMinutes,
  });

  const honestNotices: string[] = [
    "تم إنشاء هذه الخطة عبر محرك التخطيط الأكاديمي الحتمي المحلي (بدون استدعاء نماذج ذكاء اصطناعي خارجية لعدم تفعيل مفاتيحها).",
  ];
  if (!ctx.customCapacity) {
    honestNotices.push("الجدول يعتمد على التخطيط بالمهام والموضوعات (بدون فرض ساعات يومية).");
  }
  if (ctx.unavailableCurriculumSubjects.length > 0) {
    honestNotices.push(`مواد دون فهرس محمّل حاليًا: ${ctx.unavailableCurriculumSubjects.join("، ")}.`);
  }
  if (ctx.unknownFrontierSubjects.length > 0) {
    honestNotices.push(`مواد تحتاج تأكيد موضع الطالب: ${ctx.unknownFrontierSubjects.join("، ")}.`);
  }
  if (gateInsertedForSubject.size > 0) {
    honestNotices.push("أُدرجت متطلبات ما قبل المحاضرة (واجب/امتحان المدرس) قبل الدروس المعنية.");
  }

  const summary = honestNotices.join(" ").slice(0, 1_500);
  const title = scope === "annual" ? "الخطة السنوية 2026–2027" : "خطة المذاكرة";
  const durationLabel = scope === "annual"
    ? `${Math.max(1, Math.ceil(scheduled.studyDaysUsed / ctx.daysPerWeek))} أسبوعًا دراسيًا · ${scheduled.steps.length} خطوة`
    : `${scheduled.steps.length} خطوة على ${Math.max(1, scheduled.studyDaysUsed)} يوم دراسة${scheduled.deferredCount > 0 ? ` · ${scheduled.deferredCount} مؤجلة` : ""}`;

  const stepsByPhase = {
    exam_focus: scheduled.steps.filter(s => s.phaseId === "exam_focus"),
    teacher_sync: scheduled.steps.filter(s => s.phaseId === "teacher_sync"),
    steady: scheduled.steps.filter(s => s.phaseId === "steady" || !s.phaseId),
    backlog: scheduled.steps.filter(s => s.phaseId === "backlog"),
    review_later: scheduled.steps.filter(s => s.phaseId === "review_later"),
  };

  const executionStrategy: NonNullable<GeneratedPlan["executionStrategy"]> = {
    objective: stepsByPhase.exam_focus.length
      ? "الاستعداد أولًا لنطاق الامتحان الأقرب، ثم استكمال متطلبات المدرس والدروس غير المشاهدة."
      : "الالتزام بمتطلبات ما قبل المحاضرة ثم الدروس الجديدة غير المشاهدة والالتزامات المفتوحة، وتأجيل المراجعات لما بعدها.",
    rationale: "بُنيت الأولويات حتميًا من فهرس المنهج الرسمي وحالات الدروس السبعة ومتطلبات المدرسين الفعلية دون اختراع محتوى أو اختبارات.",
    phases: [
      {
        id: "exam_focus",
        title: "1. أولوية الامتحان الأقرب",
        purpose: stepsByPhase.exam_focus.length ? "مراجعة الموضوعات المحددة للامتحان القريب." : "لا يوجد امتحان قريب خلال 24 ساعة.",
        actions: stepsByPhase.exam_focus.length ? ["مراجعة دروس النطاق المسجل", "تحديث جاهزية كل درس"] : ["متابعة المسار الدراسي المعتاد"],
        completionCriteria: "مراجعة جميع موضوعات النطاق المحفوظ.",
      },
      {
        id: "teacher_sync",
        title: "2. متطلبات المدرس ومواكبة الحصص",
        purpose: "إتمام واجبات وامتحانات ما قبل المحاضرة قبل الدروس الجديدة المرتبطة بمواعيد المدرسين.",
        actions: stepsByPhase.teacher_sync.length ? ["إتمام متطلب ما قبل المحاضرة أولًا", "دراسة الدرس المرتبط بالموعد"] : ["تحديث مواعيد وجدول المدرس عند التوفر"],
        completionCriteria: "إتمام الواجب أو الامتحان المطلوب وتحديث موضع الحضور.",
      },
      {
        id: "steady",
        title: "3. الدروس الجديدة غير المشاهدة",
        purpose: "استكمال الدروس حسب تسلسل المنهج والمتطلبات السابقة دون تكرار الدروس المكتملة.",
        actions: ["متابعة شرح المدرس", "قراءة المصدر والتلخيص الذاتي"],
        completionCriteria: "تحديث حالة الدرس بعد المذاكرة الفعلية.",
      },
      {
        id: "backlog",
        title: "4. الالتزامات والمهام المفتوحة",
        purpose: "تنفيذ المهام المفتوحة المسجلة مسبقًا مع ربطها دون تكرار.",
        actions: ["إنهاء المهام الأقرب موعدًا", "عدم إنشاء مهام مكررة"],
        completionCriteria: "تسجيل إكمال كل مهمة بعد تنفيذها.",
      },
      {
        id: "review_later",
        title: "5. المذاكرة بعد الشرح والمراجعات المؤجلة",
        purpose: "تثبيت الدروس المشاهدة فقط أو المحتاجة للمراجعة بعد إنهاء الدروس غير المشاهدة.",
        actions: ["الرجوع للمصدر بدون إعادة الشرح الكامل", "مراجعة النقاط الصعبة"],
        completionCriteria: "تأكيد الفهم وتحديث حالة الدرس إلى مكتمل.",
      },
    ],
  };

  const candidatePlan = {
    title,
    summary,
    executionStrategy,
    durationLabel: durationLabel.slice(0, 100),
    steps: scheduled.steps,
    quality: scheduled.quality,
    habits: [
      {
        title: "تحديث حالة كل درس فور إنهائه",
        cue: "بعد إكمال متابعة الشرح أو المذاكرة من المصدر",
      },
    ],
  };

  return deterministicPlanSchema.parse(candidatePlan);
}

/**
 * Verifies Section 8 integrity invariants against a snapshot (supports
 * PlannerProgressSnapshot, StudentOperationalSnapshot, or lightweight test snapshots).
 */
export function validatePlanIntegrity(
  plan: GeneratedPlan,
  snapshot?: unknown,
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];
  const intelligence = loadCurriculumIntelligence();

  if (!plan || !Array.isArray(plan.steps) || plan.steps.length === 0) {
    violations.push("الخطة لا تحتوي على أي خطوات صالحة.");
    return { valid: false, violations };
  }

  // Extract completed nodes, valid catalog nodes, and gate expectations from snapshot
  const completedNodeIds = new Set<string>();
  const completedTitles: Array<{ nodeId: string; title: string }> = [];
  const validSubjectIds = new Set<string>();
  const gateRequiredBySubject = new Map<string, { homework: boolean; exam: boolean }>();
  const gatedNodeIds = new Set<string>();

  if (isPlannerProgressSnapshotShape(snapshot)) {
    for (const id of snapshot.completedNodeIds) completedNodeIds.add(id);
    for (const choice of snapshot.completedChoices ?? []) {
      completedTitles.push({ nodeId: choice.nodeId, title: choice.title });
    }
    for (const key of snapshot.branches.keys()) {
      const subjectId = key.split(":")[0];
      if (subjectId) validSubjectIds.add(subjectId);
    }
  } else if (isOperationalSnapshotShape(snapshot)) {
    for (const subj of snapshot.subjects) {
      validSubjectIds.add(subj.subjectId);
      const hwReq = subj.homeworkRequiredBeforeNextLecture === "yes";
      const exReq = subj.preLectureExamRequired === "yes";
      if (hwReq || exReq) {
        gateRequiredBySubject.set(subj.subjectId, { homework: hwReq, exam: exReq });
      }
      for (const branch of subj.branches ?? []) {
        for (const lesson of branch.lessons ?? []) {
          if (
            isCanonicalLessonComplete(lesson.canonicalState)
            || (lesson.legacyState && isStudentLessonStudyComplete(lesson.legacyState))
          ) {
            completedNodeIds.add(lesson.nodeId);
            completedTitles.push({ nodeId: lesson.nodeId, title: lesson.title });
          }
          if (
            (lesson.canonicalState === "awaiting_homework" || lesson.awaitingHomework)
            && !lesson.homeworkCompleted
          ) {
            gatedNodeIds.add(lesson.nodeId);
          }
          if (
            (lesson.canonicalState === "awaiting_exam" || lesson.awaitingExam)
            && !lesson.examPassed
          ) {
            gatedNodeIds.add(lesson.nodeId);
          }
        }
      }
    }
  } else if (snapshot && typeof snapshot === "object") {
    const raw = snapshot as Record<string, any>;
    if (raw.completedNodeIds instanceof Set || Array.isArray(raw.completedNodeIds)) {
      for (const id of raw.completedNodeIds) completedNodeIds.add(String(id));
    }
    if (Array.isArray(raw.subjectIds)) {
      for (const sid of raw.subjectIds) validSubjectIds.add(String(sid));
    }
    if (Array.isArray(raw.completedChoices)) {
      for (const item of raw.completedChoices) {
        if (item?.nodeId && item?.title) completedTitles.push({ nodeId: String(item.nodeId), title: String(item.title) });
      }
    }
  }

  const validCatalogNodes = new Set<string>();
  const nodeToSubject = new Map<string, string>();
  for (const subjectId of validSubjectIds) {
    for (const branch of getPlanningBranches(subjectId)) {
      for (const c of branch.choices) {
        validCatalogNodes.add(c.nodeId);
        nodeToSubject.set(c.nodeId, subjectId);
      }
    }
    for (const c of getSIECheckpointChoices(subjectId)) {
      validCatalogNodes.add(c.nodeId);
      nodeToSubject.set(c.nodeId, subjectId);
    }
  }

  const seenTaskIds = new Set<number>();
  const seenNodeIds = new Set<string>();
  const seenTitleKeys = new Set<string>();
  const nodeStepIndex = new Map<string, number>();

  plan.steps.forEach((step, index) => {
    // 1. Assessment prohibition
    const categoryLower = step.category.trim().toLocaleLowerCase("ar");
    const stepText = [step.title, step.detail, step.category].join(" ");
    if (
      PROHIBITED_ASSESSMENT_CATEGORIES.has(categoryLower)
      || GENERATED_ASSESSMENT_PATTERNS.some(pattern => pattern.test(stepText))
    ) {
      violations.push(`الخطوة «${step.title}» تحتوي على اختبار أو تقييم منشأ من النظام.`);
    }

    // 2. Duplicate task ID check
    if (step.existingTask?.id) {
      if (seenTaskIds.has(step.existingTask.id)) {
        violations.push(`تكرار المهمة الموجودة رقم ${step.existingTask.id} («${step.title}»).`);
      }
      seenTaskIds.add(step.existingTask.id);
    }

    // 3. Duplicate non-split step title check
    const isSplitSegment = typeof step.segmentIndex === "number" && typeof step.segmentCount === "number" && step.segmentCount > 1;
    if (!isSplitSegment) {
      const titleKey = normalizeText(step.title) + "::" + normalizeText(step.category);
      if (seenTitleKeys.has(titleKey)) {
        violations.push(`توجد خطوة مكررة بالعنوان والتصنيف نفسيهما: «${step.title}».`);
      }
      seenTitleKeys.add(titleKey);
    }

    // 4. Completed curriculum exclusion + valid node check + duplicate node check
    const nodeIds = step.curriculumNodeIds ?? [];
    for (const nodeId of nodeIds) {
      if (completedNodeIds.has(nodeId)) {
        violations.push(`أعيدت جدولة درس مكتمل بالفعل (${nodeId}) في خطوة «${step.title}».`);
      }
      if (validCatalogNodes.size > 0 && !validCatalogNodes.has(nodeId)) {
        violations.push(`معرف منهج غير معروف أو لا يتبع مواد الطالب: ${nodeId}.`);
      }
      if (seenNodeIds.has(nodeId)) {
        violations.push(`تكرار معرف المنهج ${nodeId} في أكثر من خطوة.`);
      }
      seenNodeIds.add(nodeId);
      nodeStepIndex.set(nodeId, index);
    }

    // Check subtasks too
    for (const sub of step.subtasks ?? []) {
      for (const nodeId of sub.curriculumNodeIds ?? []) {
        if (completedNodeIds.has(nodeId)) {
          violations.push(`أعيدت جدولة درس مكتمل (${nodeId}) داخل خطوة فرعية في «${step.title}».`);
        }
      }
    }

    if (nodeIds.length === 0 && !step.existingTask) {
      for (const completed of completedTitles) {
        if (mentionsLessonTitle(step.title + " " + step.detail, completed.title)) {
          violations.push(`الخطوة «${step.title}» تشير إلى الدرس المكتمل «${completed.title}».`);
        }
      }
    }
  });

  // 5. Prerequisite dependency ordering check
  for (const edge of intelligence.dependencyEdges) {
    if (edge.relationType === "same_unit_context") continue;
    const fromIdx = nodeStepIndex.get(edge.fromNodeId);
    const toIdx = nodeStepIndex.get(edge.toNodeId);
    if (fromIdx !== undefined && toIdx !== undefined && fromIdx > toIdx) {
      violations.push(
        `الخطوة المعتمدة على متطلب سابق (${edge.toNodeId}) جاءت قبل متطلبها (${edge.fromNodeId}).`,
      );
    }
  }

  // 6. Pre-lecture homework / exam gate check
  const isGateStepForSubject = (step: PlanStep, subjectId: string) => {
    const subjectName = getSIESubject(subjectId)?.nameAr ?? subjectId;
    const text = [step.title, step.detail, step.category].join(" ");
    const isGateLike = step.category.includes("متطلب")
      || step.phaseId === "teacher_sync" && /متطلب|واجب|امتحان/i.test(text);
    return isGateLike && (text.includes(subjectName) || text.includes(subjectId));
  };

  for (const [subjectId, req] of gateRequiredBySubject) {
    if (!req.homework && !req.exam) continue;
    const firstSubjectLessonIdx = plan.steps.findIndex(step =>
      (step.curriculumNodeIds ?? []).some(id => nodeToSubject.get(id) === subjectId)
    );
    if (firstSubjectLessonIdx < 0) continue;
    const hasPriorGate = plan.steps
      .slice(0, firstSubjectLessonIdx)
      .some(step => isGateStepForSubject(step, subjectId));
    if (!hasPriorGate) {
      violations.push(`يفتقد مسار ${getSIESubject(subjectId)?.nameAr ?? subjectId} مهمة متطلب ما قبل المحاضرة قبل الدرس التالي.`);
    }
  }

  for (const gatedNodeId of gatedNodeIds) {
    const lessonIdx = nodeStepIndex.get(gatedNodeId);
    if (lessonIdx === undefined) continue;
    const subjectId = nodeToSubject.get(gatedNodeId);
    if (!subjectId) continue;
    const hasPriorGate = plan.steps
      .slice(0, lessonIdx)
      .some(step => isGateStepForSubject(step, subjectId));
    if (!hasPriorGate) {
      violations.push(`الدرس ${gatedNodeId} في انتظار واجب/امتحان قبل المحاضرة دون إدراج بوابة مسبقة قبله.`);
    }
  }

  return { valid: violations.length === 0, violations };
}
