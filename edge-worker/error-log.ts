import type { D1Like } from "./d1-store";

/**
 * سجل الأخطاء.
 *
 * الحاجة الوحيدة اللي بيحتاجها اللي بيصلّح: إيه اللي حصل، فين، وإمتى. مفيش
 * stack على الشاشة ولا في الرد — الرد بيقول للطالب إن المشكلة عندنا، والسجل
 * بيقول للمهندس المسار والكود والوقت ورقم الـrequest.
 *
 * التنبيه على أول ظهور لخطأ في الساعة (مش على كل تكرار): خطأ واحد بيحصل ألف
 * مرة مش ألف رسالة. الإرسال بمفتاح Resend الموجود، ومُرسِل الاختبار بيوصّل
 * لصاحب الحساب بس — وده المطلوب هنا.
 */

/** صاحب الحساب. الرسالة دي تشخيص، مش رسالة للمستخدمين. */
const ALERT_TO = "myspeace15@gmail.com";
const ALERT_WINDOW_MS = 60 * 60 * 1000;

export interface WorkerErrorInfo {
  kind: string;
  message: string;
  detail?: string | null;
  path?: string | null;
  method?: string | null;
  userId?: string | null;
  ua?: string | null;
  ray?: string | null;
}

export interface ErrorLogEnv {
  DB?: D1Like;
  RESEND_API_KEY?: string;
  RESET_FROM?: string;
}

/** بصمة قصيرة: نفس الخطأ في نفس المسار = نفس البصمة. */
function fingerprintOf(info: WorkerErrorInfo): string {
  const seed = `${info.kind}|${info.path ?? ""}|${info.message.slice(0, 160)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * بيسجّل الخطأ، وبيبعت تنبيه لو ده أول ظهور للنوع ده في الساعة الأخيرة.
 * الدالة دي مابترميش أبداً: لو السجل نفسه وقع، الخطأ الأصلي لازم يفضل هو اللي
 * بيوصل.
 */
export async function logWorkerError(env: ErrorLogEnv, info: WorkerErrorInfo): Promise<void> {
  const db = env.DB;
  if (!db) return;
  const ts = new Date().toISOString();
  const fingerprint = fingerprintOf(info);

  try {
    await db
      .prepare(
        `INSERT INTO error_log (ts, fingerprint, kind, message, detail, path, method, user_id, ua, ray)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        ts,
        fingerprint,
        info.kind,
        info.message.slice(0, 800),
        info.detail ? info.detail.slice(0, 4000) : null,
        info.path ?? null,
        info.method ?? null,
        info.userId ?? null,
        info.ua ? info.ua.slice(0, 200) : null,
        info.ray ?? null,
      )
      .run();
  } catch (logFailure) {
    console.error(
      "error_log write failed",
      logFailure instanceof Error ? logFailure.message : String(logFailure),
    );
    return;
  }

  const key = env.RESEND_API_KEY;
  if (!key) return;
  try {
    const since = new Date(Date.now() - ALERT_WINDOW_MS).toISOString();
    const row = await db
      .prepare("SELECT COUNT(*) AS n FROM error_log WHERE fingerprint = ?1 AND ts >= ?2")
      .bind(fingerprint, since)
      .first<{ n: number }>();
    if (Number(row?.n ?? 0) > 1) return;

    const lines = [
      `النوع: ${info.kind}`,
      `الرسالة: ${info.message}`,
      `المسار: ${info.method ?? ""} ${info.path ?? ""}`.trim(),
      `الوقت: ${ts}`,
      info.userId ? `الحساب: ${info.userId}` : "",
      info.ray ? `request: ${info.ray}` : "",
      info.detail ? `تفاصيل: ${info.detail.slice(0, 1200)}` : "",
    ].filter(Boolean);

    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.RESET_FROM || "onboarding@resend.dev",
        to: [ALERT_TO],
        subject: `مِحور: خطأ ${info.kind} على ${info.path ?? "?"}`,
        html: `<div dir="rtl" style="font-family:system-ui;line-height:1.9">${lines
          .map((line) => `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`)
          .join("")}</div>`,
      }),
    });
  } catch (alertFailure) {
    console.error(
      "error alert failed",
      alertFailure instanceof Error ? alertFailure.message : String(alertFailure),
    );
  }
}
