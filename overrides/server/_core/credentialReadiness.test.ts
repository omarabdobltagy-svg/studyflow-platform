import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COOKIE_NAME } from "@shared/const";

const dbMocks = vi.hoisted(() => ({
  getUserByOpenId: vi.fn(),
  upsertUser: vi.fn(),
}));

vi.mock("../db", () => ({
  getUserByOpenId: dbMocks.getUserByOpenId,
  upsertUser: dbMocks.upsertUser,
}));

import { createContext, verifyLocalSessionCookie } from "./context";
import { getCredentialReadinessReport } from "./credentialReadiness";
import {
  ENV,
  getLocalSessionSecret,
  LOCAL_SESSION_AUDIENCE,
  LOCAL_SESSION_ISSUER,
} from "./env";
import { sdk } from "./sdk";
import { redactSensitiveText } from "./security";

function buildMockUser(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-01T10:00:00.000Z");
  return {
    id: 42,
    openId: "studyflow-user-42",
    name: "طالب تجريبي",
    email: null,
    loginMethod: "local",
    phone: "+201000000042",
    username: "phone_201000000042",
    passwordHash: "scrypt$salt$hash",
    sessionVersion: 2,
    role: "user" as const,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    ...overrides,
  };
}

async function signLocalJwt(
  secret: string,
  sub: string,
  ver = 0,
  options: { issuer?: string; audience?: string } = {}
) {
  return new SignJWT({ ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuer(options.issuer ?? LOCAL_SESSION_ISSUER)
    .setAudience(options.audience ?? LOCAL_SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
}

async function signLegacyManusJwt(
  secret: string,
  payload: { openId: string; appId: string; name: string }
) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("env helpers & local session secret resolution", () => {
  it("prefers APP_SESSION_SECRET, falls back to JWT_SECRET, then dev secret in non-prod", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("APP_SESSION_SECRET", "app-secret-primary");
    vi.stubEnv("JWT_SECRET", "jwt-secret-fallback");
    expect(getLocalSessionSecret()).toBe("app-secret-primary");

    vi.stubEnv("APP_SESSION_SECRET", "");
    expect(getLocalSessionSecret()).toBe("jwt-secret-fallback");

    vi.stubEnv("JWT_SECRET", "   ");
    expect(getLocalSessionSecret()).toBe("studyflow-antigravity-dev-only-secret-change-in-prod");
  });

  it("returns empty string in production when both APP_SESSION_SECRET and JWT_SECRET are absent", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_SESSION_SECRET", "");
    vi.stubEnv("JWT_SECRET", "");
    expect(getLocalSessionSecret()).toBe("");
  });

  it("exposes storage, media, and external AI kill-switch helpers on ENV", () => {
    vi.stubEnv("STUDYFLOW_STORAGE_ENDPOINT", "https://s3.example.test");
    vi.stubEnv("STUDYFLOW_STORAGE_BUCKET", "studyflow-bucket");
    vi.stubEnv("YOUTUBE_API_KEY", "yt-flag-present");
    vi.stubEnv("GEMINI_API_KEY", "gem-flag-present");
    vi.stubEnv("STUDYFLOW_ALLOW_EXTERNAL_AI", "true");

    expect(ENV.storageEndpoint).toBe("https://s3.example.test");
    expect(ENV.storageBucket).toBe("studyflow-bucket");
    expect(ENV.youtubeApiKey).toBe("yt-flag-present");
    expect(ENV.geminiApiKey).toBe("gem-flag-present");
    expect(ENV.allowExternalAi).toBe(true);

    vi.stubEnv("STUDYFLOW_ALLOW_EXTERNAL_AI", "false");
    expect(ENV.allowExternalAi).toBe(false);
  });
});

describe("verifyLocalSessionCookie & sdk.authenticateRequest", () => {
  it("verifies a valid local JWT cookie and populates createContext", async () => {
    const user = buildMockUser({ sessionVersion: 3 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);

    vi.stubEnv("APP_SESSION_SECRET", "local-app-session-secret-123456");
    vi.stubEnv("JWT_SECRET", "different-legacy-jwt-secret-789012");

    const token = await signLocalJwt("local-app-session-secret-123456", user.openId, 3);
    const verified = await verifyLocalSessionCookie(token);
    expect(verified).toEqual(user);

    const ctx = await createContext({
      req: { headers: { cookie: `${COOKIE_NAME}=${token}` } } as never,
      res: {} as never,
      info: {} as never,
    });
    expect(ctx.user).toEqual(user);
  });

  it("rejects local JWT when sessionVersion does not match the database record", async () => {
    const user = buildMockUser({ sessionVersion: 5 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);
    vi.stubEnv("APP_SESSION_SECRET", "local-app-session-secret-123456");

    const staleToken = await signLocalJwt("local-app-session-secret-123456", user.openId, 4);
    expect(await verifyLocalSessionCookie(staleToken)).toBeNull();

    await expect(
      sdk.authenticateRequest({
        headers: { cookie: `${COOKIE_NAME}=${staleToken}` },
      } as never)
    ).rejects.toThrow("Invalid session cookie");
  });

  it("does not allow a stale local JWT to fall through to Manus OAuth even when APP_SESSION_SECRET matches JWT_SECRET", async () => {
    const user = buildMockUser({ sessionVersion: 2 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);
    vi.stubEnv("APP_SESSION_SECRET", "shared-secret-value-123456");
    vi.stubEnv("JWT_SECRET", "shared-secret-value-123456");

    const forgedHybridToken = await new SignJWT({
      ver: 1,
      openId: user.openId,
      appId: "manus-app-id",
      name: "Forged",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.openId)
      .setIssuer(LOCAL_SESSION_ISSUER)
      .setAudience(LOCAL_SESSION_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("shared-secret-value-123456"));

    await expect(
      sdk.authenticateRequest({
        headers: { cookie: `${COOKIE_NAME}=${forgedHybridToken}` },
      } as never)
    ).rejects.toThrow("Invalid session cookie");
  });

  it("accepts a valid local JWT sent via Bearer Authorization header when cookie is absent", async () => {
    const user = buildMockUser({ sessionVersion: 1 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);
    vi.stubEnv("APP_SESSION_SECRET", "local-bearer-secret-123");

    const localToken = await signLocalJwt("local-bearer-secret-123", user.openId, 1);
    const authed = await sdk.authenticateRequest({
      headers: { authorization: `Bearer ${localToken}` },
    } as never);

    expect(authed.id).toBe(user.id);
    expect(authed.openId).toBe(user.openId);
  });

  it("rejects local JWT with wrong issuer or audience", async () => {
    const user = buildMockUser({ sessionVersion: 1 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);
    vi.stubEnv("APP_SESSION_SECRET", "local-app-session-secret-123456");

    const wrongIssuer = await signLocalJwt("local-app-session-secret-123456", user.openId, 1, {
      issuer: "other-issuer",
    });
    const wrongAudience = await signLocalJwt("local-app-session-secret-123456", user.openId, 1, {
      audience: "other-app",
    });

    expect(await verifyLocalSessionCookie(wrongIssuer)).toBeNull();
    expect(await verifyLocalSessionCookie(wrongAudience)).toBeNull();
  });

  it("authenticates local StudyFlow JWT via sdk.authenticateRequest even when APP_SESSION_SECRET differs from JWT_SECRET", async () => {
    const user = buildMockUser({ sessionVersion: 2 });
    dbMocks.getUserByOpenId.mockResolvedValue(user);

    vi.stubEnv("APP_SESSION_SECRET", "local-only-secret-xyz");
    vi.stubEnv("JWT_SECRET", "legacy-oauth-secret-abc");

    const localCookie = await signLocalJwt("local-only-secret-xyz", user.openId, 2);
    const authed = await sdk.authenticateRequest({
      headers: { cookie: `${COOKIE_NAME}=${localCookie}` },
    } as never);

    expect(authed.id).toBe(user.id);
    expect(authed.openId).toBe(user.openId);
    expect(authed.isCron).toBeUndefined();
  });

  it("falls back to legacy Manus cron JWT verification when local verification does not match", async () => {
    vi.stubEnv("APP_SESSION_SECRET", "local-only-secret-xyz");
    vi.stubEnv("JWT_SECRET", "legacy-oauth-secret-abc");
    vi.stubEnv("VITE_APP_ID", "manus-app-1");

    const cronJwt = await signLegacyManusJwt("legacy-oauth-secret-abc", {
      openId: "cron_job-77",
      appId: "manus-app-1",
      name: "Scheduled Reminder",
    });
    vi.spyOn(sdk, "getUserInfoWithJwt").mockResolvedValue({
      openId: "cron_job-77",
      name: "Scheduled Reminder",
      taskUid: "task-uid-77",
      email: null,
      platform: null,
      loginMethod: null,
    } as never);

    const authed = await sdk.authenticateRequest({
      headers: { cookie: `${COOKIE_NAME}=${cronJwt}` },
    } as never);

    expect(authed.isCron).toBe(true);
    expect(authed.taskUid).toBe("task-uid-77");
    expect(authed.openId).toBe("cron_job-77");
  });
});

describe("getCredentialReadinessReport & zero secret leakage", () => {
  it("reports every StudyFlow env var with required metadata fields and accurate presence flags", () => {
    vi.stubEnv("DATABASE_URL", "mysql://user:pass@127.0.0.1:3306/studyflow_test");
    vi.stubEnv("APP_SESSION_SECRET", "   ");
    vi.stubEnv("JWT_SECRET", "");
    vi.stubEnv("AI_API_KEY", "");
    vi.stubEnv("NVIDIA_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("YOUTUBE_API_KEY", "");

    const report = getCredentialReadinessReport();
    expect(report.runtime).toBe("antigravity_remote");
    expect(typeof report.allowExternalAi).toBe("boolean");

    const requiredVars = [
      "DATABASE_URL",
      "APP_SESSION_SECRET",
      "JWT_SECRET",
      "AI_API_KEY",
      "AI_API_BASE_URL",
      "AI_MODEL",
      "NVIDIA_API_KEY",
      "NVIDIA_API_BASE_URL",
      "NVIDIA_MODEL",
      "GEMINI_API_KEY",
      "GEMINI_VIDEO_MODEL",
      "YOUTUBE_API_KEY",
      "STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN",
      "STUDYFLOW_YOUTUBE_WEBHOOK_SECRET",
      "FACEBOOK_PAGE_ACCESS_TOKEN",
      "META_PAGE_ACCESS_TOKEN",
      "STUDYFLOW_STORAGE_ENDPOINT",
      "STUDYFLOW_STORAGE_BUCKET",
      "STUDYFLOW_STORAGE_ACCESS_KEY_ID",
      "STUDYFLOW_STORAGE_SECRET_ACCESS_KEY",
      "BUILT_IN_FORGE_API_URL",
      "BUILT_IN_FORGE_API_KEY",
      "OAUTH_SERVER_URL",
    ];

    const byVar = new Map(report.items.map(item => [item.envVar, item]));
    for (const envVar of requiredVars) {
      const item = byVar.get(envVar);
      expect(item, `Missing readiness entry for ${envVar}`).toBeDefined();
      expect(item?.scope).toBe("backend_only");
      expect(typeof item?.provider).toBe("string");
      expect(typeof item?.module).toBe("string");
      expect(typeof item?.required).toBe("boolean");
      expect(typeof item?.configured).toBe("boolean");
      expect(typeof item?.freeOptionExists).toBe("boolean");
      expect(typeof item?.mayGenerateCharges).toBe("boolean");
      expect(typeof item?.antigravityMethod).toBe("string");
      expect(item?.verifyCommand).toContain("SET");
      expect(item?.verifyCommand).toContain("MISSING");
      expect(typeof item?.blockedWhenMissing).toBe("string");
      expect(typeof item?.zeroCostAlternative).toBe("string");
    }

    expect(byVar.get("DATABASE_URL")?.configured).toBe(true);
    expect(byVar.get("DATABASE_URL")?.required).toBe(true);
    expect(byVar.get("APP_SESSION_SECRET")?.configured).toBe(false);
    expect(byVar.get("AI_API_KEY")?.configured).toBe(false);
  });

  it("never leaks any secret values when dummy canary secrets are set in process.env", () => {
    const canaries: Record<string, string> = {
      DATABASE_URL: "mysql://canary_user:CANARY_MYSQL_PASS_9911@127.0.0.1:3306/studyflow_test",
      APP_SESSION_SECRET: "CANARY_APP_SESSION_SECRET_778899",
      JWT_SECRET: "CANARY_JWT_SECRET_665544",
      AI_API_KEY: "sk-or-v1-CANARY_OPENROUTER_SECRET_332211",
      NVIDIA_API_KEY: "nvapi-CANARY_NVIDIA_SECRET_445566",
      GEMINI_API_KEY: "AIzaCANARY_GEMINI_SECRET_889900",
      YOUTUBE_API_KEY: "AIzaCANARY_YOUTUBE_SECRET_112233",
      STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN: "CANARY_YT_VERIFY_TOKEN_554433",
      STUDYFLOW_YOUTUBE_WEBHOOK_SECRET: "CANARY_YT_HMAC_SECRET_009988776655",
      META_PAGE_ACCESS_TOKEN: "CANARY_META_PAGE_TOKEN_223344",
      FACEBOOK_PAGE_ACCESS_TOKEN: "CANARY_FB_PAGE_TOKEN_776655",
      STUDYFLOW_STORAGE_ACCESS_KEY_ID: "CANARY_S3_KEY_ID_334455",
      STUDYFLOW_STORAGE_SECRET_ACCESS_KEY: "CANARY_S3_SECRET_KEY_667788",
      BUILT_IN_FORGE_API_KEY: "CANARY_FORGE_KEY_990011",
    };

    for (const [envVar, secret] of Object.entries(canaries)) {
      vi.stubEnv(envVar, secret);
    }

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const report = getCredentialReadinessReport();
    const serialized = JSON.stringify(report);

    for (const [envVar, secret] of Object.entries(canaries)) {
      expect(serialized).not.toContain(secret);
      expect(serialized).not.toContain(secret.slice(0, 14));
      const item = report.items.find(entry => entry.envVar === envVar);
      expect(item?.configured).toBe(true);
      expect(item?.verifyCommand).not.toContain(secret);
    }

    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe("security redactSensitiveText", () => {
  it("redacts bearer tokens, database passwords, known API key prefixes, and scrypt hashes", () => {
    const raw =
      "Authorization: Bearer super_secret_token_value mysql://root:my-db-pass@127.0.0.1:3306/db?key=secret123 sk-or-v1-abcdefghij123 nvapi-abcdefghij123 AIzaSyAbcdefghij123 scrypt$abcd1234$ef567890";
    const cleaned = redactSensitiveText(raw);
    expect(cleaned).not.toContain("super_secret_token_value");
    expect(cleaned).not.toContain("my-db-pass");
    expect(cleaned).not.toContain("secret123");
    expect(cleaned).not.toContain("sk-or-v1-abcdefghij123");
    expect(cleaned).not.toContain("nvapi-abcdefghij123");
    expect(cleaned).not.toContain("AIzaSyAbcdefghij123");
    expect(cleaned).not.toContain("ef567890");
    expect(cleaned).toContain("[REDACTED]");
  });
});
