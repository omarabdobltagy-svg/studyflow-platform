/**
 * Reminders that reach the phone.
 *
 * A student does not open a study app to find out whether he should open a study
 * app. So the plan speaks once a day, at the hour he chose, through the same
 * Web Push subscription his browser already made.
 *
 * What this file owns:
 *   - the subscription rows in D1 (one per device, keyed by endpoint)
 *   - the three HTTP routes the settings screen calls
 *   - the hourly pass that sends at the chosen hour, in Cairo time
 *
 * It never invents a plan. If there is nothing on today's plan it sends nothing:
 * a notification that says "no news" teaches a student to ignore notifications.
 */

import { createD1StateStore, type D1Like } from "./d1-store";
import { readVapidConfig, sendWebPush, type PushSubscriptionRecord } from "../core/push";

export interface PushEnv {
  DB?: D1Like;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
}

/** Arabic-Indic digits, the same ones every screen prints. */
const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
function arNumber(value: number): string {
  return String(value)
    .split("")
    .map((char) => (ARABIC_DIGITS[Number(char)] ?? char))
    .join("");
}

/** The words a student reads on his lock screen. One place, so they stay one sentence. */
export const REMINDER_COPY = {
  title: "مِحور",
  /** ٤ عناصر · أولها: … */
  body: (count: number, firstTitle: string) =>
    `خطة النهاردة: ${arNumber(count)} ${count === 1 ? "عنصر" : "عناصر"}. أولها: ${firstTitle}`,
  /** Shown when the app is opened from the notification. */
  url: "/week",
};

interface SubscriptionRow {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
  hour: number;
}

const MAX_HOUR = 23;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** The hour it is right now in Cairo, 0-23. The reminder is set in his clock, not UTC. */
export function cairoHour(nowMs = Date.now()): number {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    hour12: false,
  }).format(new Date(nowMs));
  const hour = Number.parseInt(formatted, 10);
  return Number.isFinite(hour) ? hour % 24 : 0;
}

