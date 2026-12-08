import { ENV } from "../_core/env";

export type AIProviderId =
  | "deterministic_local"
  | "openrouter_primary"
  | "nvidia_nim"
  | "gemini_video"
  | "forge_gateway";

export type AIProviderChargeRisk = "none" | "free_tier_limited" | "usage_billed";

export type AIProviderDescriptor = {
  id: AIProviderId;
  labelAr: string;
  configured: boolean;
  available: boolean;
  zeroCost: boolean;
  chargeRisk: AIProviderChargeRisk;
  supportsStructuredJson: boolean;
  supportsStreaming: boolean;
  supportsToolCalling: boolean;
  supportsVision: boolean;
  contextWindowTokens: number;
  defaultModel: string;
  timeoutMs: number;
  maxRetries: number;
  fallbackTarget: AIProviderId | null;
  blockedReason: string | null;
};

export type ProviderSelectionRequirements = {
  requireStructuredJson?: boolean;
  requireStreaming?: boolean;
  requireVision?: boolean;
  requireToolCalling?: boolean;
  preferZeroCost?: boolean;
  preferredProvider?: AIProviderId;
};

export type ProviderPolicyOptions<TResult> = {
  requirements?: ProviderSelectionRequirements;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  allowFallback?: boolean;
  executeExternal?: (
    provider: AIProviderDescriptor,
    ctx: { attempt: number; signal: AbortSignal },
  ) => Promise<TResult>;
  executeDeterministic: (ctx: {
    reason: string | null;
    provider: AIProviderDescriptor;
  }) => Promise<TResult> | TResult;
  isRetryableError?: (error: unknown) => boolean;
};

export type ProviderExecutionResult<TResult> = {
  data: TResult;
  providerUsed: AIProviderId;
  modelUsed: string;
  isDeterministicFallback: boolean;
  attempts: number;
  durationMs: number;
  fallbackReason: string | null;
  warnings: string[];
};

