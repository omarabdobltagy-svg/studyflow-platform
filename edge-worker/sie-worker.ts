import {
  AUTH_COOKIE_NAME,
  SID_COOKIE_NAME,
  TRIAL_DAYS,
  handleAuthHttp,
  normalizeAuthIdentifier,
  resolveAuthViewer,
  verifyAuthSessionToken,
  type AuthAccountStore,
} from "../core/auth";
import { handlePlatformsHttp } from "../core/platforms";
import { handleCoreHttp, loadOrSeed, type CoreStateStore } from "../core/http";
import { computeBootstrapSnapshot } from "../core/engine";
import { BUILD_AT, BUILD_BRANCH, BUILD_COMMIT, BUILD_ID, BUILD_SUBJECT } from "./build-info";
import { BRIEF_MODEL, DEFAULT_AI_MODEL, runBrief, type AiRunner, type BriefInput } from "../core/ai";
import { PENDING_NOTE_AR, fingerprintOf, planFingerprint, type AnalysisCache } from "../core/aiCache";
import { createD1AnalysisCache } from "./ai-cache-d1";
import { computeProgressFacts, runProgressInsight, type ProgressFacts } from "../core/aiProgress";
import { handleChatHttp } from "./chat-api";
import type { CoreState } from "../core/types";
import { appendLog, movedSteps } from "../core/agent";
import { rollStateToToday } from "../core/engine";
import { cairoTodayIso, createScenarioState } from "../core/scenarios";
import { createD1AccountStore, createD1StateStore, createGuestStateStore, deleteAccountData, type D1Like } from "./d1-store";
import { teacherWatchResponse } from "./teacher-watch-api";
import { handlePushHttp, runReminderPass } from "./push-api";
import { createToken, handleReadApi, revokeTokens, tokenStatus } from "./read-api";
import { botStatusFor, handleTelegramWebhook } from "./telegram-api";
import {
  addGuardianPhone,
  ensureBotTables,
  guardianStatus,
  removeGuardianPhone,
  runGuardianAlertPass,
  setAlerts,
} from "./guardian";
import { createD1LoginThrottle, createD1PlatformStore } from "./platform-store";
import { handleRecoveryHttp, sendVerificationEmail } from "./account-recovery";
import { logWorkerError } from "./error-log";
import { debugStepsForLesson, lessonCodeFromNodeId, pregenStepsBatch, stepsForLessonDetailed } from "./study-steps";
import { legalDocumentResponse } from "./legal-page";

/* ---- الجهاز ---------------------------------------------------------------
   التجربة المجانية بتتحسب على الجهاز مش على الحساب. الجهاز بيتعرف بكوكي
   عشوائي السيرفر نفسه بيحطه (httpOnly، سنة)، مش بـIP ومش ببصمة متصفح.

   البلوك ده اتشال بالغلط في دمج المرحلة ١ وساب اللي بيستخدمه — وكل طلب
   /auth/me و/auth/login بقى يرمي ReferenceError. رجع هنا. */
const DEVICE_COOKIE = "mw_device";
const DEVICE_COOKIE_MAX_AGE = 365 * 86400;
/** حسابات بتاخد تجربة على نفس الجهاز. الرابع بيتسجل وبيشتغل من غير تجربة. */
const DEVICE_TRIAL_LIMIT = 3;

function readDeviceKey(cookies: Record<string, string>): string | null {
  const raw = cookies[DEVICE_COOKIE];
  return raw && /^[a-f0-9]{32}$/.test(raw) ? raw : null;
}

function newDeviceKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  /* A real KV namespace deletes. It is optional here so a local dev binding
     that only stubs get/put still satisfies the type; the guest store then
     overwrites the key instead. */
  delete?(key: string): Promise<void>;
}

interface AssetsFetcherLike {
  fetch(req: Request): Promise<Response>;
}

interface AiBindingLike {
  run(model: string, options: { messages: { role: string; content: string }[]; max_tokens?: number }): Promise<unknown>;
}

interface WorkerEnv {
  ASSETS?: AssetsFetcherLike;
  PREVIEW_KV?: KvNamespaceLike;
  DB?: D1Like;
  /** Workers AI on the same account: a free allowance, no card. */
  AI?: AiBindingLike;
  AUTH_SECRET?: string;
  CF_ACCOUNT_ID?: string;
  /** Account token for the REST model endpoint, where the binding is too slow. */
  CF_AI_TOKEN?: string;
  /* The account's free Workers AI allocation runs out; a Google key keeps the
     reading alive instead of dropping the screen back to raw facts. */
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  /** The model the chat page asks. One setting, so a stronger one is config. */
  CHAT_MODEL?: string;
  /** "1" streams the raw model reply head for diagnosis. Off by default. */
  DEBUG_AI?: string;
  AI_MODEL?: string;
  /** Web Push: the public half ships to the browser, the private half is a secret. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
  /** The bot's token from BotFather, and the secret Telegram signs each call with. */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  /**
   * Account email. The key is a worker secret; the sender is a var so it can
   * move off the shared test address the day a domain is verified. With no key
   * the two email flows are built and switched off, and say so politely.
   */
  RESEND_API_KEY?: string;
  RESET_FROM?: string;
}

const isolateCache = new Map<string, CoreState>();

/* Calls a minute an account may make to a model-backed route. The plan reading
   and the chat are the two that cost money per call; a person never reaches
   this, a loop does. */
const AI_CALLS_PER_MINUTE = 12;
/* الحصة اليومية على المنصة كلها ٢٠ نداء. الحد بالدقيقة لوحده كان بيخلي حساب
   واحد يفضّيها في دقيقتين، والتسجيل مفتوح — فحساب واحد = صفر حصة لباقي
   الطلبة. الرقمين هنا مقصودين: ٢ لكل حساب عشان طالب حقيقي بيسأل مرتين في
   اليوم، و١٦ للموقع كله عشان نسيب ٤ احتياطي للطوارئ. */
const AI_CALLS_PER_DAY = 2;
const AI_CALLS_PER_DAY_SITE = 16;
/** مفتاح الموقع كله في نفس الجدول — صف واحد بيحرس الحصة. */
const AI_SITE_KEY = "__global__";
/** بلاغات الانهيار من نفس الـIP في الساعة. */
const CLIENT_ERROR_PER_HOUR = 20;

export type AiLimit = "ok" | "minute" | "day" | "site";

/** بيزوّد العدّاد ويرجّع القيمة الجديدة. */
async function bumpAiRate(db: D1Like, key: string, windowStart: string): Promise<number> {
  await db
    .prepare(
      `INSERT INTO ai_rate (user_id, window_start, count) VALUES (?1, ?2, 1)
       ON CONFLICT(user_id, window_start) DO UPDATE SET count = count + 1`,
    )
    .bind(key, windowStart)
    .run();
  const row = await db
    .prepare("SELECT count FROM ai_rate WHERE user_id = ?1 AND window_start = ?2")
    .bind(key, windowStart)
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

/**
 * الحد اليومي بيتقرا الأول: الحساب اللي خلّص حصته مايستهلكش من حصة الموقع،
 * وإلا عشرة حسابات مخلّصة كانت هتقفل الباب على الناس اللي لسه ما سألوش.
 */
async function aiRateCheck(db: D1Like | undefined, userId: string): Promise<AiLimit> {
  if (!db) return "ok";
  const now = new Date().toISOString();
  const minuteWindow = now.slice(0, 16);
  const dayWindow = now.slice(0, 10);
  try {
    if (userId) {
      const mineToday = await bumpAiRate(db, userId, dayWindow);
      if (mineToday > AI_CALLS_PER_DAY) return "day";
    }
    const siteToday = await bumpAiRate(db, AI_SITE_KEY, dayWindow);
    if (siteToday > AI_CALLS_PER_DAY_SITE) return "site";
    const mineThisMinute = await bumpAiRate(db, userId || "anon", minuteWindow);
    if (mineThisMinute > AI_CALLS_PER_MINUTE) return "minute";
    return "ok";
  } catch {
    /* A database without 0010 yet must not break the screen it protects. */
    return "ok";
  }
}

/** رسالة لكل سبب. «جرّب تاني» مش صح لما الحصة اليومية خلصت. */
function aiLimitMessage(limit: AiLimit): string {
  if (limit === "day") {
    return "خلصت حصتك من المساعد النهارده — الحصة بتتفتح تاني بكرة. خطتك وشغلك زي ما هما.";
  }
  if (limit === "site") {
    return "المساعد عليه ضغط دلوقتي — جرّب بعد شوية. باقي المنتج شغال عادي.";
  }
  return "بعّدت شوية عن المساعد — استنى دقيقة وجرّب تاني";
}

/* كل تنقل بين الشاشات بيطلب bootstrap كامل (٢٣٤ كيلو مفكوك). نفس الحساب
   ونفس الحالة = نفس الرد، فبنحتفظ بيه في الميموري وبنسقطه أول أي كتابة
   (خلصت، طاقة، إعدادات) عشان الأرقام تفضل صح. */
const bootstrapCache = new Map<string, { body: string; epoch: number }>();
let coreWriteEpoch = 0;
/* إبطال الكاش لكل طالب لوحده. كان رقم عام على الـisolate: كتابة من أي طالب
   (خلصت، طاقة، إعدادات) كانت بتضرب كاش كل الطلاب عليه، فمع طلاب حقيقيين
   الـhit rate يميل للصفر وكل طلب يدفع التحقق وتسلسل ٩٨ كيلو من جديد. */
const studentWriteEpoch = new Map<string, number>();
const STUDENT_EPOCH_MAX = 5000;
const BOOTSTRAP_CACHE_MAX = 200;

function cachedJsonResponse(body: string, setCookies: string[], cache: "hit" | "miss"): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-bootstrap-cache": cache,
  });
  for (const cookie of setCookies) headers.append("set-cookie", cookie);
  return new Response(body, { status: 200, headers });
}
const DEV_SECRET = "sie-dev-secret-not-for-production";

