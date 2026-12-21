/**
 * البوت: رقم واحد، وحساب واحد، وشخص بيسأل.
 *
 * A student should not have to copy a code from one screen into another. He
 * presses one button, Telegram hands the bot the number that is on his own
 * Telegram account, and the account is found by that number. No typing.
 *
 * The guardian works the same way: the student writes his guardian's number in
 * settings, the guardian opens the bot once and shares his own number, and the
 * chat is tied to the student. Telegram will not let a bot open a conversation
 * with someone who never pressed Start, so that one tap by the guardian is the
 * whole ceremony.
 *
 * What this file owns: the tables, the phone match, the alert switch, when an
 * alert is due, and the exact words of every message the bot sends. The
 * conversation (which question comes next) lives in telegram-api.ts.
 *
 * The words matter more than the code. A guardian message is about the
 * platform's record, never about the person: numbers he can check, no verdict,
 * and it says how to switch it off.
 */

import type { CoreState } from "../core/types";
import { computeFollowThrough } from "../core/followthrough";

export interface BotStatement {
  bind(...values: unknown[]): BotStatement;
  run(): Promise<unknown>;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
}

export interface BotDb {
  prepare(sql: string): BotStatement;
}

export interface BotEnv {
  DB?: BotDb;
  TELEGRAM_BOT_TOKEN?: string;
}

export type BotRole = "student" | "guardian";

export async function ensureBotTables(db: BotDb): Promise<void> {
  const statements = [
    `CREATE TABLE IF NOT EXISTS bot_chats (
       chat_id TEXT PRIMARY KEY,
       role TEXT NOT NULL,
       linked_at TEXT
     )`,
    `CREATE TABLE IF NOT EXISTS student_chats (
       chat_id TEXT PRIMARY KEY,
       user_id TEXT NOT NULL,
       linked_at TEXT NOT NULL
     )`,
    /* ولي أمر واحد ممكن يتابع أكتر من طالب: الصف هنا لكل (شات، طالب). */
    `CREATE TABLE IF NOT EXISTS guardian_chats (
       chat_id TEXT NOT NULL,
       user_id TEXT NOT NULL,
       linked_at TEXT NOT NULL,
       last_alert_at TEXT,
       PRIMARY KEY (chat_id, user_id)
     )`,
    /* الأرقام اللي الطالب قال إنها لولي أمره. المطابقة بتحصل عليها. */
    `CREATE TABLE IF NOT EXISTS guardian_phones (
       user_id TEXT NOT NULL,
       phone TEXT NOT NULL,
       created_at TEXT NOT NULL,
       PRIMARY KEY (user_id, phone)
     )`,
    /* مفتاح الطالب: بيوقف تنبيه ولي الأمر من إعداداته في أي وقت. */
    `CREATE TABLE IF NOT EXISTS guardian_prefs (
       user_id TEXT PRIMARY KEY,
       alerts_enabled INTEGER NOT NULL DEFAULT 1,
       updated_at TEXT NOT NULL
     )`,
  ];
  for (const sql of statements) await db.prepare(sql).run();
}

/* ---- the words ------------------------------------------------------------ */

/**
 * أول رسالة لأي حد يضغط Start. فيها زرار واحد بيرسل رقمه، ومفيش كود يتكتب.
 * اللي مش طالب بيرد بكلمة وهو ماشي.
 */
export const BOT_WELCOME = [
  "أهلًا 👋 أنا بوت مِحور.",
  "",
  "أقدر أقولك خطة النهاردة، مكانك في المنهج، وإيه اللي ناقص.",
  "",
  "دوس «شارك رقمي» تحت، وأنا أوصل بحسابك على المنصة على طول — من غير ما تكتب حاجة.",
].join("\n");

