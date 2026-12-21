import {
  buildAuthCookieHeader,
  hashPasswordPbkdf2,
  maskIdentifier,
  normalizeAuthIdentifier,
  resolveAuthViewer,
  signAuthSessionToken,
  verifyPasswordPbkdf2,
  type AuthAccountStore,
} from "../core/auth";
import type { D1Like } from "./d1-store";
import { gmailConfigured, sendViaGmail } from "./gmail-send";
import { logWorkerError } from "./error-log";

/**
 * What a student can do about the account itself when he cannot get in.
 *
 * Two flows, one sender: «نسيت كلمة السر» (a link that opens a page where a new
 * password is set) and «أكد بريدك» (a link that proves the address is his, so a
 * later reset can reach him at all). Both are built the same way, because both
 * are the same kind of thing: a short-lived single-use token, stored as a hash,
 * sent by email.
 *
 * Nothing here tells a stranger whether an address has an account. A request
 * for an address nobody registered answers exactly like one that was sent, and
 * the one thing that is said out loud, that email sending is not switched on
 * for this deployment, is a fact about the deployment, not about the account.
 */

const RESET_TTL_MIN = 60;
const VERIFY_TTL_MIN = 24 * 60;
const MAX_PER_HOUR = 3;
const RESET_FROM_FALLBACK = "onboarding@resend.dev";
/** العنوان الوحيد اللي Resend في وضع الاختبار بيقبله. */
const OWNER_ADDRESS = "myspeace15@gmail.com";

const GENERIC_SENT_AR =
  "لو فيه حساب بالعنوان ده، رابط إعادة التعيين هيوصلك في خلال دقايق. بص في الـSpam كمان.";
/* مفيش دومين ومفيش مُرسل، فالنص مابيوعدش بقناة: عنوان على دومين مش مسجّل
   بيرتد، ووعد بقناة مش موجودة أسوأ من الاعتراف إن الاسترجاع يدوي. */
const UNAVAILABLE_AR = "استرجاع كلمة السر مش متفعّل على النسخة دي.";
/* المحاولة اتعملت وفشلت. «هيوصلك» هنا كذب: الطالب يستنى إيميل مش جاي، وييجي
   بكرة يقول «بعتّولي ومجاش». الفشل يتقال فشل، وبنقول له يعمل إيه. */
const FAILED_AR =
  "مش قادرين نبعت الإيميل دلوقتي — جرّب تاني بعد شوية، ولو فضلت المشكلة كلّمنا.";
/* رسالة تانية لنفس الحالة: الطالب اللي داس «ابعت الرابط تاني» عشان يأكد بريده
   مش بيسأل عن كلمة السر، فمايصحّش نرد عليه بكلام عن استرجاعها. */
const VERIFY_UNAVAILABLE_AR =
  "تأكيد البريد لسه مش متفعّل على النسخة دي. حسابك شغال عادي — الناقص إننا نقدر نبعتلك رابط.";

/** القناة متاحة؟ ده سؤال عن الإعداد مش عن الحساب. */
function capabilityDelivery(env: RecoveryEnv): Delivery {
  if (gmailConfigured(env)) return "sent";
  return env.RESEND_API_KEY ? "sent" : "unavailable";
}

/** الرد مايقولش «تم» غير لما الإرسال يكون راح فعلًا. */
function deliveryOk(delivery: Delivery): boolean {
  return delivery === "sent";
}

/** `failed` ليها نصها. قبل كده كانت بتاخد نص «هيوصلك». */
function deliveryMessage(delivery: Delivery, unavailableText: string): string {
  if (delivery === "sent") return GENERIC_SENT_AR;
  if (delivery === "failed") return FAILED_AR;
  return unavailableText;
}

export interface RecoveryEnv {
  DB?: D1Like;
  /** المسار الأساسي: Gmail من حساب مِحور، بيوصل لأي عنوان. */
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
  MAIL_FROM?: string;
  /** احتياطي لعنوان صاحب الحساب بس: Resend في وضع الاختبار مابيبعتش لغيره. */
  RESEND_API_KEY?: string;
  RESET_FROM?: string;
}

