import { and, desc, eq, gte } from "drizzle-orm";
import { aiWorkflowRuns, studentActivityEvents } from "../../drizzle/schema";
import { getDb } from "../db";

export type WorkflowStageStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "awaiting_approval"
  | "blocked";

export type WorkflowStageRecord = {
  stage: string;
  role: string;
  status: WorkflowStageStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  detailAr: string;
};

export type WorkflowRunStatus =
  | "running"
  | "completed"
  | "failed"
  | "awaiting_approval"
  | "blocked";

export type WorkflowRunRecord = {
  id: number;
  userId: number;
  workflowType: string;
  status: WorkflowRunStatus;
  providerId: string;
  modelId: string;
  stages: WorkflowStageRecord[];
  inputSummary: string;
  outputSummary: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: Date;
  completedAt: Date | null;
};

export type CreateWorkflowRunInput = {
  userId: number;
  workflowType: string;
  providerId: string;
  modelId: string;
  stages?: WorkflowStageRecord[];
  inputSummary: string;
  status?: WorkflowRunStatus;
};

export type UpdateWorkflowRunPatch = {
  userId?: number;
  status?: WorkflowRunStatus;
  providerId?: string;
  modelId?: string;
  stages?: WorkflowStageRecord[];
  outputSummary?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  completedAt?: Date | null;
};

export type ProviderUsageEntry = {
  providerId: string;
  runCount: number;
  completedCount: number;
  failedCount: number;
  awaitingApprovalCount: number;
  blockedCount: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalDurationMs: number;
  lastUsedAt: string | null;
};

export type ProviderUsageSummary = {
  userId: number;
  windowDays: number;
  totalRuns: number;
  deterministicRuns: number;
  externalRuns: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  providers: ProviderUsageEntry[];
};

const inMemoryFallbackRuns = new Map<number, WorkflowRunRecord>();
let fallbackRunSeq = -1;

function parseStagesJson(raw: string): WorkflowStageRecord[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WorkflowStageRecord =>
        Boolean(item) && typeof item === "object" && typeof item.stage === "string",
    );
  } catch {
    return [];
  }
}

function extractInsertId(result: unknown): number {
  if (Array.isArray(result) && result[0] && typeof result[0] === "object") {
    return Number((result[0] as { insertId?: unknown }).insertId ?? 0);
  }
  if (result && typeof result === "object" && "insertId" in result) {
    return Number((result as { insertId?: unknown }).insertId ?? 0);
  }
  return 0;
}

function rowToWorkflowRunRecord(row: typeof aiWorkflowRuns.$inferSelect): WorkflowRunRecord {
  return {
    id: row.id,
    userId: row.userId,
    workflowType: row.workflowType,
    status: row.status,
    providerId: row.providerId,
    modelId: row.modelId,
    stages: parseStagesJson(row.stagesJson),
    inputSummary: row.inputSummary,
    outputSummary: row.outputSummary ?? null,
    promptTokens: row.promptTokens ?? null,
    completionTokens: row.completionTokens ?? null,
    durationMs: row.durationMs ?? null,
    errorMessage: row.errorMessage ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(String(row.createdAt)),
    completedAt: row.completedAt
      ? (row.completedAt instanceof Date ? row.completedAt : new Date(String(row.completedAt)))
      : null,
  };
}

async function emitNonBlockingWorkflowAuditEvent(input: {
  userId: number;
  runId: number;
  workflowType: string;
  status: WorkflowRunStatus;
  providerId: string;
  modelId: string;
  durationMs?: number | null;
  errorMessage?: string | null;
}): Promise<void> {
  if (input.status === "running") return;
  try {
    const db = await getDb();
    if (!db) return;

    const eventTypeByStatus: Record<Exclude<WorkflowRunStatus, "running">, string> = {
      completed: "ai.workflow.completed",
      awaiting_approval: "ai.workflow.awaiting_approval",
      failed: "ai.workflow.failed",
      blocked: "ai.workflow.blocked",
    };
    const summaryByStatus: Record<Exclude<WorkflowRunStatus, "running">, string> = {
      completed: `اكتمل مسار التنسيق (${input.workflowType}) عبر ${input.providerId}`,
      awaiting_approval: `مسار (${input.workflowType}) بانتظار موافقة الطالب قبل التنفيذ`,
      failed: `تعذّر إكمال مسار (${input.workflowType}): ${input.errorMessage || "خطأ غير متوقع"}`,
      blocked: `توقّف مسار (${input.workflowType}) بسبب قيد تشغيلي: ${input.errorMessage || "قيد غير مستوفى"}`,
    };

    const metadataJson = JSON.stringify({
      runId: input.runId,
      workflowType: input.workflowType,
      status: input.status,
      providerId: input.providerId,
      modelId: input.modelId,
      durationMs: input.durationMs ?? null,
    }).slice(0, 8_000);

    await db.insert(studentActivityEvents).values({
      userId: input.userId,
      eventType: eventTypeByStatus[input.status],
      entityType: "ai_workflow_run",
      entityId: String(input.runId),
      summary: summaryByStatus[input.status].slice(0, 500),
      metadataJson,
    });
  } catch (error) {
    console.warn(
      "[StudyFlow usageMonitor] Non-blocking audit event failed:",
      error instanceof Error ? error.message.slice(0, 200) : "unknown error",
    );
  }
}