export const BOT_CONTACT_UNVERIFIED = [
  "مقدرتش أتأكد إن الرقم ده بتاعك.",
  "",
  "جرّب الزرار تاني من الإعدادات اللي تحت، أو ابعتلي الإيميل اللي على حسابك وأنا أبعتلك كود.",
].join("\n");

export const BOT_NOT_REGISTERED = [
  "الرقم ده مش على مِحور لسه.",
  "",
  "لو عايز تبدأ، اعمل حساب من mehwar-omar.studyflow-omar.workers.dev وبعدها ابعت رقمك هنا تاني.",
  "",
  "ولو إنت ولي أمر: خلي الطالب يكتب رقمك في إعداداته الأول، وبعدها ابعت رقمك هنا.",
].join("\n");

export const BOT_GUARDIAN_NONE = [
  "الرقم ده مش مسجّل عند أي طالب على مِحور كولي أمر.",
  "",
  "لو ابنك عنده حساب: يفتح مِحور ← الإعدادات ← «ولي الأمر»، ويكتب رقمك. وبعدها ابعت رقمك هنا تاني.",
].join("\n");

export const BOT_GUARDIAN_LINKED = [
  "تمام، اتوصلت بحساب الطالب ✅",
  "",
  "اسألني في أي وقت «حالته إيه؟» وأقولك أرقامه: الأسبوع، النهاردة، وآخر نشاط على المنصة.",
  "",
  "ولو مفيش نشاط على المنصة يومين، هبعتلك هنا تنبيه — إلا لو الطالب وقّف التنبيه من إعداداته.",
].join("\n");

export const BOT_ALERTS_OFF = "اتوقفت التنبيهات ✅ مش هيوصلك تنبيه تاني غير لما ترجّعها من الإعدادات.";
export const BOT_ALERTS_ON = "التنبيهات رجعت ✅";
export const BOT_UNLINKED = "فكيت الربط. لو حبيت ترجع، ابعت رقمك تاني في أي وقت.";

export const BOT_UNKNOWN = [
  "مش متأكد إني فهمت.",
  "",
  "تقدر تسألني: «خطة النهاردة» · «أنا فين؟» · «حالتي إيه؟»",
].join("\n");

/** رسالة الترحيب بالطالب بعد ما رقمه اتطابق. الاسم الأول بس، وباسمه اللي على الحساب. */
export function studentLinkedText(displayName: string | null): string {
  const name = (displayName ?? "").trim().split(/\s+/)[0];
  return [
    name ? `أهلًا ${name} 👋` : "أهلًا 👋",
    "",
    "اتوصلت بحسابك على مِحور.",
    "",
    "اسألني أي وقت: «خطة النهاردة» · «أنا فين؟» · «حالتي إيه؟»",
  ].join("\n");
}

const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function arDay(iso: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!parts) return iso;
  const month = AR_MONTHS[Number(parts[2]) - 1] ?? parts[2];
  return `${Number(parts[3])} ${month}`;
}

/* ---- time ---------------------------------------------------------------- */

const CAIRO_OFFSET_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function cairoDate(at: Date): string {
  return new Date(at.getTime() + CAIRO_OFFSET_MS).toISOString().slice(0, 10);
}

export function cairoHour(at: Date): number {
  return Number(new Date(at.getTime() + CAIRO_OFFSET_MS).toISOString().slice(11, 13));
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((to - from) / DAY_MS);
}

/* ---- the phone Telegram hands us ----------------------------------------- */

export interface SharedContact {
  phone_number?: string;
  user_id?: number;
}

/**
 * الرقم بيتقبل بس لو تليجرام قال إنه بتاع اللي باعت الرسالة.
 *
 * `message.contact` فيه أي جهة اتصال بيبعتها المستخدم من دفتر تليفونه — يعني
 * حد يقدر يبعت رقم حد تاني في نفس الحقل. الحاجة الوحيدة اللي بتفرّق هي
 * `contact.user_id === from.id` (السيرفر بيحطه، مش العميل). من غيره مفيش
 * إثبات، والبوت بيروح للاحتياطي بدل ما يربط رقم حد بحساب حد.
 */
