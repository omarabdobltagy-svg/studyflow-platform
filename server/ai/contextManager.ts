import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import {
  guardianShareSettings,
  lessonProgressRecords,
  teacherCourseFacts,
} from "../../drizzle/schema";
import {
  getCairoMonthlyExamCompletionKey,
  getCairoSecondYearBaccalaureateExams,
} from "../../shared/cairo-baccalaureate-exam-calendar";
import { getDateKeyInTimeZone } from "../../shared/date-time";
import { getMonthlyExamScopeRecord } from "../../shared/monthly-exam-scope";
import {
  getSIESubject,
  getSIEStudentVisibleBranches,
  getSIETeacher,
  matchSIECheckpointTask,
  normalizeSIECheckpointFrontier,
} from "../../shared/sie-catalog";
import {
  getEffectiveStudentLessonState,
  isCanonicalLessonProgressState,
  isStudentLessonState,
  toCanonicalLessonProgressState,
  toLegacyStudentLessonState,
  type CanonicalLessonProgressState,
  type StudentLessonState,
} from "../../shared/sie-lesson-state";
import {
  getDb,
  getLatestAiPlanByPromptPrefix,
  getStudentProfile,
  listCalendarEvents,
  listTasks,
} from "../db";
import { getCuratedTeacherDeliveryFacts } from "../teacher-course-research";

type PolicyTriState = "yes" | "no" | "varies" | "unknown";

export type StudentOperationalLessonSnapshot = {
  nodeId: string;
  title: string;
  canonicalState: CanonicalLessonProgressState;
  legacyState: StudentLessonState;
  blocked: boolean;
  blockerReason: string | null;
  awaitingHomework: boolean;
  awaitingExam: boolean;
  masteryConfirmed: boolean;
  prerequisiteNodeIds: string[];
};

export type StudentOperationalBranchSnapshot = {
  branchId: string;
  branchTitle: string;
  lessons: StudentOperationalLessonSnapshot[];
};

export type StudentOperationalSubjectSnapshot = {
  subjectId: string;
  nameAr: string;
  teacherId: string | null;
  teacherName: string | null;
  deliveryModes: Array<"center" | "online">;
  homeworkPolicy: PolicyTriState;
  homeworkRequiredBeforeNextLecture: PolicyTriState;
  preLectureExamRequired: PolicyTriState;
  scheduleSlots: Array<{ dayOfWeek: number; startTime: string; confirmed: boolean }>;
  branches: StudentOperationalBranchSnapshot[];
};

export type StudentOperationalTaskItem = {
  id: number;
  title: string;
  category: string;
  priority: "low" | "medium" | "high";
  status: "todo" | "done";
  dueAt: string | null;
  dueDateKey: string | null;
  estimatedMinutes: number | null;
  goalId: number | null;
  isOverdue: boolean;
  matchedSubjectId: string | null;
  matchedNodeId: string | null;
};

export type StudentOperationalExamItem = {
  subjectId?: string;
  title: string;
  dateKey: string;
  status: "confirmed" | "estimated";
  scopeDefined: boolean;
  includedNodeIds: string[];
};

export type StudentOperationalSnapshot = {
  userId: number;
  capturedAt: string;
  studentName: string;
  educationSystem: string;
  gradeYear: string;
  track: string;
  subjectIds: string[];
  planningMode: "task_based" | "custom_capacity";
  customDailyMinutes: number | null;
  subjects: StudentOperationalSubjectSnapshot[];
  openTasks: StudentOperationalTaskItem[];
  completedTaskCount: number;
  overdueTasks: StudentOperationalTaskItem[];
  upcomingExams: StudentOperationalExamItem[];
  activePlanSummary: {
    hasPlan: boolean;
    title?: string;
    stepCount: number;
    deferredCount: number;
  };
};