function hasNonEmptyEnv(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function externalBlockedReason(
  configured: boolean,
  envVarName: string,
  allowExternalAi: boolean,
): string | null {
  if (!allowExternalAi) {
    return "تم تعطيل المزوّدات الخارجية عبر STUDYFLOW_ALLOW_EXTERNAL_AI=false.";
  }
  if (!configured) {
    return `مفتاح ${envVarName} غير مُعد في متغيرات البيئة.`;
  }
  return null;
}

/**
 * Layer 1-6: Canonical provider registry combining credential presence,
 * runtime policy gates (`STUDYFLOW_ALLOW_EXTERNAL_AI`), cost classification,
 * capability flags, timeout/retry limits, and fallback targets.
 */
export function listAIProviders(): AIProviderDescriptor[] {
  const allowExternalAi = ENV.allowExternalAi;
  const openRouterConfigured = hasNonEmptyEnv(ENV.aiApiKey);
  const nvidiaConfigured = hasNonEmptyEnv(ENV.nvidiaApiKey);
  const geminiConfigured = hasNonEmptyEnv(ENV.geminiApiKey);
  const forgeConfigured = hasNonEmptyEnv(ENV.forgeApiKey);

  return [
    {
      id: "deterministic_local",
      labelAr: "المحرك المحلي الحتمي (صفر تكلفة)",
      configured: true,
      available: true,
      zeroCost: true,
      chargeRisk: "none",
      supportsStructuredJson: true,
      supportsStreaming: false,
      supportsToolCalling: false,
      supportsVision: false,
      contextWindowTokens: 128_000,
      defaultModel: "studyflow-deterministic-v2",
      timeoutMs: 10_000,
      maxRetries: 0,
      fallbackTarget: null,
      blockedReason: null,
    },
    {
      id: "openrouter_primary",
      labelAr: "OpenRouter / المزوّد اللغوي الأساسي",
      configured: openRouterConfigured,
      available: allowExternalAi && openRouterConfigured,
      zeroCost: false,
      chargeRisk: "usage_billed",
      supportsStructuredJson: true,
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: true,
      contextWindowTokens: 128_000,
      defaultModel: ENV.aiModel.trim() || "openrouter/auto",
      timeoutMs: 45_000,
      maxRetries: 2,
      fallbackTarget: "nvidia_nim",
      blockedReason: externalBlockedReason(openRouterConfigured, "AI_API_KEY", allowExternalAi),
    },
    {
      id: "nvidia_nim",
      labelAr: "NVIDIA NIM (المزوّد الاحتياطي)",
      configured: nvidiaConfigured,
      available: allowExternalAi && nvidiaConfigured,
      zeroCost: false,
      chargeRisk: "free_tier_limited",
      supportsStructuredJson: true,
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsVision: false,
      contextWindowTokens: 128_000,
      defaultModel: ENV.nvidiaModel.trim() || "nvidia/nemotron-3-ultra-550b-a55b",
      timeoutMs: 60_000,
      maxRetries: 2,
      fallbackTarget: "deterministic_local",
      blockedReason: externalBlockedReason(nvidiaConfigured, "NVIDIA_API_KEY", allowExternalAi),
    },
    {
      id: "gemini_video",
      labelAr: "Google Gemini (تحليل فيديو المعلمين)",
      configured: geminiConfigured,
      available: allowExternalAi && geminiConfigured,
      zeroCost: false,
      chargeRisk: "usage_billed",
      supportsStructuredJson: true,
      supportsStreaming: false,
      supportsToolCalling: false,
      supportsVision: true,
      contextWindowTokens: 1_000_000,
      defaultModel: process.env.GEMINI_VIDEO_MODEL?.trim() || "gemini-3.8-flash",
      timeoutMs: 90_000,
      maxRetries: 1,
      fallbackTarget: "deterministic_local",
      blockedReason: externalBlockedReason(geminiConfigured, "GEMINI_API_KEY", allowExternalAi),
    },
    {
      id: "forge_gateway",
      labelAr: "بوابة Forge (موروثة)",
      configured: forgeConfigured,
      available: allowExternalAi && forgeConfigured,
      zeroCost: false,
      chargeRisk: "usage_billed",
      supportsStructuredJson: true,
      supportsStreaming: false,
      supportsToolCalling: false,
      supportsVision: true,
      contextWindowTokens: 64_000,
      defaultModel: "forge-gateway",
      timeoutMs: 45_000,
      maxRetries: 1,
      fallbackTarget: "deterministic_local",
      blockedReason: externalBlockedReason(forgeConfigured, "BUILT_IN_FORGE_API_KEY", allowExternalAi),
    },
  ];
}

export function getAIProviderDescriptor(id: AIProviderId): AIProviderDescriptor {
  const found = listAIProviders().find(provider => provider.id === id);
  if (!found) {
    throw new Error(`Unknown AI provider: ${id}`);
  }
  return found;
}

function matchesRequirements(
  provider: AIProviderDescriptor,
  requirements: ProviderSelectionRequirements,
): boolean {
  if (!provider.available) return false;
  if (requirements.requireStructuredJson && !provider.supportsStructuredJson) return false;
  if (requirements.requireStreaming && !provider.supportsStreaming) return false;
  if (requirements.requireVision && !provider.supportsVision) return false;
  if (requirements.requireToolCalling && !provider.supportsToolCalling) return false;
  return true;
}

/**
 * Layer 7: Selects the best available provider honoring zero-cost guards and capability requirements.
 * Always falls back to `deterministic_local` when external credentials are missing or disallowed.
 */
export function selectAIProvider(
  requirements: ProviderSelectionRequirements = {},
): AIProviderDescriptor {
  const providers = listAIProviders();
  const byId = new Map<AIProviderId, AIProviderDescriptor>(
    providers.map(provider => [provider.id, provider]),
  );
  const deterministic = byId.get("deterministic_local")!;

  if (requirements.preferredProvider) {
    const preferred = byId.get(requirements.preferredProvider);
    if (preferred && matchesRequirements(preferred, requirements)) {
      return preferred;
    }
  }

  const orderedIds: AIProviderId[] = requirements.preferZeroCost
    ? ["deterministic_local", "openrouter_primary", "nvidia_nim", "gemini_video", "forge_gateway"]
    : requirements.requireVision
      ? ["gemini_video", "openrouter_primary", "forge_gateway", "nvidia_nim", "deterministic_local"]
      : ["openrouter_primary", "nvidia_nim", "gemini_video", "forge_gateway", "deterministic_local"];

  for (const id of orderedIds) {
    const candidate = byId.get(id);
    if (candidate && matchesRequirements(candidate, requirements)) {
      return candidate;
    }
  }

  return deterministic;
}

export function computeExponentialBackoffMs(
  attempt: number,
  baseDelayMs = 250,
  maxDelayMs = 8_000,
): number {
  const safeBase = Math.max(0, baseDelayMs);
  const safeMax = Math.max(safeBase, maxDelayMs);
  const cap = Math.min(safeBase * 2 ** Math.max(0, attempt), safeMax);
  // Bounded equal jitter prevents retry storms while keeping backoff deterministic in shape.
  return Math.round(cap / 2 + Math.random() * (cap / 2));
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function isDefaultRetryableProviderError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  if (/is not configured|allowExternalAi|401\b|403\b|402\b|400\b|invalid[_\s-]?api[_\s-]?key/i.test(message)) {
    return false;
  }
  if (/insufficient[_\s-]?(?:credits?|quota|balance)|out of credits|credit balance|quota.{0,30}(?:exceeded|exhausted)|payment required/i.test(message)) {
    return false;
  }
  return /timed?\s*out|timeout|abort|408\b|425\b|429\b|500\b|502\b|503\b|504\b|econnreset|etimedout|enotfound|fetch failed|network/i.test(
    message,
  );
}

async function runAttemptWithTimeout<T>(
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  const safeTimeoutMs = Math.max(10, Math.trunc(timeoutMs));
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race<T>([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutError = new Error(`${label} timed out after ${safeTimeoutMs}ms`);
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
 * Layer 8-10: Executes a provider-governed operation with timeout enforcement,
 * exponential backoff retries, ordered fallback routing, and transparent
 * attribution (`providerUsed`, `modelUsed`, `isDeterministicFallback`).
 */
export async function runWithProviderPolicy<TResult>(
  options: ProviderPolicyOptions<TResult>,
): Promise<ProviderExecutionResult<TResult>> {
  const startedAt = Date.now();
  const requirements = options.requirements ?? {};
  const providers = listAIProviders();
  const byId = new Map(providers.map(provider => [provider.id, provider]));
  const deterministic = byId.get("deterministic_local")!;
  const allowFallback = options.allowFallback !== false;
  const warnings: string[] = [];

  const primary = selectAIProvider(requirements);
  const canExecuteExternal = Boolean(options.executeExternal);

  if (!canExecuteExternal || primary.id === "deterministic_local" || !primary.available) {
    let fallbackReason: string | null = null;
    let isDeterministicFallback = false;

    if (canExecuteExternal && !requirements.preferZeroCost && requirements.preferredProvider !== "deterministic_local") {
      const preferred = requirements.preferredProvider ? byId.get(requirements.preferredProvider) : byId.get("openrouter_primary");
      fallbackReason = preferred?.blockedReason ?? primary.blockedReason ?? "لا يتوفر مزوّد خارجي متاح حاليًا.";
      isDeterministicFallback = true;
      warnings.push(fallbackReason);
    }

    if (isDeterministicFallback && !allowFallback) {
      throw new Error(fallbackReason ?? "لا يتوفر مزوّد خارجي متاح حاليًا.");
    }

    const data = await options.executeDeterministic({
      reason: fallbackReason,
      provider: deterministic,
    });

    return {
      data,
      providerUsed: "deterministic_local",
      modelUsed: deterministic.defaultModel,
      isDeterministicFallback,
      attempts: 1,
      durationMs: Math.max(0, Date.now() - startedAt),
      fallbackReason,
      warnings,
    };
  }

  // Build ordered external attempt chain following fallbackTarget links.
  const chain: AIProviderDescriptor[] = [];
  const visited = new Set<AIProviderId>();
  let cursor: AIProviderDescriptor | undefined = primary;
  while (cursor && cursor.id !== "deterministic_local" && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    if (matchesRequirements(cursor, requirements)) {
      chain.push(cursor);
    }
    cursor = cursor.fallbackTarget ? byId.get(cursor.fallbackTarget) : undefined;
  }

  const isRetryable = options.isRetryableError ?? isDefaultRetryableProviderError;
  let totalAttempts = 0;
  let lastErrorMessage = "تعذّر استدعاء المزوّد الخارجي.";

  for (const candidate of chain) {
    const maxRetries = Math.max(0, options.maxRetries ?? candidate.maxRetries);
    const timeoutMs = Math.max(10, options.timeoutMs ?? candidate.timeoutMs);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      totalAttempts += 1;
      try {
        const data = await runAttemptWithTimeout(
          timeoutMs,
          signal => options.executeExternal!(candidate, { attempt, signal }),
          candidate.id,
        );
        return {
          data,
          providerUsed: candidate.id,
          modelUsed: candidate.defaultModel,
          isDeterministicFallback: false,
          attempts: totalAttempts,
          durationMs: Math.max(0, Date.now() - startedAt),
          fallbackReason: null,
          warnings,
        };
      } catch (error) {
        lastErrorMessage = error instanceof Error ? error.message : String(error);
        const shouldRetry = attempt < maxRetries && isRetryable(error);
        if (shouldRetry) {
          const delayMs = computeExponentialBackoffMs(
            attempt,
            options.baseDelayMs ?? 250,
            options.maxDelayMs ?? 8_000,
          );
          warnings.push(`${candidate.id} retry ${attempt + 1}/${maxRetries}: ${lastErrorMessage}`);
          await sleep(delayMs);
          continue;
        }
        warnings.push(`${candidate.id} failed: ${lastErrorMessage}`);
        break;
      }
    }
  }

  if (!allowFallback) {
    throw new Error(lastErrorMessage);
  }

  const data = await options.executeDeterministic({
    reason: lastErrorMessage,
    provider: deterministic,
  });

  return {
    data,
    providerUsed: "deterministic_local",
    modelUsed: deterministic.defaultModel,
    isDeterministicFallback: true,
    attempts: Math.max(1, totalAttempts),
    durationMs: Math.max(0, Date.now() - startedAt),
    fallbackReason: lastErrorMessage,
    warnings,
  };
}