export function ownPhoneFromContact(
  contact: SharedContact | null | undefined,
  fromId: number | null | undefined,
): string | null {
  if (!contact || typeof contact.phone_number !== "string") return null;
  if (typeof fromId !== "number" || typeof contact.user_id !== "number") return null;
  if (contact.user_id !== fromId) return null;
  const digits = contact.phone_number.replace(/[^\d+]/g, "");
  if (!digits) return null;
  return digits.startsWith("+") ? digits : `+${digits}`;
}

/* ---- activity ------------------------------------------------------------ */

export interface Inactivity {
  days: number;
  lastActiveDate: string | null;
  week: { planned: number; completed: number };
  today: { planned: number; completed: number };
  openMoved: number;
}

/**
 * آخر يوم فيه نشاط حقيقي: بند خلص، أو درس اتفتح، أو مراجعة اتعملت. «اليوم
 * اللي مافيهوش خطة» مش نشاط ومش غياب — عشان كده بناخد آخر يوم فيه رقم.
 */
export function lastActiveDate(state: CoreState): string | null {
  let latest: string | null = null;
  const note = (iso: string | null | undefined) => {
    if (!iso) return;
    const day = iso.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    if (!latest || day > latest) latest = day;
  };
  for (const [iso, entry] of Object.entries(state.dailyLog ?? {})) {
    if (entry && entry.completed > 0) note(iso);
  }
  for (const lesson of Object.values(state.lessonStates ?? {})) {
    if (lesson?.started || lesson?.covered || lesson?.confirmedCompletion) note(lesson.lastExposureAt ?? null);
    for (const reviewed of lesson?.reviewedAt ?? []) note(reviewed);
  }
  return latest;
}

export function inactivityFor(state: CoreState, at: Date): Inactivity {
  const follow = computeFollowThrough(state);
  const todayIso = cairoDate(at);
  const last = lastActiveDate(state);
  const todayActive = follow.today.completed > 0;
  const days = last === null ? Number.POSITIVE_INFINITY : Math.max(0, daysBetween(last, todayIso));
  return {
    days: todayActive ? 0 : days,
    lastActiveDate: last,
    week: { planned: follow.week.planned, completed: follow.week.completed },
    today: { planned: follow.today.planned, completed: follow.today.completed },
    openMoved: follow.movedToTomorrow.length,
  };
}

/**
 * رسالة التنبيه. عن المنصة، بأرقام الطالب بيشوفها بنفسه، من غير حكم على حد،
 * وبتقول لولي الأمر إزاي يوقفها.
 */
export function guardianAlertText(info: Inactivity): string {
  const days = Number.isFinite(info.days) ? info.days : 0;
  const lines = [
    "تنبيه من مِحور",
    "",
    `مفيش نشاط على المنصة من ${days} ${days === 1 ? "يوم" : "أيام"}.`,
    info.lastActiveDate ? `آخر نشاط: ${arDay(info.lastActiveDate)}` : "مفيش نشاط مسجّل خالص.",
    `الأسبوع: ${info.week.completed} من ${info.week.planned} درس.`,
    `النهاردة: ${info.today.completed} من ${info.today.planned} ${info.today.planned === 1 ? "درس" : "دروس"}.`,
  ];
  if (info.openMoved === 1) lines.push("درس لسه مفتوح واتنقل لبكرة.");
  else if (info.openMoved > 1) lines.push(`${info.openMoved} دروس لسه مفتوحة واتنقلوا لبكرة.`);
  lines.push("");
  lines.push("الخطة اللي متفق عليها لسه شغالة، والمحتوى كله متاح.");
  lines.push("لو الطالب بيذاكر برّه المنصة، تجاهل الرسالة دي.");
  lines.push("");
  lines.push("التنبيهات دي بتتوقف من إعدادات الطالب في أي وقت.");
  return lines.join("\n");
}

