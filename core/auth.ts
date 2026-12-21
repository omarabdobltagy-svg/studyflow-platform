import { createScenarioState } from "./scenarios";
import type { CoreState } from "./types";
/* النص القانوني ونسخته، وأيام التجربة: مصدرهم `shared/` عشان الرقم اللي في
   الشروط هو نفسه اللي في الحساب، مش رقمين بيتحركوا لوحدهم. */
import { TERMS_VERSION } from "../shared/legal-doc";
import { TRIAL_DAYS } from "../shared/trial";

export const AUTH_COOKIE_NAME = "sie_auth";
export const SID_COOKIE_NAME = "sie_sid";
export const AUTH_TOKEN_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

/**
 * Sign-in throttling. Five wrong passwords for the same identifier inside
 * fifteen minutes closes that identifier for the rest of the window: a phone
 * number is short enough to guess, and the account behind it holds a student's
 * whole plan. The counter is keyed by the normalized identifier, so an attacker
 * cannot dodge it by trying a different case or spacing.
 */
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export interface LoginAttemptRecord {
  failures: number;
  windowStartMs: number;
}

export interface LoginThrottleStore {
  status(key: string): Promise<LoginAttemptRecord>;
  fail(key: string): Promise<LoginAttemptRecord>;
  reset(key: string): Promise<void>;
}

const EMPTY_ATTEMPT: LoginAttemptRecord = { failures: 0, windowStartMs: 0 };

/** The fallback when a caller passes no store: one counter per running isolate. */
export function createMemoryLoginThrottle(): LoginThrottleStore {
  const map = new Map<string, LoginAttemptRecord>();
  return {
    async status(key: string) {
      return map.get(key) ?? EMPTY_ATTEMPT;
    },
    async fail(key: string) {
      const now = Date.now();
      const previous = map.get(key);
      const withinWindow = previous ? now - previous.windowStartMs < LOGIN_WINDOW_MS : false;
      const next: LoginAttemptRecord = withinWindow
        ? { failures: previous!.failures + 1, windowStartMs: previous!.windowStartMs }
        : { failures: 1, windowStartMs: now };
      map.set(key, next);
      return next;
    },
    async reset(key: string) {
      map.delete(key);
    },
  };
}

const defaultLoginThrottle = createMemoryLoginThrottle();

/**
 * A counter that cannot be read is not a reason to lock the door: before the
 * migration that creates the counter table runs, or during a D1 hiccup, the
 * sign-in still works and only the lockout is missing. A counter that fails to
 * record is equally harmless, because the next attempt re-reads it.
 */
async function readAttempts(throttle: LoginThrottleStore, key: string): Promise<LoginAttemptRecord> {
  try {
    return await throttle.status(key);
  } catch {
    return EMPTY_ATTEMPT;
  }
}

async function noteFailure(throttle: LoginThrottleStore, key: string): Promise<void> {
  try {
    await throttle.fail(key);
  } catch {
    /* the lockout is best-effort; the refusal itself already happened */
  }
}

async function clearFailures(throttle: LoginThrottleStore, key: string): Promise<void> {
  try {
    await throttle.reset(key);
  } catch {
    /* ignore: a stale counter expires with its own window */
  }
}

/** Seconds the identifier stays closed, or 0 when it is open. */
export function loginLockRemainingSec(record: LoginAttemptRecord, nowMs: number): number {
  if (record.failures < LOGIN_MAX_FAILURES) return 0;
  const elapsed = nowMs - record.windowStartMs;
  if (elapsed >= LOGIN_WINDOW_MS) return 0;
  return Math.ceil((LOGIN_WINDOW_MS - elapsed) / 1000);
}

