import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  aiWorkflowRuns,
  guardianShareSettings,
  lessonProgressRecords,
  studentActivityEvents,
  teacherCourseFacts,
} from "../../drizzle/schema";

const dbMocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  getStudentProfile: vi.fn(),
  listTasks: vi.fn(),
  listCalendarEvents: vi.fn(),
  getLatestAiPlanByPromptPrefix: vi.fn(),
}));

vi.mock("../db", () => ({
  getDb: dbMocks.getDb,
  getStudentProfile: dbMocks.getStudentProfile,
  listTasks: dbMocks.listTasks,
  listCalendarEvents: dbMocks.listCalendarEvents,
  getLatestAiPlanByPromptPrefix: dbMocks.getLatestAiPlanByPromptPrefix,
}));

import {
  assembleStudentOperationalSnapshot,
  buildGuardianSafeSummary,
  buildStudentOperationalSnapshot,
} from "./contextManager";
import {
  AI_ORCHESTRATION_ROLES,
  AI_WORKFLOW_STAGES,
  executeOrchestratedWorkflow,
} from "./orchestrator";
import {
  createWorkflowRun,
  getProviderUsageSummary,
  listWorkflowRunsForUser,
  updateWorkflowRun,
} from "./usageMonitor";

function createMockDb(options: {
  guardianSettings?: Array<typeof guardianShareSettings.$inferSelect>;
  lessonProgress?: Array<typeof lessonProgressRecords.$inferSelect>;
  teacherFacts?: Array<typeof teacherCourseFacts.$inferSelect>;
  failAuditInsert?: boolean;
} = {}) {
  const workflowRows: Array<typeof aiWorkflowRuns.$inferSelect> = [];
  const auditEvents: Array<Record<string, unknown>> = [];
  const queriedTables: unknown[] = [];
  let nextRunId = 100;

  const db = {
    insert(table: unknown) {
      return {
        values(payload: Record<string, unknown>) {
          if (table === aiWorkflowRuns) {
            nextRunId += 1;
            const row: typeof aiWorkflowRuns.$inferSelect = {
              id: nextRunId,
              userId: Number(payload.userId),
              workflowType: String(payload.workflowType),
              status: payload.status as typeof aiWorkflowRuns.$inferSelect.status,
              providerId: String(payload.providerId),
              modelId: String(payload.modelId),
              stagesJson: String(payload.stagesJson ?? "[]"),
              inputSummary: String(payload.inputSummary ?? ""),
              outputSummary: (payload.outputSummary as string | null) ?? null,
              promptTokens: (payload.promptTokens as number | null) ?? null,
              completionTokens: (payload.completionTokens as number | null) ?? null,
              durationMs: (payload.durationMs as number | null) ?? null,
              errorMessage: (payload.errorMessage as string | null) ?? null,
              createdAt: (payload.createdAt as Date) ?? new Date(),
              completedAt: (payload.completedAt as Date | null) ?? null,
            };
            workflowRows.push(row);
            return Promise.resolve([{ insertId: nextRunId }]);
          }
          if (table === studentActivityEvents) {
            if (options.failAuditInsert) {
              return Promise.reject(new Error("audit insert simulated failure"));
            }
            auditEvents.push(payload);
            return Promise.resolve([{ insertId: auditEvents.length }]);
          }
          return Promise.resolve([{ insertId: 1 }]);
        },
      };
    },
    update(table: unknown) {
      return {
        set(patch: Record<string, unknown>) {
          return {
            where() {
              if (table === aiWorkflowRuns && workflowRows.length > 0) {
                const target = workflowRows[workflowRows.length - 1];
                Object.assign(target, patch);
              }
              return Promise.resolve([{ affectedRows: 1 }]);
            },
          };
        },
      };
    },
    select() {
      return {
        from(table: unknown) {
          queriedTables.push(table);
          const getRows = () => {
            if (table === guardianShareSettings) return options.guardianSettings ?? [];
            if (table === lessonProgressRecords) return options.lessonProgress ?? [];
            if (table === teacherCourseFacts) return options.teacherFacts ?? [];
            if (table === aiWorkflowRuns) return [...workflowRows].reverse();
            return [];
          };
          const chain = {
            where() {
              return chain;
            },
            orderBy() {
              return chain;
            },
            limit(n: number) {
              return Promise.resolve(getRows().slice(0, n));
            },
            then<TResult1 = unknown[], TResult2 = never>(
              onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
            ) {
              return Promise.resolve(getRows()).then(onfulfilled, onrejected);
            },
          };
          return chain;
        },
      };
    },
  };

  return { db, workflowRows, auditEvents, queriedTables };
}

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.getDb.mockResolvedValue(null);
  dbMocks.getStudentProfile.mockResolvedValue(null);
  dbMocks.listTasks.mockResolvedValue([]);
  dbMocks.listCalendarEvents.mockResolvedValue([]);
  dbMocks.getLatestAiPlanByPromptPrefix.mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("orchestrator & usageMonitor", () => {
  it("exports canonical orchestration roles and workflow stages", () => {
    expect(AI_ORCHESTRATION_ROLES).toEqual([
      "planner",
      "researcher",
      "analyst",
      "executor",
      "reviewer",
      "validator",
    ]);
    expect(AI_WORKFLOW_STAGES).toEqual([
      "planning",
      "reasoning",
      "decomposition",
      "execution",
      "validation",
      "verification",
      "synthesis",
      "human_approval",
    ]);
  });

  it("executes multi-stage workflow sequentially with timing, token attribution, and in-memory fallback", async () => {
    const order: string[] = [];

    const result = await executeOrchestratedWorkflow({
      userId: 77,
      workflowType: "daily_study_rebalance",
      input: { goal: "مراجعة البرمجة" },
      inputSummary: "إعادة توازن مهام اليوم",
      steps: [
        {
          stage: "planning",
          role: "planner",
          run: async ctx => {
            order.push("planning");
            ctx.state.stepsCount = 2;
          },
        },
        {
          stage: "execution",
          role: "executor",
          run: async ctx => {
            order.push("execution");
            ctx.recordProviderUsage({
              providerId: "deterministic_local",
              modelId: "studyflow-deterministic-v2",
              promptTokens: 0,
              completionTokens: 0,
            });
            return { detailAr: "تم توليد خطوة التشغيل بنجاح" };
          },
        },
        {
          stage: "verification",
          role: "validator",
          run: async () => {
            order.push("verification");
          },
        },
      ],
      buildOutput: ({ state }) => ({ ok: true, stepsCount: state.stepsCount }),
      summarizeOutput: out => `steps=${out.stepsCount}`,
    });

    expect(order).toEqual(["planning", "execution", "verification"]);
    expect(result.ok).toBe(true);
    expect(result.status).toBe("completed");
    expect(result.providerId).toBe("deterministic_local");
    expect(result.stages).toHaveLength(3);
    expect(result.stages.every(s => s.status === "completed")).toBe(true);
    expect(result.stages[1].detailAr).toBe("تم توليد خطوة التشغيل بنجاح");
    expect(result.output).toEqual({ ok: true, stepsCount: 2 });

    const runs = await listWorkflowRunsForUser(77, 10);
    expect(runs.some(r => r.id === result.runId && r.status === "completed")).toBe(true);

    const summary = await getProviderUsageSummary(77, 30);
    expect(summary.totalRuns).toBeGreaterThanOrEqual(1);
    expect(summary.deterministicRuns).toBeGreaterThanOrEqual(1);
  });

  it("pauses at awaiting_approval when mutating proposals require human approval (with or without explicit human_approval step)", async () => {
    const mock = createMockDb();
    dbMocks.getDb.mockResolvedValue(mock.db);

    const afterApprovalStep = vi.fn();
    const res1 = await executeOrchestratedWorkflow({
      userId: 12,
      workflowType: "operational_assistant_turn",
      input: {},
      inputSummary: "اقتراح إعادة جدولة",
      steps: [
        {
          stage: "synthesis",
          role: "executor",
          run: async ctx => {
            ctx.requestHumanApproval("بانتظار موافقة الطالب على تعديل المهمة");
          },
        },
        {
          stage: "human_approval",
          role: "validator",
          run: async () => {
            return { requiresHumanApproval: true };
          },
        },
        {
          stage: "validation",
          role: "reviewer",
          run: afterApprovalStep,
        },
      ],
      buildOutput: ({ awaitingApproval }) => ({ awaitingApproval, proposals: 1 }),
    });

    expect(afterApprovalStep).not.toHaveBeenCalled();
    expect(res1.ok).toBe(true);
    expect(res1.status).toBe("awaiting_approval");
    expect(res1.stages[0].status).toBe("completed");
    expect(res1.stages[1].status).toBe("awaiting_approval");
    expect(res1.stages[1].detailAr).toBe("بانتظار موافقة الطالب على تعديل المهمة");
    expect(res1.stages[2].status).toBe("pending");
    expect(mock.workflowRows[0].completedAt).toBeNull();
    expect(mock.auditEvents).toHaveLength(1);
    expect(mock.auditEvents[0].eventType).toBe("ai.workflow.awaiting_approval");

    // Also auto-appends human_approval stage when omitted from steps
    const res2 = await executeOrchestratedWorkflow({
      userId: 12,
      workflowType: "proposal_without_explicit_stage",
      input: {},
      inputSummary: "مقترح تلقائي",
      steps: [
        {
          stage: "execution",
          role: "executor",
          run: async () => ({ requiresHumanApproval: true, detailAr: "تأكيد إنشاء مهمة" }),
        },
      ],
      buildOutput: ({ awaitingApproval }) => ({ awaitingApproval }),
    });

    expect(res2.status).toBe("awaiting_approval");
    expect(res2.stages).toHaveLength(2);
    expect(res2.stages[1]).toMatchObject({
      stage: "human_approval",
      role: "validator",
      status: "awaiting_approval",
      detailAr: "تأكيد إنشاء مهمة",
    });
  });

  it("retries transient step failures, enforces step timeouts, and records failed/blocked runs cleanly", async () => {
    const mock = createMockDb({ failAuditInsert: true });
    dbMocks.getDb.mockResolvedValue(mock.db);

    let retryCount = 0;
    const recovered = await executeOrchestratedWorkflow({
      userId: 21,
      workflowType: "retry_recovery",
      input: {},
      inputSummary: "اختبار استعادة الخطأ",
      steps: [
        {
          stage: "reasoning",
          role: "analyst",
          maxRetries: 1,
          baseDelayMs: 0,
          run: async ctx => {
            retryCount += 1;
            if (retryCount === 1) {
              throw new Error("HTTP 503 Service Unavailable");
            }
            ctx.recordProviderUsage({
              providerId: "openrouter_primary",
              modelId: "openrouter/auto",
              promptTokens: 120,
              completionTokens: 45,
            });
          },
        },
      ],
      buildOutput: () => ({ ok: true }),
    });

    expect(retryCount).toBe(2);
    expect(recovered.ok).toBe(true);
    expect(recovered.status).toBe("completed");
    expect(recovered.promptTokens).toBe(120);
    expect(recovered.completionTokens).toBe(45);

    // Timeout enforcement marks stage and run as failed
    let timeoutSignal: AbortSignal | undefined;
    const timedOut = await executeOrchestratedWorkflow({
      userId: 21,
      workflowType: "timeout_test",
      input: {},
      inputSummary: "اختبار انتهاء المهلة",
      steps: [
        {
          stage: "execution",
          role: "executor",
          timeoutMs: 20,
          maxRetries: 0,
          run: async ctx => {
            timeoutSignal = ctx.signal;
            return new Promise(() => {
              // Never resolves
            });
          },
        },
        {
          stage: "synthesis",
          role: "reviewer",
          run: async () => {},
        },
      ],
      buildOutput: () => ({ ok: true }),
    });

    expect(timeoutSignal?.aborted).toBe(true);
    expect(timedOut.ok).toBe(false);
    expect(timedOut.status).toBe("failed");
    expect(timedOut.error).toContain("انتهت مهلة المرحلة");
    expect(timedOut.stages[0].status).toBe("failed");
    expect(timedOut.stages[1].status).toBe("pending");

    // Blocked outcome halts pipeline cleanly
    const blocked = await executeOrchestratedWorkflow({
      userId: 21,
      workflowType: "blocked_test",
      input: {},
      inputSummary: "اختبار التوقف",
      steps: [
        {
          stage: "validation",
          role: "validator",
          run: async () => ({ blockedReasonAr: "الواجب لم يُسلّم بعد" }),
        },
      ],
      buildOutput: () => ({ ok: true }),
    });

    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe("blocked");
    expect(blocked.error).toBe("الواجب لم يُسلّم بعد");
    expect(blocked.stages[0].status).toBe("blocked");
  });

  it("supports direct usageMonitor CRUD and aggregates multi-provider usage", async () => {
    const run = await createWorkflowRun({
      userId: 99,
      workflowType: "custom_check",
      providerId: "nvidia_nim",
      modelId: "nvidia/nemotron-3-ultra-550b-a55b",
      inputSummary: "فحص مباشر",
    });

    const updated = await updateWorkflowRun(run.id, {
      userId: 99,
      status: "completed",
      promptTokens: 300,
      completionTokens: 150,
      durationMs: 420,
      completedAt: new Date(),
    });

    expect(updated?.status).toBe("completed");
    expect(updated?.promptTokens).toBe(300);

    const summary = await getProviderUsageSummary(99, 7);
    expect(summary.externalRuns).toBeGreaterThanOrEqual(1);
    expect(summary.totalPromptTokens).toBeGreaterThanOrEqual(300);
    expect(summary.totalCompletionTokens).toBeGreaterThanOrEqual(150);
  });
});

