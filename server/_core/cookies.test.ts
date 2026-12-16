import { describe, expect, it } from "vitest";
import type { Request } from "express";
import { getSessionCookieOptions } from "./cookies";

describe("getSessionCookieOptions", () => {
  it("uses sameSite=lax and secure=false for plain HTTP local requests", () => {
    const req = { protocol: "http", headers: {} } as unknown as Request;
    expect(getSessionCookieOptions(req)).toEqual({
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: false,
    });
  });

  it("uses sameSite=none and secure=true for HTTPS requests", () => {
    const req = { protocol: "https", headers: {} } as unknown as Request;
    expect(getSessionCookieOptions(req)).toEqual({
      httpOnly: true,
      path: "/",
      sameSite: "none",
      secure: true,
    });
  });

  it("honors x-forwarded-proto=https behind a TLS-terminating proxy", () => {
    const req = {
      protocol: "http",
      headers: { "x-forwarded-proto": "https" },
    } as unknown as Request;
    expect(getSessionCookieOptions(req)).toEqual({
      httpOnly: true,
      path: "/",
      sameSite: "none",
      secure: true,
    });
  });
});