export interface AuthViewer {
  authenticated: boolean;
  userId: string | null;
  identifierMasked: string | null;
  displayName: string | null;
  /** Whether the account signs in with a phone number or an address. */
  identifierKind?: "phone" | "email";
  /**
   * The account's own scope flag, read from `accounts.personal_scope`.
   *
   * The field was written by `toViewer` and read by the horizon («is this the
   * owner's own plan or a neutral one?»), but the type never declared it, so
   * `tsc` failed on the literal that sets it. Declared here: type only, the
   * value and its consumers are unchanged.
   */
  personalScope?: boolean;
  /** The terms version this account accepted at sign-up, read from
   *  `accounts.terms_version`. `toViewer` has written it since consent became
   *  part of registration; declared here for the same reason as
   *  `personalScope` — the value and its consumers are unchanged. */
  termsVersion?: string | null;
  /** Trial state the account carries (`accounts.trial_ends_at`): when the
   *  free trial ends, and whether the device cap is what stopped it. */
  trialEndsAt?: string | null;
  trialStatus?: "active" | "device_limit" | null;
  /** Which waitlist the account joined, when the system it asked for is not
   *  served yet. Null for every supported system. */
  waitlistTrack?: string | null;
  /**
   * Whether this account has already been through the platform step. It lives
   * on the account, not on the device: a student who signs in on a new phone
   * was being asked to enter his platforms again, which reads as if his account
   * had been lost.
   */
  platformsStepDone?: boolean;
  /**
   * A test account (qa.*@mehwar.app). Only these may move the clock with
   * ?asOf=, and only for reading: the server refuses anyone else and never
   * writes the moved date anywhere.
   */
  testAccount?: boolean;
  /** The reachable address on a phone account, masked for the screen. */
  recoveryEmailMasked?: string | null;
  /** The address an email account is moving to, masked, until it is proved. */
  pendingEmailMasked?: string | null;
  /**
   * Whether the address behind this account is proved to be the student's.
   * A phone account has no address to prove, so it answers true; an email
   * account answers false until the link is opened.
   */
  emailVerified?: boolean;
}

/** The version of /terms and /privacy a sign-up accepts today. Bumping it makes
    every older account "on an older version", which is what asks it again.
    Defined in `shared/legal-doc` with the text itself; re-exported here because
    the worker and the tests have always imported it from this module. */
export { TERMS_VERSION };

/** أيام التجربة المجانية اللي بياخدها الحساب الجديد (`shared/trial`). */
export { TRIAL_DAYS };

export interface AuthAccountRecord {
  id: string;
  /** The terms/privacy version he accepted, and when. NULL = never accepted. */
  termsVersion?: string | null;
  termsAcceptedAt?: string | null;
  /** When a guardian agreed for him. Same version as the terms above. */
  guardianConsentAt?: string | null;
  guardianPhone?: string | null;
  /** End of the free week, written once at sign-up. */
  trialEndsAt?: string | null;
  /**
   * 'active' = الحساب ده عليه تجربة. 'device_limit' = الجهاز ده خد تجاربه
   * (٣ حسابات)، فالحساب ده بيتعمل وبيشتغل من غير تاريخ نهاية.
   */
  trialStatus?: "active" | "device_limit" | null;
  /** A track we do not serve yet. He registered and is waiting, not refused. */
  waitlistTrack?: string | null;
  waitlistSince?: string | null;
  /** `accounts.personal_scope`: the plan may use this student's own book. */
  personalScope?: boolean;
  identifierNormalized: string;
  identifierKind: "phone" | "email";
  displayName: string;
  passwordSaltHex: string;
  passwordHashHex: string;
  createdAt: string;
  updatedAt: string;
  /**
   * Session generation. A password reset bumps it, and every cookie signed
   * before that stops being accepted: the phone that forgot the password and
   * the phone that stole it are not the same phone.
   */
  sessionEpoch?: number;
  /** When the student opened the link that proved the address is his. */
  emailVerifiedAt?: string | null;
  /**
   * The address a phone account can be reached on. A student who signed up with
   * a mobile number has nothing to send a reset link to; this is what he adds
   * from settings, and the reset flow looks here too.
   */
  recoveryEmail?: string | null;
  /** The address an email account asked to move to, before it is proved. */
  pendingEmail?: string | null;
}

export interface AuthAccountStore {
  findByIdentifier(normalized: string): Promise<AuthAccountRecord | null>;
  findById(userId: string): Promise<AuthAccountRecord | null>;
  create(record: AuthAccountRecord): Promise<void>;
  /**
   * Writes the consent an account gives after it already exists: an account
   * made before consent was part of sign-up, or one whose terms version moved.
   * Optional, because a store that cannot write it must say so instead of the
   * screen claiming the answer was recorded.
   */
  recordConsent?(userId: string, consent: AuthConsentInput): Promise<void>;
  /* The second lookup a reset does: a phone account is reachable through the
     address it added, not through the number it signs in with. */
  findByRecoveryEmail?(normalized: string): Promise<AuthAccountRecord | null>;
}

export interface AuthConsentInput {
  termsVersion: string;
  acceptedAt: string;
  guardianConsentAt: string | null;
  guardianPhone: string | null;
}

export interface AuthStateStoreLike {
  get(studentKey: string): Promise<CoreState | null>;
  set(studentKey: string, state: CoreState): Promise<void>;
  /*
   * Drops a stored draft. Optional because a store that only speaks get/set
   * still has to compile (the tests' in-memory store is one): a caller that
   * has no delete writes an empty state instead.
   */
  clear?(studentKey: string): Promise<void>;
}

