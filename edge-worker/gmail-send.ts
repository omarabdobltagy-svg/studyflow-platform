/**
 * إرسال البريد من حساب مِحور نفسه على Gmail.
 *
 * Resend على الخطة المجانية بيبعت لعنوان صاحب الحساب بس، فأي طالب حقيقي
 * بيطلب استرجاع كلمة سر إيميله بيترفض (403) والرابط ما بيوصلش. Gmail هنا
 * بيبعت من `mehwar.app@gmail.com` لأي عنوان، بالتوكن اللي على الوركر.
 *
 * مفيش مكتبة: توكن الوصول من refresh token، وبعده رسالة MIME واحدة تتبعت
 * على `users/me/messages/send`. ده كل اللي محتاجينه، وأقل حاجة ممكن تتكسر.
 *
 * الدالة ما بترميش أبدًا: بترجع "sent" أو "failed" أو "unavailable" — نفس
 * عقد `sendEmail` في account-recovery، عشان الشاشة تقدر تقول الحقيقة.
 */

export interface GmailEnv {
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
  /** المُرسِل. لازم يبقى نفس الحساب اللي التوكن بتاعه، وإلا جوجل ترفض. */
  MAIL_FROM?: string;
}

export type GmailDelivery = "sent" | "failed" | "unavailable";

const DEFAULT_FROM = "mehwar.app@gmail.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const TIMEOUT_MS = 12_000;

export function gmailConfigured(env: GmailEnv): boolean {
  return Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN);
}

/** base64 من بايتات — الـWorker ماعندهوش Buffer. */
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

/** نسخة آمنة للرابط (RFC 4648 §5) — Gmail بيطلبها في `raw`. */
function base64Url(bytes: Uint8Array): string {
  return base64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** جسم MIME بيقف على ٧٦ حرف في السطر. */
function wrap76(value: string): string {
  return value.replace(/(.{76})/g, "$1\r\n");
}

function mimeMessage(from: string, to: string, subject: string, html: string): string {
  const enc = new TextEncoder();
  /* العنوان بيتبعت RFC 2047 عشان العربي يعدّي في هيدر ASCII، والجسم UTF-8
     صريح. الرسالة كلها بتتشفّر base64url كوحدة واحدة زي ما Gmail بتطلب. */
  const subjectEncoded = `=?UTF-8?B?${base64Url(enc.encode(subject))}?=`;
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subjectEncoded}`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(base64(enc.encode(html))),
  ];
  return lines.join("\r\n");
}

async function accessToken(env: GmailEnv): Promise<string | null> {
  const body = new URLSearchParams({
    client_id: env.GMAIL_CLIENT_ID ?? "",
    client_secret: env.GMAIL_CLIENT_SECRET ?? "",
    refresh_token: env.GMAIL_REFRESH_TOKEN ?? "",
    grant_type: "refresh_token",
  });
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: unknown };
    return typeof json.access_token === "string" && json.access_token.length > 0 ? json.access_token : null;
  } catch {
    return null;
  }
}

export async function sendViaGmail(
  env: GmailEnv,
  to: string,
  subject: string,
  html: string,
): Promise<GmailDelivery> {
  if (!gmailConfigured(env)) return "unavailable";
  const token = await accessToken(env);
  /* التوكن نفسه فشل: ده عطل إعداد (refresh token اتبطّل أو الصلاحية اتشالت)
     مش عطل شبكة، والنتيجة واحدة من ناحية الطالب: مفيش إيميل. */
  if (!token) return "failed";
  const from = env.MAIL_FROM && env.MAIL_FROM.includes("@") ? env.MAIL_FROM : DEFAULT_FROM;
  const raw = base64Url(new TextEncoder().encode(mimeMessage(from, to, subject, html)));
  try {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ raw }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
