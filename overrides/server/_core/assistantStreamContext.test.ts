import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import { resolveAssistantRequestContext } from "./assistantStreamContext";

describe("assistant stream request context", () => {
  it("passes through a valid request context", async () => {
    const context = { user: { id: 42 } };
    const createContext = vi.fn().mockResolvedValue(context);

    await expect(resolveAssistantRequestContext(createContext))
      .resolves.toEqual({ ok: true, context });
    expect(createContext).toHaveBeenCalledOnce();
  });

  it("returns HTTP 503 for a bounded session/database failure", async () => {
    const createContext = vi.fn().mockRejectedValue(
      new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "database unavailable" }),
    );

    await expect(resolveAssistantRequestContext(createContext)).resolves.toEqual({
      ok: false,
      status: 503,
      message: "session temporarily unavailable",
    });
  });

  it("returns a generic HTTP 500 for unexpected context errors without leaking details", async () => {
    const createContext = vi.fn().mockRejectedValue(new Error("sensitive internal detail"));

    await expect(resolveAssistantRequestContext(createContext)).resolves.toEqual({
      ok: false,
      status: 500,
      message: "request context unavailable",
    });
  });
});
