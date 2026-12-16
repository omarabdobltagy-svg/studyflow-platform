import {
  computeExponentialBackoffMs,
  isDefaultRetryableProviderError,
  type AIProviderId,
} from "./providers";
import {
  createWorkflowRun,
  updateWorkflowRun,
  type WorkflowStageRecord,
} from "./usageMonitor";

export const AI_ORCHESTRATION_ROLES = [
  "planner",
  "researcher",
  "analyst",
  "executor",
  "reviewer",
  "validator",
] as const;

export type AIOrchestrationRole = typeof AI_ORCHESTRATION_ROLES[number];

export const AI_WORKFLOW_STAGES = [
  "planning",
  "reasoning",
  "decomposition",
  "execution",
  "validation",
  "verification",
  "synthesis",
  "human_approval",
] as const;

export type AIWorkflowStageName = typeof AI_WORKFLOW_STAGES[number];

export type WorkflowStepOutcome = {
  detailAr?: string;
  requiresHumanApproval?: boolean;
  blockedReasonAr?: string;
};

export type WorkflowStepContext<TInput> = {
  userId: number;
  runId: number;
  workflowType: string;
  input: TInput;
  state: Record<string, unknown>;
  signal: AbortSignal;
  recordProviderUsage: (usage: {
    providerId?: AIProviderId;
    modelId?: string;
    promptTokens?: number;
    completionTokens?: number;
  }) => void;
  requestHumanApproval: (detailAr?: string) => void;
};

export type OrchestratedWorkflowStep<TInput> = {
  stage: AIWorkflowStageName;
  role: AIOrchestrationRole;
  detailAr?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  run: (ctx: WorkflowStepContext<TInput>) => Promise<void | WorkflowStepOutcome>;
};

export type ExecuteOrchestratedWorkflowOptions<TInput, TOutput> = {
  userId: number;
  workflowType: string;
  input: TInput;
  inputSummary: string;
  initialProviderId?: AIProviderId;
  initialModelId?: string;
  steps: ReadonlyArray<OrchestratedWorkflowStep<TInput>>;
  buildOutput: (ctx: {
    input: TInput;
    state: Record<string, unknown>;
    stages: WorkflowStageRecord[];
    awaitingApproval: boolean;
    providerId: AIProviderId;
    modelId: string;
  }) => TOutput | Promise<TOutput>;
  summarizeOutput?: (output: TOutput) => string;
  isRetryableStepError?: (error: unknown) => boolean;
};

export type OrchestratedWorkflowResult<TOutput> = {
  ok: boolean;
  runId: number;
  status: "completed" | "awaiting_approval" | "failed" | "blocked";
  providerId: AIProviderId;
  modelId: string;
  stages: WorkflowStageRecord[];
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  output?: TOutput;
  error?: string;
};

