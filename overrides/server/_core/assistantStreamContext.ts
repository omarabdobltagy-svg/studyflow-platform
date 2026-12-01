import { TRPCError } from "@trpc/server";

export type AssistantRequestContextResult<T> =
  | { ok: true; context: T }
  | {
      ok: false;
      status: 503 | 500;
      message: "session temporarily unavailable" | "request context unavailable";
    };

/**
 * Resolve the authenticated request context before starting an SSE response.
 * Keep infrastructure errors bounded and avoid exposing internal details.
 */
export async function resolveAssistantRequestContext<T>(
  createContext: () => Promise<T>,
): Promise<AssistantRequestContextResult<T>> {
  try {
    return { ok: true, context: await createContext() };
  } catch (error) {
    const sessionUnavailable = error instanceof TRPCError && error.code === "SERVICE_UNAVAILABLE";
    return {
      ok: false,
      status: sessionUnavailable ? 503 : 500,
      message: sessionUnavailable ? "session temporarily unavailable" : "request context unavailable",
    };
  }
}