export async function createWorkflowRun(input: CreateWorkflowRunInput): Promise<WorkflowRunRecord> {
  const now = new Date();
  const stages = input.stages ?? [];
  const status: WorkflowRunStatus = input.status ?? "running";
  const workflowType = input.workflowType.trim().slice(0, 60) || "operational_workflow";
  const providerId = input.providerId.trim().slice(0, 60) || "deterministic_local";
  const modelId = input.modelId.trim().slice(0, 120) || "studyflow-deterministic-v2";
  const inputSummary = input.inputSummary.trim().slice(0, 500) || "تشغيل مسار تشغيلي";

  const db = await getDb();
  if (!db) {
    const id = fallbackRunSeq--;
    const record: WorkflowRunRecord = {
      id,
      userId: input.userId,
      workflowType,
      status,
      providerId,
      modelId,
      stages,
      inputSummary,
      outputSummary: null,
      promptTokens: null,
      completionTokens: null,
      durationMs: null,
      errorMessage: null,
      createdAt: now,
      completedAt: null,
    };
    inMemoryFallbackRuns.set(id, record);
    return record;
  }

  const insertResult = await db.insert(aiWorkflowRuns).values({
    userId: input.userId,
    workflowType,
    status,
    providerId,
    modelId,
    stagesJson: JSON.stringify(stages),
    inputSummary,
    createdAt: now,
  });

  const insertId = extractInsertId(insertResult);
  if (insertId > 0) {
    const rows = await db
      .select()
      .from(aiWorkflowRuns)
      .where(and(eq(aiWorkflowRuns.id, insertId), eq(aiWorkflowRuns.userId, input.userId)))
      .limit(1);
    if (rows[0]) {
      return rowToWorkflowRunRecord(rows[0]);
    }
  }

  return {
    id: insertId,
    userId: input.userId,
    workflowType,
    status,
    providerId,
    modelId,
    stages,
    inputSummary,
    outputSummary: null,
    promptTokens: null,
    completionTokens: null,
    durationMs: null,
    errorMessage: null,
    createdAt: now,
    completedAt: null,
  };
}

export async function updateWorkflowRun(
  runId: number,
  patch: UpdateWorkflowRunPatch,
): Promise<WorkflowRunRecord | null> {
  const db = await getDb();

  if (!db || runId < 0) {
    const existing = inMemoryFallbackRuns.get(runId);
    if (!existing) return null;
    if (patch.userId !== undefined && existing.userId !== patch.userId) return null;
    const updated: WorkflowRunRecord = {
      ...existing,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.providerId !== undefined ? { providerId: patch.providerId.slice(0, 60) } : {}),
      ...(patch.modelId !== undefined ? { modelId: patch.modelId.slice(0, 120) } : {}),
      ...(patch.stages !== undefined ? { stages: patch.stages } : {}),
      ...(patch.outputSummary !== undefined ? { outputSummary: patch.outputSummary } : {}),
      ...(patch.promptTokens !== undefined ? { promptTokens: patch.promptTokens } : {}),
      ...(patch.completionTokens !== undefined ? { completionTokens: patch.completionTokens } : {}),
      ...(patch.durationMs !== undefined ? { durationMs: patch.durationMs } : {}),
      ...(patch.errorMessage !== undefined ? { errorMessage: patch.errorMessage?.slice(0, 500) ?? null } : {}),
      ...(patch.completedAt !== undefined ? { completedAt: patch.completedAt } : {}),
    };
    inMemoryFallbackRuns.set(runId, updated);
    return updated;
  }

  const setValues: Partial<typeof aiWorkflowRuns.$inferInsert> = {};
  if (patch.status !== undefined) setValues.status = patch.status;
  if (patch.providerId !== undefined) setValues.providerId = patch.providerId.slice(0, 60);
  if (patch.modelId !== undefined) setValues.modelId = patch.modelId.slice(0, 120);
  if (patch.stages !== undefined) setValues.stagesJson = JSON.stringify(patch.stages);
  if (patch.outputSummary !== undefined) setValues.outputSummary = patch.outputSummary;
  if (patch.promptTokens !== undefined) setValues.promptTokens = patch.promptTokens;
  if (patch.completionTokens !== undefined) setValues.completionTokens = patch.completionTokens;
  if (patch.durationMs !== undefined) setValues.durationMs = patch.durationMs;
  if (patch.errorMessage !== undefined) {
    setValues.errorMessage = patch.errorMessage === null ? null : patch.errorMessage.slice(0, 500);
  }
  if (patch.completedAt !== undefined) setValues.completedAt = patch.completedAt;

  const whereClause =
    patch.userId !== undefined
      ? and(eq(aiWorkflowRuns.id, runId), eq(aiWorkflowRuns.userId, patch.userId))
      : eq(aiWorkflowRuns.id, runId);

  if (Object.keys(setValues).length > 0) {
    await db.update(aiWorkflowRuns).set(setValues).where(whereClause);
  }

  const rows = await db.select().from(aiWorkflowRuns).where(whereClause).limit(1);
  const record = rows[0] ? rowToWorkflowRunRecord(rows[0]) : null;

  if (
    record &&
    patch.status &&
    (patch.status === "completed" ||
      patch.status === "failed" ||
      patch.status === "awaiting_approval" ||
      patch.status === "blocked")
  ) {
    await emitNonBlockingWorkflowAuditEvent({
      userId: record.userId,
      runId: record.id,
      workflowType: record.workflowType,
      status: record.status,
      providerId: record.providerId,
      modelId: record.modelId,
      durationMs: record.durationMs,
      errorMessage: record.errorMessage,
    });
  }

  return record;
}

