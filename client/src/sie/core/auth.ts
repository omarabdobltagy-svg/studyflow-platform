/**
 * The account, from the browser's side.
 *
 * The server is the only thing that can say a sign-in succeeded: every call
 * goes to the same worker that serves the app, with the session cookie sent
 * along, and a failure carries the worker's own Arabic sentence so the screen
 * can say what actually happened (wrong password, unknown account, duplicate
 * signup, locked after repeated failures) instead of a generic error.
 *
 * There are four session states, and the app treats them differently:
 * - `server`: signed in, and the server said so.
 * - `device`: a build with no account service behind it (503) fell back to an
 *   account kept on this device, so the app still works offline of accounts.
 * - `guest`: nobody signed in. The visitor either chose to continue as a guest
 *   or this build has no account service at all.
 * - `signed_out`: the server answered and said "not signed in", so the gate.
 */

import { clearDemoMode } from "./demo";
import { clearLegacyDeviceVault } from "./deviceVault";
import { DEVICE_DATA_KEYS } from "./deviceKeys";
import { bootMark } from "../../lib/bootMarks";

export type SessionMode = "server" | "device" | "guest" | "signed_out" | "offline";
export interface Viewer {
  authenticated: boolean;
  userId: string | null;
  identifierMasked: string | null;
  displayName: string | null;
  /** Whether the account signs in with a phone number or an address. */
  identifierKind?: "phone" | "email";
  /** Where this session lives. Optional so an older payload still parses. */
  mode?: SessionMode;
  /** Whether the build that answered has an account store behind it. */
  accountService?: "available" | "unavailable";
  /**
   * The platform step, as the account remembers it. Undefined on a build that
   * does not answer with it, which is why the gate still falls back to what
   * this device knows.
   */
  platformsStepDone?: boolean;
  /**
   * Whether the address is proved to be the student's. Undefined on a build
   * that does not answer with it; a phone account answers true.
   */
  emailVerified?: boolean;
  /** البريد المسجل للاسترجاع (مخفي)، وبريد قيد التأكيد لو فيه. */
  recoveryEmailMasked?: string | null;
  pendingEmailMasked?: string | null;
  /**
   * Whether this deployment can send the password-reset link. Undefined on a
   * build that does not answer with it, so the screen keeps its form.
   */
  passwordReset?: "available" | "unavailable";
  /**
   * النسخة اللي الحساب ده وافق عليها من الشروط وسياسة الخصوصية. null يعني
   * حساب اتعمل قبل ما الموافقة تبقى جزء من التسجيل (أو قبل ما النص يتغير)،
   * ولازم يتسأل مرة واحدة على شاشة `/consent`.
   */
  termsVersion?: string | null;
  /**
   * النظام اللي الحساب مسجل في قايمة انتظاره (الثانوية العامة / نظام تاني)،
   * لما النظام ده مش مخدوم لسه. null/undefined = الحساب على البكالوريا.
   */
  waitlistTrack?: string | null;
}

export class AuthError extends Error {
  status: number;
  retryAfterSec: number | null;

