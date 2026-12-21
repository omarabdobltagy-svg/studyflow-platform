import { describe, expect, it } from "vitest";
import {
  AUTH_COOKIE_NAME,
  LOGIN_MAX_FAILURES,
  createMemoryLoginThrottle,
  handleAuthHttp,
  type AuthAccountRecord,
  type AuthAccountStore,
  type AuthHttpRequest,
} from "../auth";
import { computeBootstrapSnapshot } from "../engine";
import { createScenarioState } from "../scenarios";
import type { CoreState } from "../types";

const SECRET = "test-auth-secret";
const GUEST_KEY = "guest-sid-1234567890";

function memoryAccounts(): AuthAccountStore & { rows: Map<string, AuthAccountRecord> } {
  const rows = new Map<string, AuthAccountRecord>();
  return {
    rows,
    async findByIdentifier(normalized) {
      for (const row of rows.values()) if (row.identifierNormalized === normalized) return row;
      return null;
    },
    async findById(id) {
      return rows.get(id) ?? null;
    },
    async create(record) {
      rows.set(record.id, record);
    },
  };
}

function memoryState() {
  const map = new Map<string, CoreState>();
  return {
    map,
    async get(key: string) {
      return map.get(key) ?? null;
    },
    async set(key: string, state: CoreState) {
      map.set(key, structuredClone(state));
    },
  };
}

function req(overrides: Partial<AuthHttpRequest> & { path: string; method: string }): AuthHttpRequest {
  return {
    body: {},
    cookies: {},
    guestStudentKey: GUEST_KEY,
    authSecret: SECRET,
    ...overrides,
  };
}

function cookieFrom(setCookie: string | undefined): Record<string, string> {
  if (!setCookie) return {};
  const pair = setCookie.split(";")[0]!;
  const idx = pair.indexOf("=");
  return { [pair.slice(0, idx)]: decodeURIComponent(pair.slice(idx + 1)) };
}

describe("account routes", () => {
  it("registers, answers who-am-I with the cookie, and reports the account service", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();

    const created = await handleAuthHttp(
      req({
        method: "POST",
        path: "/api/core/auth/register",
        body: {
          identifier: "01012345678",
          password: "correct-horse",
          displayName: "عمر",
          termsAccepted: true, guardianConsent: true,
        },
      }),
      accounts,
      states,
    );
    expect(created.status).toBe(201);

    const me = await handleAuthHttp(
      req({ method: "GET", path: "/api/core/auth/me", cookies: cookieFrom(created.setCookie) }),
      accounts,
      states,
    );
    expect(me.status).toBe(200);
    const body = me.body as { viewer: { authenticated: boolean; identifierMasked: string }; accountService: string };
    expect(body.viewer.authenticated).toBe(true);
    expect(body.viewer.identifierMasked).not.toContain("01012345678");
    expect(body.accountService).toBe("available");
  });

  it("refuses a + in the email at sign-up, and says why", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();
    const refused = await handleAuthHttp(
      req({
        method: "POST",
        path: "/api/core/auth/register",
        body: {
          identifier: "qa+tag@example.com",
          password: "correct-horse",
          termsAccepted: true, guardianConsent: true,
        },
      }),
      accounts,
      states,
    );
    expect(refused.status).toBe(400);
    expect((refused.body as { errorAr: string }).errorAr).toContain("+");
    /* ومفيش حساب اتعمل ورا الرفض. */
    expect(await accounts.findByIdentifier("qa+tag@example.com")).toBeNull();
    expect(await accounts.findByIdentifier("qa@example.com")).toBeNull();
  });

  it("refuses a wrong password and accepts the right one", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();
    await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/register", body: { identifier: "01012345678", password: "correct-horse", termsAccepted: true, guardianConsent: true } }),
      accounts,
      states,
    );

    const wrong = await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/login", body: { identifier: "01012345678", password: "nope-nope" } }),
      accounts,
      states,
    );
    expect(wrong.status).toBe(401);

    const right = await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/login", body: { identifier: "01012345678", password: "correct-horse" } }),
      accounts,
      states,
    );
    expect(right.status).toBe(200);
    expect(right.setCookie).toContain(AUTH_COOKIE_NAME);
  });

  it("locks an identifier after repeated wrong passwords instead of answering 401 forever", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();
    const throttle = createMemoryLoginThrottle();
    await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/register", body: { identifier: "01012345678", password: "correct-horse", termsAccepted: true, guardianConsent: true } }),
      accounts,
      states,
      throttle,
    );

    for (let attempt = 0; attempt < LOGIN_MAX_FAILURES; attempt++) {
      const res = await handleAuthHttp(
        req({ method: "POST", path: "/api/core/auth/login", body: { identifier: "01012345678", password: "wrong-one" } }),
        accounts,
        states,
        throttle,
      );
      expect(res.status).toBe(401);
    }

    const locked = await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/login", body: { identifier: "01012345678", password: "correct-horse" } }),
      accounts,
      states,
      throttle,
    );
    expect(locked.status).toBe(429);
    const body = locked.body as { retryAfterSec: number; errorAr: string };
    expect(body.retryAfterSec).toBeGreaterThan(0);
    expect(body.errorAr).toContain("استنى");
  });

  it("starts a new account empty, not on the previous device's seed plan", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();

    const created = await handleAuthHttp(
      req({ method: "POST", path: "/api/core/auth/register", body: { identifier: "01012345678", password: "correct-horse", termsAccepted: true, guardianConsent: true } }),
      accounts,
      states,
    );
    expect(created.status).toBe(201);
    const viewer = (created.body as { viewer: { userId: string } }).viewer;

    const state = states.map.get(`user:${viewer.userId}`)!;
    /* قرار مانعات الإطلاق: الحساب الجديد بيفتح فاضي على شاشة بناء الخطة، مش
       على خطة seed متوارثة من الجهاز اللي قبله. */
    expect(state.isSeed).toBe(false);
    const snapshot = computeBootstrapSnapshot(state, {
      authenticated: true,
      userId: viewer.userId,
      identifierMasked: null,
      displayName: null,
    });
    expect(snapshot.plan.days.flatMap((day) => day.nodes)).toHaveLength(0);
  });
});

describe("حساب جديد بيسجّل بعد ما خلّص أسئلة الزائر", () => {
  it("بياخد شغله، ومش بياخد علم العرض التجريبي ولا مواقف عمر الشخصية", async () => {
    const accounts = memoryAccounts();
    const states = memoryState();
    /* مسودة الزائر جاية من سيناريو العرض: isSeed وpersonalScope بتوع عمر. */
    const guest = createScenarioState("normal");
    guest.student.interviewCompleted = true;
    guest.isSeed = true;
    guest.student.personalScope = true;
    await states.set(GUEST_KEY, guest);

    const created = await handleAuthHttp(
      req({
        method: "POST",
        path: "/api/core/auth/register",
        body: {
          identifier: "01098765432",
          password: "correct-horse",
          displayName: "طالب جديد",
          termsAccepted: true, guardianConsent: true,
        },
      }),
      accounts,
      states,
    );
    expect(created.status).toBe(201);

    const stored = [...states.map.entries()].find(([key]) => key.startsWith("user:"))?.[1];
    expect(stored).toBeTruthy();
    expect(stored!.isSeed).toBe(false);
    expect(stored!.student.personalScope).toBe(false);
    expect(stored!.student.displayName).toBe("طالب جديد");
    expect(Object.keys(stored!.lessonStates ?? {}).length).toBeGreaterThan(0);
  });
});