const DEFAULT_STAGE_LABELS_AR: Record<AIWorkflowStageName, string> = {
  planning: "تخطيط مسار العمل",
  reasoning: "تحليل المعطيات والسياق",
  decomposition: "تفكيك الخطوات والقيود",
  execution: "تنفيذ المعالجة الأساسية",
  validation: "التحقق من السلامة والاتساق",
  verification: "مراجعة القواعد وعدم التكرار",
  synthesis: "تجميع النتيجة والمقترحات",
  human_approval: "بانتظار موافقة الطالب قبل التنفيذ",
};

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runStepWithTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
  stage: AIWorkflowStageName,
): Promise<T> {
  const controller = new AbortController();
  const safeTimeoutMs = Math.max(10, Math.trunc(timeoutMs));
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race<T>([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutError = new Error(
            `انتهت مهلة المرحلة (${stage}) بعد ${safeTimeoutMs}ms`,
          );
          controller.abort(timeoutError);
          reject(timeoutError);
        }, safeTimeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Multi-stage typed workflow pipeline.
 * Runs each stage sequentially with real timing & stage persistence in `aiWorkflowRuns`,
 * enforces timeouts/retries, pauses at `awaiting_approval` for mutating proposals,
 * and never triggers extra LLM calls per logical role.
 */
export async function executeOrchestratedWorkflow<TInput, TOutput>(
  options: ExecuteOrchestratedWorkflowOptions<TInput, TOutput>,
): Promise<OrchestratedWorkflowResult<TOutput>> {
  const pipelineStartedAt = Date.now();
  let providerId: AIProviderId = options.initialProviderId ?? "deterministic_local";
  let modelId = options.initialModelId?.trim() || "studyflow-deterministic-v2";
  let promptTokens = 0;
  let completionTokens = 0;
  let awaitingApproval = false;
  let approvalDetailAr: string | undefined;

  const stages: WorkflowStageRecord[] = options.steps.map(step => ({
    stage: step.stage,
    role: step.role,
    status: "pending",
    startedAt: new Date(pipelineStartedAt).toISOString(),
    detailAr: step.detailAr || DEFAULT_STAGE_LABELS_AR[step.stage],
  }));

  const run = await createWorkflowRun({
    userId: options.userId,
    workflowType: options.workflowType,
    providerId,
    modelId,
    stages,
    inputSummary: options.inputSummary,
    status: "running",
  });

  const state: Record<string, unknown> = {};
  const isRetryable = options.isRetryableStepError ?? isDefaultRetryableProviderError;

  const recordProviderUsage = (usage: {
    providerId?: AIProviderId;
    modelId?: string;
    promptTokens?: number;
    completionTokens?: number;
  }) => {
    if (usage.providerId) providerId = usage.providerId;
    if (usage.modelId?.trim()) modelId = usage.modelId.trim();
    if (typeof usage.promptTokens === "number" && Number.isFinite(usage.promptTokens)) {
      promptTokens += Math.max(0, Math.trunc(usage.promptTokens));
    }
    if (typeof usage.completionTokens === "number" && Number.isFinite(usage.completionTokens)) {
      completionTokens += Math.max(0, Math.trunc(usage.completionTokens));
    }
  };

  const requestHumanApproval = (detailAr?: string) => {
    awaitingApproval = true;
    if (detailAr?.trim()) approvalDetailAr = detailAr.trim();
  };

  for (let i = 0; i < options.steps.length; i++) {
    const step = options.steps[i];
    const stepStartedMs = Date.now();
    stages[i] = {
      ...stages[i],
      status: "running",
      startedAt: new Date(stepStartedMs).toISOString(),
    };

    const maxRetries = Math.max(0, step.maxRetries ?? 0);
    const timeoutMs = Math.max(10, step.timeoutMs ?? 30_000);
    let stepOutcome: WorkflowStepOutcome | undefined;
    let stepError: unknown = null;
    let stepSucceeded = false;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await runStepWithTimeout(
          timeoutMs,
          signal =>
            step.run({
              userId: options.userId,
              runId: run.id,
              workflowType: options.workflowType,
              input: options.input,
              state,
              signal,
              recordProviderUsage,
              requestHumanApproval,
            }),
          step.stage,
        );
        stepOutcome = result ?? undefined;
        stepSucceeded = true;
        break;
      } catch (error) {
        stepError = error;
        if (attempt < maxRetries && isRetryable(error)) {
          const delayMs = computeExponentialBackoffMs(
            attempt,
            step.baseDelayMs ?? 150,
            4_000,
          );
          await sleep(delayMs);
          continue;
        }
        break;
      }
    }

    const stepFinishedMs = Date.now();
    const stepDurationMs = Math.max(0, stepFinishedMs - stepStartedMs);

    if (!stepSucceeded) {
      const errorMessage =
        stepError instanceof Error ? stepError.message : String(stepError || "فشل غير معروف");
      stages[i] = {
        ...stages[i],
        status: "failed",
        completedAt: new Date(stepFinishedMs).toISOString(),
        durationMs: stepDurationMs,
        detailAr: errorMessage.slice(0, 400),
      };
      const totalDurationMs = Math.max(0, stepFinishedMs - pipelineStartedAt);
      await updateWorkflowRun(run.id, {
        userId: options.userId,
        status: "failed",
        providerId,
        modelId,
        stages,
        promptTokens,
        completionTokens,
        durationMs: totalDurationMs,
        errorMessage: errorMessage.slice(0, 500),
        completedAt: new Date(stepFinishedMs),
      });
      return {
        ok: false,
        runId: run.id,
        status: "failed",
        providerId,
        modelId,
        stages,
        durationMs: totalDurationMs,
        promptTokens,
        completionTokens,
        error: errorMessage,
      };
    }

    if (stepOutcome?.blockedReasonAr) {
      stages[i] = {
        ...stages[i],
        status: "blocked",
        completedAt: new Date(stepFinishedMs).toISOString(),
        durationMs: stepDurationMs,
        detailAr: stepOutcome.blockedReasonAr,
      };
      const totalDurationMs = Math.max(0, stepFinishedMs - pipelineStartedAt);
      await updateWorkflowRun(run.id, {
        userId: options.userId,
        status: "blocked",
        providerId,
        modelId,
        stages,
        promptTokens,
        completionTokens,
        durationMs: totalDurationMs,
        errorMessage: stepOutcome.blockedReasonAr.slice(0, 500),
        completedAt: new Date(stepFinishedMs),
      });
      return {
        ok: false,
        runId: run.id,
        status: "blocked",
        providerId,
        modelId,
        stages,
        durationMs: totalDurationMs,
        promptTokens,
        completionTokens,
        error: stepOutcome.blockedReasonAr,
      };
    }

    if (stepOutcome?.requiresHumanApproval) {
      awaitingApproval = true;
      if (stepOutcome.detailAr?.trim()) approvalDetailAr = stepOutcome.detailAr.trim();
    }

    if (step.stage === "human_approval" && awaitingApproval) {
      stages[i] = {
        ...stages[i],
        status: "awaiting_approval",
        durationMs: stepDurationMs,
        detailAr:
          approvalDetailAr ||
          stepOutcome?.detailAr ||
          DEFAULT_STAGE_LABELS_AR.human_approval,
      };
      break;
    }

    stages[i] = {
      ...stages[i],
      status: "completed",
      completedAt: new Date(stepFinishedMs).toISOString(),
      durationMs: stepDurationMs,
      detailAr: stepOutcome?.detailAr || stages[i].detailAr,
    };
  }

  if (awaitingApproval && !stages.some(stage => stage.stage === "human_approval")) {
    stages.push({
      stage: "human_approval",
      role: "validator",
      status: "awaiting_approval",
      startedAt: new Date().toISOString(),
      detailAr: approvalDetailAr || DEFAULT_STAGE_LABELS_AR.human_approval,
    });
  }

  try {
    const output = await options.buildOutput({
      input: options.input,
      state,
      stages,
      awaitingApproval,
      providerId,
      modelId,
    });
    const completedMs = Date.now();
    const totalDurationMs = Math.max(0, completedMs - pipelineStartedAt);
    const finalStatus = awaitingApproval ? "awaiting_approval" : "completed";
    const outputSummary = options.summarizeOutput
      ? options.summarizeOutput(output)
      : undefined;

    await updateWorkflowRun(run.id, {
      userId: options.userId,
      status: finalStatus,
      providerId,
      modelId,
      stages,
      ...(outputSummary !== undefined ? { outputSummary } : {}),
      promptTokens,
      completionTokens,
      durationMs: totalDurationMs,
      completedAt: awaitingApproval ? null : new Date(completedMs),
    });

    return {
      ok: true,
      runId: run.id,
      status: finalStatus,
      providerId,
      modelId,
      stages,
      durationMs: totalDurationMs,
      promptTokens,
      completionTokens,
      output,
    };
  } catch (error) {
    const failedMs = Date.now();
    const totalDurationMs = Math.max(0, failedMs - pipelineStartedAt);
    const errorMessage = error instanceof Error ? error.message : String(error);

    await updateWorkflowRun(run.id, {
      userId: options.userId,
      status: "failed",
      providerId,
      modelId,
      stages,
      promptTokens,
      completionTokens,
      durationMs: totalDurationMs,
      errorMessage: errorMessage.slice(0, 500),
      completedAt: new Date(failedMs),
    });

    return {
      ok: false,
      runId: run.id,
      status: "failed",
      providerId,
      modelId,
      stages,
      durationMs: totalDurationMs,
      promptTokens,
      completionTokens,
      error: errorMessage,
    };
  }
}
