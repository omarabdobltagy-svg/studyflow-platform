import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  aiApprovalProposals,
  aiPlans,
  aiWorkflowRuns,
  lessonProgressRecords,
  studentActivityEvents,
  tasks,
  teacherCourseFacts,
} from "../../drizzle/schema";

const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  getStudentProfile: vi.fn(),
  listTasks: vi.fn(),
  listCalendarEvents: vi.fn(),
  getLatestAiPlanByPromptPrefix: vi.fn(),
  invokeLLM: vi.fn(),
  invokeNvidiaLLM: vi.fn(),
}));

vi.mock("../db", () => ({
  getDb: mocks.getDb,
  getStudentProfile: mocks.getStudentProfile,
  listTasks: mocks.listTasks,
  listCalendarEvents: mocks.listCalendarEvents,
  getLatestAiPlanByPromptPrefix: mocks.getLatestAiPlanByPromptPrefix,
}));

vi.mock("../_core/llm", () => ({
  invokeLLM: mocks.invokeLLM,
  invokeNvidiaLLM: mocks.invokeNvidiaLLM,
}));

import { type StudentOperationalSnapshot } from "./contextManager";
import {
  approveOperationalProposal,
  createOperationalProposal,
  diagnoseStudentOperations,
  listOperationalProposals,
  rejectOperationalProposal,
  runOperationalAssistantTurn,
} from "./operationalAssistant";

function matchesDrizzleFilter(row: Record<string, unknown>, expr: unknown): boolean {
  if (!expr || typeof expr !== "object") return true;
  const chunks = (expr as { queryChunks?: unknown[] }).queryChunks;
  if (!Array.isArray(chunks)) return true;

  // Leaf `eq(col, val)` pattern: ["", Column{name}, " = ", value, ""]
  const colChunk = chunks.find(
    c => Boolean(c) && typeof c === "object" && "name" in (c as Record<string, unknown>),
  ) as { name: string } | undefined;
  if (colChunk && chunks.some(c => Array.isArray((c as { value?: unknown[] })?.value) && (c as { value: unknown[] }).value[0] === " = ")) {
    const eqIdx = chunks.findIndex(
      c => Array.isArray((c as { value?: unknown[] })?.value) && (c as { value: unknown[] }).value[0] === " = ",
    );
    const rawParam = chunks[eqIdx + 1];
    const expectedValue =
      rawParam && typeof rawParam === "object" && "value" in (rawParam as Record<string, unknown>)
        ? (rawParam as { value: unknown }).value
        : rawParam;
    return row[colChunk.name] === expectedValue;
  }

  // Compound `and(...)`
  return chunks
    .filter(c => Boolean(c) && typeof c === "object" && "queryChunks" in (c as Record<string, unknown>))
    .every(sub => matchesDrizzleFilter(row, sub));
}