function parseCookies(cookieHeader: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function makeUuid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Cookies go out as separate Set-Cookie headers. Joining them into one header
 * with a comma is not something a browser reliably parses: the session would be
 * dropped and the person would appear signed out on the next request.
 */
function jsonResponse(body: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}


/**
 * The week, as the model is asked about it: one shape, built in one place, so
 * the request path and the nightly preparation can never disagree about what a
 * plan version is.
 */
/**
 * Where the model answers from: the account's own Cloudflare credentials when a
 * caller supplies them, otherwise the Worker's AI binding. One function so the
 * endpoints and the nightly pass cannot drift apart.
 */
function runnerFor(request: Request, env: WorkerEnv): AiRunner | null {
  const overrideKey = request.headers.get("x-ai-key") || "";
  const overrideAccount = request.headers.get("x-ai-account") || env.CF_ACCOUNT_ID || "";
  if (overrideKey && overrideAccount) {
    return {
      async run(model, options) {
        const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${overrideAccount}/ai/run/${model}`, {
          method: "POST",
          headers: { authorization: `Bearer ${overrideKey}`, "content-type": "application/json" },
          body: JSON.stringify(options),
        });
        return (await res.json()) as unknown;
      },
    };
  }
  return aiRunner(env);
}

/**
 * The model, for work that runs without a request (the hourly and nightly
 * passes).
 *
 * Measured on the same week payload: the account's own REST endpoint answered in
 * about eighteen seconds, while the Worker's AI binding took longer than forty
 * and timed out every time. So when the account credentials are configured, the
 * work goes through the REST endpoint; the binding stays as the fallback.
 */
/**
 * Google's model as the first route for the product's own readings. Workers AI
 * is the fallback, and the facts are the floor: the screen never goes silent.
 */
function geminiRunner(env: WorkerEnv): AiRunner | null {
  const key = env.GEMINI_API_KEY || "";
  if (!key) return null;
  const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return {
    async run(_model, options) {
      const system = options.messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n");
      const contents = options.messages
        .filter((m) => m.role !== "system")
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            contents,
            generationConfig: { maxOutputTokens: options.max_tokens ?? 4000 },
          }),
        },
      );
      const data = (await res.json()) as any;
      const parts = data?.candidates?.[0]?.content?.parts ?? [];
      const text = Array.isArray(parts) ? parts.map((part: any) => part?.text ?? "").join("") : "";
      // runBrief reads {response} first, so answer in that shape.
      return { response: text };
    },
  };
}

function aiRunner(env: WorkerEnv): AiRunner | null {
  const gem = geminiRunner(env);
  if (gem) return gem;
  const token = env.CF_AI_TOKEN || "";
  const account = env.CF_ACCOUNT_ID || "";
  if (token && account) {
    return {
      async run(model, options) {
        const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify(options),
        });
        return (await res.json()) as unknown;
      },
    };
  }
  if (!env.AI) return null;
  return {
    async run(model, options) {
      return env.AI!.run(model, options);
    },
  };
}

function briefInputFor(
  state: CoreState,
  viewer: { authenticated: boolean; userId: string | null; identifierMasked: string | null; displayName: string | null },
): BriefInput {
  const snap = computeBootstrapSnapshot(state, viewer);
  const examDateBySubject = new Map<string, string>();
  for (const shown of snap.exams ?? []) {
    const record = state.exams.find((exam) => exam.id === shown.id);
    if (record?.date) examDateBySubject.set(shown.subjectName, record.date);
  }
  const daysTo = (iso: string | null | undefined): number | null => {
    if (!iso) return null;
    const from = Date.parse(`${snap.todayIso}T00:00:00Z`);
    const to = Date.parse(`${iso}T00:00:00Z`);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
    return Math.round((to - from) / 86_400_000);
  };
  return {
    todayIso: snap.todayIso,
    mode: String(snap.plan.mode),
    capMin: snap.plan.days[0]?.capMin ?? 45,
    examDates: [...examDateBySubject].map(([subject, dateIso]) => ({ subject, dateIso })),
    days: snap.plan.days.map((day) => ({
      date: day.date,
      label: day.dayLabel,
      capMin: day.capMin,
      nodes: day.nodes.map((node) => ({
        id: node.id,
        title: node.title,
        subject: node.subjectName,
        minutes: node.estimateMin,
        kind: String(node.kind),
        examInDays: daysTo(examDateBySubject.get(node.subjectName)),
      })),
    })),
  };
}


/**
 * Prepare the stored analysis for accounts whose plan has none.
 *
 * This runs from a cron invocation, not from a request: the model needs twenty
 * seconds or more on a real week, and a Worker only keeps background work alive
 * for about thirty seconds after it answers. A cron has its own time, so the
 * analysis is written here, ahead of the student opening the app.
 */
async function prepareStaleBriefs(env: WorkerEnv, limit: number): Promise<number> {
  if (!env.DB) return 0;
  const store = createD1StateStore(env.DB);
  const cache = createD1AnalysisCache(env.DB);
  const runner = aiRunner(env);
  if (!runner) return 0;
  // Whose analysis gets written first: the real student before any test
  // account, so a fixture can never take the slot he is waiting for.
  const rows = await (env.DB as unknown as {
    prepare(sql: string): { bind(v: number): { all(): Promise<{ results?: { id: string }[] }> } };
  })
    .prepare(
      `SELECT id FROM accounts
       ORDER BY CASE
         WHEN id = 'u_c06f671284584e6a' THEN 0
         WHEN identifier_normalized LIKE '%fixture%' OR identifier_normalized LIKE '%@example.%' THEN 2
         ELSE 1
       END, created_at ASC
       LIMIT ?1`,
    )
    .bind(limit)
    .all();
  let prepared = 0;
  for (const row of rows.results ?? []) {
    if (prepared >= limit) break;
    try {
      const state = await store.load(`user:${row.id}`);
      if (!state) continue;
      const input = briefInputFor(state, {
        authenticated: true,
        userId: row.id,
        identifierMasked: null,
        displayName: null,
      });
      const fingerprint = planFingerprint(input);
      const stored = await cache.read<unknown>(row.id, "brief", fingerprint);
      if (stored) continue;
      const startedAt = Date.now();
      const produced = await runBrief(runner, input, {
        model: env.AI_MODEL || BRIEF_MODEL,
        timeoutMs: 70_000,
        maxTokens: 3000,
      });
      if (!produced.ok) {
        await cache.write(row.id, "brief:fail", {
          fingerprint,
          model: "",
          generatedAt: new Date().toISOString(),
          value: {
            code: produced.code,
            ms: Date.now() - startedAt,
            model: env.AI_MODEL || BRIEF_MODEL,
            detail: (produced.detail ?? "").slice(0, 400),
          },
        });
        continue;
      }
      await cache.write(row.id, "brief", {
        fingerprint,
        model: produced.model,
        generatedAt: new Date().toISOString(),
        value: produced.brief,
      });
      prepared += 1;
    } catch {
      // One account's failure never stops the pass.
    }
  }
  return prepared;
}

/* The address this build is retiring, and the one it hands over to. The same
   worker is deployed to both; only the host decides whether the page is moved. */
const RETIRED_HOST = "studyflow-nextgen.studyflow-omar.workers.dev";
const SUCCESSOR = "https://mehwar-omar.studyflow-omar.workers.dev";

export default {
  /**
   * The nightly pass: one run over every account, in batches, before the day
   * starts. It rolls each plan to the new day and writes one log line.
   */
  async scheduled(controller: { cron?: string }, env: WorkerEnv, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    // Two clocks share this handler: the nightly roll of every plan, and the
    // hourly reminder pass. The cron string says which one fired.
    if (controller && controller.cron && controller.cron !== "0 1 * * *") {
      ctx.waitUntil(
        (async () => {
          await runReminderPass(env);
          // تنبيه ولي الأمر: نفس الساعة، وبس لو فيه غياب حقيقي على المنصة.
          await runGuardianAlertPass(
            env,
            async (key) => (env.DB ? createD1StateStore(env.DB).load(key) : null),
            new Date(),
            async (userId) => {
              if (!env.DB) return null;
              const account = await createD1AccountStore(env.DB).findById(userId);
              return account?.displayName ?? null;
            },
          ).catch(() => null);
          // The hour is also when a plan that changed gets its analysis written,
          // so the student opens to a stored reading instead of waiting.
          await prepareStaleBriefs(env, 2).catch(() => 0);
          /* وكل ساعة دفعة صغيرة من الدروس اللي لسه مالهاش خطوات. */
          await pregenStepsBatch(env, 2).catch(() => null);
        })(),
      );
      return;
    }
    ctx.waitUntil(
      (async () => {
        if (!env.DB) return;
        const store = createD1StateStore(env.DB);
        const today = cairoTodayIso();
        let prepared = 0;
        let offset = 0;
        for (;;) {
          const rows = await (env.DB as unknown as {
            prepare(sql: string): { bind(v: number): { all(): Promise<{ results?: { id: string }[] }> } };
          })
            .prepare("SELECT id FROM accounts LIMIT 100 OFFSET ?1")
            .bind(offset)
            .all();
          const list = rows.results ?? [];
          if (list.length === 0) break;
          for (const row of list) {
            const key = `user:${row.id}`;
            const state = await store.load(key);
            if (!state) continue;
            const { state: next, rolled } = rollStateToToday(state, today);
            if (rolled) {
              const before = (state.currentPlan.days[0]?.nodes ?? []).map((n) => n.id);
              const after = (next.currentPlan.days[0]?.nodes ?? []).map((n) => n.id);
              const at = new Date().toISOString();
              next.agent = {
                lastRunAt: at,
                log: appendLog(next.agent?.log ?? [], {
                  at,
                  action: movedSteps(before, after) > 3 ? "propose_change" : "replan",
                  before,
                  after,
                  why: "تشغيل الليل: رتّبت خطة بكرة",
                }),
              };
            }
            await store.save(key, next);

            // The plan just changed, so the stored analysis no longer matches it.
            // Prepare the new one now, while nobody is waiting, so the morning
            // open reads it straight from storage. A few accounts per run keeps
            // the model work inside the cron's budget.
            if (env.DB && prepared < 3) {
              try {
                const input = briefInputFor(next, {
                  authenticated: true,
                  userId: row.id,
                  identifierMasked: null,
                  displayName: null,
                });
                const fingerprint = planFingerprint(input);
                const cache = createD1AnalysisCache(env.DB);
                const stored = await cache.read<unknown>(row.id, "brief", fingerprint);
                if (!stored) {
                  prepared += 1;
                  const runner = aiRunner(env);
                  // Nobody is waiting for this one, so it may take the time it needs:
            // the background attempt is allowed to outlast a request.
            const startedAt = Date.now();
            const produced = await runBrief(runner, input, {
              model: env.AI_MODEL || BRIEF_MODEL,
              timeoutMs: 28_000,
              maxTokens: 3000,
            });
                  if (produced.ok) {
                    await cache.write(row.id, "brief", {
                      fingerprint,
                      model: produced.model,
                      generatedAt: new Date().toISOString(),
                      value: produced.brief,
                    });
                  }
                }
              } catch {
                // The plan is already saved; a missing analysis is a normal state.
              }
            }
          }
          offset += list.length;
          if (list.length < 100) break;
        }
      })(),
    );
  },

  /*
   * أي خطأ غير متوقع في الـworker بيعدي من هنا قبل ما الطالب يشوفه: بيتسجل
   * بمعلومة تنفع (المسار، الكود، الوقت، رقم الـrequest)، والطالب بياخد رد
   * بيقول الحقيقة — JSON لو الطلب API، وصفحة فيها زرار «جرّب تاني» لو صفحة.
   */
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: { waitUntil(work: Promise<unknown>): void },
  ): Promise<Response> {
    try {
      return await this.handle(request, env, ctx);
    } catch (error) {
      const url = new URL(request.url);
      const info = {
        kind: "unhandled",
        message: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
        detail: error instanceof Error ? (error.stack ?? null) : null,
        path: url.pathname,
        method: request.method,
        ua: request.headers.get("user-agent"),
        ray: request.headers.get("cf-ray"),
      };
      const work = logWorkerError(env, info);
      if (ctx?.waitUntil) ctx.waitUntil(work);
      else await work;
      console.error("unhandled worker error", info.message);
      if (url.pathname.startsWith("/api/")) {
        return new Response(
          JSON.stringify({
            errorAr: "حصل خطأ عندنا — المشكلة مش في حسابك. جرّب تاني.",
            code: "internal",
          }),
          {
            status: 500,
            headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
          },
        );
      }
      return new Response(
        `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مِحور — حصل خطأ</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1113;color:#f2efe9;font-family:system-ui,sans-serif;padding:24px"><div style="max-width:420px;text-align:center"><h1 style="font-size:20px;margin:0 0 10px">حصل خطأ عندنا</h1><p style="font-size:14px;line-height:1.9;color:#b9b3a9;margin:0 0 18px">المشكلة مش في حسابك، وبياناتك محفوظة. جرّب تفتح الصفحة تاني.</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:12px;border:1px solid #3a3f45;background:#1a1d21;color:#f2efe9;font-size:14px;font-weight:700;cursor:pointer">جرّب تاني</button></div></body></html>`,
        {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
        },
      );
    }
  },

  async handle(
    request: Request,
    env: WorkerEnv,
    ctx?: { waitUntil(work: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url);

    /* انهيار في الواجهة بيوصل هنا. مش محتاج حساب: الانهيار ممكن يحصل قبل ما
       نعرف مين الطالب. البلاغ بيقول المسار والرسالة بس — مفيش محتوى طالب
       فيه، والسجل بيمنع تكرار التنبيه لنفس البصمة. */
    if (url.pathname === "/api/client-error" && request.method === "POST") {
      /* المسار مفتوح (الانهيار بيحصل قبل ما نعرف مين الطالب)، فبلا حد أي حد
         يقدر يكتب آلاف الصفوف في error_log بلوب ويموّت التنبيهات. الحد على
         IP بعد التهشير: مفتاح في نفس جدول ai_rate، ساعة لكل نافذة، ٢٠ بلاغ.
         البلاغ الزيادة بيترمي بصمت (204) — الرد مايتغيرش عشان مايبقاش أداة
         لمعرفة إنك اتحدّيت. */
      const ip = request.headers.get("cf-connecting-ip") ?? "";
      if (ip) {
        try {
          const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
          const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
          const key = `ip:${hex.slice(0, 24)}`;
          const windowStart = new Date().toISOString().slice(0, 13);
          if (env.DB) {
            const seen = await bumpAiRate(env.DB, key, windowStart);
            if (seen > CLIENT_ERROR_PER_HOUR) {
              return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
            }
          }
        } catch {
          /* لو الحساب فشل، البلاغ يعدّي — السجل أهم من الحد. */
        }
      }
      let payload: Record<string, unknown> = {};
      try {
        payload = (await request.json()) as Record<string, unknown>;
      } catch {
        payload = {};
      }
      const message = typeof payload.message === "string" ? payload.message : "client crash";
      const component = typeof payload.component === "string" ? payload.component : "";
      const path = typeof payload.path === "string" ? payload.path : url.pathname;
      const work = logWorkerError(env, {
        kind: "client",
        message,
        detail: component || null,
        path,
        method: "render",
        ua: request.headers.get("user-agent"),
        ray: request.headers.get("cf-ray"),
      });
      if (ctx?.waitUntil) ctx.waitUntil(work);
      else await work;
      return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
    }

    // The read-only API for ChatGPT: /api/openapi.json and /api/v1/*. It answers
    // before the app routes so a token request can never fall into the session
    // code, and it returns null for anything that is not its own path.
    const readApi = await handleReadApi(request, env, url);
    if (readApi) return readApi;

    // Telegram calls this one directly; the path carries the same secret the
    // header does, so a guessed URL alone is not enough.
    if (url.pathname.startsWith("/api/telegram/webhook/")) {
      const secret = url.pathname.slice("/api/telegram/webhook/".length);
      return handleTelegramWebhook(request, env, secret);
    }

    if (url.pathname === "/__preview_seed.json") {
      return new Response("Not Found", { status: 404 });
    }

    if (url.pathname === "/api/system/time") {
      return jsonResponse({
        serverTime: new Date().toISOString(),
        serverTimeMs: Date.now(),
        timeZone: "Africa/Cairo",
      });
    }

    // The teacher-following screen reads its own endpoint: a channel feed that
    // is slow or empty must never hold up the plan.
    if (url.pathname === "/api/teachers/watch") {
      return teacherWatchResponse(request, env);
    }

    if (url.pathname.startsWith("/api/core")) {
      const method = request.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            if (new URL(origin).origin !== url.origin) {
              return jsonResponse({ error: "cross-origin request rejected" }, 403);
            }
          } catch {
            return jsonResponse({ error: "invalid origin" }, 403);
          }
        }
      }

      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[SID_COOKIE_NAME];
      let issuedNew = false;
      if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
        sid = makeUuid();
        issuedNew = true;
      }

      const query: Record<string, string | undefined> = {};
      for (const [k, v] of url.searchParams.entries()) query[k] = v;

      let body: unknown = undefined;
      if (method !== "GET" && method !== "HEAD") {
        try {
          body = await request.json();
        } catch {
          body = {};
        }
      }

      const authSecret = env.AUTH_SECRET || DEV_SECRET;
      const guestStore = createGuestStateStore(env.PREVIEW_KV, isolateCache);
      const userStore: CoreStateStore = env.DB ? createD1StateStore(env.DB) : guestStore;
      const accountStore: AuthAccountStore | null = env.DB ? createD1AccountStore(env.DB) : null;

      const setCookies: string[] = [];
      const isHttps = url.protocol === "https:";
      if (issuedNew) {
        setCookies.push(
          `${SID_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=31536000`,
        );
      }

      // ---- account routes: sign up, sign in, sign out, who am I ----
      if (url.pathname.startsWith("/api/core/auth")) {
        if (!accountStore) {
          return jsonResponse({ errorAr: "تسجيل الدخول مش متاح على النسخة دي — قاعدة البيانات مش مربوطة" }, 503, setCookies);
        }
        /* الاسترجاع وتأكيد البريد إيميلات وتوكنات، فمكانهم ملفهم. */
        const recoveryPaths = new Set([
          "/api/core/auth/recovery-capability",
          "/api/core/auth/forgot-password",
          "/api/core/auth/reset-password",
          "/api/core/auth/verify-email",
          "/api/core/auth/resend-verification",
          /* (5) and (6) live in the same module but were never added to this
             list, so the screens posted into a 404. */
          "/api/core/auth/change-password",
          "/api/core/auth/change-email",
        ]);
        if (recoveryPaths.has(url.pathname)) {
          const recovery = await handleRecoveryHttp(
            {
              method,
              path: url.pathname,
              search: url.search.replace(/^\?/, ""),
              body,
              cookies,
              authSecret,
              origin: url.origin,
              isSecureRequest: isHttps,
            },
            accountStore,
            { DB: env.DB, RESEND_API_KEY: env.RESEND_API_KEY, RESET_FROM: env.RESET_FROM },
          );
          if (recovery.setCookie) setCookies.push(recovery.setCookie);
          return jsonResponse(recovery.body, recovery.status, setCookies);
        }
        /* الكوكي بيتقرأ هنا قبل التسجيل، وبيتحط في الرد لو الجهاز جديد. */
        const existingDeviceKey = readDeviceKey(cookies);
        const deviceKey = existingDeviceKey ?? newDeviceKey();
        if (!existingDeviceKey) {
          setCookies.push(
            `${DEVICE_COOKIE}=${deviceKey}; Path=/; HttpOnly; SameSite=Lax; ${
              isHttps ? "Secure; " : ""
            }Max-Age=${DEVICE_COOKIE_MAX_AGE}`,
          );
        }
        const res = await handleAuthHttp(
          {
            method,
            path: url.pathname,
            body,
            cookies,
            guestStudentKey: sid,
            authSecret,
            isSecureRequest: isHttps,
          },
          accountStore,
          // The auth module works with a get/set pair; the plan store speaks
          // load/save. One adapter keeps both honest.
          {
            /* حالة الزائر بتتخزن في KV (أو كاش الـisolate) مش في D1، فقراءة
               التسجيل كانت بتدور عليها في المكان الغلط وترجع null — وخطة
               الزائر اللي شافها على الشاشة كانت بتضيع عند إنشاء الحساب. */
            get: async (key: string) => (await userStore.load(key)) ?? (await guestStore.load(key)),
            set: (key: string, state: CoreState) =>
              key.startsWith("user:") ? userStore.save(key, state) : guestStore.save(key, state),
            /* Clearing follows the same rule as writing: a plan lives in D1, a
               draft lives in KV and in the isolate cache. */
            clear: async (key: string) => {
              if (key.startsWith("user:")) {
                await userStore.clear?.(key);
                return;
              }
              await guestStore.clear?.(key);
            },
          },
          // Wrong-password counters survive an isolate restart by living in D1.
          env.DB ? createD1LoginThrottle(env.DB) : undefined,
          // Whether the platform step is done is a fact about the account: a
          // connected platform is the same thing the step asks for. Reading it
          // here is one indexed query, and it means a student who signs in on a
          // new phone is not asked to enter his platforms again.
          env.DB
            ? async (userId: string) => {
                const db = env.DB;
                if (!db) return false;
                try {
                  const rows = await createD1PlatformStore(db).listConnections(userId);
                  return rows.length > 0;
                } catch {
                  return false;
                }
              }
            : undefined,
          // Deleting an account removes everything it owns, then the row itself.
          env.DB
            ? async (userId: string) => {
                const db = env.DB!;
                const account = accountStore ? await accountStore.findById(userId) : null;
                await deleteAccountData(db, userId, account?.identifierNormalized ?? "");
              }
            : undefined,
          // Whether mail can go out at all: the reset screen says so up front
          // instead of sending the student to an inbox that stays empty.
          Boolean(env.RESEND_API_KEY),
          // هل الحساب الجديد ده بياخد تجربة؟ السؤال عن الجهاز: كل حساب بيتسجل
          // من جهاز بيسيب صف واحد في device_trials، وأول ٣ صفوف بتاخد تجربة.
          env.DB
            ? async (accountId: string) => {
                try {
                  const db = env.DB!;
                  const counted = await db
                    .prepare("SELECT COUNT(*) AS n FROM device_trials WHERE device_key = ?1")
                    .bind(deviceKey)
                    .first<{ n: number }>();
                  const used = Number(counted?.n ?? 0);
                  if (used >= DEVICE_TRIAL_LIMIT) return { trialDays: null };
                  await db
                    .prepare(
                      `INSERT INTO device_trials (device_key, account_id, trial_started_at, ua_hint)
                       VALUES (?1, ?2, ?3, ?4)
                       ON CONFLICT (device_key, account_id) DO NOTHING`,
                    )
                    .bind(
                      deviceKey,
                      accountId,
                      new Date().toISOString(),
                      (request.headers.get("user-agent") ?? "").slice(0, 160),
                    )
                    .run();
                  return { trialDays: TRIAL_DAYS };
                } catch {
                  /* جدول مش موجود أو D1 وقع: الطالب مايتحرمش من تجربته عشان
                     خطأ عندنا. */
                  return { trialDays: TRIAL_DAYS };
                }
              }
            : undefined,
        );
        if (res.setCookie) setCookies.push(res.setCookie);
        /* حساب جديد على إيميل بيبدأ غير مؤكد: الرابط هو اللي بيثبت إن العنوان
           بتاعه، وبيتبعت هنا بعد ما الحساب بقى موجود فعلاً. لو الإرسال وقع،
           الحساب بيفضل شغال — وبيطلب رابط تاني من الإعدادات. */
        if (res.status === 201) {
          const created = typeof body === "object" && body !== null ? (body as { identifier?: unknown }).identifier : undefined;
          if (typeof created === "string") {
            try {
              await sendVerificationEmail(
                { DB: env.DB, RESEND_API_KEY: env.RESEND_API_KEY, RESET_FROM: env.RESET_FROM },
                accountStore,
                created,
                url.origin,
              );
            } catch {
              /* an email that did not go must not fail a sign-up that did */
            }
          }
        }
        return jsonResponse(res.body, res.status, setCookies);
      }


      // ---- who is asking, and whose plan is it ----
      /* عدّاد وقت لكل مرحلة، عشان «بطيء» يبقى رقم مش إحساس. */
      const tViewer0 = performance.now();
      /* قراءة الخطة وقراءة الحساب مش محتاجين يبقوا ورا بعض: التوكن نفسه
         بيقول الـuserId، فالخطة بتبدأ تتحمّل في نفس لحظة التحقق من الحساب.
         الرحلة على D1 هي التكلفة (~٩٠ مللي)، فطلب واحد بدل اتنين متسلسلين. */
      const sessionToken = cookies[AUTH_COOKIE_NAME];
      const peeked = sessionToken ? await verifyAuthSessionToken(sessionToken, authSecret) : null;
      const prefetchedState =
        peeked?.userId && accountStore
          ? userStore.load(`user:${peeked.userId}`).catch(() => null)
          : null;
      const viewer = accountStore
        ? await resolveAuthViewer({ cookies, authSecret, accountStore })
        : { authenticated: false, userId: null, identifierMasked: null, displayName: null };
      const preloadedState =
        prefetchedState && viewer.authenticated && viewer.userId && peeked?.userId === viewer.userId
          ? await prefetchedState
          : null;

      /* The demo is its own account: a full plan seeded once per visitor, kept
         in the guest store (never D1), and read-only. */
      /* الديمو للزوار بس. حساب مسجّل دخوله مايتعاملش أبداً كديمو حتى لو
         الكوكي لسه موجود من جلسة زائر قديمة — ده اللي كان بيخلي حساب جديد
         يرجع snapshot الـseed («٥ دروس متعلّمة» من غير ما يفتحها) ويمنع الحفظ. */
      const tViewer1 = performance.now();
      const isDemo = !viewer.authenticated && (query.demo === "1" || cookies["sie_demo"] === "1");
      if (viewer.authenticated && cookies["sie_demo"]) {
        setCookies.push(`sie_demo=; Path=/; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=0`);
      }
      /* The demo plan belongs to this device for this day: the sid cookie is
         the device (a year, not a session), so a refresh shows the same week
         and a new day builds a new one, while two visitors never share a
         progress state. */
      const storeKey = viewer.userId
        ? `user:${viewer.userId}`
        : isDemo
          ? `demo:${cairoTodayIso()}:${sid}`
          : query.scenario
            ? `${sid}::sc::${query.scenario}`
            : sid;
      if (isDemo) {
        setCookies.push(`sie_demo=1; Path=/; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=86400`);
      }

      // ---- البوت: حالة الربط، ورقم ولي الأمر، ومفتاح التنبيه ----
      // الربط بالرقم مش بكود: الطالب بيسيب رقم ولي أمره هنا، وولي الأمر لما
      // يشارك رقمه في البوت بيتوصل بالطالب تلقائي. المفتاح ده بيوقف التنبيه.
      if (url.pathname.startsWith("/api/core/bot")) {
        if (!viewer.userId) return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401, setCookies);
        if (!env.DB) return jsonResponse({ errorAr: "البوت مش متظبط على السيرفر" }, 503, setCookies);
        await ensureBotTables(env.DB);
        const botBody = (body ?? {}) as { phone?: unknown; enabled?: unknown };
        if (url.pathname === "/api/core/bot" && method === "GET") {
          const chats = await botStatusFor(env, viewer.userId);
          const guardian = await guardianStatus(env, viewer.userId);
          return jsonResponse(
            {
              studentChats: chats.students,
              guardians: chats.guardians,
              phones: guardian.phones,
              alertsEnabled: guardian.alertsEnabled,
            },
            200,
            setCookies,
          );
        }
        if (url.pathname === "/api/core/bot/guardian" && method === "POST") {
          const parsed = normalizeAuthIdentifier(String(botBody.phone ?? ""));
          if (!parsed.ok || parsed.kind !== "phone") {
            return jsonResponse({ errorAr: "رقم الموبايل مش مظبوط" }, 400, setCookies);
          }
          await addGuardianPhone(env, viewer.userId, parsed.normalized);
          const guardian = await guardianStatus(env, viewer.userId);
          return jsonResponse({ ok: true, ...guardian }, 200, setCookies);
        }
        if (url.pathname === "/api/core/bot/guardian/remove" && method === "POST") {
          const parsed = normalizeAuthIdentifier(String(botBody.phone ?? ""));
          if (!parsed.ok || parsed.kind !== "phone") {
            return jsonResponse({ errorAr: "رقم الموبايل مش مظبوط" }, 400, setCookies);
          }
          await removeGuardianPhone(env, viewer.userId, parsed.normalized);
          const guardian = await guardianStatus(env, viewer.userId);
          return jsonResponse({ ok: true, ...guardian }, 200, setCookies);
        }
        if (url.pathname === "/api/core/bot/alerts" && method === "POST") {
          await setAlerts(env, viewer.userId, botBody.enabled !== false);
          const guardian = await guardianStatus(env, viewer.userId);
          return jsonResponse({ ok: true, ...guardian }, 200, setCookies);
        }
        return jsonResponse({ error: "not found" }, 404, setCookies);
      }

      // ---- the read-only token ChatGPT uses ----
      // Minted and revoked here, where the session already proves who is asking.
      // The token itself is returned once and never stored in clear.
      if (url.pathname.startsWith("/api/core/read-token")) {
        if (!viewer.userId) return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401, setCookies);
        if (url.pathname === "/api/core/read-token" && method === "GET") {
          const status = await tokenStatus(env, viewer.userId);
          return jsonResponse({ ...status }, 200, setCookies);
        }
        if (url.pathname === "/api/core/read-token" && method === "POST") {
          const created = await createToken(env, viewer.userId);
          return jsonResponse(created, 200, setCookies);
        }
        if (url.pathname === "/api/core/read-token/revoke" && method === "POST") {
          const revoked = await revokeTokens(env, viewer.userId);
          return jsonResponse({ revoked }, 200, setCookies);
        }
        return jsonResponse({ error: "not found" }, 404, setCookies);
      }

      // ---- the reminder the phone receives ----
      // It belongs to the account, not to the browser: the subscription row is
      // keyed by endpoint but always carries the signed-in student's id.
      if (url.pathname.startsWith("/api/core/notify")) {
        const pushRes = await handlePushHttp({
          method,
          path: url.pathname,
          body,
          userId: viewer.userId ?? null,
          env,
        });
        const headers = new Headers(pushRes.headers);
        for (const cookie of setCookies) headers.append("set-cookie", cookie);
        return new Response(pushRes.body, { status: pushRes.status, headers });
      }

      // ---- the student's own conversation with the model ----
      // Streams, so the answer is read while it is written. It answers from the
      // same snapshot every screen reads, and it writes nothing.
      if (method === "POST" && url.pathname === "/api/core/ai/chat") {
        if (!viewer.userId) {
          return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401, setCookies);
        }
        const chatLimit = await aiRateCheck(env.DB, viewer.userId);
        if (chatLimit !== "ok") {
          return jsonResponse({ errorAr: aiLimitMessage(chatLimit), code: `ai_${chatLimit}` }, 429, setCookies);
        }
        const chatState = await userStore.load(storeKey);
        const chatSnapshot = chatState ? computeBootstrapSnapshot(chatState, viewer) : null;
        const chatRes = await handleChatHttp({
          body,
          env,
          snapshot: chatSnapshot,
          signal: request.signal,
        });
        for (const cookie of setCookies) chatRes.headers.append("set-cookie", cookie);
        return chatRes;
      }

      // ---- the model reads the week and says how to take it ----
      if (method === "POST" && url.pathname === "/api/core/ai/brief") {
        if (!viewer.userId) {
          return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401, setCookies);
        }
        const chatLimit = await aiRateCheck(env.DB, viewer.userId);
        if (chatLimit !== "ok") {
          return jsonResponse({ errorAr: aiLimitMessage(chatLimit), code: `ai_${chatLimit}` }, 429, setCookies);
        }
        const stateStore = userStore;
        const state = await stateStore.load(storeKey);
        if (!state) {
          return jsonResponse({ errorAr: "مفيش خطة محفوظة للحساب ده لسه" }, 404);
        }
        const input: BriefInput = briefInputFor(state, viewer);

        const runner = runnerFor(request, env);

        // The student never waits for the model. A stored analysis for this exact
        // plan is answered immediately; otherwise the screen says it is being
        // prepared and the work happens after this response has gone out.
        const fingerprint = planFingerprint(input);
        const cache: AnalysisCache | null = env.DB ? createD1AnalysisCache(env.DB) : null;
        const stored = cache ? await cache.read<{
          summary: string;
          days: { date: string; order: string[]; focus: string }[];
          reasons: { nodeId: string; text: string }[];
          dropped: { days: number; reasons: number };
        }>(viewer.userId as string, "brief", fingerprint) : null;
        if (stored) {
          return jsonResponse({
            source: "stored",
            model: stored.model,
            brief: stored.value,
            generatedAt: stored.generatedAt,
            noteAr: null,
          });
        }
        const generateInBackground = (work: Promise<unknown>) => {
          if (ctx?.waitUntil) ctx.waitUntil(work);
          else void work;
        };
        generateInBackground(
          (async () => {
            // Nobody is waiting for this one, so it may take the time it needs:
            // the background attempt is allowed to outlast a request.
            const startedAt = Date.now();
            const produced = await runBrief(runner, input, {
              model: env.AI_MODEL || BRIEF_MODEL,
              timeoutMs: 28_000,
              maxTokens: 3000,
            });
            if (!cache) return;
            if (!produced.ok) {
              // Kept where an operator can read it, never shown to the student:
              // a stored analysis that is missing should say why.
              await cache.write(viewer.userId as string, "brief:fail", {
                fingerprint,
                model: "",
                generatedAt: new Date().toISOString(),
                value: {
                  code: produced.code,
                  ms: Date.now() - startedAt,
                  model: env.AI_MODEL || BRIEF_MODEL,
                  detail: (produced.detail ?? "").slice(0, 400),
                },
              });
              return;
            }
            await cache.write(viewer.userId as string, "brief", {
              fingerprint,
              model: produced.model,
              generatedAt: new Date().toISOString(),
              value: produced.brief,
            });
          })().catch(() => undefined),
        );
        return jsonResponse({
          source: "pending",
          model: null,
          brief: null,
          noteAr: PENDING_NOTE_AR,
        });

      }

      if (method === "POST" && url.pathname === "/api/core/ai/progress") {
        // Same seeding path as GET /bootstrap, so this screen can be the first
        // request of a visit without inventing an empty plan.
        /* The demo never reads a stored state: it is rebuilt from the same seed
           on every request, so the plan is a pure function of today's date and
           nothing a visitor does — or a cache miss — can change it. */
        const state = isDemo
          ? createScenarioState("normal")
          : await loadOrSeed(userStore, storeKey, query.scenario);
        const snap = computeBootstrapSnapshot(state, viewer);
        const daily = snap.progress.daily14 ?? [];
        // The snapshot says an exam has a real date; the date itself lives on
        // the state's exam record, so read it there rather than trusting a
        // field the snapshot does not carry.
        const examDateFor = (subjectName: string): string | null => {
          for (const shown of snap.exams ?? []) {
            if (shown.subjectName !== subjectName || !shown.hasExactDate) continue;
            const record = state.exams.find((exam) => exam.id === shown.id);
            if (record?.date) return record.date;
          }
          return null;
        };

        const facts: ProgressFacts = computeProgressFacts({
          todayIso: snap.todayIso,
          subjects: snap.progress.bySubject.map((subject) => ({
            name: subject.subjectName,
            covered: subject.coveredLessons,
            total: subject.totalLessons,
            actualMin: subject.actualMin,
            examIso: examDateFor(subject.subjectName),
          })),
          minutes: {
            actual: daily.reduce((sum, day) => sum + Math.max(0, day.actualMin), 0),
            planned: daily.reduce((sum, day) => sum + Math.max(0, day.estimatedMin), 0),
            activeDays: daily.filter((day) => day.actualMin > 0).length,
          },
          lectures: {
            done: snap.progress.programLectures?.done ?? 0,
            total: snap.progress.programLectures?.total ?? 0,
          },
        });

        const askBody = (body ?? {}) as { question?: unknown };
        const question = typeof askBody.question === "string" ? askBody.question.trim().slice(0, 400) : "";

        const factsOnly = {
          position: facts.positionAr,
          behind: facts.behind.map((entry) => ({ subjectName: entry.subjectName, text: entry.lineAr })),
          answer: null,
        };

        if (!viewer.userId) {
          return jsonResponse(
            {
              source: "facts",
              model: null,
              facts,
              insight: factsOnly,
              noteAr: "الأرقام دي من خطتك. سجّل دخولك عشان تسمع القراءة الكاملة.",
            },
            200,
            setCookies,
          );
        }

        /* نداء موديل زي الـbrief بالظبط، وكان من غير حد للمعدّل: حساب واحد
           يقدر يضرب الراوت في لوب ويفضّي الحصة. */
        const progressLimit = await aiRateCheck(env.DB, viewer.userId);
        if (progressLimit !== "ok") {
          return jsonResponse(
            {
              source: "facts",
              model: null,
              facts,
              insight: factsOnly,
              noteAr: "بعّدت شوية عن المساعد — استنى دقيقة وجرّب تاني",
            },
            429,
            setCookies,
          );
        }

        const runner = runnerFor(request, env);

        // Same rule as the brief: a stored reading for this exact set of facts
        // and this question answers at once, and a missing one is prepared
        // after the response instead of making the student watch a spinner.
        const insightKind = question ? `progress:v2:q:${question}` : "progress:v2";
        const insightFingerprint = fingerprintOf({ facts, question });
        const insightCache: AnalysisCache | null = env.DB ? createD1AnalysisCache(env.DB) : null;
        const storedInsight = insightCache
          ? await insightCache.read<{ position: string; behind: { subjectName: string; text: string }[]; answer: string | null }>(
              viewer.userId as string,
              insightKind,
              insightFingerprint,
            )
          : null;
        if (storedInsight) {
          return jsonResponse(
            {
              source: "stored",
              model: storedInsight.model,
              facts,
              insight: storedInsight.value,
              generatedAt: storedInsight.generatedAt,
              noteAr: null,
            },
            200,
            setCookies,
          );
        }
        if (ctx?.waitUntil) {
          ctx.waitUntil(
            (async () => {
              const produced = await runProgressInsight(runner, facts, question || null, {
                model: env.AI_MODEL || DEFAULT_AI_MODEL,
              });
              if (!produced.ok || !insightCache) return;
              await insightCache.write(viewer.userId as string, insightKind, {
                fingerprint: insightFingerprint,
                model: produced.model,
                generatedAt: new Date().toISOString(),
                value: produced.insight,
              });
            })().catch(() => undefined),
          );
        }
        return jsonResponse(
          {
            source: "pending",
            model: null,
            facts,
            insight: factsOnly,
            noteAr: PENDING_NOTE_AR,
          },
          200,
          setCookies,
        );

      }

      // ---- the platforms the student studies on, and the credential that opens them ----
      if (url.pathname.startsWith("/api/core/platforms") || url.pathname.startsWith("/api/core/credentials")) {
        if (!viewer.userId) {
          return jsonResponse({ errorAr: "لازم تسجل دخول الأول عشان نحفظ بيانات منصاتك" }, 401, setCookies);
        }
        if (!env.DB) {
          return jsonResponse({ errorAr: "حفظ بيانات المنصات محتاج قاعدة بيانات مربوطة بالنسخة دي" }, 503, setCookies);
        }
        // The credential key comes from AUTH_SECRET. Without it there is no key
        // worth encrypting under, and the dev fallback is public: refuse rather
        // than store a secret that anyone reading this repository can open.
        if (!env.AUTH_SECRET) {
          return jsonResponse(
            { errorAr: "حفظ بيانات المنصات متوقف لحد ما مفتاح التشفير (AUTH_SECRET) يتضبط على السيرفر" },
            503,
            setCookies,
          );
        }
        const tPlatforms0 = performance.now();
        try {
          const res = await handlePlatformsHttp(
            {
              method,
              path: url.pathname,
              body,
              accountId: viewer.userId,
              authSecret: env.AUTH_SECRET,
            },
            createD1PlatformStore(env.DB),
          );
          const authOut = jsonResponse(res.body, res.status, setCookies);
          authOut.headers.set("x-sie-timing", `platforms=${Math.round(performance.now() - tPlatforms0)}`);
          return authOut;
        } catch (error) {
          /* الخطأ بيتقال زي ما هو. النسخة اللي كانت هنا كانت بتقول «الترحيل
             0002 ناقص» على أي استثناء — وده بعت الواحد يدوّر في المكان الغلط
             (الترحيل موجود والجداول موجودة) وهو في الحقيقة متغيّر مش معرّف في
             الكود. رسالة بتخمّن السبب أسوأ من رسالة بتقول «مش عارف». */
          const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
          console.error("platforms handler failed", detail);
          const work = logWorkerError(env, {
            kind: "platforms",
            message: detail,
            detail: error instanceof Error ? (error.stack ?? null) : null,
            path: url.pathname,
            method,
            userId: viewer.userId,
            ua: request.headers.get("user-agent"),
            ray: request.headers.get("cf-ray"),
          });
          if (ctx?.waitUntil) ctx.waitUntil(work);
          else await work;
          return jsonResponse(
            {
              errorAr: "حفظ بيانات المنصات وقع على السيرفر — المشكلة عندنا مش عندك، وبنصلّحها",
              code: "platforms_failed",
              detail,
            },
            503,
            setCookies,
          );
        }
      }

      /* خطوات الدرس: من نص الدرس نفسه، ومتولّدة مرة واحدة لكل درس.
         `generate=0` بيقرا الكاش بس — الشاشة بتستخدمه في الفتح العادي. */
      if (method === "GET" && url.pathname === "/api/core/study-steps") {
        /* التوليد بيستهلك حصة الموديل، والراوت كان مفتوح: أي حد عنده الرابط
           يقدر يفضّي الحصة في دقايق، وكل المستخدمين يرجعوا للقالب. التوليد
           محتاج حساب، وقراءة الكاش (generate=0) محتاجة جلسة بس. */
        const wantsGenerate = (url.searchParams.get("generate") ?? "1") !== "0";
        if (wantsGenerate && !viewer.userId) {
          return jsonResponse({ errorAr: "لازم تسجل دخول الأول" }, 401, setCookies);
        }
        /* الحصة خلصت؟ الطالب مايتقفلش بابه: بنكمّل بالقالب (200) والرد بيقول
           إن التوليد وقف وليه. ٤٢٩ هنا كان هيخلّي الشاشة تفشل عند طالب عنده
           درس يفتحه. */
        const stepsLimit = wantsGenerate ? await aiRateCheck(env.DB, viewer.userId ?? "") : "ok";
        const generateAllowed = stepsLimit === "ok";
        const nodeId = url.searchParams.get("nodeId") ?? "";
        const code = lessonCodeFromNodeId(nodeId);
        /* نوع الدرس والوقت المتاح كانوا مش مدخلات خالص: أي حد يبعت kind أو
           minutes كانوا بيتجاهلوا، والطريقة كانت ثابتة بالمادة. النوع بيجي من
           بادئة العقدة (`node_review_…`) أو من الباراميتر، والمراجعة المدمجة
           مالهاش كود درس فبتاخده من أول درس جواها. */
        const kindParam = (url.searchParams.get("kind") ?? url.searchParams.get("type") ?? "").toLowerCase();
        const kind: "lecture" | "review" =
          /^node_review_/.test(nodeId) || kindParam === "review" || kindParam === "quiz" ? "review" : "lecture";
        const minutesParam = Number(url.searchParams.get("minutes") ?? "");
        const minutes = Number.isFinite(minutesParam) && minutesParam > 0 ? Math.round(minutesParam) : null;
        const lessonIds = (url.searchParams.get("lessonIds") ?? "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);
        const reviewCode =
          kind === "review" && !code
            ? lessonIds.map((id) => lessonCodeFromNodeId(id)).find((value): value is string => Boolean(value)) ?? null
            : null;
        /* ?debug=1: نفس مسار التوليد، بس بيرجّع اللي الموديل قاله بالحرف وسبب
           أي رفض. تشخيص، مش توليد — مبيكتبش في الكاش. */
        if (url.searchParams.get("debug") === "1") {
          const debug = code ? await debugStepsForLesson(env, code) : { code: null, parseReason: "المفتاح مش درس" };
          return jsonResponse(debug, 200, setCookies);
        }
        const generate = generateAllowed && (url.searchParams.get("generate") ?? "1") !== "0";
        /* القالب مش خطوات الدرس: الرد بيقول أنهي حلقة وقفت والسبب، بدل ما
           `origin: "template"` تسيب الشاشة تعرض القالب كأنه الشغل العادي. */
        const outcome = code ?? reviewCode
          ? await stepsForLessonDetailed(env, (code ?? reviewCode)!, { generate, kind, minutes })
          : { steps: null, from: null, reason: "bad-node" as const, detail: "لسه بنجمع خطوات الدرس ده — دي خطوات مؤقتة لحد ما تجهز", method: null };
        return jsonResponse(
          {
            nodeId,
            code,
            steps: outcome.steps ?? [],
            origin: outcome.steps ? "lesson" : "template",
            reason: outcome.steps ? null : outcome.reason,
            detailAr: outcome.steps ? null : outcome.detail,
            fromCache: outcome.from === "cache",
            /* الطريقة اللي المكتبة اختارتها: اسمها وخطواتها الأصلية ومصدرها،
               والشاشة بتعرض خطوات الدرس جواها. */
            method: outcome.method,
          },
          200,
          setCookies,
        );
      }

      /* توليد مسبق لكل الدروس، دفعة كل نداء. محمي بتوكن في الـenv. */
      if (url.pathname === "/api/core/admin/pregen-steps") {
        const adminToken = (env as unknown as { ADMIN_TOKEN?: string }).ADMIN_TOKEN;
        const given = request.headers.get("x-admin-token") ?? url.searchParams.get("token") ?? "";
        if (!adminToken || given !== adminToken) return jsonResponse({ errorAr: "ممنوع" }, 403, setCookies);
        const limit = Math.min(10, Math.max(1, Number(url.searchParams.get("limit") ?? "2") || 2));
        const result = await pregenStepsBatch(env, limit);
        return jsonResponse(result, 200, setCookies);
      }

      const isBootstrapRead =
        method === "GET" && (url.pathname === "/api/core/bootstrap" || url.pathname === "/api/core/bootstrap/");
      const bootstrapKey = `${viewer.userId ?? `guest:${sid}`}|${isDemo ? 1 : 0}`;
      /* العميل بيقول إنه لسه كاتب حاجة: الكاش بتاع الـisolate ده ممكن يكون
         قديم لو الكتابة راحت isolate تاني، فالرد بيتحسب من جديد. */
      const afterWrite = (request.headers.get("x-sie-after-write") || "") === "1";
      if (isBootstrapRead && !afterWrite) {
        const hit = bootstrapCache.get(bootstrapKey);
        if (hit && hit.epoch === (studentWriteEpoch.get(bootstrapKey) ?? 0)) {
          return cachedJsonResponse(hit.body, setCookies, "hit");
        }
      }

      const tCore0 = performance.now();
      /* الخطة اللي اتحمّلت مع التحقق بتتستخدم مرة واحدة، وبعدها المتجر
         العادي — نفس القراءة، بس من غير رحلة تانية. */
      const storeForRequest: CoreStateStore =
        preloadedState && viewer.userId
          ? {
              load: async (key: string) => (key === `user:${viewer.userId}` ? preloadedState : userStore.load(key)),
              save: (key: string, state: CoreState) => userStore.save(key, state),
            }
          : viewer.userId
            ? userStore
            : guestStore;
      const res = await handleCoreHttp(
        {
          method,
          path: url.pathname,
          query,
          body,
          studentKey: storeKey,
          viewer,
          demo: isDemo,
          /* The method drafter is the one core route that calls a model, and
             core routes serve visitors too. A runner with no session behind it
             is a free model call for anyone who finds the path. */
          aiRunner: viewer.userId ? aiRunner(env) : null,
          aiModel: env.AI_MODEL,
        },
        storeForRequest,
      );

      const tCore1 = performance.now();
      const bodyOut =
        res.body && typeof res.body === "object" && !Array.isArray(res.body)
          ? { ...(res.body as Record<string, unknown>), viewer }
          : res.body;
      if (method !== "GET" && method !== "HEAD" && res.status < 400) {
        coreWriteEpoch += 1;
        /* الطالب اللي كتب بس هو اللي كاشه بقى قديم. */
        if (studentWriteEpoch.size >= STUDENT_EPOCH_MAX) studentWriteEpoch.clear();
        studentWriteEpoch.set(bootstrapKey, coreWriteEpoch);
      }
      if (isBootstrapRead && res.status === 200) {
        if (bootstrapCache.size >= BOOTSTRAP_CACHE_MAX) bootstrapCache.clear();
        const serialized = JSON.stringify(bodyOut);
        bootstrapCache.set(bootstrapKey, {
          body: serialized,
          epoch: studentWriteEpoch.get(bootstrapKey) ?? 0,
        });
        const cachedOut = cachedJsonResponse(serialized, setCookies, "miss");
        cachedOut.headers.set(
          "x-sie-timing",
          `viewer=${Math.round(tViewer1 - tViewer0)};core=${Math.round(tCore1 - tCore0)};total=${Math.round(performance.now() - tViewer0)}`,
        );
        return cachedOut;
      }
      const timed = jsonResponse(bodyOut, res.status, setCookies);
      timed.headers.set(
        "x-sie-timing",
        `viewer=${Math.round(tViewer1 - tViewer0)};core=${Math.round(tCore1 - tCore0)};total=${Math.round(performance.now() - tViewer0)}`,
      );
      return timed;
    }

    /* The addresses this app actually has. Anything else is a wrong address,
       not the home screen: the fallback used to answer every path with المحور,
       so a stale link looked like a working page and nothing could 404. */
    const SPA_ROUTES = new Set([
      "/",
      "/week",
      "/board",
      "/year",
      "/exams",
      "/changes",
      "/progress",
      "/ai",
      "/welcome",
      "/curriculum",
      "/onboarding",
      "/profile",
      "/start",
      "/canvas",
      "/horizon",
      "/follow",
      "/account",
      "/login",
      "/terms",
      "/waitlist",
      "/privacy",
      "/consent",
      "/account/delete",
      "/account/forgot",
      "/reset-password",
      "/verify-email",
      "/platforms",
      "/settings",
      "/teachers",
    ]);

    /* This build's own identity, answered by the worker so it can never be a
       cached copy from a previous deploy. */
    if (url.pathname === "/build.json") {
      return new Response(
        JSON.stringify({ commit: BUILD_COMMIT, branch: BUILD_BRANCH, subject: BUILD_SUBJECT, builtAt: BUILD_AT }, null, 2),
        {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
            "cdn-cache-control": "no-store",
            "cloudflare-cdn-cache-control": "no-store",
          },
        },
      );
    }

    /* `/terms` و`/privacy` مستندات مش شاشات: الرد لازم يبقى HTML كامل بالنص
       نفسه. أي حد بيقرا الموقع من غير JavaScript (زاحف، مراجع متجر، متصفح
       بيحجب السكربتات) كان بيلاقي هيكل التطبيق الفاضي، والقبول اللي على صفحة
       فاضية مش قبول. الشاشة اللي جوه التطبيق بتقرا نفس المصدر، فالاتنين
       مايقدروش يقولوا كلام مختلف. */
    const legalPage = legalDocumentResponse(url.pathname, SUCCESSOR, request.method);
    if (legalPage) return legalPage;

    if (env.ASSETS) {
      /* The shell is fetched under a key that changes on every deploy: the
         asset layer kept answering HIT with the previous build's HTML for
         minutes after a deploy, and no header on our side could stop it. A real
         file (a hashed bundle, an icon) is fetched exactly as asked. */
      /* The shell is fetched exactly as asked. An earlier attempt fetched it
         under a `?build=` key to dodge the edge cache; the asset layer answered
         that URL with a 307 to itself, and the site became a redirect loop for
         everyone. The cache is dealt with by headers and by carrying the last
         build's chunks, never by moving the visitor. */
      /* The service worker and the manifest decide which build a returning
         visitor runs: an edge-cached copy pins him to an old worker forever. */
      if (url.pathname === "/sw.js" || url.pathname === "/manifest.webmanifest") {
        const res = await env.ASSETS.fetch(request);
        const headers = new Headers(res.headers);
        headers.set("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
        headers.set("cdn-cache-control", "no-store");
        headers.set("cloudflare-cdn-cache-control", "no-store");
        return new Response(res.body, { status: res.status, headers });
      }
      const assetRes = await env.ASSETS.fetch(request);
      // A hashed file that no longer exists must be a real 404. The assets
      // binding answers an unknown /assets/* path with index.html, and a module
      // script served as text/html is refused by the browser: the app never
      // boots and the student gets an empty page. A 404 lets the client notice
      // the stale build and reload once onto the current one.
      if (url.pathname.startsWith("/assets/") && assetRes.headers.get("content-type")?.includes("text/html")) {
        return new Response("", { status: 404, headers: { "cache-control": "no-store" } });
      }
      // The HTML shell itself must never be reused across deploys: it names the
      // exact hashed bundles for this build.
      if ((assetRes.headers.get("content-type") ?? "").includes("text/html")) {
        const headers = new Headers(assetRes.headers);
        /* The shell names this build's hashed bundles, so a cached copy serves
           an old app after a deploy. `cache-control: no-store` alone was not
           enough: Cloudflare's edge reads its own header first, and it was still
           answering HIT with a previous bundle. All three are set. */
        headers.set("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
        headers.set("cdn-cache-control", "no-store");
        headers.set("cloudflare-cdn-cache-control", "no-store");
        headers.set("pragma", "no-cache");
        headers.set("expires", "0");
        const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : url.pathname;
        const known = SPA_ROUTES.has(path);
        /* The old address is retired: a device there can be pinned to a service
           worker that answers navigations from its own cache, so it may never
           run this code again. A browser that does reach the server is moved to
           the new address, which has no worker and no cache. Same build, same
           bindings: only the host changes. */
        if (url.hostname === RETIRED_HOST) {
          const html = await assetRes.text();
          const moved = html.replace(
            "<head>",
            `<head>\n    <meta http-equiv="refresh" content="0;url=${SUCCESSOR}${path}${url.search}">`,
          );
          return new Response(moved, { status: known ? assetRes.status : 404, headers });
        }
        return new Response(assetRes.body, { status: known ? assetRes.status : 404, headers });
      }
      return assetRes;
    }
    return new Response("SIE Worker running", { status: 200 });
  },
};