export interface RecoveryRequest {
  method: string;
  /** Full pathname, e.g. /api/core/auth/forgot-password. */
  path: string;
  /** The query string, without the leading "?", for GET requests. */
  search: string;
  body: unknown;
  cookies: Record<string, string>;
  authSecret: string;
  /** The address the student is talking to us on, for the link in the email. */
  origin: string;
  isSecureRequest: boolean;
}

export interface RecoveryResponse {
  status: number;
  body: unknown;
  setCookie?: string;
}

const enc = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i]!.toString(16).padStart(2, "0");
  return out;
}

/** The token itself never touches the database: only this does. */
async function sha256Hex(value: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", enc.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function newToken(): string {
  return bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

function isoInMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

function bodyOf(req: RecoveryRequest): Record<string, unknown> {
  return typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};
}

function pathOf(req: RecoveryRequest): string {
  return req.path.replace(/^\/api\/core/, "");
}

/* ---- email ---------------------------------------------------------------- */

type Delivery = "sent" | "unavailable" | "failed";

/**
 * آخر رسالة نجحت. بتتكتب في D1 عشان تعيش أطول من الـisolate، وبتتقرا وقت
 * الفشل عشان التنبيه يقول «البريد واقف من إمتى» مش بس «البريد واقف».
 */
async function recordMailOk(env: RecoveryEnv, to: string): Promise<void> {
  const db = env.DB;
  if (!db) return;
  const now = new Date().toISOString();
  const domain = to.includes("@") ? to.split("@").pop() ?? null : null;
  try {
    await db
      .prepare(
        `INSERT INTO mail_health (id, last_ok_at, last_ok_domain, updated_at)
         VALUES ('gmail', ?1, ?2, ?1)
         ON CONFLICT(id) DO UPDATE SET last_ok_at = ?1, last_ok_domain = ?2, updated_at = ?1`,
      )
      .bind(now, domain)
      .run();
  } catch {
    /* جدول مش موجود أو الكتابة وقعت: الصحة مش أهم من الرسالة نفسها. */
  }
}

async function lastMailOkAt(env: RecoveryEnv): Promise<string | null> {
  const db = env.DB;
  if (!db) return null;
  try {
    const row = await db
      .prepare("SELECT last_ok_at FROM mail_health WHERE id = 'gmail'")
      .first<{ last_ok_at: string }>();
    return typeof row?.last_ok_at === "string" ? row.last_ok_at : null;
  } catch {
    return null;
  }
}

/**
 * رسالة فشلت. الفشل الصامت هو اللي بيخلّي الطالب أول واحد يعرف إن البريد واقف،
 * فبنكتبه في سجل الأخطاء: التنبيه بيوصل لصاحب الحساب على أول ظهور، وبيقوله
 * إمتى آخر مرة البريد اشتغل.
 */
async function reportMailFailure(env: RecoveryEnv, context: string, to: string): Promise<void> {
  const lastOk = await lastMailOkAt(env);
  const domain = to.includes("@") ? to.split("@").pop() ?? "?" : "?";
  await logWorkerError(env, {
    kind: "mail",
    message: `mail delivery failed (${context}) to domain ${domain}`,
    detail: lastOk ? `آخر رسالة نجحت: ${lastOk}` : "آخر رسالة نجحت: غير معروف (مفيش سجل)",
    path: `/mail/${context}`,
    method: "POST",
  });
}

async function sendEmail(
  env: RecoveryEnv,
  to: string,
  subject: string,
  html: string,
  context: string,
): Promise<Delivery> {
  const delivery = await deliver(env, to, subject, html);
  if (delivery === "sent") {
    await recordMailOk(env, to);
    return "sent";
  }
  if (delivery === "failed") await reportMailFailure(env, context, to);
  return delivery;
}