export type GuardianSafeSummary = {
  userId: number;
  enabled: boolean;
  guardianLabel: string;
  capturedAt: string;
  privacyPolicyNoteAr: string;
  studentFirstName: string | null;
  educationSystem: string | null;
  gradeYear: string | null;
  track: string | null;
  taskCompletion: {
    openCount: number;
    completedCount: number;
    overdueCount: number;
  } | null;
  examDates: Array<{
    subjectId: string | null;
    title: string;
    dateKey: string;
    status: "confirmed" | "estimated";
    scopeDefined: boolean;
  }> | null;
  curriculumProgress: Array<{
    subjectId: string;
    nameAr: string;
    totalLessons: number;
    completedLessons: number;
    inProgressLessons: number;
    blockedLessons: number;
    awaitingGateLessons: number;
  }> | null;
  scheduleConsistency: {
    hasActivePlan: boolean;
    activePlanSteps: number;
    deferredSteps: number;
    scheduledSubjectsCount: number;
    totalWeeklySlots: number;
  } | null;
};

type DependencyEdge = {
  subjectId: string;
  fromNodeId: string;
  toNodeId: string;
  relationType: string;
};

let cachedDependencyEdges: DependencyEdge[] | null = null;

function loadPrerequisiteEdges(): DependencyEdge[] {
  if (cachedDependencyEdges) return cachedDependencyEdges;
  const candidatePaths = [
    join(process.cwd(), "server", "curriculum-data", "curriculum-intelligence-part1.json"),
    resolve(import.meta.dirname, "..", "curriculum-data", "curriculum-intelligence-part1.json"),
  ];
  for (const filePath of candidatePaths) {
    try {
      if (!existsSync(filePath)) continue;
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as {
        dependencyGraph?: { edges?: DependencyEdge[] };
      };
      if (Array.isArray(parsed?.dependencyGraph?.edges)) {
        cachedDependencyEdges = parsed.dependencyGraph.edges;
        return cachedDependencyEdges;
      }
    } catch {
      // Fall back to empty dependency edges if manifest is unreadable.
    }
  }
  cachedDependencyEdges = [];
  return cachedDependencyEdges;
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toPolicyTriState(value: unknown): PolicyTriState {
  return value === "yes" || value === "no" || value === "varies" ? value : "unknown";
}

function resolveAccessGateTriState(
  explicitValue: unknown,
  accessRequirement: unknown,
  gateKind: "homework" | "exam",
  factValue: unknown,
): PolicyTriState {
  const explicit = toPolicyTriState(explicitValue);
  if (explicit !== "unknown") return explicit;
  if (gateKind === "homework") {
    if (accessRequirement === "homework_and_exam" || accessRequirement === "homework_only") return "yes";
    if (accessRequirement === "exam_only" || accessRequirement === "none") return "no";
  } else {
    if (accessRequirement === "homework_and_exam" || accessRequirement === "exam_only") return "yes";
    if (accessRequirement === "homework_only" || accessRequirement === "none") return "no";
  }
  return toPolicyTriState(factValue);
}

function toFirstNameOnly(fullName: string): string | null {
  const trimmed = fullName.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0] || null;
}

export type AssembleSnapshotInput = {
  userId: number;
  now?: Date;
  profile: {
    studentName?: string | null;
    educationSystem?: string | null;
    gradeYear?: string | null;
    track?: string | null;
    subjectIds?: string[] | null;
    teacherSelections?: Record<string, string> | null;
    selection?: unknown;
  } | null;
  tasks?: Array<{
    id: number;
    title: string;
    notes?: string | null;
    category?: string | null;
    priority?: "low" | "medium" | "high" | null;
    status?: "todo" | "done" | null;
    dueAt?: Date | string | null;
    estimatedMinutes?: number | null;
    goalId?: number | null;
  }>;
  calendarEvents?: Array<{
    id?: string | number;
    title?: string;
    startAt: Date | string;
    source?: string;
  }>;
  latestPlan?: {
    title?: string | null;
    planJson?: string | null;
  } | null;
  lessonProgressRows?: Array<typeof lessonProgressRecords.$inferSelect>;
  teacherFactRows?: Array<typeof teacherCourseFacts.$inferSelect>;
};

