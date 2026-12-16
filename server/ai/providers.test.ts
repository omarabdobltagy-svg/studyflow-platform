import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeExponentialBackoffMs,
  getAIProviderDescriptor,
  isDefaultRetryableProviderError,
  listAIProviders,
  runWithProviderPolicy,
  selectAIProvider,
} from "./providers";

function clearProviderEnv() {
  vi.stubEnv("STUDYFLOW_ALLOW_EXTERNAL_AI", "true");
  vi.stubEnv("AI_API_KEY", "");
  vi.stubEnv("AI_MODEL", "");
  vi.stubEnv("NVIDIA_API_KEY", "");
  vi.stubEnv("NVIDIA_MODEL", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("GEMINI_VIDEO_MODEL", "");
  vi.stubEnv("BUILT_IN_FORGE_API_KEY", "");
}

describe("AI providers registry & policy", () => {
  beforeEach(() => {
    clearProviderEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe("listAIProviders & getAIProviderDescriptor", () => {
    it("always marks deterministic_local as configured, available, and zero-cost while blocking unconfigured external providers", () => {
      const providers = listAIProviders();
      const deterministic = providers.find(p => p.id === "deterministic_local");
      expect(deterministic).toBeDefined();
      expect(deterministic).toMatchObject({
        id: "deterministic_local",
        configured: true,
        available: true,
        zeroCost: true,
        chargeRisk: "none",
        supportsStructuredJson: true,
        blockedReason: null,
      });

      const externalIds = [
        "openrouter_primary",
        "nvidia_nim",
        "gemini_video",
        "forge_gateway",
      ] as const;
      for (const id of externalIds) {
        const provider = providers.find(p => p.id === id);
        expect(provider).toBeDefined();
        expect(provider!.configured).toBe(false);
        expect(provider!.available).toBe(false);
        expect(provider!.zeroCost).toBe(false);
        expect(provider!.blockedReason).toBeTruthy();
      }
    });

    it("gates external providers on both non-empty API keys and ENV.allowExternalAi", () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test-123");
      vi.stubEnv("AI_MODEL", "anthropic/claude-sonnet");
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test-123");
      vi.stubEnv("NVIDIA_MODEL", "nvidia/custom-model");
      vi.stubEnv("GEMINI_API_KEY", "AIza-test-123");
      vi.stubEnv("GEMINI_VIDEO_MODEL", "gemini-3.8-pro");
      vi.stubEnv("BUILT_IN_FORGE_API_KEY", "forge-test-123");

      const enabled = listAIProviders();
      expect(enabled.find(p => p.id === "openrouter_primary")).toMatchObject({
        configured: true,
        available: true,
        defaultModel: "anthropic/claude-sonnet",
        blockedReason: null,
      });
      expect(enabled.find(p => p.id === "nvidia_nim")).toMatchObject({
        configured: true,
        available: true,
        defaultModel: "nvidia/custom-model",
        blockedReason: null,
      });
      expect(enabled.find(p => p.id === "gemini_video")).toMatchObject({
        configured: true,
        available: true,
        defaultModel: "gemini-3.8-pro",
        blockedReason: null,
      });
      expect(enabled.find(p => p.id === "forge_gateway")).toMatchObject({
        configured: true,
        available: true,
        blockedReason: null,
      });

      // Kill switch disables all external providers while keeping deterministic_local available
      vi.stubEnv("STUDYFLOW_ALLOW_EXTERNAL_AI", "false");
      const disabled = listAIProviders();
      expect(disabled.find(p => p.id === "deterministic_local")?.available).toBe(true);
      for (const id of ["openrouter_primary", "nvidia_nim", "gemini_video", "forge_gateway"] as const) {
        const provider = disabled.find(p => p.id === id)!;
        expect(provider.configured).toBe(true);
        expect(provider.available).toBe(false);
        expect(provider.blockedReason).toContain("STUDYFLOW_ALLOW_EXTERNAL_AI=false");
      }
    });

    it("throws on unknown provider id in getAIProviderDescriptor", () => {
      expect(getAIProviderDescriptor("deterministic_local").id).toBe("deterministic_local");
      expect(() => getAIProviderDescriptor("unknown_provider" as never)).toThrow(/Unknown AI provider/);
    });
  });

  describe("selectAIProvider", () => {
    it("falls back to deterministic_local when no external credentials exist", () => {
      expect(selectAIProvider().id).toBe("deterministic_local");
      expect(selectAIProvider({ requireVision: true }).id).toBe("deterministic_local");
      expect(selectAIProvider({ requireStreaming: true }).id).toBe("deterministic_local");
    });

    it("honors preferZeroCost even when external providers are configured", () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test");

      const selected = selectAIProvider({ preferZeroCost: true, requireStructuredJson: true });
      expect(selected.id).toBe("deterministic_local");
      expect(selected.zeroCost).toBe(true);
    });

    it("selects capability-compatible external providers when configured", () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test");
      vi.stubEnv("GEMINI_API_KEY", "AIza-test");

      expect(selectAIProvider().id).toBe("openrouter_primary");
      expect(selectAIProvider({ requireVision: true }).id).toBe("gemini_video");
      expect(
        selectAIProvider({ requireStreaming: true, requireToolCalling: true, preferredProvider: "gemini_video" }).id,
      ).toBe("openrouter_primary");
      expect(selectAIProvider({ preferredProvider: "nvidia_nim" }).id).toBe("nvidia_nim");
    });

    it("falls back from unavailable preferredProvider to available external or deterministic_local", () => {
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test");
      expect(selectAIProvider({ preferredProvider: "openrouter_primary" }).id).toBe("nvidia_nim");

      vi.stubEnv("STUDYFLOW_ALLOW_EXTERNAL_AI", "false");
      expect(selectAIProvider({ preferredProvider: "nvidia_nim" }).id).toBe("deterministic_local");
    });
  });

  describe("isDefaultRetryableProviderError & computeExponentialBackoffMs", () => {
    it("classifies auth, config, and quota/credit errors as non-retryable", () => {
      expect(isDefaultRetryableProviderError(new Error("AI_API_KEY is not configured"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("Blocked by allowExternalAi"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("HTTP 401 Unauthorized"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("HTTP 403 Forbidden"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("HTTP 402 Payment Required"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("Invalid API key provided"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("Insufficient credits in account"))).toBe(false);
      expect(isDefaultRetryableProviderError(new Error("Monthly quota exceeded"))).toBe(false);
    });

    it("classifies transient network, timeout, rate limit, and 5xx errors as retryable", () => {
      expect(isDefaultRetryableProviderError(new Error("Request timed out after 5000ms"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("The operation was aborted"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("HTTP 429 Too Many Requests"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("HTTP 502 Bad Gateway"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("HTTP 503 Service Unavailable"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("ECONNRESET"))).toBe(true);
      expect(isDefaultRetryableProviderError(new Error("fetch failed"))).toBe(true);
    });

    it("computes bounded jittered exponential backoff within expected cap", () => {
      vi.spyOn(Math, "random").mockReturnValue(0.5);
      expect(computeExponentialBackoffMs(0, 200, 1000)).toBe(150);
      expect(computeExponentialBackoffMs(1, 200, 1000)).toBe(300);
      expect(computeExponentialBackoffMs(4, 200, 1000)).toBe(750);
      expect(computeExponentialBackoffMs(0, 0, 1000)).toBe(0);
    });
  });

  describe("runWithProviderPolicy", () => {
    it("executes deterministic_local without calling external executor when keys are missing", async () => {
      const executeExternal = vi.fn();
      const result = await runWithProviderPolicy({
        executeExternal,
        executeDeterministic: ({ reason }) => ({ plan: "local", reason }),
      });

      expect(executeExternal).not.toHaveBeenCalled();
      expect(result.providerUsed).toBe("deterministic_local");
      expect(result.modelUsed).toBe("studyflow-deterministic-v2");
      expect(result.isDeterministicFallback).toBe(true);
      expect(result.fallbackReason).toContain("AI_API_KEY");
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.data).toEqual({ plan: "local", reason: result.fallbackReason });
    });

    it("runs deterministic_local as primary (not fallback) when preferZeroCost is true", async () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      const executeExternal = vi.fn();

      const result = await runWithProviderPolicy({
        requirements: { preferZeroCost: true },
        executeExternal,
        executeDeterministic: ({ reason }) => ({ ok: true, reason }),
      });

      expect(executeExternal).not.toHaveBeenCalled();
      expect(result.providerUsed).toBe("deterministic_local");
      expect(result.isDeterministicFallback).toBe(false);
      expect(result.fallbackReason).toBeNull();
      expect(result.warnings).toEqual([]);
    });

    it("throws instead of falling back when allowFallback is false and no external provider is available", async () => {
      await expect(
        runWithProviderPolicy({
          allowFallback: false,
          executeExternal: async () => "never",
          executeDeterministic: () => "fallback",
        }),
      ).rejects.toThrow(/AI_API_KEY/);
    });

    it("retries transient errors on the primary provider and succeeds without falling back", async () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      let calls = 0;

      const result = await runWithProviderPolicy({
        maxRetries: 2,
        baseDelayMs: 0,
        maxDelayMs: 0,
        executeExternal: async provider => {
          calls += 1;
          if (calls === 1) {
            throw new Error("HTTP 503 Service Unavailable");
          }
          return `ok-from-${provider.id}`;
        },
        executeDeterministic: () => "fallback",
      });

      expect(calls).toBe(2);
      expect(result.providerUsed).toBe("openrouter_primary");
      expect(result.isDeterministicFallback).toBe(false);
      expect(result.attempts).toBe(2);
      expect(result.data).toBe("ok-from-openrouter_primary");
      expect(result.warnings[0]).toContain("openrouter_primary retry 1/2");
    });

    it("skips retries for non-retryable errors and falls over to nvidia_nim", async () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test");

      const visited: string[] = [];
      const result = await runWithProviderPolicy({
        maxRetries: 2,
        baseDelayMs: 0,
        executeExternal: async provider => {
          visited.push(provider.id);
          if (provider.id === "openrouter_primary") {
            throw new Error("HTTP 401 Invalid API key");
          }
          return `ok-from-${provider.id}`;
        },
        executeDeterministic: () => "fallback",
      });

      expect(visited).toEqual(["openrouter_primary", "nvidia_nim"]);
      expect(result.providerUsed).toBe("nvidia_nim");
      expect(result.isDeterministicFallback).toBe(false);
      expect(result.attempts).toBe(2);
      expect(result.warnings).toContain("openrouter_primary failed: HTTP 401 Invalid API key");
    });

    it("aborts timed-out attempts and recovers via deterministic_local fallback", async () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      let capturedSignal: AbortSignal | undefined;

      const result = await runWithProviderPolicy({
        timeoutMs: 25,
        maxRetries: 0,
        baseDelayMs: 0,
        executeExternal: (_provider, { signal }) => {
          capturedSignal = signal;
          return new Promise(() => {
            // Intentionally never resolves to trigger timeout enforcement
          });
        },
        executeDeterministic: ({ reason }) => ({ recovered: true, reason }),
      });

      expect(capturedSignal?.aborted).toBe(true);
      expect(result.providerUsed).toBe("deterministic_local");
      expect(result.isDeterministicFallback).toBe(true);
      expect(result.fallbackReason).toContain("timed out");
      expect(result.data).toEqual({ recovered: true, reason: result.fallbackReason });
    });

    it("throws when all external providers fail and allowFallback is false", async () => {
      vi.stubEnv("AI_API_KEY", "sk-or-test");
      vi.stubEnv("NVIDIA_API_KEY", "nvapi-test");

      await expect(
        runWithProviderPolicy({
          allowFallback: false,
          maxRetries: 0,
          baseDelayMs: 0,
          executeExternal: async provider => {
            throw new Error(`${provider.id} HTTP 500 error`);
          },
          executeDeterministic: () => "fallback",
        }),
      ).rejects.toThrow(/nvidia_nim HTTP 500 error/);
    });
  });
});