async function deliver(
  env: RecoveryEnv,
  to: string,
  subject: string,
  html: string,
): Promise<Delivery> {
  /* المسار الأساسي: Gmail من حساب مِحور. بيوصل لأي عنوان، وده اللي بيخلي
     «نسيت كلمة السر» تنفع مع طالب حقيقي مش بس مع صاحب الحساب. */
  if (gmailConfigured(env)) {
    const viaGmail = await sendViaGmail(env, to, subject, html);
    if (viaGmail === "sent") return "sent";
    /* فشل Gmail مش نهاية الطريق لو العنوان هو عنوان صاحب الحساب: Resend
       بيقبل العنوان ده في وضع الاختبار. */
    if (to.trim().toLowerCase() !== OWNER_ADDRESS) return "failed";
  }

  const key = env.RESEND_API_KEY;
  /* No key is not a failure: the flow is built and switched off until the key
     exists, and the screen says so in one calm sentence. */
  if (!key) return gmailConfigured(env) ? "failed" : "unavailable";
  /* Resend في وضع الاختبار مابيقبلش غير عنوان صاحب الحساب. أي عنوان تاني
     هيترفض بـ403، فمابنحاولش أصلًا ونقول فشل بدل ما نقول «اتبعت». */
  if (to.trim().toLowerCase() !== OWNER_ADDRESS) return "failed";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.RESET_FROM || RESET_FROM_FALLBACK,
        to: [to],
        subject,
        html,
      }),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

/** The shell every MEHWAR email uses: one column, right to left, no images. */
function emailShell(title: string, lines: string[], actionLabel: string, actionUrl: string): string {
  const paragraphs = lines
    .map(
      (line) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.9;color:#3B3733;">${line}</p>`,
    )
    .join("");
  return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:28px 18px;background:#F4EFE8;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;">
  <div style="max-width:520px;margin:0 auto;background:#FFFDFA;border:1px solid #E7DFD3;border-radius:16px;padding:28px 24px;">
    <p style="margin:0 0 20px;font-size:12px;letter-spacing:.14em;color:#9A8F80;">MEHWAR</p>
    <h1 style="margin:0 0 18px;font-size:21px;line-height:1.5;color:#1C1916;">${title}</h1>
    ${paragraphs}
    <a href="${actionUrl}" style="display:inline-block;margin:8px 0 18px;padding:13px 22px;border-radius:999px;background:#1C1916;color:#FFFDFA;font-size:15px;font-weight:600;text-decoration:none;">${actionLabel}</a>
    <p style="margin:0;font-size:13px;line-height:1.9;color:#8C8377;">لو الزرار مش شغال، انسخ الرابط ده:<br><span style="word-break:break-all;color:#5C544A;">${actionUrl}</span></p>
  </div>
  <p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.8;color:#9A8F80;text-align:center;">مِحور — نظام تشغيل المذاكرة</p>
</body></html>`;
}

/* ---- tokens --------------------------------------------------------------- */

interface ResetRow {
  token_hash: string;
  account_id: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

interface VerifyRow {
  token_hash: string;
  account_id: string;
  email: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

async function countRecent(db: D1Like, table: "password_resets" | "email_verifications", accountId: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 60_000).toISOString();
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE account_id = ?1 AND created_at >= ?2`)
    .bind(accountId, since)
    .first<{ n: number }>();
  return Number(row?.n ?? 0);
}

/**
 * Sends the verification link for an account, or reports that this deployment
 * cannot send yet. Exported because sign-up calls it: a new email account is
 * unverified until the link is opened, and the email is what makes that true.
 */
export async function sendVerificationEmail(
  env: RecoveryEnv,
  accounts: AuthAccountStore,
  identifier: string,
  origin: string,
): Promise<Delivery> {
  const idRes = normalizeAuthIdentifier(identifier);
  if (!idRes.ok || idRes.kind !== "email") return "unavailable";
  const account = await accounts.findByIdentifier(idRes.normalized);
  if (!account) return "unavailable";
  return sendVerificationTo(env, account.id, idRes.normalized, origin);
}