function isValidSubscription(input: unknown): input is { endpoint: string; keys: { p256dh: string; auth: string } } {
  if (!input || typeof input !== "object") return false;
  const value = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof value.endpoint !== "string" || !/^https:\/\//.test(value.endpoint)) return false;
  const keys = value.keys;
  if (!keys || typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return false;
  return keys.p256dh.length > 40 && keys.auth.length >= 8;
}

export async function ensurePushTable(db: D1Like): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS push_subscriptions (
         endpoint TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         p256dh TEXT NOT NULL,
         auth TEXT NOT NULL,
         hour INTEGER NOT NULL DEFAULT 7,
         created_at TEXT NOT NULL,
         last_sent_on TEXT
       )`,
    )
    .run();
}

/**
 * The three routes the settings screen calls. The caller has already resolved
 * who is asking; a reminder belongs to an account, never to a browser alone.
 */
export async function handlePushHttp(input: {
  method: string;
  path: string;
  body: unknown;
  userId: string | null;
  env: PushEnv;
}): Promise<Response> {
  const { method, path, body, userId, env } = input;
  const config = readVapidConfig(env);

  if (path === "/api/core/notify" || path === "/api/core/notify/") {
    if (!config) return jsonResponse({ supported: false, enabled: false, hour: 7, key: null });
    if (!env.DB || !userId) return jsonResponse({ supported: true, enabled: false, hour: 7, key: config.publicKey });
    const row = await env.DB.prepare("SELECT hour FROM push_subscriptions WHERE user_id = ?1 LIMIT 1")
      .bind(userId)
      .first<{ hour: number }>();
    return jsonResponse({
      supported: true,
      enabled: Boolean(row),
      hour: row ? row.hour : 7,
      key: config.publicKey,
    });
  }

  if (!config) return jsonResponse({ errorAr: "التنبيهات مش متظبطة على السيرفر" }, 503);
  if (!env.DB) return jsonResponse({ errorAr: "قاعدة البيانات مش مربوطة" }, 503);
  if (!userId) return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401);

  await ensurePushTable(env.DB);

  if (method === "POST" && path === "/api/core/notify/subscribe") {
    if (!isValidSubscription(body)) return jsonResponse({ errorAr: "الاشتراك مش مكتمل" }, 400);
    const rawHour = (body as { hour?: unknown }).hour;
    const hour = typeof rawHour === "number" && rawHour >= 0 && rawHour <= MAX_HOUR ? Math.round(rawHour) : 7;
    const endpoint = body.endpoint;
    await env.DB.prepare(
      `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, hour, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(endpoint) DO UPDATE SET
         user_id = excluded.user_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         hour = excluded.hour`,
    )
      .bind(endpoint, userId, body.keys.p256dh, body.keys.auth, hour, new Date().toISOString())
      .run();
    // One reminder per student: a phone that subscribed twice still rings once.
    await env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id = ?1 AND endpoint <> ?2")
      .bind(userId, endpoint)
      .run();
    return jsonResponse({ ok: true, enabled: true, hour });
  }

  if (method === "POST" && path === "/api/core/notify/hour") {
    const rawHour = (body as { hour?: unknown }).hour;
    if (typeof rawHour !== "number" || rawHour < 0 || rawHour > MAX_HOUR) {
      return jsonResponse({ errorAr: "وقت غير معروف" }, 400);
    }
    await env.DB.prepare("UPDATE push_subscriptions SET hour = ?2 WHERE user_id = ?1")
      .bind(userId, Math.round(rawHour))
      .run();
    return jsonResponse({ ok: true, hour: Math.round(rawHour) });
  }

  if (method === "POST" && path === "/api/core/notify/unsubscribe") {
    const endpoint = (body as { endpoint?: unknown }).endpoint;
    if (typeof endpoint === "string" && endpoint) {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?1").bind(endpoint).run();
    } else {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id = ?1").bind(userId).run();
    }
    return jsonResponse({ ok: true, enabled: false });
  }

  if (method === "POST" && path === "/api/core/notify/test") {
    const sent = await sendToUser(env, userId, { force: true });
    return jsonResponse({ ok: sent.sent > 0, sent: sent.sent, status: sent.status });
  }

  return jsonResponse({ error: "not found" }, 404);
}

/** One student's plan, said in one line. Null when there is nothing to say. */
async function buildMessage(
  env: PushEnv,
  userId: string,
): Promise<{ title: string; body: string; url: string } | null> {
  if (!env.DB) return null;
  const store = createD1StateStore(env.DB);
  const state = await store.load(`user:${userId}`);
  if (!state) return null;
  const today = state.currentPlan?.days?.[0];
  const nodes = today?.nodes ?? [];
  if (nodes.length === 0) return null;
  const first = nodes[0];
  return {
    title: REMINDER_COPY.title,
    body: REMINDER_COPY.body(nodes.length, first.title),
    url: REMINDER_COPY.url,
  };
}

/**
 * Send to one account. `force` ignores the hour and the once-a-day guard; the
 * settings screen uses it for the "جرّب التنبيه" tap.
 */
export async function sendToUser(
  env: PushEnv,
  userId: string,
  options: { force?: boolean; nowMs?: number } = {},
): Promise<{ sent: number; status: number }> {
  const config = readVapidConfig(env);
  if (!config || !env.DB) return { sent: 0, status: 0 };
  const nowMs = options.nowMs ?? Date.now();
  const rows = await env.DB.prepare(
    "SELECT endpoint, user_id, p256dh, auth, hour FROM push_subscriptions WHERE user_id = ?1",
  )
    .bind(userId)
    .all<SubscriptionRow>();
  const list = rows.results ?? [];
  if (list.length === 0) return { sent: 0, status: 0 };

  const message = await buildMessage(env, userId);
  if (!message) return { sent: 0, status: 0 };

  let sent = 0;
  let lastStatus = 0;
  for (const row of list) {
    const subscription: PushSubscriptionRecord = { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth };
    try {
      const result = await sendWebPush(config, subscription, message);
      lastStatus = result.status;
      if (result.gone) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?1").bind(row.endpoint).run();
      } else if (result.status >= 200 && result.status < 300) {
        sent += 1;
        await env.DB.prepare("UPDATE push_subscriptions SET last_sent_on = ?2 WHERE endpoint = ?1")
          .bind(row.endpoint, new Date(nowMs).toISOString().slice(0, 10))
          .run();
      }
    } catch (_) {
      // One dead endpoint must not stop the rest of the account list.
    }
  }
  return { sent, status: lastStatus };
}

/**
 * The hourly pass. Only subscriptions whose chosen hour matches Cairo's current
 * hour are considered, and one that already rang today is skipped, so a retried
 * cron cannot ring the same phone twice.
 */
export async function runReminderPass(env: PushEnv, nowMs = Date.now()): Promise<{ considered: number; sent: number }> {
  const config = readVapidConfig(env);
  if (!config || !env.DB) return { considered: 0, sent: 0 };
  await ensurePushTable(env.DB);
  const hour = cairoHour(nowMs);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(nowMs));
  const rows = await env.DB.prepare(
    "SELECT endpoint, user_id, p256dh, auth, hour FROM push_subscriptions WHERE hour = ?1",
  )
    .bind(hour)
    .all<SubscriptionRow>();
  const list = rows.results ?? [];
  let sent = 0;
  for (const row of list) {
    const already = await env.DB.prepare(
      "SELECT last_sent_on FROM push_subscriptions WHERE endpoint = ?1 AND last_sent_on = ?2",
    )
      .bind(row.endpoint, today)
      .first<{ last_sent_on: string }>();
    if (already) continue;
    const result = await sendToUser(env, row.user_id, { nowMs });
    sent += result.sent;
  }
  return { considered: list.length, sent };
}