function createStatefulMockDb(seed: {
  tasks?: Array<Partial<typeof tasks.$inferSelect> & { id: number; userId: number; title: string }>;
  plans?: Array<Partial<typeof aiPlans.$inferSelect> & { id: number; userId: number; title: string; planJson: string }>;
} = {}) {
  const proposalRows: Array<typeof aiApprovalProposals.$inferSelect> = [];
  const workflowRows: Array<typeof aiWorkflowRuns.$inferSelect> = [];
  const activityRows: Array<typeof studentActivityEvents.$inferSelect> = [];
  const taskRows: Array<typeof tasks.$inferSelect> = (seed.tasks ?? []).map(t => ({
    id: t.id,
    userId: t.userId,
    goalId: t.goalId ?? null,
    bookId: t.bookId ?? null,
    title: t.title,
    notes: t.notes ?? null,
    category: t.category ?? "عام",
    priority: t.priority ?? "medium",
    estimatedMinutes: t.estimatedMinutes ?? null,
    status: t.status ?? "todo",
    dueAt: t.dueAt ?? null,
    completedAt: t.completedAt ?? null,
    createdAt: t.createdAt ?? new Date("2026-12-01T10:00:00.000Z"),
    updatedAt: t.updatedAt ?? new Date("2026-12-01T10:00:00.000Z"),
  }));
  const planRows: Array<typeof aiPlans.$inferSelect> = (seed.plans ?? []).map(p => ({
    id: p.id,
    userId: p.userId,
    prompt: p.prompt ?? "SIE_DAILY_PLAN_V5:test",
    title: p.title,
    planJson: p.planJson,
    createdAt: p.createdAt ?? new Date("2026-12-01T10:00:00.000Z"),
  }));

  let nextProposalId = 100;
  let nextTaskId = 500;
  let nextRunId = 900;
  let nextActivityId = 1;
  let transactionCount = 0;

  const getStoreForTable = (table: unknown): Array<Record<string, any>> => {
    if (table === aiApprovalProposals) return proposalRows;
    if (table === tasks) return taskRows;
    if (table === aiPlans) return planRows;
    if (table === aiWorkflowRuns) return workflowRows;
    if (table === studentActivityEvents) return activityRows;
    if (table === lessonProgressRecords || table === teacherCourseFacts) return [];
    return [];
  };

  const makeApi = () => ({
    select() {
      return {
        from(table: unknown) {
          let filtered = [...getStoreForTable(table)];
          const chain = {
            where(expr: unknown) {
              filtered = filtered.filter(row => matchesDrizzleFilter(row, expr));
              return chain;
            },
            orderBy() {
              return chain;
            },
            limit(n: number) {
              return Promise.resolve(filtered.slice(0, n));
            },
            then(resolve: (rows: any[]) => void, reject?: (err: unknown) => void) {
              return Promise.resolve(filtered).then(resolve, reject);
            },
          };
          return chain;
        },
      };
    },
    insert(table: unknown) {
      return {
        values(payload: Record<string, unknown>) {
          if (table === aiApprovalProposals) {
            nextProposalId += 1;
            proposalRows.push({
              id: nextProposalId,
              userId: Number(payload.userId),
              conversationId: (payload.conversationId as number | null) ?? null,
              workflowRunId: (payload.workflowRunId as number | null) ?? null,
              proposalType: payload.proposalType as typeof aiApprovalProposals.$inferSelect.proposalType,
              title: String(payload.title),
              rationale: String(payload.rationale),
              impactSummary: String(payload.impactSummary),
              payloadJson: String(payload.payloadJson),
              status: (payload.status as typeof aiApprovalProposals.$inferSelect.status) ?? "pending",
              decidedAt: (payload.decidedAt as Date | null) ?? null,
              executedResultJson: (payload.executedResultJson as string | null) ?? null,
              createdAt: (payload.createdAt as Date) ?? new Date(),
            });
            return Promise.resolve([{ insertId: nextProposalId }]);
          }
          if (table === tasks) {
            nextTaskId += 1;
            taskRows.push({
              id: nextTaskId,
              userId: Number(payload.userId),
              goalId: null,
              bookId: null,
              title: String(payload.title),
              notes: (payload.notes as string | null) ?? null,
              category: String(payload.category ?? "عام"),
              priority: (payload.priority as "low" | "medium" | "high") ?? "medium",
              estimatedMinutes: (payload.estimatedMinutes as number | null) ?? null,
              status: (payload.status as "todo" | "done") ?? "todo",
              dueAt: (payload.dueAt as Date | null) ?? null,
              completedAt: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
            return Promise.resolve([{ insertId: nextTaskId }]);
          }
          if (table === aiWorkflowRuns) {
            nextRunId += 1;
            workflowRows.push({
              id: nextRunId,
              userId: Number(payload.userId),
              workflowType: String(payload.workflowType),
              status: payload.status as typeof aiWorkflowRuns.$inferSelect.status,
              providerId: String(payload.providerId),
              modelId: String(payload.modelId),
              stagesJson: String(payload.stagesJson ?? "[]"),
              inputSummary: String(payload.inputSummary ?? ""),
              outputSummary: null,
              promptTokens: null,
              completionTokens: null,
              durationMs: null,
              errorMessage: null,
              createdAt: (payload.createdAt as Date) ?? new Date(),
              completedAt: null,
            });
            return Promise.resolve([{ insertId: nextRunId }]);
          }
          if (table === studentActivityEvents) {
            nextActivityId += 1;
            activityRows.push({
              id: nextActivityId,
              userId: Number(payload.userId),
              eventType: String(payload.eventType),
              entityType: String(payload.entityType),
              entityId: (payload.entityId as string | null) ?? null,
              summary: String(payload.summary),
              metadataJson: String(payload.metadataJson ?? "{}"),
              createdAt: new Date(),
            });
            return Promise.resolve([{ insertId: nextActivityId }]);
          }
          return Promise.resolve([{ insertId: 1 }]);
        },
      };
    },
    update(table: unknown) {
      return {
        set(patch: Record<string, unknown>) {
          return {
            where(expr: unknown) {
              const store = getStoreForTable(table);
              let affected = 0;
              for (const row of store) {
                if (matchesDrizzleFilter(row, expr)) {
                  Object.assign(row, patch);
                  affected += 1;
                }
              }
              return Promise.resolve([{ affectedRows: affected }]);
            },
          };
        },
      };
    },
    async transaction<T>(fn: (tx: ReturnType<typeof makeApi>) => Promise<T>): Promise<T> {
      transactionCount += 1;
      return fn(makeApi());
    },
  });

  const api = makeApi();
  return {
    db: api,
    proposalRows,
    taskRows,
    planRows,
    activityRows,
    workflowRows,
    getTransactionCount: () => transactionCount,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.AI_API_KEY;
  delete process.env.NVIDIA_API_KEY;
  delete process.env.STUDYFLOW_ALLOW_EXTERNAL_AI;
  mocks.getStudentProfile.mockResolvedValue(null);
  mocks.listTasks.mockResolvedValue([]);
  mocks.listCalendarEvents.mockResolvedValue([]);
  mocks.getLatestAiPlanByPromptPrefix.mockResolvedValue(null);
});

describe("diagnoseStudentOperations", () => {
  it("detects schedule_conflict, overloaded_day, overdue_or_blocked, unmet_gate, and missing_data with Arabic rationale", () => {
    const snapshot: StudentOperationalSnapshot = {
      userId: 10,
      capturedAt: "2026-12-08T10:00:00.000Z",
      studentName: "يوسف",
      educationSystem: "baccalaureate",
      gradeYear: "2",
      track: "general",
      subjectIds: ["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC"],
      planningMode: "task_based",
      customDailyMinutes: null,
      subjects: [
        {
          subjectId: "ARB_G2_BAC",
          nameAr: "اللغة العربية",
          teacherId: "t1",
          teacherName: "أ. محمد",
          deliveryModes: ["online"],
          homeworkPolicy: "yes",
          homeworkRequiredBeforeNextLecture: "yes",
          preLectureExamRequired: "no",
          scheduleSlots: [{ dayOfWeek: 2, startTime: "18:00", confirmed: true }],
          branches: [
            {
              branchId: "ARB_NAHW",
              branchTitle: "النحو",
              lessons: [
                {
                  nodeId: "ARB_U1_N2",
                  title: "تابع الأسماء الخمسة",
                  canonicalState: "awaiting_homework",
                  legacyState: "watched_only",
                  blocked: false,
                  blockerReason: null,
                  awaitingHomework: true,
                  awaitingExam: false,
                  masteryConfirmed: false,
                  prerequisiteNodeIds: ["ARB_U1_N1"],
                },
              ],
            },
          ],
        },
        {
          subjectId: "ENG1_G2_BAC",
          nameAr: "اللغة الإنجليزية",
          teacherId: "t2",
          teacherName: "Mr. Karim",
          deliveryModes: ["online"],
          homeworkPolicy: "no",
          homeworkRequiredBeforeNextLecture: "no",
          preLectureExamRequired: "no",
          // Overlapping within 30 minutes of Arabic on day 2
          scheduleSlots: [{ dayOfWeek: 2, startTime: "18:30", confirmed: true }],
          branches: [
            {
              branchId: "ENG_GRAMMAR",
              branchTitle: "Grammar",
              lessons: [
                {
                  nodeId: "ENG_GRAMMAR_U1_2",
                  title: "Unit 1 Conditional Structures",
                  canonicalState: "blocked",
                  legacyState: "needs_review",
                  blocked: true,
                  blockerReason: "نقطة غير مفهومة في الشرط",
                  awaitingHomework: false,
                  awaitingExam: false,
                  masteryConfirmed: false,
                  prerequisiteNodeIds: [],
                },
              ],
            },
          ],
        },
        {
          subjectId: "HIS_G2_BAC",
          nameAr: "التاريخ",
          teacherId: null,
          teacherName: null,
          deliveryModes: [],
          homeworkPolicy: "unknown",
          homeworkRequiredBeforeNextLecture: "unknown",
          preLectureExamRequired: "unknown",
          scheduleSlots: [],
          branches: [
            {
              branchId: "HIS_LINEAR",
              branchTitle: "التاريخ",
              lessons: [
                {
                  nodeId: "HIS_U1_L1",
                  title: "الدرس الأول",
                  canonicalState: "not_started",
                  legacyState: "not_recorded",
                  blocked: false,
                  blockerReason: null,
                  awaitingHomework: false,
                  awaitingExam: false,
                  masteryConfirmed: false,
                  prerequisiteNodeIds: [],
                },
              ],
            },
          ],
        },
      ],
      openTasks: [
        // 1 overdue task
        {
          id: 1,
          title: "مهمة متأخرة",
          category: "التاريخ",
          priority: "high",
          status: "todo",
          dueAt: "2026-12-06T18:00:00.000Z",
          dueDateKey: "2026-12-06",
          estimatedMinutes: 30,
          goalId: null,
          isOverdue: true,
          matchedSubjectId: "HIS_G2_BAC",
          matchedNodeId: null,
        },
        // 5 tasks on 2026-12-10 -> overloaded_day (>4)
        ...Array.from({ length: 5 }, (_, i) => ({
          id: 10 + i,
          title: `مهمة مزدحمة ${i + 1}`,
          category: "عام",
          priority: (i === 0 ? "high" : "low") as "high" | "low",
          status: "todo" as const,
          dueAt: "2026-12-10T18:00:00.000Z",
          dueDateKey: "2026-12-10",
          estimatedMinutes: 30,
          goalId: null,
          isOverdue: false,
          matchedSubjectId: null,
          matchedNodeId: null,
        })),
      ],
      completedTaskCount: 3,
      overdueTasks: [
        {
          id: 1,
          title: "مهمة متأخرة",
          category: "التاريخ",
          priority: "high",
          status: "todo",
          dueAt: "2026-12-06T18:00:00.000Z",
          dueDateKey: "2026-12-06",
          estimatedMinutes: 30,
          goalId: null,
          isOverdue: true,
          matchedSubjectId: "HIS_G2_BAC",
          matchedNodeId: null,
        },
      ],
      upcomingExams: [
        {
          subjectId: "HIS_G2_BAC",
          title: "التاريخ",
          dateKey: "2026-12-12",
          status: "estimated",
          scopeDefined: false,
          includedNodeIds: [],
        },
      ],
      activePlanSummary: {
        hasPlan: true,
        title: "خطة المذاكرة",
        stepCount: 4,
        deferredCount: 0,
      },
    };

    const report = diagnoseStudentOperations(snapshot, {
      now: new Date("2026-12-08T10:00:00.000Z"),
    });

    expect(report.counts.schedule_conflict).toBeGreaterThanOrEqual(1);
    expect(report.counts.overloaded_day).toBeGreaterThanOrEqual(1);
    expect(report.counts.overdue_or_blocked).toBeGreaterThanOrEqual(2);
    expect(report.counts.unmet_gate).toBeGreaterThanOrEqual(1);
    expect(report.counts.missing_data).toBeGreaterThanOrEqual(2);

    for (const item of report.items) {
      expect(item.id).toBeTruthy();
      expect(item.titleAr).toBeTruthy();
      expect(item.detailAr).toBeTruthy();
      expect(item.rationaleAr).toContain("لماذا نوصي بهذا؟");
      expect(item.suggestedActionLabelAr).toBeTruthy();
    }

    const overloadItem = report.items.find(i => i.kind === "overloaded_day");
    expect(overloadItem?.proposedChange?.proposalType).toBe("rebalance_day");
  });
});

describe("runOperationalAssistantTurn & human-in-the-loop proposals", () => {
  it("runs zero-cost deterministic turn, queues pending proposals, pauses at awaiting_approval, and NEVER mutates tasks or plans", async () => {
    const store = createStatefulMockDb({
      tasks: [
        {
          id: 77,
          userId: 5,
          title: "مذاكرة الأسماء الخمسة",
          priority: "medium",
          status: "todo",
          dueAt: new Date("2026-12-05T18:00:00.000Z"),
        },
      ],
      plans: [
        {
          id: 12,
          userId: 5,
          title: "خطة المذاكرة",
          planJson: JSON.stringify({
            title: "خطة المذاكرة",
            summary: "ملخص",
            durationLabel: "3 أيام",
            steps: [
              { day: "اليوم 1", title: "خطوة 1", detail: "تفصيل خطوة 1", minutes: 0, category: "النحو" },
            ],
            habits: [],
          }),
        },
      ],
    });
    mocks.getDb.mockResolvedValue(store.db);
    mocks.getStudentProfile.mockResolvedValue({
      userId: 5,
      studentName: "مريم",
      educationSystem: "baccalaureate",
      gradeYear: "2",
      track: "general",
      subjects: ["ARB_G2_BAC"],
      subjectIds: ["ARB_G2_BAC"],
      teacherSelections: {},
      backlog: {},
      obstacle: "",
      selection: {},
    });
    mocks.listTasks.mockResolvedValue(store.taskRows);
    mocks.getLatestAiPlanByPromptPrefix.mockResolvedValue(store.planRows[0]);

    const originalDueAt = store.taskRows[0].dueAt?.toISOString();
    const originalPlanJson = store.planRows[0].planJson;

    const result = await runOperationalAssistantTurn({
      userId: 5,
      message: "ما هي أولوياتي الآن وهل عندي مهام متأخرة؟",
      now: new Date("2026-12-08T10:00:00.000Z"),
    });

    expect(result.providerUsed).toBe("deterministic_local");
    expect(result.isDeterministicFallback).toBe(true);
    expect(result.workflowStatus).toBe("awaiting_approval");
    expect(result.replyAr).not.toMatch(/railway/i);
    expect(result.proposals.length).toBeGreaterThanOrEqual(1);
    expect(result.proposals.every(p => p.status === "pending")).toBe(true);
    expect(mocks.invokeLLM).not.toHaveBeenCalled();

    // Critical safety invariant: student tasks and plans remain completely untouched!
    expect(store.taskRows).toHaveLength(1);
    expect(store.taskRows[0].dueAt?.toISOString()).toBe(originalDueAt);
    expect(store.planRows[0].planJson).toBe(originalPlanJson);
  });

  it("approves proposals transactionally (mutating tasks/aiPlans + logging audit event) and rejects with zero mutation", async () => {
    const store = createStatefulMockDb({
      tasks: [
        {
          id: 21,
          userId: 8,
          title: "مهمة قابلة للتعديل",
          priority: "low",
          status: "todo",
          dueAt: new Date("2026-12-05T18:00:00.000Z"),
        },
      ],
      plans: [
        {
          id: 31,
          userId: 8,
          title: "خطة المذاكرة",
          planJson: JSON.stringify({
            title: "خطة المذاكرة",
            summary: "ملخص الخطة الأصلية.",
            durationLabel: "أسبوع",
            steps: [
              {
                day: "اليوم 1",
                title: "مراجعة النحو",
                detail: "مراجعة القاعدة من المصدر.",
                minutes: 0,
                category: "النحو",
                priority: "medium",
              },
            ],
            habits: [],
          }),
        },
      ],
    });
    mocks.getDb.mockResolvedValue(store.db);

    const rescheduleProp = await createOperationalProposal(8, {
      proposalType: "reschedule_task",
      title: "تقديم موعد المهمة 21",
      rationale: "لماذا نوصي بهذا؟ المهمة متأخرة وتحتاج موعدًا محدثًا.",
      impactSummary: "تحديث موعد المهمة 21 إلى 2026-12-09",
      payload: {
        kind: "reschedule_task",
        taskId: 21,
        dueAt: "2026-12-09T20:00:00.000Z",
      },
    });

    const planPatchProp = await createOperationalProposal(8, {
      proposalType: "apply_plan_patch",
      title: "رفع أولوية خطوة النحو",
      rationale: "لماذا نوصي بهذا؟ اقتراب حصة المدرس.",
      impactSummary: "تحديث أولوية الخطوة الأولى في الخطة",
      payload: {
        kind: "apply_plan_patch",
        planId: 31,
        summaryAppend: "تم تحديث الأولوية بموافقة الطالب.",
        stepUpdates: [{ index: 0, priority: "high" }],
      },
    });

    const rejectProp = await createOperationalProposal(8, {
      proposalType: "create_task",
      title: "مهمة مرفوضة",
      rationale: "لماذا نوصي بهذا؟ اقتراح إضافي اختياري.",
      impactSummary: "لن تُنشأ المهمة عند الرفض.",
      payload: {
        kind: "create_task",
        title: "لا يجب إنشاؤها",
        priority: "low",
      },
    });

    // Cross-user approval must be rejected
    await expect(approveOperationalProposal(999, rescheduleProp.id)).rejects.toThrow("غير موجود");

    // Approve task reschedule inside transaction
    const txBeforeApprove = store.getTransactionCount();
    const approvedTaskRes = await approveOperationalProposal(8, rescheduleProp.id);
    expect(approvedTaskRes.proposal.status).toBe("approved");
    expect(store.getTransactionCount()).toBe(txBeforeApprove + 1);
    expect(store.taskRows[0].dueAt?.toISOString()).toBe("2026-12-09T20:00:00.000Z");

    // Double approval must fail cleanly
    await expect(approveOperationalProposal(8, rescheduleProp.id)).rejects.toThrow("مسبقًا");

    // Approve plan patch inside transaction
    const approvedPlanRes = await approveOperationalProposal(8, planPatchProp.id);
    expect(approvedPlanRes.proposal.status).toBe("approved");
    const parsedUpdatedPlan = JSON.parse(store.planRows[0].planJson);
    expect(parsedUpdatedPlan.steps[0].priority).toBe("high");
    expect(parsedUpdatedPlan.summary).toContain("تم تحديث الأولوية بموافقة الطالب");

    // Reject proposal -> zero mutation to tasks or plans
    const taskCountBeforeReject = store.taskRows.length;
    const planJsonBeforeReject = store.planRows[0].planJson;
    const rejected = await rejectOperationalProposal(8, rejectProp.id, "غير مناسب الآن");
    expect(rejected.status).toBe("rejected");
    expect(store.taskRows).toHaveLength(taskCountBeforeReject);
    expect(store.planRows[0].planJson).toBe(planJsonBeforeReject);

    // Approve create_task & rebalance_day proposals
    const createProp = await createOperationalProposal(8, {
      proposalType: "create_task",
      title: "إضافة مهمة متابعة الواجب",
      rationale: "لماذا نوصي بهذا؟ متطلب قبل المحاضرة.",
      impactSummary: "إنشاء مهمة جديدة في القائمة",
      payload: {
        kind: "create_task",
        title: "واجب العربي قبل الحصة",
        category: "اللغة العربية",
        priority: "high",
        dueAt: "2026-12-10T20:00:00.000Z",
      },
    });
    const createdExec = await approveOperationalProposal(8, createProp.id);
    expect(createdExec.executedResult.action).toBe("create_task");
    expect(store.taskRows.some(t => t.title === "واجب العربي قبل الحصة")).toBe(true);

    const rebalanceProp = await createOperationalProposal(8, {
      proposalType: "rebalance_day",
      title: "تخفيف يوم مزدحم",
      rationale: "لماذا نوصي بهذا؟ تقليل الحمل اليومي.",
      impactSummary: "تحريك مهمة إلى يوم أخف",
      payload: {
        kind: "rebalance_day",
        moves: [{ taskId: 21, dueAt: "2026-12-11T20:00:00.000Z", priority: "high" }],
      },
    });
    const rebalanced = await approveOperationalProposal(8, rebalanceProp.id);
    expect(rebalanced.executedResult.movedCount).toBe(1);
    expect(store.taskRows[0].priority).toBe("high");
    expect(store.taskRows[0].dueAt?.toISOString()).toBe("2026-12-11T20:00:00.000Z");

    // Audit log recorded for approvals & rejection
    expect(store.activityRows.some(e => e.eventType === "ai.proposal.approved")).toBe(true);
    expect(store.activityRows.some(e => e.eventType === "ai.proposal.rejected")).toBe(true);

    const pendingList = await listOperationalProposals(8, "pending");
    expect(pendingList).toHaveLength(0);
    const allList = await listOperationalProposals(8);
    expect(allList).toHaveLength(5);
  });

  it("uses configured external LLM when AI_API_KEY is present and strips any legacy Railway mentions", async () => {
    process.env.AI_API_KEY = "test-openrouter-key";
    process.env.STUDYFLOW_ALLOW_EXTERNAL_AI = "true";

    const store = createStatefulMockDb();
    mocks.getDb.mockResolvedValue(store.db);
    mocks.invokeLLM.mockResolvedValue({
      id: "resp-1",
      created: 1,
      model: "openrouter/auto",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: "أولويتك الآن البدء بمراجعة النحو. ملاحظة: بيئة Railway ليست مطلوبة.",
          },
          finish_reason: "stop",
        },
      ],
    });

    const result = await runOperationalAssistantTurn({
      userId: 15,
      message: "ما أولوية اليوم؟",
      includeProposals: false,
      now: new Date("2026-12-08T10:00:00.000Z"),
    });

    expect(mocks.invokeLLM).toHaveBeenCalledOnce();
    expect(result.providerUsed).toBe("openrouter_primary");
    expect(result.isDeterministicFallback).toBe(false);
    expect(result.workflowStatus).toBe("completed");
    expect(result.replyAr).toContain("أولويتك الآن");
    expect(result.replyAr).not.toMatch(/railway/i);
  });
});