export function assembleStudentOperationalSnapshot(
  input: AssembleSnapshotInput,
): StudentOperationalSnapshot {
  const now = input.now ?? new Date();
  const cairoToday = getDateKeyInTimeZone(now, "Africa/Cairo");
  const profile = input.profile;
  const selection = asRecord(profile?.selection);
  const subjectIds = Array.isArray(profile?.subjectIds)
    ? profile!.subjectIds!.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];

  const studyConditions = asRecord(selection.studyConditions);
  const enforceDailyHours = studyConditions.enforceDailyHours === true;
  const planningMode: "task_based" | "custom_capacity" = enforceDailyHours
    ? "custom_capacity"
    : "task_based";
  const parsedMinutes = Number(studyConditions.dailyMinutes);
  const customDailyMinutes =
    enforceDailyHours && Number.isFinite(parsedMinutes) && parsedMinutes > 0
      ? Math.trunc(parsedMinutes)
      : null;

  const teacherChoices = asRecord(selection.teacherChoices);
  const profileTeacherSelections = asRecord(profile?.teacherSelections);
  const customTeacherNames = asRecord(selection.customTeacherNames);
  const courseModes = asRecord(selection.courseModes);
  const teacherSchedules = asRecord(selection.teacherSchedules);
  const unfixedScheduleSet = new Set<string>(
    Array.isArray(selection.teacherScheduleUnfixedSubjectIds)
      ? selection.teacherScheduleUnfixedSubjectIds.filter((x: unknown): x is string => typeof x === "string")
      : [],
  );

  const courseProgress = asRecord(selection.learningCourseProgress);
  const sq3rProgress = {
    ...asRecord(selection.subjectLessonProgress),
    ...asRecord(selection.sq3rProgress),
  };

  const progressBySubjectNode = new Map<string, typeof lessonProgressRecords.$inferSelect>();
  for (const row of input.lessonProgressRows ?? []) {
    progressBySubjectNode.set(`${row.subjectId}::${row.nodeId}`, row);
  }

  const factsBySubjectTeacher = new Map<string, typeof teacherCourseFacts.$inferSelect>();
  for (const fact of input.teacherFactRows ?? []) {
    factsBySubjectTeacher.set(`${fact.subjectId}::${fact.teacherId}`, fact);
  }

  const edges = loadPrerequisiteEdges();
  const educationSystem = String(profile?.educationSystem ?? "unknown");
  const gradeYear = String(profile?.gradeYear ?? "");
  const systemId =
    selection.systemId === "EG_GENERAL_SECONDARY" || educationSystem === "general_secondary"
      ? "EG_GENERAL_SECONDARY"
      : "EG_BACCALAUREATE";

  const subjects: StudentOperationalSubjectSnapshot[] = subjectIds.map(subjectId => {
    const subjectMeta = getSIESubject(subjectId);
    const rawTeacherId =
      typeof teacherChoices[subjectId] === "string" && teacherChoices[subjectId] !== "__SKIP__"
        ? (teacherChoices[subjectId] as string)
        : typeof profileTeacherSelections[subjectId] === "string" &&
            profileTeacherSelections[subjectId] !== "__SKIP__"
          ? (profileTeacherSelections[subjectId] as string)
          : null;
    const teacher = rawTeacherId ? getSIETeacher(rawTeacherId) : undefined;
    const teacherName =
      teacher?.nameAr ??
      (typeof customTeacherNames[subjectId] === "string" && customTeacherNames[subjectId].trim()
        ? customTeacherNames[subjectId].trim()
        : null);

    const factRow = rawTeacherId
      ? factsBySubjectTeacher.get(`${subjectId}::${rawTeacherId}`)
      : undefined;
    const curatedFacts =
      rawTeacherId && systemId === "EG_BACCALAUREATE"
        ? getCuratedTeacherDeliveryFacts(rawTeacherId)
        : null;

    const factModes = factRow
      ? parseJsonSafe<Array<"center" | "online">>(factRow.availableModesJson, []).filter(
          (m): m is "center" | "online" => m === "center" || m === "online",
        )
      : [];
    const studentSelectedMode =
      courseModes[subjectId] === "center" || courseModes[subjectId] === "online"
        ? (courseModes[subjectId] as "center" | "online")
        : null;

    const deliveryModes: Array<"center" | "online"> = curatedFacts?.availableModes?.length
      ? [...curatedFacts.availableModes]
      : factModes.length
        ? factModes
        : studentSelectedMode
          ? [studentSelectedMode]
          : [];

    const homeworkPolicy = (() => {
      const explicit = toPolicyTriState(asRecord(selection.teacherHomeworkPolicy)[subjectId]);
      return explicit !== "unknown" ? explicit : toPolicyTriState(factRow?.homeworkPolicy);
    })();
    const homeworkRequiredBeforeNextLecture = resolveAccessGateTriState(
      asRecord(selection.teacherHomeworkRequiredBeforeNextLecture)[subjectId],
      asRecord(selection.teacherAccessRequirements)[subjectId],
      "homework",
      factRow?.homeworkRequiredBeforeNextLecture,
    );
    const preLectureExamRequired = resolveAccessGateTriState(
      asRecord(selection.teacherPreLectureExamRequired)[subjectId],
      asRecord(selection.teacherAccessRequirements)[subjectId],
      "exam",
      factRow?.preLectureExamRequired,
    );

    const rawSlots = Array.isArray(teacherSchedules[subjectId]) ? teacherSchedules[subjectId] : [];
    const scheduleSlots = rawSlots
      .filter((slot): slot is Record<string, unknown> => Boolean(slot) && typeof slot === "object")
      .flatMap(slot => {
        const dayOfWeek = Number(slot.dayOfWeek);
        const startTime = typeof slot.startTime === "string" ? slot.startTime : "";
        if (
          !Number.isInteger(dayOfWeek) ||
          dayOfWeek < 0 ||
          dayOfWeek > 6 ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
        ) {
          return [];
        }
        const confirmed =
          typeof slot.confirmed === "boolean"
            ? slot.confirmed
            : !unfixedScheduleSet.has(subjectId);
        return [{ dayOfWeek, startTime, confirmed }];
      });

    const subjectProgress = asRecord(courseProgress[subjectId]);
    const branchRecords = asRecord(subjectProgress.branches);
    const sq3rSubject = asRecord(sq3rProgress[subjectId]);
    const visibleBranches = getSIEStudentVisibleBranches(subjectId);

    const branches: StudentOperationalBranchSnapshot[] = visibleBranches.map(branch => {
      const savedBranch = asRecord(branchRecords[branch.branchId]);
      const savedLessonStates = asRecord(savedBranch.lessonStates);
      const studentFrontierId =
        typeof savedBranch.lastCompletedLessonId === "string"
          ? savedBranch.lastCompletedLessonId
          : typeof subjectProgress.lastCompletedLessonId === "string"
            ? subjectProgress.lastCompletedLessonId
            : "__UNKNOWN__";
      const lessonStateModelVersion = Number(savedBranch.lessonStateModelVersion ?? 0);

      const lessons: StudentOperationalLessonSnapshot[] = branch.choices.map(choice => {
        const dbRecord = progressBySubjectNode.get(`${subjectId}::${choice.nodeId}`);
        const savedNode = asRecord(savedLessonStates[choice.nodeId]);
        const sq3rNode = asRecord(sq3rSubject[choice.nodeId]);
        const sq3rCompleted =
          Array.isArray(sq3rNode.completedSteps) && new Set(sq3rNode.completedSteps).size === 5;

        const legacyState: StudentLessonState =
          dbRecord?.legacyState && isStudentLessonState(dbRecord.legacyState)
            ? dbRecord.legacyState
            : dbRecord && isCanonicalLessonProgressState(dbRecord.state)
              ? toLegacyStudentLessonState(dbRecord.state)
              : isStudentLessonState(savedNode.state)
                ? savedNode.state
                : sq3rCompleted
                  ? "studied"
                  : getEffectiveStudentLessonState({
                      choices: branch.choices,
                      nodeId: choice.nodeId,
                      studentFrontierId,
                      lessonStateModelVersion,
                      saved: savedNode,
                    });

        const blockerReason =
          (typeof dbRecord?.blockerReason === "string" && dbRecord.blockerReason.trim()
            ? dbRecord.blockerReason.trim()
            : null) ??
          (typeof savedNode.blockerReason === "string" && savedNode.blockerReason.trim()
            ? savedNode.blockerReason.trim()
            : null);

        const rawBlocked =
          dbRecord?.state === "blocked" ||
          Boolean(blockerReason) ||
          savedNode.blocked === true;
        const rawAwaitingHomework =
          dbRecord?.state === "awaiting_homework" || savedNode.awaitingHomework === true;
        const rawAwaitingExam =
          dbRecord?.state === "awaiting_exam" || savedNode.awaitingExam === true;
        const rawMasteryConfirmed =
          Boolean(dbRecord?.masteryConfirmed) || savedNode.masteryConfirmed === true;

        const canonicalState: CanonicalLessonProgressState =
          dbRecord && isCanonicalLessonProgressState(dbRecord.state)
            ? dbRecord.state
            : isCanonicalLessonProgressState(savedNode.canonicalState)
              ? savedNode.canonicalState
              : toCanonicalLessonProgressState({
                  legacyState,
                  homeworkCompleted:
                    dbRecord?.homeworkCompleted ??
                    (typeof savedNode.homeworkCompleted === "boolean"
                      ? savedNode.homeworkCompleted
                      : undefined),
                  examPassed:
                    dbRecord?.examPassed ??
                    (typeof savedNode.examPassed === "boolean" ? savedNode.examPassed : undefined),
                  masteryConfirmed: rawMasteryConfirmed,
                  blocked: rawBlocked,
                  blockerReason,
                  awaitingHomework: rawAwaitingHomework,
                  awaitingExam: rawAwaitingExam,
                });

        const prerequisiteNodeIds = [
          ...new Set(
            edges
              .filter(
                edge =>
                  edge.subjectId === subjectId &&
                  edge.relationType === "prerequisite" &&
                  normalizeSIECheckpointFrontier(subjectId, branch.branchId, edge.toNodeId) ===
                    choice.nodeId,
              )
              .map(edge =>
                normalizeSIECheckpointFrontier(subjectId, branch.branchId, edge.fromNodeId),
              )
              .filter(fromId => fromId !== choice.nodeId),
          ),
        ];

        return {
          nodeId: choice.nodeId,
          title: choice.title,
          canonicalState,
          legacyState,
          blocked: rawBlocked || canonicalState === "blocked",
          blockerReason,
          awaitingHomework: rawAwaitingHomework || canonicalState === "awaiting_homework",
          awaitingExam: rawAwaitingExam || canonicalState === "awaiting_exam",
          masteryConfirmed: rawMasteryConfirmed || canonicalState === "confirmed_mastery",
          prerequisiteNodeIds,
        };
      });

      return {
        branchId: branch.branchId,
        branchTitle: branch.branchTitle,
        lessons,
      };
    });

    return {
      subjectId,
      nameAr: subjectMeta?.nameAr ?? subjectId,
      teacherId: rawTeacherId,
      teacherName,
      deliveryModes,
      homeworkPolicy,
      homeworkRequiredBeforeNextLecture,
      preLectureExamRequired,
      scheduleSlots,
      branches,
    };
  });

  const allTasks = input.tasks ?? [];
  const mappedTasks: StudentOperationalTaskItem[] = allTasks.map(task => {
    const dueDate = task.dueAt ? new Date(task.dueAt) : null;
    const dueIso = dueDate && Number.isFinite(dueDate.getTime()) ? dueDate.toISOString() : null;
    const dueDateKey =
      dueDate && Number.isFinite(dueDate.getTime())
        ? getDateKeyInTimeZone(dueDate, "Africa/Cairo")
        : null;
    const status = task.status === "done" ? "done" : "todo";
    const match = subjectIds.length
      ? matchSIECheckpointTask(subjectIds, [task.title, task.notes ?? ""].join(" "))
      : null;

    return {
      id: task.id,
      title: task.title,
      category: task.category?.trim() || "عام",
      priority: task.priority === "high" || task.priority === "low" ? task.priority : "medium",
      status,
      dueAt: dueIso,
      dueDateKey,
      estimatedMinutes:
        typeof task.estimatedMinutes === "number" && Number.isFinite(task.estimatedMinutes)
          ? task.estimatedMinutes
          : null,
      goalId: typeof task.goalId === "number" ? task.goalId : null,
      isOverdue: status === "todo" && dueDateKey !== null && dueDateKey < cairoToday,
      matchedSubjectId: match?.subjectId ?? null,
      matchedNodeId: match?.nodeId ?? null,
    };
  });

  const openTasks = mappedTasks.filter(task => task.status === "todo");
  const completedTaskCount = mappedTasks.filter(task => task.status === "done").length;
  const overdueTasks = openTasks.filter(task => task.isOverdue);

  const monthlyExamScopes = asRecord(selection.monthlyExamScopes);
  const monthlyExamCompletions = asRecord(selection.monthlyExamCompletions);

  const cairoExams = getCairoSecondYearBaccalaureateExams({
    educationSystem,
    gradeYear,
    subjectIds,
  })
    .filter(exam => {
      const completionKey = getCairoMonthlyExamCompletionKey(exam.subjectId, exam.date);
      return exam.date >= cairoToday && !monthlyExamCompletions[completionKey];
    })
    .map((exam): StudentOperationalExamItem => {
      const scope = getMonthlyExamScopeRecord(monthlyExamScopes, exam.subjectId, exam.date);
      return {
        subjectId: exam.subjectId,
        title: exam.subjectName,
        dateKey: exam.date,
        status: exam.schoolConfirmed ? "confirmed" : "estimated",
        scopeDefined: Boolean(scope && scope.includedNodeIds.length > 0),
        includedNodeIds: scope?.includedNodeIds ?? [],
      };
    });

  const calendarExams: StudentOperationalExamItem[] = (input.calendarEvents ?? []).flatMap(event => {
    if (event.source && event.source !== "event") return [];
    const title = String(event.title ?? "").trim();
    if (!title || !/امتحان|اختبار|\bexam\b/i.test(title)) return [];
    const startAt = event.startAt instanceof Date ? event.startAt : new Date(String(event.startAt));
    if (!Number.isFinite(startAt.getTime())) return [];
    const dateKey = getDateKeyInTimeZone(startAt, "Africa/Cairo");
    if (dateKey < cairoToday) return [];
    return [
      {
        title,
        dateKey,
        status: "confirmed" as const,
        scopeDefined: false,
        includedNodeIds: [],
      },
    ];
  });

  const upcomingExamsByKey = new Map<string, StudentOperationalExamItem>();
  for (const exam of [...cairoExams, ...calendarExams]) {
    const key = `${exam.dateKey}::${exam.subjectId ?? exam.title}`;
    if (!upcomingExamsByKey.has(key)) {
      upcomingExamsByKey.set(key, exam);
    }
  }
  const upcomingExams = [...upcomingExamsByKey.values()].sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey),
  );

  let activePlanSummary: StudentOperationalSnapshot["activePlanSummary"] = {
    hasPlan: false,
    stepCount: 0,
    deferredCount: 0,
  };
  if (input.latestPlan?.planJson) {
    const parsedPlan = parseJsonSafe<Record<string, unknown> | null>(input.latestPlan.planJson, null);
    if (parsedPlan && Array.isArray(parsedPlan.steps)) {
      activePlanSummary = {
        hasPlan: true,
        title:
          typeof parsedPlan.title === "string" && parsedPlan.title.trim()
            ? parsedPlan.title.trim()
            : input.latestPlan.title?.trim() || undefined,
        stepCount: parsedPlan.steps.length,
        deferredCount: parsedPlan.steps.filter(
          (step: unknown) =>
            Boolean(step) &&
            typeof step === "object" &&
            (step as Record<string, unknown>).scheduleState === "deferred",
        ).length,
      };
    }
  }

  return {
    userId: input.userId,
    capturedAt: now.toISOString(),
    studentName: String(profile?.studentName ?? ""),
    educationSystem,
    gradeYear,
    track: String(profile?.track ?? ""),
    subjectIds,
    planningMode,
    customDailyMinutes,
    subjects,
    openTasks,
    completedTaskCount,
    overdueTasks,
    upcomingExams,
    activePlanSummary,
  };
}