  constructor(message: string, status: number, retryAfterSec: number | null = null) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

const ANON: Viewer = { authenticated: false, userId: null, identifierMasked: null, displayName: null };

const LAST_VIEWER_KEY = "sie-last-viewer";
const GUEST_MODE_KEY = "sie-guest-mode";
const LOCAL_ACCOUNT_KEY = "sie-local-account";

function saveLastViewer(viewer: Viewer): void {
  try {
    if (viewer.authenticated) localStorage.setItem(LAST_VIEWER_KEY, JSON.stringify(viewer));
    else localStorage.removeItem(LAST_VIEWER_KEY);
  } catch {
    /* ignore storage error */
  }
}

function loadLastViewer(): Viewer | null {
  try {
    const raw = localStorage.getItem(LAST_VIEWER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Viewer;
    return parsed && parsed.authenticated ? parsed : null;
  } catch {
    return null;
  }
}

function clearLastViewer(): void {
  try {
    localStorage.removeItem(LAST_VIEWER_KEY);
  } catch {
    /* ignore storage error */
  }
}

/** The visitor chose to look around without an account. */
export function isGuestMode(): boolean {
  try {
    return localStorage.getItem(GUEST_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function enterGuestMode(): void {
  try {
    localStorage.setItem(GUEST_MODE_KEY, "1");
  } catch {
    /* storage blocked: the guest session still works for this tab */
  }
}

export function exitGuestMode(): void {
  try {
    localStorage.removeItem(GUEST_MODE_KEY);
    /* الوضع التجريبي كان بيفضل شغال بعد ما الطالب يعمل حساب: البانر «حساب
       تجريبي» وكل زرار بيرجع «سجّل حسابك» وهو مسجّل. الفلاج بيتشال هنا، وهو
       المكان الوحيد اللي بيتشال منه. */
    localStorage.removeItem("sie-demo-mode");
  } catch {
    /* ignore storage error */
  }
}

function readLocalAccount(): Viewer | null {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { displayName?: string; identifier?: string };
    if (!parsed || (!parsed.identifier && !parsed.displayName)) return null;
    const identifier = parsed.identifier ?? "";
    return {
      authenticated: true,
      userId: "local",
      identifierMasked: identifier.length > 3 ? `${identifier.slice(0, 3)}***` : identifier || null,
      displayName: parsed.displayName ?? null,
      mode: "device",
      accountService: "unavailable",
    };
  } catch {
    return null;
  }
}

export function hasLocalAccount(): boolean {
  return readLocalAccount() !== null;
}

/**
 * The on-device account. It exists only for a build whose server has no account
 * store, where there is nothing to sign in to; the gate calls it only after the
 * server itself says so.
 */
export function createLocalAccount(displayName: string, identifier: string): Viewer {
  try {
    localStorage.setItem(
      LOCAL_ACCOUNT_KEY,
      JSON.stringify({ displayName: displayName.trim(), identifier: identifier.trim(), at: new Date().toISOString() }),
    );
  } catch {
    /* storage blocked: the session still works for this tab */
  }
  return {
    authenticated: true,
    userId: "local",
    identifierMasked: identifier.length > 3 ? `${identifier.slice(0, 3)}***` : identifier || null,
    displayName: displayName.trim() || null,
    mode: "device",
    accountService: "unavailable",
  };
}

export function clearLocalAccount(): void {
  try {
    localStorage.removeItem(LOCAL_ACCOUNT_KEY);
  } catch {
    /* ignore storage error */
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/core${path}`, {
      credentials: "include",
      headers: { "content-type": "application/json" },
      // A call that never answers used to hold the app on its loading shape
      // forever: no error, no failed request, no way forward. Twelve seconds
      // turns a stuck call into the same "can't reach the server" the rest of
      // the app already knows how to show, and lets the last known account stand.
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(12_000) : undefined,
      ...init,
    });
  } catch {
    throw new AuthError("مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني بعد شوية", 0);
  }
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new AuthError("استجابة غير صالحة من السيرفر", res.status);
  }
  if (!res.ok) {
    const message =
      (typeof parsed.errorAr === "string" && parsed.errorAr) ||
      (typeof parsed.error === "string" && parsed.error) ||
      "حصل خطأ — جرّب تاني";
    const retryAfterSec = typeof parsed.retryAfterSec === "number" ? parsed.retryAfterSec : null;
    throw new AuthError(message, res.status, retryAfterSec);
  }
  return parsed as T;
}

/**
 * Who is signed in.
 *
 * The server answers first, always. A stored device account used to answer
 * before the server, which meant that once one existed the real session was
 * never consulted again; now it is only a fallback for a build whose server has
 * no account store (a 503), which is a fact the server itself states.
 */
/** طلب «مين الطالب» اللي بدأ من الـHTML قبل الباندل: بيتاخد مرة واحدة. */
type AuthMeBody = { viewer?: Viewer; accountService?: string; mailDelivery?: string };

function takeEarlyAuth(): Promise<AuthMeBody | null> | null {
  const w = window as unknown as { __sieAuth?: Promise<unknown> | null };
  const pending = w.__sieAuth;
  if (!pending) return null;
  w.__sieAuth = null;
  return pending.then((v) => (v as AuthMeBody | null) ?? null);
}

/**
 * جهاز واحد، حساب واحد. أول ما حساب جديد يظهر على الجهاز، كل ما يخصّ اللي
 * قبله بيتشال: خطوة الملف، مسودّة أسئلة البداية، وخطته المحفوظة. من غير كده
 * طالب جديد بيدخل يلاقي ملف الحساب القديم «مكمّل» فيعدّي الأونبوردنج، ويلاقي
 * خطة حد تاني على /horizon. المقارنة بتحصل قبل ما `saveLastViewer` تكتب
 * الحساب الجديد فوق القديم.
 */
const DEVICE_OWNER_KEY = "sie:device-owner:v1";

function claimDeviceFor(userId: string | null): void {
  if (!userId) return;
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(DEVICE_OWNER_KEY);
  } catch {
    previous = null;
  }
  if (previous === userId) return;
  try {
    localStorage.removeItem("sie:profile-step:v1");
  } catch {
    /* storage blocked: nothing was kept to clear */
  }
  forgetDeviceDrafts();
  exitGuestMode();
  try {
    localStorage.setItem(DEVICE_OWNER_KEY, userId);
  } catch {
    /* ignore */
  }
}

export async function fetchViewer(): Promise<Viewer> {
  bootMark("auth-start");
  try {
    const earlyAuth = takeEarlyAuth();
    const out =
      (earlyAuth ? await earlyAuth : null) ??
      (await call<AuthMeBody>("/auth/me"));
    bootMark("auth-end");
    const server = out.viewer ?? ANON;
    /* One flag, carried on both branches: the reset screen is used by people
       who are signed out, so a signed-out viewer needs it too. */
    const mail = out.mailDelivery;
    const passwordReset: Viewer["passwordReset"] =
      mail === "available" || mail === "unavailable" ? mail : undefined;
    if (server.authenticated) {
      const viewer: Viewer = { ...server, mode: "server", accountService: "available", passwordReset };
      /* قبل أي حفظ: لو ده حساب مختلف عن اللي الجهاز كان عليه، امسح أثره. */
      claimDeviceFor(server.userId ?? null);
      saveLastViewer(viewer);
      // A device account from an earlier build is retired once the server
      // answers: it must never sit in front of a real session again.
      clearLocalAccount();
      /* وطالب مسجّل دخوله أصلاً ومعه فلاج تجريبي من جلسة قديمة: بيتشال هنا،
         قبل أي رندر، عشان البانر ورسالة «سجّل حسابك» مايظهروش لحساب حقيقي. */
      exitGuestMode();
      return viewer;
    }
    clearLastViewer();
    return {
      ...ANON,
      mode: isGuestMode() ? "guest" : "signed_out",
      accountService: "available",
      passwordReset,
    };
  } catch (err) {
    const status = err instanceof AuthError ? err.status : -1;

    // 503 from the account route means no account store is bound (a preview
    // build without a database), not that the app is offline: open as a guest,
    // or as the account this device already holds, instead of a dead screen.
    if (status === 503) {
      const local = readLocalAccount();
      if (local) return local;
      return { ...ANON, mode: "guest", accountService: "unavailable" };
    }

    // A network failure or a broken response says nothing about the session, so
    // the last answer the server gave stands. It never grants anything: every
    // write still goes to the server, which checks the cookie on its own.
    if (status === 0 || status >= 500) {
      const remembered = loadLastViewer();
      if (remembered) return { ...remembered, mode: "offline" };
      if (status >= 500) return { ...ANON, mode: isGuestMode() ? "guest" : "signed_out" };
      throw err;
    }

    /* ٤٠١ من `/auth/me` معناه إن الكوكي ميت. الكوكي HttpOnly فمفيش سكربت
       يقدر يمسحه، والسيرفر هو اللي بيمسحه — مرة واحدة، من غير ما نستنى ردّه:
       لو فضل على الجهاز، كل تحميل بيسأل بيه من الأول. */
    if (status === 401) {
      /* بالانتظار مش في الخلفية: الرحلة بتحصل بعد ما الدالة دي ترجع، وأي
         طلب لسه في الهوا بيتلغي مع الانتقال — والكوكي بيفضل مكانه. */
      try {
        await call("/auth/logout", { method: "POST" });
      } catch {
        /* لو المسح نفسه فشل، الشاشة بتكمل عادي */
      }
    }

    return { ...ANON, mode: isGuestMode() ? "guest" : "signed_out" };
  }
}

export async function signIn(identifier: string, password: string): Promise<Viewer> {
  const out = await call<{ viewer: Viewer }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
  if (out.verificationDelivery && out.verificationDelivery !== "sent") markVerificationFailed();
  const viewer: Viewer = { ...out.viewer, mode: "server", accountService: "available" };
  claimDeviceFor(out.viewer.userId ?? null);
  saveLastViewer(viewer);
  clearLocalAccount();
  exitGuestMode();
  /* A real account never wears the demo badge: the visitor state ends here. */
  clearDemoMode();
  /* Nor does it wear the previous visitor's answers: his setup draft and the
     plan cached for him are dropped before this account's first screen. */
  forgetDeviceDrafts();
  return viewer;
}

/* حساب اتعمل ورابط التأكيد ماتبعتش: ده مش فشل تسجيل، بس الطالب لازم يعرف
   إن بريده لسه مش مؤكد وإن فيه زرار يعيد المحاولة — مش رسالة صامتة. */
const VERIFY_FAILED_KEY = "sie.verifyFailed";

export function markVerificationFailed(): void {
  try {
    window.sessionStorage.setItem(VERIFY_FAILED_KEY, "1");
  } catch {
    /* تخزين الجهاز مقفول: الشاشة هتفضل من غير البانر، والحساب شغال. */
  }
}

export function verificationFailed(): boolean {
  try {
    return window.sessionStorage.getItem(VERIFY_FAILED_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearVerificationFailed(): void {
  try {
    window.sessionStorage.removeItem(VERIFY_FAILED_KEY);
  } catch {
    /* nothing to clear */
  }
}

export async function signUp(
  identifier: string,
  password: string,
  displayName: string,
  consent: {
    termsAccepted: boolean;
    guardianConsent: boolean;
    guardianPhone: string | null;
    waitlistTrack?: "general_secondary" | "other_system" | null;
  },
): Promise<Viewer> {
  const out = await call<{ viewer: Viewer; verificationDelivery?: string }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({
      identifier,
      password,
      displayName,
      termsAccepted: consent.termsAccepted,
      guardianConsent: consent.guardianConsent,
      guardianPhone: consent.guardianPhone,
      waitlistTrack: consent.waitlistTrack ?? null,
    }),
  });
  const viewer: Viewer = { ...out.viewer, mode: "server", accountService: "available" };
  claimDeviceFor(out.viewer.userId ?? null);
  saveLastViewer(viewer);
  clearLocalAccount();
  exitGuestMode();
  /* The demo flag has to end here too. It survived sign-up before, and every
     snapshot is read through the device's demo marks (applyDemoProgress), so a
     new account opened showing the lessons the previous visitor had ticked in
     the demo. Those marks are the demo's, not this account's. */
  clearDemoMode();
  return viewer;
}

/**
 * الموافقة بعد التسجيل.
 *
 * الحساب اللي اتعمل قبل ما الموافقة تبقى جزء من التسجيل، أو اللي نصه اتغير،
 * بيسأل مرة واحدة على شاشة `/consent`. السيرفر هو اللي بيسجلها، والرد بيرجّع
 * الحساب بعد ما اتكتبت — فالشاشة بتعرف إنها اتسجلت مش إنها اتبعتت.
 */
export async function recordConsent(consent: {
  termsAccepted: boolean;
  guardianConsent: boolean;
  guardianPhone: string | null;
}): Promise<Viewer> {
  const out = await call<{ viewer: Viewer }>("/auth/consent", {
    method: "POST",
    body: JSON.stringify({
      termsAccepted: consent.termsAccepted,
      guardianConsent: consent.guardianConsent,
      guardianPhone: consent.guardianPhone,
    }),
  });
  const viewer: Viewer = { ...out.viewer, mode: "server", accountService: "available" };
  saveLastViewer(viewer);
  return viewer;
}

/**
 * What this device kept about the student who just left.
 *
 * Two keys, and both of them are somebody else's plan the moment a second
 * student uses the phone: the setup draft the flow saves (`FLOW_STORAGE_KEY` in
 * screens/start/flow.ts) and the last plan cached for the offline screen
 * (`LAST_KNOWN_KEY` in core/client.ts). Sign-out is the only place they are
 * dropped, and a deleted account drops them too.
 */

/**
 * كل حاجة على الجهاز بتخص الطالب اللي كان هنا.
 *
 * القايمة نفسها في `core/deviceKeys`: المحادثة وقراءة المنصات كانوا بيتحفظوا
 * على الجهاز ومش بيتشالوا مع الخروج، فجهاز مشترك (مدرسة، مكتبة، موبايل الاخ)
 * كان بيفضل فيه كلام الطالب اللي قبله.
 */
export function forgetDeviceDrafts(): void {
  try {
    for (const key of DEVICE_DATA_KEYS) localStorage.removeItem(key);
  } catch {
    /* storage blocked: nothing was kept to clear */
  }
}

export async function signOut(): Promise<void> {
  try {
    await call("/auth/logout", { method: "POST" });
  } finally {
    clearLastViewer();
    clearLocalAccount();
    exitGuestMode();
    // A shared phone must not keep the previous student's platform passwords.
    clearLegacyDeviceVault();
    /* ولا مسودّة إعداداته ولا خطته المحفوظة: الحساب اللي بعده على الجهاز ده
       بيبدأ من أسئلة النظام/السنة/الشعبة، مش من إجابات اللي قبله. */
    forgetDeviceDrafts();
  }
}

/**
 * Deleting the account itself.
 *
 * The server asks for the password and the word DELETE before it removes
 * anything; this side clears what the device kept only after the server said
 * the account is gone, so a refused request never leaves the app looking
 * signed out of an account that still exists.
 */
export async function deleteAccount(password: string): Promise<void> {
  await call("/auth/delete-account", {
    method: "POST",
    body: JSON.stringify({ password, confirm: "DELETE" }),
  });
  clearLastViewer();
  clearLocalAccount();
  exitGuestMode();
  clearLegacyDeviceVault();
  forgetDeviceDrafts();
}

/* ---- what a student can do about the account itself ---------------------- */

export interface ResetRequestResult {
  delivery: "sent" | "unavailable" | "failed";
  messageAr: string;
}

/**
 * «نسيت كلمة السر» — asks the server for a link.
 *
 * The answer says nothing about whether the address has an account: it says
 * whether this deployment can send email at all, which is the same fact for
 * everybody.
 */
/**
 * هل الاسترجاع بالإيميل شغال على النسخة دي؟
 *
 * الشاشة بتسأل قبل ما توعد: الوعد برابط إيميل على نسخة مفيهاش مُرسل بيخلّي
 * الطالب يستنى على الفاضي. لو السؤال نفسه فشل، الرد undefined والشاشة بتفضل
 * على النص اللي مابيوعدش بحاجة.
 */
export async function getRecoveryCapability(): Promise<"sent" | "unavailable" | undefined> {
  try {
    const result = await call<{ delivery?: string }>("/auth/recovery-capability", { method: "GET" });
    return result.delivery === "sent" ? "sent" : result.delivery === "unavailable" ? "unavailable" : undefined;
  } catch {
    return undefined;
  }
}

export async function requestPasswordReset(identifier: string): Promise<ResetRequestResult> {
  return call<ResetRequestResult>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ identifier }),
  });
}

/** Is the link in this URL still good, and whose account is it? */
export async function checkResetToken(
  token: string,
): Promise<{ valid: boolean; masked?: string; displayName?: string | null }> {
  return call(`/auth/reset-password?token=${encodeURIComponent(token)}`, { method: "GET" });
}

/**
 * Sets the new password. The server signs this device in with a new session
 * generation, so every other device that was signed in is signed out.
 */
export async function resetPassword(token: string, password: string): Promise<void> {
  await call("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
  clearLocalAccount();
  exitGuestMode();
  forgetDeviceDrafts();
}

/**
 * Changing the password from inside the account.
 *
 * The old password is asked for because the session alone is not the student:
 * a phone left open on a desk is not a reason to lose the account. Every other
 * device is signed out when this succeeds; this one stays.
 */
/**
 * Adding the address a phone account can be reached on, or moving an email
 * account to a new one. Either way the new address is proved first: the account
 * only moves after the link in it is opened.
 */
export async function changeEmail(
  password: string,
  email: string,
): Promise<{ ok: boolean; same?: boolean; delivery?: string; messageAr?: string }> {
  return call("/auth/change-email", {
    method: "POST",
    body: JSON.stringify({ password, email }),
  });
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await call("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function verifyEmailToken(
  token: string,
): Promise<{ ok: boolean; already?: boolean; email?: string }> {
  return call("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function resendVerificationEmail(): Promise<{
  ok: boolean;
  already?: boolean;
  delivery?: string;
  messageAr?: string;
}> {
  return call("/auth/resend-verification", { method: "POST" });
}

/** True when the app should be usable without an account on this device. */
export function isOpenSession(viewer: Viewer | null | undefined): boolean {
  if (!viewer) return false;
  return viewer.authenticated || viewer.mode === "guest" || viewer.mode === "offline";
}
