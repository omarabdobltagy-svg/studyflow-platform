/**
 * The Telegram side of مِحور.
 *
 * A student should be able to ask "إيه خطة النهاردة؟" from the app he already has
 * open — Telegram — without opening another one. And his guardian should be able
 * to find out whether he is working at all.
 *
 * The one rule this file follows: nobody types a code. Telegram will hand the bot
 * the number on the sender's own account when he taps one button, and that number
 * is what ties the chat to an account — the student's, or the guardian's.
 *
 * What it never does: write to a plan. Every command reads the same state the app
 * reads and answers with it. Linking is the only mutation, and it is one row.
 *
 * Setup needs two values that only the owner can create (BotFather's token) and
 * one we can make (the webhook secret). Without them every route says so plainly
 * instead of pretending to work.
 */

import { createD1AccountStore, createD1StateStore, type D1Like } from "./d1-store";
import { normalizeAuthIdentifier } from "../core/auth";
import { CATALOG_LESSONS, CATALOG_SUBJECTS } from "../core/catalog";
import { completionClaim } from "../core/engine";
import {
  BOT_ALERTS_OFF,
  BOT_ALERTS_ON,
  BOT_CONTACT_UNVERIFIED,
  guardianLinkedText,
  BOT_GUARDIAN_NONE,
  BOT_NOT_REGISTERED,
  BOT_UNKNOWN,
  BOT_UNLINKED,
  BOT_WELCOME,
  PHONE_KEYBOARD,
  REMOVE_KEYBOARD,
  botSend,
  cairoDate,
  ensureBotTables,
  guardianSnapshotText,
  inactivityFor,
  linkGuardian,
  linkStudent,
  ownPhoneFromContact,
  roleOf,
  setAlerts,
  studentLinkedText,
  studentOf,
  studentsForGuardianPhone,
  studentsOfGuardian,
  unlinkChat,
  type SharedContact,
} from "./guardian";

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

