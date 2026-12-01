import { parse as parseCookie } from "cookie";
import { jwtVerify } from "jose";
import { TRPCError } from "@trpc/server";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import { getUserByOpenId } from "../db";

const LOCAL_SESSION_ISSUER = "studyflow-local";
const LOCAL_SESSION_AUDIENCE = "studyflow-app";
const SESSION_LOOKUP_TIMEOUT_MS = 10_000;

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

async function withDeadline<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Session lookup timed out.")), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let sessionSubject: string | null = null;
  let tokenVersion = 0;
  const sessionSecret = process.env.APP_SESSION_SECRET;

  // Invalid or expired cookies are unauthenticated, not infrastructure errors.
  if (sessionSecret) {
    try {
      const cookie = parseCookie(opts.req.headers.cookie ?? "")[COOKIE_NAME];
      if (cookie) {
        const { payload } = await jwtVerify(
          cookie,
          new TextEncoder().encode(sessionSecret),
          { issuer: LOCAL_SESSION_ISSUER, audience: LOCAL_SESSION_AUDIENCE }
        );
        if (typeof payload.sub === "string" && payload.sub.length > 0) {
          sessionSubject = payload.sub;
          tokenVersion = typeof payload.ver === "number" ? payload.ver : 0;
        }
      }
    } catch {
      sessionSubject = null;
    }
  }

  // A valid signed session must never silently become a logged-out user merely
  // because MySQL is stalled. Return a bounded 503 so the client can offer retry.
  if (sessionSubject) {
    try {
      const candidate = (await withDeadline(
        getUserByOpenId(sessionSubject),
        SESSION_LOOKUP_TIMEOUT_MS
      )) ?? null;
      const storedVersion = candidate?.sessionVersion ?? 0;
      if (candidate && tokenVersion === storedVersion) user = candidate;
    } catch (error) {
      console.error("[Auth] Session lookup failed:", error);
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "تعذّر التحقق من جلسة الدخول مؤقتًا. أعد المحاولة بعد قليل.",
        cause: error,
      });
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
