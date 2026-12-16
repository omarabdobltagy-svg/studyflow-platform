import { parse as parseCookie } from "cookie";
import { jwtVerify } from "jose";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { COOKIE_NAME } from "@shared/const";
import { getUserByOpenId } from "../db";
import {
  getLocalSessionSecret,
  LOCAL_SESSION_AUDIENCE,
  LOCAL_SESSION_ISSUER,
} from "./env";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function verifyLocalSessionCookie(
  cookieValue: string | undefined | null
): Promise<User | null> {
  if (!cookieValue) return null;
  const sessionSecret = getLocalSessionSecret();
  if (!sessionSecret) return null;

  try {
    const { payload } = await jwtVerify(
      cookieValue,
      new TextEncoder().encode(sessionSecret),
      {
        issuer: LOCAL_SESSION_ISSUER,
        audience: LOCAL_SESSION_AUDIENCE,
        algorithms: ["HS256"],
      }
    );
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      return null;
    }
    const candidate = (await getUserByOpenId(payload.sub)) ?? null;
    if (!candidate) return null;
    const tokenVersion =
      payload.ver === undefined
        ? 0
        : typeof payload.ver === "number" && Number.isInteger(payload.ver)
          ? payload.ver
          : NaN;
    const storedVersion = candidate.sessionVersion ?? 0;
    if (tokenVersion !== storedVersion) return null;
    return candidate;
  } catch {
    // Missing, expired, mismatched sessionVersion, or invalid sessions are treated as unauthenticated.
    return null;
  }
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  try {
    const cookie = parseCookie(opts.req.headers.cookie ?? "")[COOKIE_NAME];
    user = await verifyLocalSessionCookie(cookie);
  } catch {
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}