/** جواب «حالته إيه؟»: نفس الأرقام، من غير سطر التنبيه. */
export function guardianSnapshotText(info: Inactivity, todayIso: string): string {
  const days = Number.isFinite(info.days) ? info.days : null;
  const lines = ["حالة الحساب على مِحور:", ""];
  if (info.lastActiveDate === null) {
    lines.push("مفيش نشاط مسجّل على المنصة لسه.");
  } else if (days === 0) {
    lines.push("آخر نشاط: النهاردة.");
  } else if (days === 1) {
    lines.push(`آخر نشاط: ${arDay(info.lastActiveDate)} (امبارح).`);
  } else {
    lines.push(`آخر نشاط: ${arDay(info.lastActiveDate)} — قبل ${days} ${days === 2 ? "يومين" : "أيام"}.`);
  }
  lines.push(`الأسبوع: ${info.week.completed} من ${info.week.planned} درس.`);
  lines.push(
    `النهاردة (${arDay(todayIso)}): ${info.today.completed} من ${info.today.planned} ${info.today.planned === 1 ? "درس" : "دروس"}.`,
  );
  if (info.openMoved === 1) lines.push("درس لسه مفتوح واتنقل لبكرة.");
  else if (info.openMoved > 1) lines.push(`${info.openMoved} دروس لسه مفتوحة واتنقلوا لبكرة.`);
  return lines.join("\n");
}

/* ---- sending ------------------------------------------------------------- */

/** زرار الرقم. `request_contact` بيشتغل في المحادثة الخاصة بس. */
export const PHONE_KEYBOARD = {
  keyboard: [[{ text: "شارك رقمي", request_contact: true }], ["أنا ولي أمر"]],
  resize_keyboard: true,
  one_time_keyboard: true,
  input_field_placeholder: "دوس «شارك رقمي»",
};

export const REMOVE_KEYBOARD = { remove_keyboard: true };

export async function botSend(env: BotEnv, chatId: string, text: string, markup?: unknown): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
        ...(markup ? { reply_markup: markup } : {}),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/* ---- chats --------------------------------------------------------------- */

export async function roleOf(env: BotEnv, chatId: string): Promise<BotRole | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT role FROM bot_chats WHERE chat_id = ?1")
      .bind(chatId)
      .first<{ role: string }>();
    return row?.role === "student" || row?.role === "guardian" ? row.role : null;
  } catch {
    return null;
  }
}

async function rememberRole(env: BotEnv, chatId: string, role: BotRole, at: Date): Promise<void> {
  if (!env.DB) return;
  await ensureBotTables(env.DB);
  await env.DB.prepare(
    `INSERT INTO bot_chats (chat_id, role, linked_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(chat_id) DO UPDATE SET role = excluded.role, linked_at = excluded.linked_at`,
  )
    .bind(chatId, role, at.toISOString())
    .run();
}

export async function studentOf(env: BotEnv, chatId: string): Promise<string | null> {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT user_id FROM student_chats WHERE chat_id = ?1")
      .bind(chatId)
      .first<{ user_id: string }>();
    return row?.user_id ?? null;
  } catch {
    return null;
  }
}

export async function linkStudent(env: BotEnv, chatId: string, userId: string, at: Date = new Date()): Promise<void> {
  if (!env.DB) return;
  await ensureBotTables(env.DB);
  await env.DB.prepare(
    `INSERT INTO student_chats (chat_id, user_id, linked_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(chat_id) DO UPDATE SET user_id = excluded.user_id, linked_at = excluded.linked_at`,
  )
    .bind(chatId, userId, at.toISOString())
    .run();
  await rememberRole(env, chatId, "student", at);
}