export interface AuthHttpRequest {
  method: string;
  path: string;
  body: unknown;
  cookies: Record<string, string>;
  guestStudentKey: string;
  authSecret: string;
  isSecureRequest?: boolean;
}

export interface AuthHttpResponse {
  status: number;
  body: unknown;
  setCookie?: string;
  clearAuthCookie?: boolean;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function normalizeAuthIdentifier(
  raw: string,
): { ok: true; kind: "phone" | "email"; normalized: string } | { ok: false; errorAr: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, errorAr: "اكتب رقم الموبايل أو البريد الإلكتروني الأول" };
  }

  if (trimmed.includes("@")) {
    const email = trimmed.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160) {
      return { ok: true, kind: "email", normalized: email };
    }
    return { ok: false, errorAr: "صيغة البريد الإلكتروني مش مظبوطة — راجعها وجرّب تاني" };
  }

  // Phone normalization: support Egyptian mobile (010/011/012/015, +201..., 201..., 00201...) or E.164
  const compact = trimmed.replace(/[\s\-().]+/g, "");
  if (/^01[0125]\d{8}$/.test(compact)) {
    return { ok: true, kind: "phone", normalized: `+20${compact.slice(1)}` };
  }
  if (/^201[0125]\d{8}$/.test(compact)) {
    return { ok: true, kind: "phone", normalized: `+${compact}` };
  }
  if (/^\+201[0125]\d{8}$/.test(compact)) {
    return { ok: true, kind: "phone", normalized: compact };
  }
  if (/^00201[0125]\d{8}$/.test(compact)) {
    return { ok: true, kind: "phone", normalized: `+${compact.slice(2)}` };
  }
  if (/^\+[1-9]\d{7,14}$/.test(compact)) {
    return { ok: true, kind: "phone", normalized: compact };
  }

  return { ok: false, errorAr: "اكتب رقم موبايل مصري صحيح (11 رقم) أو بريد إلكتروني سليم" };
}

export function maskIdentifier(normalized: string, kind: "phone" | "email"): string {
  if (kind === "phone") {
    if (normalized.startsWith("+201") && normalized.length >= 13) {
      return `0${normalized.slice(3, 5)}****${normalized.slice(-2)}`;
    }
    return `${normalized.slice(0, 4)}****${normalized.slice(-2)}`;
  }
  const atIdx = normalized.indexOf("@");
  if (atIdx <= 1) return normalized;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

export async function hashPasswordPbkdf2(password: string, existingSaltHex?: string): Promise<{ saltHex: string; hashHex: string }> {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: 100_000,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return { saltHex, hashHex: bytesToHex(new Uint8Array(bits)) };
}

export async function verifyPasswordPbkdf2(password: string, saltHex: string, expectedHashHex: string): Promise<boolean> {
  const { hashHex } = await hashPasswordPbkdf2(password, saltHex);
  return timingSafeEqualStr(hashHex, expectedHashHex);
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

export async function signAuthSessionToken(
  userId: string,
  secret: string,
  ttlSec = AUTH_TOKEN_TTL_SEC,
  sessionEpoch = 0,
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = { sub: userId, iat: nowSec, exp: nowSec + ttlSec, ep: sessionEpoch };
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyAuthSessionToken(
  token: string,
  secret: string,
): Promise<{ userId: string; sessionEpoch: number } | null> {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const key = await importHmacKey(secret);
  const expectedSig = new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(payloadB64)));
  const expectedSigB64 = toBase64Url(expectedSig);
  if (!timingSafeEqualStr(sigB64, expectedSigB64)) return null;

  const rawBytes = fromBase64Url(payloadB64);
  if (!rawBytes) return null;
  try {
    const parsed = JSON.parse(dec.decode(rawBytes)) as { sub?: unknown; exp?: unknown; ep?: unknown };
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof parsed.sub !== "string" || !parsed.sub) return null;
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSec) return null;
    /* A cookie minted before this field existed carries no generation, which
       is generation zero: the same one every account starts on. */
    return { userId: parsed.sub, sessionEpoch: typeof parsed.ep === "number" ? parsed.ep : 0 };
  } catch {
    return null;
  }
}

export function buildAuthCookieHeader(token: string, isSecure = false): string {
  return `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${AUTH_TOKEN_TTL_SEC}${isSecure ? "; Secure" : ""}`;
}

export function buildClearAuthCookieHeader(isSecure = false): string {
  return `${AUTH_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${isSecure ? "; Secure" : ""}`;
}

