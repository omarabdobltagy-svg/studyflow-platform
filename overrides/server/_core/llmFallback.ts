import { invokeLLM, invokeLLMStream, type InvokeParams, type InvokeResult } from "./llm";

/** Legacy call-site name; invokeLLM now runs the NVIDIA -> Gemini -> OpenRouter provider chain. */
export async function invokeLLMWithNvidiaFallback(params: InvokeParams): Promise<InvokeResult> {
  return invokeLLM(params);
}

/** Streaming fallback is allowed only before the first token; partial answers are never mixed across providers. */
export async function invokeLLMWithNvidiaFallbackStream(
  params: InvokeParams,
  onToken: (token: string) => void,
): Promise<InvokeResult> {
  return invokeLLMStream(params, onToken);
}

/** Compatibility predicate for old callers; current provider failover is handled by invokeLLM. */
export function isPrimaryProviderFallbackEligible(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /NVIDIA_API_KEY is not configured|NVIDIA LLM invoke failed|NVIDIA streaming response|Gemini invoke failed|OpenRouter invoke failed|network|timed out|unsupported|empty or truncated/i.test(message);
}