/**
 * Loads operational state directly from MySQL (`studentProfiles`, `tasks`,
 * `calendarEvents`, `aiPlans`, `lessonProgressRecords`, `teacherCourseFacts`)
 * while defaulting `planningMode` to `"task_based"`.
 */
export async function buildStudentOperationalSnapshot(
  userId: number,
  options: { now?: Date } = {},
): Promise<StudentOperationalSnapshot> {
  const db = await getDb();

  const [profile, taskRows, calendarRows, latestDailyPlan, latestStudyPlan, progressRows, factRows] =
    await Promise.all([
      getStudentProfile(userId).catch(error => {
        if (error instanceof Error && error.message.includes("قاعدة البيانات غير متاحة")) {
          return null;
        }
        throw error;
      }),
      listTasks(userId).catch(error => {
        if (error instanceof Error && error.message.includes("قاعدة البيانات غير متاحة")) {
          return [];
        }
        throw error;
      }),
      listCalendarEvents(userId, "Africa/Cairo").catch(error => {
        if (error instanceof Error && error.message.includes("قاعدة البيانات غير متاحة")) {
          return [];
        }
        throw error;
      }),
      getLatestAiPlanByPromptPrefix(userId, "SIE_DAILY_PLAN_V5:").catch(error => {
        if (error instanceof Error && error.message.includes("قاعدة البيانات غير متاحة")) {
          return null;
        }
        throw error;
      }),
      getLatestAiPlanByPromptPrefix(userId, "SIE_STUDY_PLAN_V2:").catch(error => {
        if (error instanceof Error && error.message.includes("قاعدة البيانات غير متاحة")) {
          return null;
        }
        throw error;
      }),
      db
        ? db
            .select()
            .from(lessonProgressRecords)
            .where(eq(lessonProgressRecords.userId, userId))
        : Promise.resolve([]),
      db
        ? db.select().from(teacherCourseFacts)
        : Promise.resolve([]),
    ]);

  const subjectIds = profile?.subjectIds ?? [];
  const filteredFacts =
    subjectIds.length > 0
      ? factRows.filter(fact => subjectIds.includes(fact.subjectId))
      : factRows;

  return assembleStudentOperationalSnapshot({
    userId,
    now: options.now,
    profile,
    tasks: taskRows,
    calendarEvents: calendarRows,
    latestPlan: latestDailyPlan ?? latestStudyPlan,
    lessonProgressRows: progressRows,
    teacherFactRows: filteredFacts,
  });
}