export function unauthenticatedViewer(): AuthViewer {
  return {
    authenticated: false,
    userId: null,
    identifierMasked: null,
    displayName: null,
  };
}

export function toViewer(record: AuthAccountRecord): AuthViewer {
  return {
    authenticated: true,
    userId: record.id,
    identifierMasked: maskIdentifier(record.identifierNormalized, record.identifierKind),
    displayName: record.displayName,
    identifierKind: record.identifierKind,
    personalScope: record.personalScope === true,
    termsVersion: record.termsVersion ?? null,
    trialEndsAt: record.trialEndsAt ?? null,
    trialStatus: record.trialStatus ?? null,
    waitlistTrack: record.waitlistTrack ?? null,
    testAccount: /^qa\.[^@]*@mehwar\.app$/i.test(record.identifierNormalized),
    /* A phone account has no address to prove; an email account says so only
       after the link is opened. */
    emailVerified: record.identifierKind === "phone" ? true : Boolean(record.emailVerifiedAt),
    /* The two addresses settings writes, so the screen can show what is on file
       instead of guessing from a 200 response. */
    recoveryEmailMasked: record.recoveryEmail ? maskIdentifier(record.recoveryEmail, "email") : null,
    pendingEmailMasked: record.pendingEmail ? maskIdentifier(record.pendingEmail, "email") : null,
  };
}

export async function resolveAuthViewer(params: {
  cookies: Record<string, string>;
  authSecret: string;
  accountStore: AuthAccountStore;
}): Promise<AuthViewer> {
  const token = params.cookies[AUTH_COOKIE_NAME];
  if (!token) return unauthenticatedViewer();
  const verified = await verifyAuthSessionToken(token, params.authSecret);
  if (!verified) return unauthenticatedViewer();
  const account = await params.accountStore.findById(verified.userId);
  if (!account) return unauthenticatedViewer();
  /* A password reset moved the account to a new session generation: every
     cookie signed before it is an old key to the same door. */
  if ((account.sessionEpoch ?? 0) !== verified.sessionEpoch) return unauthenticatedViewer();
  return toViewer(account);
}

/**
 * A device draft belongs to the account that just claimed it.
 *
 * Sign-up carries the visitor's work into his new account, but the draft stayed
 * behind on the device. The next student who made an account on the same phone
 * opened it on the previous student's plan — his programme, his track, his 125
 * tasks — without being asked a single question. Clearing the draft is what
 * makes the next account start on the setup questions, which is the whole
 * point of asking them.
 *
 * It runs after the migration, never before: the account that just signed up
 * keeps everything the visitor answered.
 */
async function clearDeviceDraft(stateStore: AuthStateStoreLike, guestKey: string): Promise<void> {
  if (!guestKey) return;
  try {
    if (stateStore.clear) {
      await stateStore.clear(guestKey);
      return;
    }
    /* No delete on this store: an empty draft is the next best thing, and it is
       exactly where a new visitor would start anyway. */
    const blank = createScenarioState("empty");
    blank.isSeed = true;
    await stateStore.set(guestKey, blank);
  } catch {
    /* A draft that will not clear must not fail the sign-up it followed. */
  }
}

function generateUserId(): string {
  const uuid =
    typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(8)));
  return `u_${uuid}`;
}