/** كل الطلاب اللي ولي الأمر ده مربوط بيهم. */
export async function studentsOfGuardian(env: BotEnv, chatId: string): Promise<string[]> {
  if (!env.DB) return [];
  try {
    const rows = await env.DB.prepare("SELECT user_id FROM guardian_chats WHERE chat_id = ?1 ORDER BY linked_at")
      .bind(chatId)
      .all<{ user_id: string }>();
    return (rows.results ?? []).map((row) => row.user_id);
  } catch {
    return [];
  }
}

export async function linkGuardian(env: BotEnv, chatId: string, userId: string, at: Date = new Date()): Promise<void> {
  if (!env.DB) return;
  await ensureBotTables(env.DB);
  await env.DB.prepare(
    `INSERT INTO guardian_chats (chat_id, user_id, linked_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(chat_id, user_id) DO UPDATE SET linked_at = excluded.linked_at`,
  )
    .bind(chatId, userId, at.toISOString())
    .run();
  await rememberRole(env, chatId, "guardian", at);
}

/** الأرقام اللي الطالب سجّلها لولي أمره. */
export async function guardianPhonesFor(env: BotEnv, userId: string): Promise<string[]> {
  if (!env.DB) return [];
  const rows = await env.DB.prepare("SELECT phone FROM guardian_phones WHERE user_id = ?1")
    .bind(userId)
    .all<{ phone: string }>();
  return (rows.results ?? []).map((row) => row.phone);
}

/** الطلاب اللي سجّلوا الرقم ده كرقم ولي أمرهم. */
export async function studentsForGuardianPhone(env: BotEnv, phone: string): Promise<string[]> {
  if (!env.DB) return [];
  const rows = await env.DB.prepare("SELECT user_id FROM guardian_phones WHERE phone = ?1")
    .bind(phone)
    .all<{ user_id: string }>();
  return (rows.results ?? []).map((row) => row.user_id);
}

export async function addGuardianPhone(
  env: BotEnv,
  userId: string,
  phone: string,
  at: Date = new Date(),
): Promise<void> {
  if (!env.DB) return;
  await ensureBotTables(env.DB);
  await env.DB.prepare("INSERT OR IGNORE INTO guardian_phones (user_id, phone, created_at) VALUES (?1, ?2, ?3)")
    .bind(userId, phone, at.toISOString())
    .run();
}

export async function removeGuardianPhone(env: BotEnv, userId: string, phone: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare("DELETE FROM guardian_phones WHERE user_id = ?1 AND phone = ?2").bind(userId, phone).run();
}

export async function unlinkChat(env: BotEnv, chatId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare("DELETE FROM student_chats WHERE chat_id = ?1").bind(chatId).run();
  await env.DB.prepare("DELETE FROM guardian_chats WHERE chat_id = ?1").bind(chatId).run();
  await env.DB.prepare("DELETE FROM bot_chats WHERE chat_id = ?1").bind(chatId).run();
}

/* ---- the student's switch ------------------------------------------------ */

export async function alertsEnabledFor(env: BotEnv, userId: string): Promise<boolean> {
  if (!env.DB) return true;
  try {
    const row = await env.DB.prepare("SELECT alerts_enabled FROM guardian_prefs WHERE user_id = ?1")
      .bind(userId)
      .first<{ alerts_enabled: number }>();
    return row ? Number(row.alerts_enabled) === 1 : true;
  } catch {
    return true;
  }
}

export async function setAlerts(env: BotEnv, userId: string, enabled: boolean, at: Date = new Date()): Promise<void> {
  if (!env.DB) return;
  await ensureBotTables(env.DB);
  await env.DB.prepare(
    `INSERT INTO guardian_prefs (user_id, alerts_enabled, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(user_id) DO UPDATE SET alerts_enabled = excluded.alerts_enabled, updated_at = excluded.updated_at`,
  )
    .bind(userId, enabled ? 1 : 0, at.toISOString())
    .run();
}