/**
 * Privacy-isolated Guardian Summary.
 * Reads ONLY `guardianShareSettings` + `StudentOperationalSnapshot`.
 * NEVER queries `assistantConversations`, `assistantMessages`, or `studyNotes`,
 * and NEVER returns `profile.obstacle`, personal task notes, or private chat text.
 */
export async function buildGuardianSafeSummary(userId: number): Promise<GuardianSafeSummary> {
  const db = await getDb();
  const settingsRows = db
    ? await db
        .select()
        .from(guardianShareSettings)
        .where(eq(guardianShareSettings.userId, userId))
        .limit(1)
    : [];
  const settings = settingsRows[0] ?? null;
  const capturedAt = new Date().toISOString();
  const guardianLabel = settings?.guardianLabel?.trim() || "ولي الأمر";

  if (!settings || !settings.enabled) {
    return {
      userId,
      enabled: false,
      guardianLabel,
      capturedAt,
      privacyPolicyNoteAr:
        "مشاركة ملخص ولي الأمر معطّلة حاليًا. لا تتم مشاركة أي محادثات أو ملاحظات شخصية أو عوائق خاصة.",
      studentFirstName: null,
      educationSystem: null,
      gradeYear: null,
      track: null,
      taskCompletion: null,
      examDates: null,
      curriculumProgress: null,
      scheduleConsistency: null,
    };
  }

  const snapshot = await buildStudentOperationalSnapshot(userId);

  const taskCompletion = settings.showTaskCompletion
    ? {
        openCount: snapshot.openTasks.length,
        completedCount: snapshot.completedTaskCount,
        overdueCount: snapshot.overdueTasks.length,
      }
    : null;

  const examDates = settings.showExamDates
    ? snapshot.upcomingExams.map(exam => ({
        subjectId: exam.subjectId ?? null,
        title: exam.title,
        dateKey: exam.dateKey,
        status: exam.status,
        scopeDefined: exam.scopeDefined,
      }))
    : null;

  const curriculumProgress = settings.showCurriculumProgress
    ? snapshot.subjects.map(subject => {
        const lessons = subject.branches.flatMap(branch => branch.lessons);
        return {
          subjectId: subject.subjectId,
          nameAr: subject.nameAr,
          totalLessons: lessons.length,
          completedLessons: lessons.filter(
            lesson =>
              lesson.canonicalState === "completed" ||
              lesson.canonicalState === "confirmed_mastery",
          ).length,
          inProgressLessons: lessons.filter(
            lesson => lesson.canonicalState === "in_progress",
          ).length,
          blockedLessons: lessons.filter(lesson => lesson.blocked).length,
          awaitingGateLessons: lessons.filter(
            lesson => lesson.awaitingHomework || lesson.awaitingExam,
          ).length,
        };
      })
    : null;

  const scheduleConsistency = settings.showScheduleConsistency
    ? {
        hasActivePlan: snapshot.activePlanSummary.hasPlan,
        activePlanSteps: snapshot.activePlanSummary.stepCount,
        deferredSteps: snapshot.activePlanSummary.deferredCount,
        scheduledSubjectsCount: snapshot.subjects.filter(
          subject => subject.scheduleSlots.length > 0,
        ).length,
        totalWeeklySlots: snapshot.subjects.reduce(
          (sum, subject) => sum + subject.scheduleSlots.length,
          0,
        ),
      }
    : null;

  return {
    userId,
    enabled: true,
    guardianLabel,
    capturedAt: snapshot.capturedAt,
    privacyPolicyNoteAr:
      "ملخص تشغيلي آمن لولي الأمر: يعرض مؤشرات التقدم والمواعيد المصرح بها فقط، مع حجب المحادثات والملاحظات الشخصية والعوائق الخاصة تمامًا.",
    studentFirstName: toFirstNameOnly(snapshot.studentName),
    educationSystem: snapshot.educationSystem || null,
    gradeYear: snapshot.gradeYear || null,
    track: snapshot.track || null,
    taskCompletion,
    examDates,
    curriculumProgress,
    scheduleConsistency,
  };
}

// Keep unused imports avoided — export helper for batch progress lookups if needed.
export async function getLessonProgressMapForSubjects(
  userId: number,
  subjectIds: string[],
): Promise<Map<string, typeof lessonProgressRecords.$inferSelect>> {
  const db = await getDb();
  const map = new Map<string, typeof lessonProgressRecords.$inferSelect>();
  if (!db || subjectIds.length === 0) return map;
  const rows = await db
    .select()
    .from(lessonProgressRecords)
    .where(and(eq(lessonProgressRecords.userId, userId), inArray(lessonProgressRecords.subjectId, subjectIds)));
  for (const row of rows) {
    map.set(`${row.subjectId}::${row.nodeId}`, row);
  }
  return map;
}