export async function listWorkflowRunsForUser(
  userId: number,
  limit = 25,
): Promise<WorkflowRunRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(Number.isFinite(limit) ? limit : 25)));
  const db = await getDb();
  if (!db) {
    return [...inMemoryFallbackRuns.values()]
      .filter(run => run.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
      .slice(0, safeLimit);
  }

  const rows = await db
    .select()
    .from(aiWorkflowRuns)
    .where(eq(aiWorkflowRuns.userId, userId))
    .orderBy(desc(aiWorkflowRuns.createdAt), desc(aiWorkflowRuns.id))
    .limit(safeLimit);

  return rows.map(rowToWorkflowRunRecord);
}

export async function getProviderUsageSummary(
  userId: number,
  windowDays = 30,
): Promise<ProviderUsageSummary> {
  const safeWindowDays = Math.max(1, Math.min(365, Math.trunc(Number.isFinite(windowDays) ? windowDays : 30)));
  const cutoff = new Date(Date.now() - safeWindowDays * 86_400_000);
  const db = await getDb();

  const runs: WorkflowRunRecord[] = db
    ? (
        await db
          .select()
          .from(aiWorkflowRuns)
          .where(and(eq(aiWorkflowRuns.userId, userId), gte(aiWorkflowRuns.createdAt, cutoff)))
          .orderBy(desc(aiWorkflowRuns.createdAt), desc(aiWorkflowRuns.id))
          .limit(500)
      ).map(rowToWorkflowRunRecord)
    : [...inMemoryFallbackRuns.values()].filter(
        run => run.userId === userId && run.createdAt.getTime() >= cutoff.getTime(),
      );

  const byProvider = new Map<string, ProviderUsageEntry>();
  let deterministicRuns = 0;
  let externalRuns = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  for (const run of runs) {
    if (run.providerId === "deterministic_local") deterministicRuns += 1;
    else externalRuns += 1;

    const promptTokens = Math.max(0, Number(run.promptTokens ?? 0) || 0);
    const completionTokens = Math.max(0, Number(run.completionTokens ?? 0) || 0);
    const durationMs = Math.max(0, Number(run.durationMs ?? 0) || 0);
    totalPromptTokens += promptTokens;
    totalCompletionTokens += completionTokens;

    const existing = byProvider.get(run.providerId) ?? {
      providerId: run.providerId,
      runCount: 0,
      completedCount: 0,
      failedCount: 0,
      awaitingApprovalCount: 0,
      blockedCount: 0,
      totalPromptTokens: 0,
      totalCompletionTokens: 0,
      totalDurationMs: 0,
      lastUsedAt: null,
    };

    existing.runCount += 1;
    if (run.status === "completed") existing.completedCount += 1;
    else if (run.status === "failed") existing.failedCount += 1;
    else if (run.status === "awaiting_approval") existing.awaitingApprovalCount += 1;
    else if (run.status === "blocked") existing.blockedCount += 1;

    existing.totalPromptTokens += promptTokens;
    existing.totalCompletionTokens += completionTokens;
    existing.totalDurationMs += durationMs;

    const createdIso = run.createdAt.toISOString();
    if (!existing.lastUsedAt || createdIso > existing.lastUsedAt) {
      existing.lastUsedAt = createdIso;
    }

    byProvider.set(run.providerId, existing);
  }

  return {
    userId,
    windowDays: safeWindowDays,
    totalRuns: runs.length,
    deterministicRuns,
    externalRuns,
    totalPromptTokens,
    totalCompletionTokens,
    providers: [...byProvider.values()].sort((a, b) => b.runCount - a.runCount),
  };
}