/**
 * Sends the link for one account to one address. Split out because the address
 * being proved is not always the one the account signs in with: a phone account
 * is proving the address it just added, and an email account is proving the
 * address it wants to move to.
 */
export async function sendVerificationTo(
  env: RecoveryEnv,
  accountId: string,
  email: string,
  origin: string,
): Promise<Delivery> {
  if (!env.DB) return "unavailable";

  const recent = await countRecent(env.DB, "email_verifications", accountId);
  if (recent >= MAX_PER_HOUR) return "sent";

  const token = newToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date().toISOString();
  /* One live link at a time: asking again replaces the old one, so a link that
     was forwarded by mistake stops working. */
  await env.DB.prepare("DELETE FROM email_verifications WHERE account_id = ?1").bind(accountId).run();
  await env.DB.prepare(
    `INSERT INTO email_verifications (token_hash, account_id, email, created_at, expires_at, used_at)
     VALUES (?1, ?2, ?3, ?4, ?5, NULL)`,
  )
    .bind(tokenHash, accountId, email, now, isoInMinutes(VERIFY_TTL_MIN))
    .run();

  const url = `${origin}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail(
    env,
    email,
    "أكد بريدك في مِحور",
    emailShell(
      "بريدك محتاج تأكيد",
      [
        "دوس على الزرار ده عشان نتأكد إن البريد ده بتاعك. بعدها لو نسيت كلمة السر، الرابط هيوصلك عليه على طول.",
        "الرابط صالح لمدة يوم كامل.",
      ],
      "أكد بريدي",
      url,
    ),
    "verify_email",
  );
}

/* ---- the handler ---------------------------------------------------------- */

export async function handleRecoveryHttp(
  req: RecoveryRequest,
  accounts: AuthAccountStore,
  env: RecoveryEnv,
): Promise<RecoveryResponse> {
  const path = pathOf(req);
  const method = req.method.toUpperCase();

  if (!env.DB) {
    return { status: 503, body: { errorAr: "الحساب مش متاح على النسخة دي — قاعدة البيانات مش مربوطة" } };
  }
  const db = env.DB;

  /* -- هل الاسترجاع بالإيميل شغال على النسخة دي؟ الشاشة بتسأل قبل ما توعد -- */
  if (method === "GET" && path === "/auth/recovery-capability") {
    return { status: 200, body: { delivery: capabilityDelivery(env) } };
  }

  /* -- نسيت كلمة السر: ask for a link -- */
  if (method === "POST" && path === "/auth/forgot-password") {
    const body = bodyOf(req);
    const idRes = normalizeAuthIdentifier(typeof body.identifier === "string" ? body.identifier : "");
    /* A malformed identifier answers like a known one: the shape of the reply
       is not a place to learn who has an account. */
    if (!idRes.ok || idRes.kind !== "email") {
      const delivery = capabilityDelivery(env);
      return { status: 200, body: { ok: true, delivery, messageAr: deliveryMessage(delivery, UNAVAILABLE_AR) } };
    }

    /* حساب الموبايل بيتلاقى بالبريد اللي ضافه للاسترجاع، مش بالرقم اللي
       بيدخل بيه. من غيره كان الرقم بيسجّل ومش بيرجع تاني. */
    let account = await accounts.findByIdentifier(idRes.normalized);
    if (!account && accounts.findByRecoveryEmail) {
      account = await accounts.findByRecoveryEmail(idRes.normalized);
    }
    /* عنوان الحساب اللي الرابط بيروح عليه: بريد الحساب لو الحساب على بريد،
       أو بريد الاسترجاع لو الحساب على موبايل. */
    const target = account
      ? account.identifierKind === "email"
        ? account.identifierNormalized
        : account.recoveryEmail ?? null
      : null;
    if (account && target) {
      const recent = await countRecent(db, "password_resets", account.id);
      if (recent < MAX_PER_HOUR) {
        const token = newToken();
        const tokenHash = await sha256Hex(token);
        const now = new Date().toISOString();
        await db.prepare("DELETE FROM password_resets WHERE account_id = ?1").bind(account.id).run();
        await db.prepare(
          `INSERT INTO password_resets (token_hash, account_id, created_at, expires_at, used_at)
           VALUES (?1, ?2, ?3, ?4, NULL)`,
        )
          .bind(tokenHash, account.id, now, isoInMinutes(RESET_TTL_MIN))
          .run();

        const url = `${req.origin}/reset-password?token=${encodeURIComponent(token)}`;
        const delivery = await sendEmail(
          env,
          target,
          "إعادة تعيين كلمة السر في مِحور",
          emailShell(
            "كلمة سر جديدة",
            [
              `وصلنا طلب إن حد يغيّر كلمة سر حساب مِحور بتاع <b dir="ltr">${maskIdentifier(target, "email")}</b>.`,
              "دوس على الزرار عشان تحط كلمة سر جديدة. الرابط صالح لمدة ساعة، وبيشتغل مرة واحدة.",
              "لو مش انت اللي طلبت، اتجاهل الإيميل ده — حسابك مش هيتغير.",
            ],
            "كلمة سر جديدة",
            url,
          ),
          "password_reset",
        );
        return {
          status: 200,
          body: {
            ok: deliveryOk(delivery),
            delivery,
            messageAr: deliveryMessage(delivery, UNAVAILABLE_AR),
          },
        };
      }
    }

    /* مسار «العنوان مش موجود»: نفس الرد بالحرف، والقناة بتتقرا من الإعداد
       مش من الحساب — فمافيش فرق يفضح وجود الحساب. */
    const delivery = capabilityDelivery(env);
    return { status: 200, body: { ok: true, delivery, messageAr: deliveryMessage(delivery, UNAVAILABLE_AR) } };
  }

  /* -- the reset page asks whether its link is still good -- */
  if (method === "GET" && path === "/auth/reset-password") {
    const token = new URLSearchParams(req.search).get("token") ?? "";
    if (!token) return { status: 200, body: { valid: false } };
    const tokenHash = await sha256Hex(token);
    const row = await db
      .prepare("SELECT * FROM password_resets WHERE token_hash = ?1")
      .bind(tokenHash)
      .first<ResetRow>();
    if (!row || row.used_at || row.expires_at <= new Date().toISOString()) {
      return { status: 200, body: { valid: false } };
    }
    const account = await accounts.findById(row.account_id);
    if (!account) return { status: 200, body: { valid: false } };
    return {
      status: 200,
      body: {
        valid: true,
        masked: maskIdentifier(account.identifierNormalized, account.identifierKind),
        displayName: account.displayName,
      },
    };
  }

  /* -- the reset page sends the new password -- */
  if (method === "POST" && path === "/auth/reset-password") {
    const body = bodyOf(req);
    const token = typeof body.token === "string" ? body.token : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8) {
      return { status: 400, body: { errorAr: "كلمة المرور لازم تكون 8 حروف أو أرقام على الأقل" } };
    }
    if (password.length > 128) {
      return { status: 400, body: { errorAr: "كلمة المرور طويلة زيادة عن اللازم" } };
    }
    if (!token) return { status: 400, body: { errorAr: "الرابط ناقص — افتحه من الإيميل تاني" } };

    const tokenHash = await sha256Hex(token);
    const row = await db
      .prepare("SELECT * FROM password_resets WHERE token_hash = ?1")
      .bind(tokenHash)
      .first<ResetRow>();
    if (!row || row.used_at || row.expires_at <= new Date().toISOString()) {
      return { status: 400, body: { errorAr: "الرابط ده انتهت صلاحيته أو اتستخدم قبل كده. اطلب رابط جديد." } };
    }
    const account = await accounts.findById(row.account_id);
    if (!account) {
      return { status: 400, body: { errorAr: "الحساب ده مش موجود" } };
    }

    const { saltHex, hashHex } = await hashPasswordPbkdf2(password);
    const now = new Date().toISOString();
    const nextEpoch = (account.sessionEpoch ?? 0) + 1;
    await db
      .prepare(
        `UPDATE accounts
           SET password_salt_hex = ?2, password_hash_hex = ?3, session_epoch = ?4, updated_at = ?5
         WHERE id = ?1`,
      )
      .bind(account.id, saltHex, hashHex, nextEpoch, now)
      .run();
    await db.prepare("UPDATE password_resets SET used_at = ?2 WHERE token_hash = ?1").bind(tokenHash, now).run();
    /* Every other live link for this account dies with the password it was
       meant to replace. */
    await db.prepare("DELETE FROM password_resets WHERE account_id = ?1").bind(account.id).run();

    /* The student who just set the password is signed in on this device; every
       other device is signed out by the epoch bump. */
    const sessionToken = await signAuthSessionToken(account.id, req.authSecret, undefined, nextEpoch);
    return {
      status: 200,
      body: { ok: true },
      setCookie: buildAuthCookieHeader(sessionToken, req.isSecureRequest),
    };
  }

  /* -- تأكيد البريد: the page opens with the token -- */
  if (method === "POST" && path === "/auth/verify-email") {
    const body = bodyOf(req);
    const token = typeof body.token === "string" ? body.token : "";
    if (!token) return { status: 400, body: { errorAr: "الرابط ناقص — افتحه من الإيميل تاني" } };
    const tokenHash = await sha256Hex(token);
    const row = await db
      .prepare("SELECT * FROM email_verifications WHERE token_hash = ?1")
      .bind(tokenHash)
      .first<VerifyRow>();
    if (!row) return { status: 400, body: { errorAr: "الرابط ده مش مظبوط — اطلب واحد جديد من الإعدادات." } };
    if (row.used_at) {
      const account = await accounts.findById(row.account_id);
      if (account?.emailVerifiedAt) return { status: 200, body: { ok: true, already: true } };
      return { status: 400, body: { errorAr: "الرابط ده اتستخدم قبل كده — اطلب واحد جديد." } };
    }
    if (row.expires_at <= new Date().toISOString()) {
      return { status: 400, body: { errorAr: "الرابط ده انتهت صلاحيته — اطلب واحد جديد من الإعدادات." } };
    }
    const account = await accounts.findById(row.account_id);
    if (!account) return { status: 400, body: { errorAr: "الحساب ده مش موجود" } };

    const now = new Date().toISOString();
    await db.prepare("UPDATE email_verifications SET used_at = ?2 WHERE token_hash = ?1").bind(tokenHash, now).run();
    /* A phone account keeps its number as the way in and files the address as
       the way back; an email account is its address, now proved. */
    if (account.identifierKind === "phone") {
      await db
        .prepare("UPDATE accounts SET recovery_email = ?2, email_verified_at = ?3, updated_at = ?3 WHERE id = ?1")
        .bind(account.id, row.email, now)
        .run();
    } else if (account.identifierKind === "email" && account.identifierNormalized !== row.email) {
      /* The new address answered: only now does the account move to it. */
      await db
        .prepare(
          "UPDATE accounts SET identifier_normalized = ?2, pending_email = NULL, email_verified_at = ?3, updated_at = ?3 WHERE id = ?1",
        )
        .bind(account.id, row.email, now)
        .run();
    } else {
      await db.prepare("UPDATE accounts SET email_verified_at = ?2, updated_at = ?2 WHERE id = ?1").bind(account.id, now).run();
    }
    return { status: 200, body: { ok: true, email: row.email } };
  }

  /* -- تغيير البريد، أو إضافة بريد لحساب موبايل -- */
  if (method === "POST" && path === "/auth/change-email") {
    const viewer = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore: accounts,
    });
    if (!viewer.authenticated || !viewer.userId) {
      return { status: 401, body: { errorAr: "لازم تسجل دخول الأول" } };
    }
    const body = bodyOf(req);
    const password = typeof body.password === "string" ? body.password : "";
    const emailRes = normalizeAuthIdentifier(typeof body.email === "string" ? body.email : "");
    if (!emailRes.ok || emailRes.kind !== "email") {
      return { status: 400, body: { errorAr: "اكتب بريد إلكتروني مظبوط" } };
    }
    const account = await accounts.findById(viewer.userId);
    if (!account) return { status: 401, body: { errorAr: "الحساب ده مش موجود" } };
    const valid = password ? await verifyPasswordPbkdf2(password, account.passwordSaltHex, account.passwordHashHex) : false;
    if (!valid) {
      return { status: 401, body: { errorAr: "كلمة المرور مش مظبوطة" } };
    }

    /* Same address already filed: nothing to move, and the answer says so
       instead of pretending to have stored something new. */
    const sameRecovery = account.recoveryEmail && account.recoveryEmail === emailRes.normalized;
    const sameLogin = account.identifierKind === "email" && account.identifierNormalized === emailRes.normalized;
    if (sameRecovery || sameLogin) {
      return {
        status: 200,
        body: {
          ok: true,
          same: true,
          delivery: "sent",
          messageAr: "ده نفس البريد المسجل بالفعل على حسابك.",
          recoveryEmailMasked: maskIdentifier(emailRes.normalized, "email"),
        },
      };
    }

    const taken = await accounts.findByIdentifier(emailRes.normalized);
    if (taken && taken.id !== account.id) {
      return { status: 409, body: { errorAr: "البريد ده مستخدم في حساب تاني" } };
    }

    const now = new Date().toISOString();
    /* One write, two meanings: a phone account files the address it can be
       reached on, an email account parks the address it wants to move to. Both
       land in a column that exists in 0009, so neither can silently no-op. */
    const column = account.identifierKind === "phone" ? "recovery_email" : "pending_email";
    try {
      await db
        .prepare(`UPDATE accounts SET ${column} = ?2, updated_at = ?3 WHERE id = ?1`)
        .bind(account.id, emailRes.normalized, now)
        .run();
    } catch {
      return { status: 500, body: { errorAr: "مش قادرين نحفظ البريد دلوقتي — جرّب تاني" } };
    }

    /* Read it back before answering: an endpoint that says «تم» has to have
       something in the row to point at. A save that did not land is an error,
       not a success with a hopeful message. */
    const stored = await db
      .prepare(`SELECT ${column} AS value FROM accounts WHERE id = ?1`)
      .bind(account.id)
      .first<{ value: string | null }>();
    if (!stored?.value || stored.value !== emailRes.normalized) {
      return { status: 500, body: { errorAr: "البريد ماتحفظش — جرّب تاني" } };
    }

    const delivery = await sendVerificationTo(env, account.id, emailRes.normalized, req.origin);
    const masked = maskIdentifier(emailRes.normalized, "email");
    return {
      status: 200,
      body: {
        ok: deliveryOk(delivery),
        delivery,
        /* المفتاح بيرجّع نفس العمود اللي اتكتب: حساب موبايل عنده بريد استرجاع،
           وحساب إيميل عنده بريد قيد التأكيد. */
        ...(account.identifierKind === "phone"
          ? { recoveryEmailMasked: masked }
          : { pendingEmailMasked: masked }),
        messageAr:
          delivery === "unavailable"
            ? `${UNAVAILABLE_AR} البريد اتحفظ على حسابك، بس رابط التأكيد مش هيتبعت لحد ما الإرسال يتفعّل.`
            : delivery === "failed"
              ? `${FAILED_AR} البريد اتحفظ على حسابك، بس رابط التأكيد ماتبعتش — دوس «ابعت الرابط تاني» بعد شوية.`
              : account.identifierKind === "phone"
                ? "بعتنا رابط تأكيد على البريد ده. أول ما تدوس عليه، الاسترجاع هيشتغل عليه."
                : "بعتنا رابط تأكيد على البريد الجديد. العنوان بيتحول بعد ما تدوس على الرابط.",
      },
    };
  }

  /* -- تغيير كلمة السر وانت داخل -- */
  if (method === "POST" && path === "/auth/change-password") {
    const viewer = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore: accounts,
    });
    if (!viewer.authenticated || !viewer.userId) {
      return { status: 401, body: { errorAr: "لازم تسجل دخول الأول" } };
    }
    const body = bodyOf(req);
    const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const next = typeof body.newPassword === "string" ? body.newPassword : "";
    if (next.length < 8) {
      return { status: 400, body: { errorAr: "كلمة المرور الجديدة لازم تكون 8 حروف أو أرقام على الأقل" } };
    }
    if (next.length > 128) {
      return { status: 400, body: { errorAr: "كلمة المرور طويلة زيادة عن اللازم" } };
    }
    const account = await accounts.findById(viewer.userId);
    if (!account) return { status: 401, body: { errorAr: "الحساب ده مش موجود" } };
    const valid = current ? await verifyPasswordPbkdf2(current, account.passwordSaltHex, account.passwordHashHex) : false;
    if (!valid) {
      return { status: 401, body: { errorAr: "كلمة المرور الحالية مش مظبوطة" } };
    }

    const { saltHex, hashHex } = await hashPasswordPbkdf2(next);
    const now = new Date().toISOString();
    const nextEpoch = (account.sessionEpoch ?? 0) + 1;
    await db
      .prepare(
        `UPDATE accounts
           SET password_salt_hex = ?2, password_hash_hex = ?3, session_epoch = ?4, updated_at = ?5
         WHERE id = ?1`,
      )
      .bind(account.id, saltHex, hashHex, nextEpoch, now)
      .run();

    /* Every other device is signed out by the epoch bump; this one keeps
       working with a cookie signed on the new generation. */
    const sessionToken = await signAuthSessionToken(account.id, req.authSecret, undefined, nextEpoch);
    return {
      status: 200,
      body: { ok: true },
      setCookie: buildAuthCookieHeader(sessionToken, req.isSecureRequest),
    };
  }

  /* -- ابعت الرابط تاني، من جوه التطبيق -- */
  if (method === "POST" && path === "/auth/resend-verification") {
    const viewer = await resolveAuthViewer({
      cookies: req.cookies,
      authSecret: req.authSecret,
      accountStore: accounts,
    });
    if (!viewer.authenticated || !viewer.userId) {
      return { status: 401, body: { errorAr: "لازم تسجل دخول الأول" } };
    }
    const account = await accounts.findById(viewer.userId);
    if (!account) return { status: 401, body: { errorAr: "الحساب ده مش موجود" } };
    if (account.identifierKind !== "email") {
      return { status: 400, body: { errorAr: "الحساب ده على رقم موبايل، مفيش بريد نتأكده." } };
    }
    if (account.emailVerifiedAt) {
      return { status: 200, body: { ok: true, already: true, delivery: "sent" } };
    }
    const delivery = await sendVerificationEmail(env, accounts, account.identifierNormalized, req.origin);
    if (delivery === "unavailable") {
      return { status: 200, body: { ok: false, delivery, messageAr: VERIFY_UNAVAILABLE_AR } };
    }
    /* `failed` كانت بتاخد نفس نص النجاح: الواجهة تقول «بعتنا» والطالب يستنى
       إيميل مش جاي. الفشل يتقال فشل. */
    if (delivery === "failed") {
      return { status: 200, body: { ok: false, delivery, messageAr: FAILED_AR } };
    }
    return {
      status: 200,
      body: { ok: true, delivery, messageAr: "بعتنا رابط التأكيد تاني. بص في الـSpam لو مش لاقيه." },
    };
  }

  return { status: 404, body: { errorAr: "مسار الحساب غير موجود" } };
}
