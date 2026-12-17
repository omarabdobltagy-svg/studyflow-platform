/**
 * The Telegram side of مِحور.
 *
 * A student should be able to ask "إيه خطة النهاردة؟" from the app he already has
 * open — Telegram — without opening another one. This is the smallest honest
 * version of that: a webhook that answers three questions from his own state,
 * and a link code that ties a chat to an account.
 *
 * What it never does: write. Every command reads the same state the app reads
 * and answers with it. Linking is the only mutation, and it is one row.
 *
 * Setup needs two values that only the owner can create (BotFather's token) and
 * one we can make (the webhook secret). Without them every route says so plainly
 * instead of pretending to work.
 */

import { createD1StateStore, type D1Like } from "./d1-store";
import { CATALOG_LESSONS, CATALOG_SUBJECTS } from "../core/catalog";
import { completionClaim } from "../core/engine";

export interface TelegramEnv {
  DB?: D1Like;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export async function ensureTelegramTables(db: D1Like): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS telegram_links (
         code TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         created_at TEXT NOT NULL,
         expires_at TEXT NOT NULL,
         chat_id TEXT,
         linked_at TEXT
       )`,
    )
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS telegram_chats (
         chat_id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         linked_at TEXT NOT NULL
       )`,
    )
    .run();
}

/** A short code he types once in the bot. Six characters, no vowels to misread. */
function makeCode(): string {
  const alphabet = "23456789BCDFGHJKMNPQRTVWXY";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => alphabet[b % alphabet.length])
    .join("");
}

export async function createLinkCode(env: TelegramEnv, userId: string): Promise<{ code: string; expiresAt: string }> {
  if (!env.DB) throw new Error("no database");
  await ensureTelegramTables(env.DB);
  const code = makeCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO telegram_links (code, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(code, userId, new Date().toISOString(), expiresAt)
    .run();
  return { code, expiresAt };
}

async function linkedUser(env: TelegramEnv, chatId: string): Promise<string | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare("SELECT user_id FROM telegram_chats WHERE chat_id = ?1")
    .bind(chatId)
    .first<{ user_id: string }>();
  return row?.user_id ?? null;
}

async function send(env: TelegramEnv, chatId: string, text: string): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  }).catch(() => undefined);
}

function arNumber(value: number): string {
  return String(value);
}

/** Today's plan, one line per item, in the same words the app uses. */
function todayLines(state: Awaited<ReturnType<ReturnType<typeof createD1StateStore>["load"]>>): string {
  if (!state) return "مفيش خطة محفوظة على الحساب ده لسه.";
  const day = state.currentPlan.days[0];
  const nodes = day?.nodes ?? [];
  if (nodes.length === 0) return "النهاردة مفيهوش حاجة مخططة.";
  const lines = nodes.map((node, index) => {
    const started = node.linkedLessonIds.some((id) => state.lessonStates[id]?.started);
    const percent = node.linkedLessonIds
      .map((id) => state.lessonStates[id]?.startedPercent)
      .find((value) => typeof value === "number");
    const mark = node.status === "done" ? "✓" : started ? `بدأت${percent ? ` ${arNumber(percent)}%` : ""}` : "—";
    return `${index + 1}. ${node.title} · ${node.subjectName} · ${mark}`;
  });
  return `خطة النهاردة (${nodes.length}):\n${lines.join("\n")}`;
}

function positionLine(state: NonNullable<Awaited<ReturnType<ReturnType<typeof createD1StateStore>["load"]>>>): string {
  const enrolled = new Set(state.student.enrolledSubjectIds);
  let covered = 0;
  let total = 0;
  for (const subject of CATALOG_SUBJECTS) {
    if (!enrolled.has(subject.id)) continue;
    const lessons = CATALOG_LESSONS.filter((lesson) => lesson.subjectId === subject.id);
    total += lessons.length;
    for (const lesson of lessons) {
      if (completionClaim(state.lessonStates[lesson.id]) !== "none") covered += 1;
    }
  }
  return `مكانك: ${arNumber(covered)} من ${arNumber(total)} درس.`;
}

/**
 * The webhook. Telegram signs each call with the secret we set on the webhook,
 * so an unsigned request is refused before anything is read.
 */
export async function handleTelegramWebhook(request: Request, env: TelegramEnv, secretFromPath: string): Promise<Response> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false, error: "telegram is not configured yet" }, 503);
  }
  const header = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (header !== env.TELEGRAM_WEBHOOK_SECRET || secretFromPath !== env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false }, 401);
  }
  const update = (await request.json().catch(() => null)) as {
    message?: { chat?: { id?: number }; text?: string };
  } | null;
  const chatId = update?.message?.chat?.id ? String(update.message.chat.id) : null;
  const text = (update?.message?.text || "").trim();
  if (!chatId || !text) return json({ ok: true });

  // Linking: /start CODE
  const start = /^\/start(?:@\w+)?\s+([A-Z0-9]{6})$/i.exec(text);
  if (start) {
    const code = start[1].toUpperCase();
    const row = env.DB
      ? await env.DB.prepare("SELECT user_id, expires_at FROM telegram_links WHERE code = ?1 AND chat_id IS NULL")
          .bind(code)
          .first<{ user_id: string; expires_at: string }>()
      : null;
    if (!row || row.expires_at < new Date().toISOString()) {
      await send(env, chatId, "الكود ده مش صالح أو انتهت مدته. اعمل كود جديد من إعدادات مِحور.");
      return json({ ok: true });
    }
    await env.DB!.prepare("UPDATE telegram_links SET chat_id = ?2, linked_at = ?3 WHERE code = ?1")
      .bind(code, chatId, new Date().toISOString())
      .run();
    await env.DB!.prepare(
      "INSERT INTO telegram_chats (chat_id, user_id, linked_at) VALUES (?1, ?2, ?3) ON CONFLICT(chat_id) DO UPDATE SET user_id = excluded.user_id, linked_at = excluded.linked_at",
    )
      .bind(chatId, row.user_id, new Date().toISOString())
      .run();
    await send(env, chatId, "اتربطت بحسابك. اكتب /today تشوف خطة النهاردة، و/progress تعرف مكانك.");
    return json({ ok: true });
  }

  const userId = await linkedUser(env, chatId);
  if (!userId) {
    await send(env, chatId, "الشات ده مش مربوط بحساب. افتح مِحور ← الإعدادات ← ربط تليجرام، وابعتلي الكود هنا بصيغة /start CODE");
    return json({ ok: true });
  }
  if (!env.DB) return json({ ok: true });
  const state = await createD1StateStore(env.DB).load(`user:${userId}`);

  if (/^\/(today|plan)/.test(text)) {
    await send(env, chatId, todayLines(state));
    return json({ ok: true });
  }
  if (/^\/progress/.test(text)) {
    await send(env, chatId, state ? positionLine(state) : "مفيش بيانات محفوظة على الحساب ده لسه.");
    return json({ ok: true });
  }
  await send(env, chatId, "اللي أقدر أعمله دلوقتي: /today خطة النهاردة، /progress مكانك في المنهج.");
  return json({ ok: true });
}