describe("contextManager — planningMode default & buildGuardianSafeSummary privacy boundary", () => {
  it("defaults planningMode strictly to task_based unless studyConditions.enforceDailyHours === true", () => {
    const baseInput = {
      userId: 10,
      now: new Date("2026-11-15T10:00:00.000Z"),
      profile: {
        studentName: "أحمد محمود علي",
        educationSystem: "baccalaureate",
        gradeYear: "الصف الثاني الثانوي – دفعة 2027",
        track: "الهندسة وعلوم الحاسب",
        subjectIds: ["ARB_G2_BAC", "PROG_AI_G2_BAC"],
        selection: {
          studyConditions: {
            dailyMinutes: 240,
            enforceDailyHours: false,
          },
        },
      },
    };

    const taskBasedSnapshot = assembleStudentOperationalSnapshot(baseInput);
    expect(taskBasedSnapshot.planningMode).toBe("task_based");
    expect(taskBasedSnapshot.customDailyMinutes).toBeNull();

    const defaultWithoutConditions = assembleStudentOperationalSnapshot({
      ...baseInput,
      profile: {
        ...baseInput.profile,
        selection: {},
      },
    });
    expect(defaultWithoutConditions.planningMode).toBe("task_based");
    expect(defaultWithoutConditions.customDailyMinutes).toBeNull();

    const customCapacitySnapshot = assembleStudentOperationalSnapshot({
      ...baseInput,
      profile: {
        ...baseInput.profile,
        selection: {
          studyConditions: {
            dailyMinutes: 180,
            enforceDailyHours: true,
          },
        },
      },
    });
    expect(customCapacitySnapshot.planningMode).toBe("custom_capacity");
    expect(customCapacitySnapshot.customDailyMinutes).toBe(180);
  });

  it("loads operational state from DB helpers and resolves gates, overdue tasks, and curriculum prerequisites", async () => {
    const mock = createMockDb({
      lessonProgress: [
        {
          id: 1,
          userId: 55,
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_DEFAULT",
          nodeId: "ARB_L1",
          state: "awaiting_homework",
          legacyState: "watched_only",
          homeworkCompleted: false,
          examPassed: false,
          masteryConfirmed: false,
          blockerReason: null,
          source: "student_self_report",
          createdAt: new Date("2026-11-10T10:00:00Z"),
          updatedAt: new Date("2026-11-10T10:00:00Z"),
        },
      ],
    });
    dbMocks.getDb.mockResolvedValue(mock.db);
    dbMocks.getStudentProfile.mockResolvedValue({
      userId: 55,
      studentName: "يوسف حسن",
      educationSystem: "baccalaureate",
      gradeYear: "الصف الثاني الثانوي – دفعة 2027",
      track: "الهندسة وعلوم الحاسب",
      subjectIds: ["ARB_G2_BAC", "PROG_AI_G2_BAC"],
      teacherSelections: { PROG_AI_G2_BAC: "T_PROG_MAZEN_ALI_BARMAGTHALK" },
      selection: {
        teacherAccessRequirements: { ARB_G2_BAC: "homework_and_exam" },
        teacherSchedules: {
          ARB_G2_BAC: [{ dayOfWeek: 1, startTime: "16:00" }],
        },
      },
      obstacle: "سر توتر شخصي لا يجب ظهوره لولي الأمر",
    });
    dbMocks.listTasks.mockResolvedValue([
      {
        id: 1,
        title: "حل واجب اللغة العربية",
        notes: "ملاحظة شخصية خاصة جدًا داخل المهمة",
        category: "واجب",
        priority: "high",
        status: "todo",
        dueAt: new Date("2020-01-01T10:00:00Z"),
        estimatedMinutes: 45,
        goalId: null,
      },
      {
        id: 2,
        title: "مراجعة فصل البرمجة",
        notes: null,
        category: "مذاكرة",
        priority: "medium",
        status: "done",
        dueAt: null,
        estimatedMinutes: 30,
        goalId: null,
      },
    ]);
    dbMocks.getLatestAiPlanByPromptPrefix.mockResolvedValue({
      title: "خطة يومية",
      planJson: JSON.stringify({
        title: "خطة منظمة",
        steps: [
          { title: "خطوة 1", scheduleState: "scheduled" },
          { title: "خطوة 2", scheduleState: "deferred" },
        ],
      }),
    });

    const snapshot = await buildStudentOperationalSnapshot(55, {
      now: new Date("2026-11-20T12:00:00Z"),
    });

    expect(snapshot.planningMode).toBe("task_based");
    expect(snapshot.openTasks).toHaveLength(1);
    expect(snapshot.overdueTasks).toHaveLength(1);
    expect(snapshot.completedTaskCount).toBe(1);
    expect(snapshot.activePlanSummary).toEqual({
      hasPlan: true,
      title: "خطة منظمة",
      stepCount: 2,
      deferredCount: 1,
    });
    const arabicSubject = snapshot.subjects.find(s => s.subjectId === "ARB_G2_BAC")!;
    expect(arabicSubject.homeworkRequiredBeforeNextLecture).toBe("yes");
    expect(arabicSubject.preLectureExamRequired).toBe("yes");
    expect(arabicSubject.scheduleSlots).toEqual([{ dayOfWeek: 1, startTime: "16:00", confirmed: true }]);
    // Must never leak obstacle or task notes on snapshot
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain("سر توتر شخصي");
    expect(serialized).not.toContain("ملاحظة شخصية خاصة جدًا");
  });

  it("returns disabled guardian summary when guardianShareSettings is missing or disabled", async () => {
    const mock = createMockDb({ guardianSettings: [] });
    dbMocks.getDb.mockResolvedValue(mock.db);

    const disabledSummary = await buildGuardianSafeSummary(88);
    expect(disabledSummary.enabled).toBe(false);
    expect(disabledSummary.studentFirstName).toBeNull();
    expect(disabledSummary.taskCompletion).toBeNull();
    expect(disabledSummary.examDates).toBeNull();
    expect(disabledSummary.curriculumProgress).toBeNull();
    expect(disabledSummary.scheduleConsistency).toBeNull();
  });

  it("isolates buildGuardianSafeSummary from assistantConversations, assistantMessages, studyNotes, and profile.obstacle", async () => {
    const mock = createMockDb({
      guardianSettings: [
        {
          id: 1,
          userId: 55,
          enabled: true,
          guardianLabel: "والدة الطالب",
          showTaskCompletion: true,
          showExamDates: true,
          showCurriculumProgress: true,
          showScheduleConsistency: false,
          createdAt: new Date("2026-11-01T00:00:00Z"),
          updatedAt: new Date("2026-11-01T00:00:00Z"),
        },
      ],
    });
    dbMocks.getDb.mockResolvedValue(mock.db);
    dbMocks.getStudentProfile.mockResolvedValue({
      userId: 55,
      studentName: "عمر عبدالباقي التاجي",
      educationSystem: "baccalaureate",
      gradeYear: "الصف الثاني الثانوي – دفعة 2027",
      track: "الهندسة وعلوم الحاسب",
      subjectIds: ["ARB_G2_BAC"],
      teacherSelections: {},
      selection: {},
      obstacle: "PRIVATE_OBSTACLE_SECRET_SHOULD_NEVER_LEAK",
    });
    dbMocks.listTasks.mockResolvedValue([
      {
        id: 10,
        title: "مهمة خاصة",
        notes: "PRIVATE_TASK_NOTE_SECRET",
        category: "عام",
        priority: "medium",
        status: "todo",
        dueAt: null,
        estimatedMinutes: 30,
        goalId: null,
      },
    ]);

    const summary = await buildGuardianSafeSummary(55);

    expect(summary.enabled).toBe(true);
    expect(summary.guardianLabel).toBe("والدة الطالب");
    // Exposes first name only
    expect(summary.studentFirstName).toBe("عمر");
    expect(summary.taskCompletion).toEqual({ openCount: 1, completedCount: 0, overdueCount: 0 });
    expect(summary.scheduleConsistency).toBeNull();

    // Verify private tables were NEVER queried
    const queriedNames = mock.queriedTables.map(t => String((t as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? t));
    expect(queriedNames).not.toContain("assistantConversations");
    expect(queriedNames).not.toContain("assistantMessages");
    expect(queriedNames).not.toContain("studyNotes");
    expect(mock.queriedTables).toEqual([
      guardianShareSettings,
      lessonProgressRecords,
      teacherCourseFacts,
    ]);

    // Verify zero leakage of private obstacle or task notes
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toContain("PRIVATE_OBSTACLE_SECRET_SHOULD_NEVER_LEAK");
    expect(serialized).not.toContain("PRIVATE_TASK_NOTE_SECRET");
    expect(serialized).not.toContain("عبدالباقي");
  });
});