export interface GuardianStatus {
  /** عدد المحادثات المربوطة لولي الأمر. */
  guardians: number;
  phones: string[];
  alertsEnabled: boolean;
}

export async function guardianStatus(env: BotEnv, userId: string): Promise<GuardianStatus> {
  const phones = await guardianPhonesFor(env, userId);
  let guardians = 0;
  if (env.DB) {
    const row = await env.DB.prepare("SELECT count(*) AS n FROM guardian_chats WHERE user_id = ?1")
      .bind(userId)
      .first<{ n: number }>();
    guardians = Number(row?.n ?? 0);
  }
  return { guardians, phones, alertsEnabled: await alertsEnabledFor(env, userId) };
}

/* ---- the pass ------------------------------------------------------------ */

export const GUARDIAN_ALERT_AFTER_DAYS = 2;
export const GUARDIAN_ALERT_EVERY_DAYS = 3;
export const GUARDIAN_ALERT_FROM_HOUR = 10;
export const GUARDIAN_ALERT_TO_HOUR = 21;

export interface GuardianPassResult {
  considered: number;
  sent: number;
  skipped: { quietHours: number; throttled: number; active: number; disabled: number; noState: number };
}

/**
 * الحلقة اللي بتشتغل مع كل ساعة: لكل (شات ولي أمر، طالب) بتقرا حالة الطالب،
 * وبتبعت تنبيه واحد بس لما يكون فيه غياب حقيقي — وبعدها بتسكت ٣ أيام.
 *
 * الحساب اللي لسه ما سجّلش ولا يوم مابيتنبّهش عليه: الغياب مش البداية المتأخرة.
 */
export async function runGuardianAlertPass(
  env: BotEnv,
  loadState: (key: string) => Promise<CoreState | null>,
  at: Date = new Date(),
): Promise<GuardianPassResult> {
  const result: GuardianPassResult = {
    considered: 0,
    sent: 0,
    skipped: { quietHours: 0, throttled: 0, active: 0, disabled: 0, noState: 0 },
  };
  if (!env.DB || !env.TELEGRAM_BOT_TOKEN) return result;
  const hour = cairoHour(at);
  if (hour < GUARDIAN_ALERT_FROM_HOUR || hour >= GUARDIAN_ALERT_TO_HOUR) {
    result.skipped.quietHours += 1;
    return result;
  }
  const rows = await env.DB.prepare(
    "SELECT chat_id, user_id, last_alert_at FROM guardian_chats",
  ).all<{ chat_id: string; user_id: string; last_alert_at: string | null }>();

  const stateCache = new Map<string, CoreState | null>();
  for (const row of rows.results ?? []) {
    result.considered += 1;
    if (!(await alertsEnabledFor(env, row.user_id))) {
      result.skipped.disabled += 1;
      continue;
    }
    if (row.last_alert_at) {
      const since = daysBetween(row.last_alert_at.slice(0, 10), cairoDate(at));
      if (since < GUARDIAN_ALERT_EVERY_DAYS) {
        result.skipped.throttled += 1;
        continue;
      }
    }
    const key = `user:${row.user_id}`;
    let state = stateCache.get(key);
    if (state === undefined) {
      state = await loadState(key);
      stateCache.set(key, state);
    }
    if (!state) {
      result.skipped.noState += 1;
      continue;
    }
    const info = inactivityFor(state, at);
    if (info.lastActiveDate === null) {
      result.skipped.noState += 1;
      continue;
    }
    if (info.days < GUARDIAN_ALERT_AFTER_DAYS) {
      result.skipped.active += 1;
      continue;
    }
    if (!(await botSend(env, row.chat_id, guardianAlertText(info)))) continue;
    result.sent += 1;
    await env.DB.prepare("UPDATE guardian_chats SET last_alert_at = ?3 WHERE chat_id = ?1 AND user_id = ?2")
      .bind(row.chat_id, row.user_id, at.toISOString())
      .run();
  }
  return result;
}