/** كل حرف عربي بيتطبع لشكله الأساسي، عشان «النهاردة» و«النهارده» يوصلوا لنفس الحاجة. */
function norm(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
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

/** الترحيب ومعاه زرار الرقم. */
async function sendWelcome(env: TelegramEnv, chatId: string): Promise<void> {
  await botSend(env, chatId, BOT_WELCOME, PHONE_KEYBOARD);
}

/** الرقم وصل: نشوف بتاع مين، ونربط. */
async function handleContact(
  env: TelegramEnv,
  chatId: string,
  fromId: number | undefined,
  contact: SharedContact | undefined,
): Promise<void> {
  const phone = ownPhoneFromContact(contact, fromId);
  const normalized = phone ? normalizeAuthIdentifier(phone) : null;
  if (!normalized || !normalized.ok || normalized.kind !== "phone") {
    await botSend(env, chatId, BOT_CONTACT_UNVERIFIED, PHONE_KEYBOARD);
    return;
  }
  if (!env.DB) return;

  /* طالب؟ الحساب بيتلاقى بالرقم اللي على تليجرام نفسه. */
  const account = await createD1AccountStore(env.DB).findByIdentifier(normalized.normalized);
  if (account) {
    await linkStudent(env, chatId, account.id);
    await botSend(env, chatId, studentLinkedText(account.displayName), REMOVE_KEYBOARD);
    return;
  }

  /* ولي أمر؟ الرقم ده مكتوب في إعدادات طالب واحد أو أكتر. */
  const students = await studentsForGuardianPhone(env, normalized.normalized);
  if (students.length > 0) {
    for (const userId of students) await linkGuardian(env, chatId, userId);
    const first = await createD1AccountStore(env.DB).findById(students[0]);
    await botSend(env, chatId, guardianLinkedText(first?.displayName ?? null), REMOVE_KEYBOARD);
    return;
  }

  const role = await roleOf(env, chatId);
  await botSend(env, chatId, role === "guardian" ? BOT_GUARDIAN_NONE : BOT_NOT_REGISTERED, PHONE_KEYBOARD);
}

async function studentReply(env: TelegramEnv, chatId: string, userId: string, text: string): Promise<void> {
  const t = norm(text);
  if (t === "/today" || t === "/plan" || t.includes("خطه") || t.includes("النهارده") || t.includes("النهاردة")) {
    const state = env.DB ? await createD1StateStore(env.DB).load(`user:${userId}`) : null;
    await botSend(env, chatId, todayLines(state));
    return;
  }
  if (t === "/progress" || t.includes("فين") || t.includes("مكاني")) {
    const state = env.DB ? await createD1StateStore(env.DB).load(`user:${userId}`) : null;
    await botSend(env, chatId, state ? positionLine(state) : "مفيش بيانات محفوظة على الحساب ده لسه.");
    return;
  }
  if (t === "/status" || t.includes("حالتي") || t.includes("اخباري")) {
    const state = env.DB ? await createD1StateStore(env.DB).load(`user:${userId}`) : null;
    if (!state) {
      await botSend(env, chatId, "مفيش بيانات محفوظة على الحساب ده لسه.");
      return;
    }
    const at = new Date();
    await botSend(env, chatId, guardianSnapshotText(inactivityFor(state, at), cairoDate(at)));
    return;
  }
  if (t === "/stop_alerts" || (t.includes("تنبيه") && (t.includes("وقف") || t.includes("اوقف") || t.includes("اقفل")))) {
    await setAlerts(env, userId, false);
    await botSend(env, chatId, BOT_ALERTS_OFF);
    return;
  }
  if (t === "/start_alerts" || (t.includes("تنبيه") && (t.includes("رجع") || t.includes("شغل")))) {
    await setAlerts(env, userId, true);
    await botSend(env, chatId, BOT_ALERTS_ON);
    return;
  }
  if (t === "/stop" || t.includes("فك الربط") || t.includes("الغاء الربط")) {
    await unlinkChat(env, chatId);
    await botSend(env, chatId, BOT_UNLINKED);
    return;
  }
  await botSend(env, chatId, BOT_UNKNOWN);
}

async function guardianReply(env: TelegramEnv, chatId: string, text: string): Promise<void> {
  const t = norm(text);
  if (t === "/stop" || t.includes("فك الربط") || t.includes("الغاء الربط")) {
    await unlinkChat(env, chatId);
    await botSend(env, chatId, BOT_UNLINKED);
    return;
  }
  if (t === "/status" || t.includes("حالته") || t.includes("اخباره") || t.includes("مستواه")) {
    const students = await studentsOfGuardian(env, chatId);
    if (students.length === 0) {
      await botSend(env, chatId, BOT_GUARDIAN_NONE, PHONE_KEYBOARD);
      return;
    }
    const at = new Date();
    for (const [index, userId] of students.entries()) {
      const state = env.DB ? await createD1StateStore(env.DB).load(`user:${userId}`) : null;
      if (!state) continue;
      const account = await createD1AccountStore(env.DB!).findById(userId).catch(() => null);
      const body = guardianSnapshotText(inactivityFor(state, at), cairoDate(at), account?.displayName ?? null);
      await botSend(env, chatId, students.length > 1 ? `الطالب ${index + 1}\n${body}` : body);
    }
    return;
  }
  await botSend(env, chatId, "اسألني «حالته إيه؟» وأقولك أرقامه على المنصة. و/stop بيفك الربط.");
}

/** الشات اللي لسه مش مربوط: بنسأل، مابنرفضش. */
async function firstContact(env: TelegramEnv, chatId: string, text: string): Promise<void> {
  const t = norm(text);
  if (t.includes("ولي") || t.includes("والد") || t.includes("ابو") || t.includes("بابا") || t.includes("امي")) {
    await env.DB;
    await botSend(
      env,
      chatId,
      "تمام. ابعت رقمك بالزرار اللي تحت، وأنا أدوّر على الطالب اللي مسجّل الرقم ده كولي أمر.",
      PHONE_KEYBOARD,
    );
    return;
  }
  await sendWelcome(env, chatId);
}

type TgMessage = {
  chat?: { id?: number; type?: string };
  from?: { id?: number };
  text?: string;
  contact?: SharedContact;
};

type TgUpdate = { message?: TgMessage; callback_query?: { id: string; data?: string; message?: TgMessage } };

async function handleUpdate(env: TelegramEnv, update: TgUpdate): Promise<void> {
  const message = update.message ?? update.callback_query?.message;
  const chatId = message?.chat?.id ? String(message.chat.id) : null;
  if (!chatId) return;
  if (!env.DB) {
    await botSend(env, chatId, "البوت مش متظبط على السيرفر لسه.");
    return;
  }
  await ensureBotTables(env.DB);

  /* الرقم: الطريق الوحيد للربط. */
  if (update.message?.contact) {
    await handleContact(env, chatId, update.message.from?.id, update.message.contact);
    return;
  }

  const text = (update.message?.text ?? "").trim();
  if (!text) return;
  if (/^\/start(?:@\w+)?/.test(text)) {
    const student = await studentOf(env, chatId);
    if (student) {
      await studentReply(env, chatId, student, "/status");
      return;
    }
    if ((await studentsOfGuardian(env, chatId)).length > 0) {
      await guardianReply(env, chatId, "/status");
      return;
    }
    await sendWelcome(env, chatId);
    return;
  }

  const student = await studentOf(env, chatId);
  if (student) {
    await studentReply(env, chatId, student, text);
    return;
  }
  if ((await studentsOfGuardian(env, chatId)).length > 0) {
    await guardianReply(env, chatId, text);
    return;
  }
  await firstContact(env, chatId, text);
}

/**
 * The webhook. Telegram signs each call with the secret we set on the webhook,
 * so an unsigned request is refused before anything is read.
 */
export async function handleTelegramWebhook(
  request: Request,
  env: TelegramEnv,
  secretFromPath: string,
): Promise<Response> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false, error: "telegram is not configured yet" }, 503);
  }
  const header = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (header !== env.TELEGRAM_WEBHOOK_SECRET || secretFromPath !== env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ ok: false }, 401);
  }
  const update = (await request.json().catch(() => null)) as TgUpdate | null;
  if (!update) return json({ ok: true });
  await handleUpdate(env, update).catch(() => undefined);
  return json({ ok: true });
}

/** حالة الربط للطالب، عشان شاشة الإعدادات تقول الحقيقة مش «مش متربط» على طول. */
export async function botStatusFor(env: TelegramEnv, userId: string): Promise<{ students: number; guardians: number }> {
  if (!env.DB) return { students: 0, guardians: 0 };
  const students = await env.DB.prepare("SELECT count(*) AS n FROM student_chats WHERE user_id = ?1")
    .bind(userId)
    .first<{ n: number }>();
  const guardians = await env.DB.prepare("SELECT count(*) AS n FROM guardian_chats WHERE user_id = ?1")
    .bind(userId)
    .first<{ n: number }>();
  return { students: Number(students?.n ?? 0), guardians: Number(guardians?.n ?? 0) };
}