function sanitizeDisplayName(raw: unknown): string {
  if (typeof raw !== "string") return "طالب البكالوريا";
  const cleaned = raw.replace(/[!\u0660-\u0669]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return cleaned || "طالب البكالوريا";
}

export async function handleAuthHttp(
  req: AuthHttpRequest,
  accountStore: AuthAccountStore,
  stateStore: AuthStateStoreLike,
  throttle: LoginThrottleStore = defaultLoginThrottle,
  /* Does this account already have a platform connected? Answered by the caller,
     which owns the platform store, so this handler needs no knowledge of it. */
  platformsConnected?: (userId: string) => Promise<boolean>,
  /*
   * Removes everything the account owns — its plan, its platforms, its push
   * subscriptions, its tokens and the account row itself. The caller owns
   * those tables, so the handler asks instead of knowing them; with no purge
   * a delete request is refused rather than half-done.
   */
  purgeAccount?: (userId: string) => Promise<void>,
  /*
   * Whether this deployment can actually send mail. The password-reset screen
   * asks before it promises a link: on a build with no sender the honest answer
   * is «مش متفعّل على النسخة دي», not an inbox that never receives anything.
   */
  mailDelivery?: boolean,
  /*
   * هل الحساب الجديد ده بياخد تجربة؟ السؤال مش عن الحساب، عن الجهاز اللي
   * بيتسجل منه. الـworker عنده الكوكي والجدول، فبيسأله هو؛ والhandler بيكتب
   * النتيجة على الحساب. لو السؤال فشل، الحساب بياخد تجربة — الشك مايصحّش
   * يبقى عقوبة على الطالب.
   */
  trialClaim?: (accountId: string) => Promise<{ trialDays: number | null }>,
): Promise<AuthHttpResponse> {
  const path = req.path.replace(/^\/api\/core/, "");
  const method = req.method.toUpperCase();
  const secure = Boolean(req.isSecureRequest);

  if (method === "GET" && path === "/auth/me") {
    const resolved = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore,
    });
    let viewer = resolved;
    if (resolved.authenticated && resolved.userId && platformsConnected) {
      let done = false;
      try {
        done = await platformsConnected(resolved.userId);
      } catch {
        // A store that is not migrated yet must not fail the sign-in check:
        // the client falls back to what this device remembers.
        done = false;
      }
      viewer = { ...resolved, platformsStepDone: done };
    }
    // accountService tells the client that this build really has an account
    // store behind it, so "signed out" and "no account service at all" stop
    // looking the same.
    return {
      status: 200,
      body: {
        viewer,
        accountService: "available",
        mailDelivery: mailDelivery ? "available" : "unavailable",
      },
    };
  }

  if (method === "POST" && path === "/auth/register") {
    const bodyObj = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const idRes = normalizeAuthIdentifier(typeof bodyObj.identifier === "string" ? bodyObj.identifier : "");
    if (!idRes.ok) {
      return { status: 400, body: { errorAr: idRes.errorAr } };
    }
    /* علامة + في البريد بتخلي نفس الصندوق يبقى أكتر من حساب. بنرفضها عند
       التسجيل بس — مش في الدخول، عشان أي حساب قديم اتعمل بـ+ يفضل يفتح. */
    if (idRes.kind === "email" && idRes.normalized.includes("+")) {
      return { status: 400, body: { errorAr: "استخدم بريد من غير علامة +" } };
    }
    const password = typeof bodyObj.password === "string" ? bodyObj.password : "";
    if (password.length < 8) {
      return { status: 400, body: { errorAr: "كلمة المرور لازم تكون 8 حروف أو أرقام على الأقل" } };
    }
    if (password.length > 128) {
      return { status: 400, body: { errorAr: "كلمة المرور طويلة زيادة عن اللازم" } };
    }

    const existing = await accountStore.findByIdentifier(idRes.normalized);
    if (existing) {
      return { status: 409, body: { errorAr: "الحساب ده متسجل قبل كده — تقدر تسجل دخولك على طول" } };
    }

    const displayName = sanitizeDisplayName(bodyObj.displayName);
    /* Consent is part of creating the account, not a banner afterwards: the
       version he accepted is written with the account so it can be named and
       dated later. A sign-up without it is refused. */
    const termsAccepted = bodyObj.termsAccepted === true;
    if (!termsAccepted) {
      return { status: 400, body: { errorAr: "لازم توافق على شروط الاستخدام وسياسة الخصوصية الأول" } };
    }
    /* موافقة ولي الأمر إقرار لوحده، مش سطر جوه موافقة الشروط: الطالب اللي أقل
       من ١٨ مش هو اللي بيوافق عن نفسه، ولي أمره هو اللي بيوافق. الحقل كان
       بيتسجل بس لو الطالب كتب رقم ولي الأمر، يعني موافقة مش موجودة كانت
       بتتسجل كأنها موجودة لما الرقم يتكتب، وبتضيع لما مايتكتبش. */
    if (bodyObj.guardianConsent !== true) {
      return { status: 400, body: { errorAr: "لازم تأكيد موافقة ولي أمرك على فتح الحساب" } };
    }
    const guardianRaw = typeof bodyObj.guardianPhone === "string" ? bodyObj.guardianPhone.trim() : "";
    let guardianPhone: string | null = null;
    if (guardianRaw) {
      const g = normalizeAuthIdentifier(guardianRaw);
      if (!g.ok || g.kind !== "phone") {
        return { status: 400, body: { errorAr: "رقم ولي الأمر مش مظبوط — اكتبه 11 رقم يبدأ بـ 01" } };
      }
      guardianPhone = g.normalized;
    }
    /* A system we do not serve yet is a waitlist, not a closed door: he makes a
       real account, and the app tells him where he stands instead of turning
       him away at the first screen. */
    const waitlistRaw = typeof bodyObj.waitlistTrack === "string" ? bodyObj.waitlistTrack : "";
    const waitlistTrack =
      waitlistRaw === "general_secondary" || waitlistRaw === "other_system" ? waitlistRaw : null;
    const { saltHex, hashHex } = await hashPasswordPbkdf2(password);
    const nowIso = new Date().toISOString();
    const accountId = generateUserId();
    /* التجربة بتتقرر قبل ما الحساب يتكتب: الجهاز اللي بيتسجل منه هو اللي
       بيسأل، والحساب الرابع على نفس الجهاز بيتعمل عادي — من غير تجربة.
       التاريخ بيتكتب مرة واحدة، مش عدّاد: إعادة فتح التطبيق مش بتعيد التجربة. */
    const claim = trialClaim ? await trialClaim(accountId) : { trialDays: TRIAL_DAYS };
    const trialDays = claim.trialDays;
    const trialEndsAt =
      trialDays === null ? null : new Date(Date.parse(nowIso) + trialDays * 86400000).toISOString();
    const trialStatus: "active" | "device_limit" = trialDays === null ? "device_limit" : "active";
    const record: AuthAccountRecord = {
      id: accountId,
      identifierNormalized: idRes.normalized,
      identifierKind: idRes.kind,
      displayName,
      passwordSaltHex: saltHex,
      passwordHashHex: hashHex,
      createdAt: nowIso,
      updatedAt: nowIso,
      termsVersion: TERMS_VERSION,
      termsAcceptedAt: nowIso,
      guardianConsentAt: nowIso,
      guardianPhone,
      trialEndsAt,
      trialStatus,
      waitlistTrack,
      waitlistSince: waitlistTrack ? nowIso : null,
    };
    await accountStore.create(record);

    // Migrate active guest customizations when non-seed, otherwise start user with structured starter state
    const userStateKey = `user:${record.id}`;
    const guestState = req.guestStudentKey ? await stateStore.get(req.guestStudentKey) : null;
    /* خطة الزائر بتتنقل معاه حتى لو حالته «seed»: لو خلّص أسئلة الإعداد،
       الخطة اللي شافها على الشاشة هي خطته، مش خطة تجريبية تتشال. */
    const guestAnswered = Boolean(guestState && guestState.student?.interviewCompleted);
    /* اللي بينتقل هو شغل الطالب، مش العرض اللي شافه: حالة الزائر الافتراضية
       (عمر، ٣١ درس متعَلَّم، محاضرات مسجّلة) كانت بتتنقل للحساب الجديد، فيفتح
       حسابه ويلاقي نشاط مالوش وجود. الزائر بينتقل بس لو خلّص الأسئلة. */
    if (guestState && guestAnswered) {
      const migrated = structuredClone(guestState);
      migrated.student.id = record.id;
      migrated.student.displayName = record.displayName;
      migrated.student.navPosition = guestState.student.navPosition ?? "top";
      /* شغل الطالب بينتقل، وعلم العرض التجريبي ما بينتقلش: `isSeed` معناها
         «ده حساب عمر التجريبي»، و`personalScope` معناها «مواقفه الشخصية في
         الكتاب». اتنينهم كانوا بيسافروا مع مسودة الزائر، فحساب حقيقي جديد
         بياخد مؤشرات عمر في العربي (بند التشبيه) أو مفيش عربي خالص. */
      migrated.isSeed = false;
      migrated.student.personalScope = false;
      await stateStore.set(userStateKey, migrated);
    } else {
      /* A brand-new account starts empty. It used to start on the demo
         scenario, so a student who had just signed up opened the app and found
         someone else's coverage, someone else's minutes and someone else's
         teacher alert attributed to them. Their own numbers arrive when they
         answer the setup steps. */
      const fresh = createScenarioState("empty");
      fresh.isSeed = false;
      fresh.student.id = record.id;
      fresh.student.displayName = record.displayName;
      fresh.student.navPosition = "top";
      await stateStore.set(userStateKey, fresh);
    }

    /* The device's draft now belongs to this account and to nobody else. */
    await clearDeviceDraft(stateStore, req.guestStudentKey);

    const token = await signAuthSessionToken(record.id, req.authSecret, undefined, record.sessionEpoch ?? 0);
    return {
      status: 201,
      body: { viewer: toViewer(record) },
      setCookie: buildAuthCookieHeader(token, secure),
    };
  }

  /* الموافقة بتتسجل بعد التسجيل كمان: حساب اتعمل قبل ما الموافقة تبقى جزء من
     التسجيل، أو قبل ما النص يتغير (فنسخته على الحساب قديمة)، بيتسأل مرة واحدة
     على شاشة `/consent`. الرد بيرجّع الحساب بعد ما الموافقة اتكتبت، عشان الشاشة
     تكمّل من غير reload. */
  if (method === "POST" && path === "/auth/consent") {
    const resolved = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore,
    });
    if (!resolved.authenticated || !resolved.userId) {
      return { status: 401, body: { errorAr: "لازم تسجل دخولك الأول" } };
    }
    const consentBody = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    if (consentBody.termsAccepted !== true) {
      return { status: 400, body: { errorAr: "لازم توافق على شروط الاستخدام وسياسة الخصوصية الأول" } };
    }
    if (consentBody.guardianConsent !== true) {
      return { status: 400, body: { errorAr: "لازم تأكيد موافقة ولي أمرك على فتح الحساب" } };
    }
    const consentGuardianRaw = typeof consentBody.guardianPhone === "string" ? consentBody.guardianPhone.trim() : "";
    let consentGuardianPhone: string | null = null;
    if (consentGuardianRaw) {
      const g = normalizeAuthIdentifier(consentGuardianRaw);
      if (!g.ok || g.kind !== "phone") {
        return { status: 400, body: { errorAr: "رقم ولي الأمر مش مظبوط — اكتبه 11 رقم يبدأ بـ 01" } };
      }
      consentGuardianPhone = g.normalized;
    }
    if (!accountStore.recordConsent) {
      /* مخزن مايقدرش يكتب الموافقة مايقولش إنه كتبها: الشاشة كانت هتقول «تم»
         والحساب فاضل من غير موافقة. */
      return { status: 503, body: { errorAr: "مش قادرين نسجل موافقتك دلوقتي — جرّب تاني" } };
    }
    const consentNow = new Date().toISOString();
    await accountStore.recordConsent(resolved.userId, {
      termsVersion: TERMS_VERSION,
      acceptedAt: consentNow,
      guardianConsentAt: consentNow,
      guardianPhone: consentGuardianPhone,
    });
    const consented = await accountStore.findById(resolved.userId);
    return { status: 200, body: { viewer: consented ? toViewer(consented) : resolved } };
  }

  if (method === "POST" && path === "/auth/login") {
    const bodyObj = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const idRes = normalizeAuthIdentifier(typeof bodyObj.identifier === "string" ? bodyObj.identifier : "");
    if (!idRes.ok) {
      return { status: 400, body: { errorAr: idRes.errorAr } };
    }
    const password = typeof bodyObj.password === "string" ? bodyObj.password : "";
    if (!password) {
      return { status: 400, body: { errorAr: "اكتب كلمة المرور الأول" } };
    }

    const throttleKey = `login:${idRes.normalized}`;
    const lockedSec = loginLockRemainingSec(await readAttempts(throttle, throttleKey), Date.now());
    if (lockedSec > 0) {
      const minutes = Math.max(1, Math.ceil(lockedSec / 60));
      return {
        status: 429,
        body: {
          errorAr: `كلمة المرور اتكتبت غلط كذا مرة. استنى ${minutes} دقيقة وجرّب تاني.`,
          retryAfterSec: lockedSec,
        },
      };
    }

    const account = await accountStore.findByIdentifier(idRes.normalized);
    if (!account) {
      await noteFailure(throttle, throttleKey);
      return { status: 401, body: { errorAr: "بيانات الدخول مش مظبوطة — راجع الموبايل أو البريد وكلمة المرور" } };
    }
    const valid = await verifyPasswordPbkdf2(password, account.passwordSaltHex, account.passwordHashHex);
    if (!valid) {
      await noteFailure(throttle, throttleKey);
      return { status: 401, body: { errorAr: "بيانات الدخول مش مظبوطة — راجع الموبايل أو البريد وكلمة المرور" } };
    }
    await clearFailures(throttle, throttleKey);

    const userStateKey = `user:${account.id}`;
    const existingState = await stateStore.get(userStateKey);
    if (!existingState) {
      /* حساب جديد من متصفح فيه شغل زائر: شغله هو بدايته، مش سيناريو جاهز. */
      const guestState = req.guestStudentKey ? await stateStore.get(req.guestStudentKey) : null;
      if (guestState && (guestState.student?.interviewCompleted || !guestState.isSeed)) {
        const migrated = structuredClone(guestState);
        migrated.student.id = account.id;
        migrated.student.displayName = account.displayName;
        /* نفس قاعدة التسجيل: شغل الطالب بينتقل، وعلم العرض التجريبي ومواقف
           الكتاب الشخصية ما بينتقلوش. */
        migrated.isSeed = false;
        migrated.student.personalScope = false;
        await stateStore.set(userStateKey, migrated);
        /* Same rule as sign-up: the draft is this account's now. */
        await clearDeviceDraft(stateStore, req.guestStudentKey);
        const adoptedToken = await signAuthSessionToken(account.id, req.authSecret, undefined, account.sessionEpoch ?? 0);
        return {
          status: 200,
          body: { viewer: toViewer(account) },
          setCookie: buildAuthCookieHeader(adoptedToken, secure),
        };
      }
      // Same rule as registration: starter content is demo content until the
      // student replaces it with their own profile.
      const fresh = createScenarioState("normal");
      fresh.student.id = account.id;
      fresh.student.displayName = account.displayName;
      fresh.student.navPosition = "top";
      await stateStore.set(userStateKey, fresh);
    }

    const token = await signAuthSessionToken(account.id, req.authSecret, undefined, account.sessionEpoch ?? 0);
    return {
      status: 200,
      body: { viewer: toViewer(account) },
      setCookie: buildAuthCookieHeader(token, secure),
    };
  }

  if (method === "POST" && path === "/auth/logout") {
    /* A signed-out phone keeps no draft: the next visitor starts on his own
       answers, not on the plan of the student who just left. */
    await clearDeviceDraft(stateStore, req.guestStudentKey);
    return {
      status: 200,
      body: { ok: true, viewer: unauthenticatedViewer() },
      setCookie: buildClearAuthCookieHeader(secure),
      clearAuthCookie: true,
    };
  }

  /*
   * Deleting the account itself.
   *
   * The password is asked for again even though the session already proves who
   * is asking: the session lives on the phone, and this is the one action on
   * the app that cannot be undone. The word the student types is the second
   * guard — it is what separates "امسح" from a stray tap.
   */
  if (method === "POST" && path === "/auth/delete-account") {
    const resolved = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore,
    });
    if (!resolved.authenticated || !resolved.userId) {
      return { status: 401, body: { errorAr: "لازم تسجل دخول الأول" } };
    }
    if (!purgeAccount) {
      return { status: 503, body: { errorAr: "مسح الحساب مش متاح على النسخة دي دلوقتي" } };
    }

    const bodyObj = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
    const confirm = typeof bodyObj.confirm === "string" ? bodyObj.confirm.trim().toUpperCase() : "";
    if (confirm !== "DELETE") {
      return { status: 400, body: { errorAr: "اكتب كلمة DELETE في الخانة عشان نتأكد إنك قاصد" } };
    }
    const password = typeof bodyObj.password === "string" ? bodyObj.password : "";
    if (!password) {
      return { status: 400, body: { errorAr: "اكتب كلمة المرور الأول" } };
    }

    const account = await accountStore.findById(resolved.userId);
    if (!account) {
      return { status: 401, body: { errorAr: "الحساب ده مش موجود" } };
    }

    /* The same lockout as sign-in: a stolen cookie must not turn into a free
       password oracle for the account it is sitting on. */
    const throttleKey = `delete:${account.identifierNormalized}`;
    const lockedSec = loginLockRemainingSec(await readAttempts(throttle, throttleKey), Date.now());
    if (lockedSec > 0) {
      const minutes = Math.max(1, Math.ceil(lockedSec / 60));
      return {
        status: 429,
        body: { errorAr: `كلمة المرور اتكتبت غلط كذا مرة. استنى ${minutes} دقيقة وجرّب تاني.`, retryAfterSec: lockedSec },
      };
    }

    const valid = await verifyPasswordPbkdf2(password, account.passwordSaltHex, account.passwordHashHex);
    if (!valid) {
      await noteFailure(throttle, throttleKey);
      return { status: 401, body: { errorAr: "كلمة المرور مش مظبوطة — حسابك زي ما هو" } };
    }
    await clearFailures(throttle, throttleKey);

    try {
      await purgeAccount(account.id);
    } catch {
      /* Half a deletion is worse than none: say it failed instead of signing
         the student out of an account that is still there. */
      return { status: 500, body: { errorAr: "حصلت مشكلة وإحنا بنمسح — حسابك لسه موجود، جرّب تاني" } };
    }

    return {
      status: 200,
      body: { ok: true, deleted: true, viewer: unauthenticatedViewer() },
      setCookie: buildClearAuthCookieHeader(secure),
      clearAuthCookie: true,
    };
  }

  return { status: 404, body: { errorAr: "مسار الحساب غير موجود" } };
}
