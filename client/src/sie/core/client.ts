import { isDemoMode } from "./demo";
import { bootstrapDecision, classifyError, type ErrorKind, type Failure } from "./errorKind";
import type {
  CapOption,
  Comparison,
  CoreBootstrapSnapshot,
  MissCause,
  PlanIntensity,
  PlanMode,
  StudyWindow,
} from "@core/types";

const LAST_KNOWN_KEY = "sie-last-known-snapshot";

export interface CoreApiClient {
  getBootstrap(scenario?: string): Promise<CoreBootstrapSnapshot>;
  completeNode(nodeId: string, idempotencyKey: string, actualMin?: number): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>;
  toggleMethodStep(nodeId: string, stepId: string, done: boolean, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  setNodeMethod(nodeId: string, methodId: string, idempotencyKey: string, variant?: "full" | "quick"): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>;
  checkinEnergy(level: 1 | 2 | 3, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  listMethods(): Promise<{ libraryVersion: number; methods: MethodRow[]; custom: CustomMethodRow[] }>;
  saveCustomMethod(
    input: { id?: string; nameAr: string; steps: { label: string; hint?: string; minutes?: number }[]; subjectKinds?: string[]; nodeKinds?: string[] },
    idempotencyKey: string,
  ): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null; methodId: string }>;
  deleteCustomMethod(methodId: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  draftMethod(input: { descriptionAr?: string; subjectName?: string; minutes?: number; nodeKind?: string }): Promise<MethodDraft>;
  setExamDate(examId: string, date: string | null, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  reopenNode(nodeId: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  markMissedOrNotUnderstood(nodeId: string, cause: MissCause, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null; question: CoreBootstrapSnapshot["pendingQuestion"] }>;
  rescheduleNode(nodeId: string, targetDate: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  undoChange(changeId: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  getComparison(nodeId: string, scenario?: string): Promise<Comparison>;
  answerQuestion(questionId: string, choiceId: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>;
  submitInterview(answers: Record<string, string>, completed: boolean, step: number, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  saveOnboarding(profile: Record<string, unknown>, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot; profile: unknown }>;
  saveOnboardingDraft(draft: Record<string, unknown>): Promise<{ saved: boolean; step: number | null }>;
  readOnboardingDraft(): Promise<{ draft: Record<string, unknown> | null }>;
  resetOnboarding(): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  updateSettings(patch: { mode?: PlanMode; capMin?: CapOption; intensity?: PlanIntensity; studyWindow?: StudyWindow; teacherChoice?: { subjectId: string; teacherName: string } }, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>;
  clearMemoryItem(memoryId: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  addTask(input: { title: string; subjectId: string; minutes: number; date: string; lessonId?: string | null }, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  renameTask(nodeId: string, title: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  moveTask(nodeId: string, date: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  deleteTask(nodeId: string, idempotencyKey: string): Promise<{ snapshot: CoreBootstrapSnapshot }>;
  setDevScenario(scenario: string): Promise<CoreBootstrapSnapshot>;
}

/**
 * فشل الطلب بشكل تفهمه الشاشة: النوع، والرسالة بالعامية، ونص الزرار.
 * الشاشة مش بتحتاج تعرف كود HTTP ولا تقرأ نص الخطأ.
 */
export class ApiFailureError extends Error {
  readonly kind: ErrorKind;
  readonly action: string;
  readonly canShowCached: boolean;
  readonly autoRetry: boolean;

  constructor(failure: Failure) {
    super(failure.message);
    this.name = "ApiFailureError";
    this.kind = failure.kind;
    this.action = failure.action;
    this.canShowCached = failure.canShowCached;
    this.autoRetry = failure.autoRetry;
  }
}

/** تفاصيل الفشل لو الخطأ من النوع اللي بنصنّفه، وإلا `null`. */
export function failureOf(err: unknown): Failure | null {
  if (!(err instanceof ApiFailureError)) return null;
  return {
    kind: err.kind,
    message: err.message,
    action: err.action,
    canShowCached: err.canShowCached,
    autoRetry: err.autoRetry,
  };
}

/* The account the cached plan was fetched for. Read from the same key the auth
   layer writes, without importing it: the auth layer is what calls this module. */
function cachedSnapshotOwner(): string | null {
  try {
    const raw = localStorage.getItem("sie-last-viewer");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string | null };
    return parsed?.userId ?? null;
  } catch {
    return null;
  }
}

export function saveLastKnownSnapshot(snap: CoreBootstrapSnapshot): void {
  try {
    localStorage.setItem(
      LAST_KNOWN_KEY,
      JSON.stringify({
        ...snap,
        plan: { ...snap.plan, lastKnown: true },
        /* Stamped so a reload cannot hand one student's plan to another. A
           visitor's own plan (no account yet) carries no owner and stays. */
        owner: snap.viewer?.userId ?? cachedSnapshotOwner(),
      }),
    );
  } catch {
    /* ignore storage error */
  }
}

export function loadLastKnownSnapshot(): CoreBootstrapSnapshot | null {
  try {
    const raw = localStorage.getItem(LAST_KNOWN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CoreBootstrapSnapshot & { owner?: string | null };
    const owner = parsed.owner ?? null;
    const current = cachedSnapshotOwner();
    /* Someone else's plan, or a plan with nobody signed in: not this student's
       to see. The screen asks the server instead of showing a stranger's week. */
    if (owner && owner !== current) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Drops the cached plan. Called when the account behind the device changes. */
export function forgetLastKnownSnapshot(): void {
  try {
    localStorage.removeItem(LAST_KNOWN_KEY);
  } catch {
    /* ignore */
  }
}

/* The demo has no server to write to, so what this device marks stays here:
   a small map from day to the nodes it finished. Every snapshot the server
   sends is read through it, so a reload shows the same work done instead of
   throwing it away. */
const DEMO_PROGRESS_KEY = "sie-demo-progress";

type DemoProgress = Record<string, Record<string, "done">>;

function readDemoProgress(): DemoProgress {
  try {
    const raw = localStorage.getItem(DEMO_PROGRESS_KEY);
    const parsed = raw ? (JSON.parse(raw) as DemoProgress) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeDemoProgress(progress: DemoProgress): void {
  try {
    localStorage.setItem(DEMO_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: the demo still runs, it just forgets on reload */
  }
}

function demoDayOf(snap: CoreBootstrapSnapshot): string {
  return snap.todayIso || snap.plan?.days?.[0]?.date || "";
}

function markDemoNode(snap: CoreBootstrapSnapshot, nodeId: string, done: boolean): void {
  const day = demoDayOf(snap);
  if (!day) return;
  const progress = readDemoProgress();
  const forDay = { ...(progress[day] ?? {}) };
  if (done) forDay[nodeId] = "done";
  else delete forDay[nodeId];
  progress[day] = forDay;
  writeDemoProgress(progress);
}

/** One row of the method library, as GET /methods returns it. */
export type MethodRow = {
  id: string;
  nameAr: string;
  nameEn?: string;
  author?: string;
  evidence?: string;
  whenToUse?: string;
  sourceShort?: string;
  avoidWhenAr?: string;
  stepsCount?: { full: number; quick: number };
  baseMinutes: number;
  quickMinutes?: number;
  subjectKinds: string[];
  nodeKinds: string[];
  energyCost: number;
  stepCount: number;
  quickStepCount?: number;
  isCustom?: boolean;
};

/** A method he wrote himself, as GET /methods returns it under `custom`. */
export type CustomMethodRow = {
  id: string;
  nameAr: string;
  steps: { order: number; label: string; hint: string; minutes: number }[];
  stepCount: number;
  minutes: number;
  subjectKinds: string[];
  nodeKinds: string[];
  isCustom: true;
  updatedAt: string;
};

/** What the draft endpoint answers: his words, already in steps. */
export type MethodDraft = {
  nameAr: string;
  steps: { label: string; hint?: string; minutes?: number }[];
  generatedBy: "ai" | "local" | "library";
  basedOn?: string;
};

/** Put this device's own marks back on top of a snapshot the server sent. */
export function applyDemoProgress(snap: CoreBootstrapSnapshot): CoreBootstrapSnapshot {
  if (!isDemoMode()) return snap;
  const day = demoDayOf(snap);
  const marks = readDemoProgress()[day];
  if (!day || !marks || Object.keys(marks).length === 0) return snap;
  return {
    ...snap,
    plan: {
      ...snap.plan,
      days: snap.plan.days.map((planDay) =>
        planDay.date !== day
          ? planDay
          : { ...planDay, nodes: planDay.nodes.map((node) => (marks[node.id] ? { ...node, status: "done" as const } : node)) },
      ),
    },
  };
}

export function readDevQueryParam(name: "scenario" | "state"): string | undefined {
  if (typeof window === "undefined") return undefined;
  const params = new URLSearchParams(window.location.search);
  const val = params.get(name)?.trim() || undefined;
  if (!val) return undefined;
  // ?scenario= and ?state= are dev/QA hooks allowed in DEV or local QA loopback
  const isLocal = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  if (import.meta.env.DEV || isLocal) return val;
  return undefined;
}

function buildUrl(path: string, scenario?: string): string {
  const sc = scenario ?? readDevQueryParam("scenario");
  const params: string[] = [];
  if (sc) params.push(`scenario=${encodeURIComponent(sc)}`);
  /* The demo asks for its own plan on every read, so the answer never depends
     on a cookie the browser might drop. */
  if (isDemoMode()) params.push("demo=1");
  /* A test account can read the plan as of another day; the server refuses
     everyone else, so forwarding it is not a permission. */
  const asOf = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("asOf") : null;
  if (asOf && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(asOf)) params.push(`asOf=${asOf}`);
  if (params.length === 0) return `/api/core${path}`;
  const join = path.includes("?") ? "&" : "?";
  return `/api/core${path}${join}${params.join("&")}`;
}

/**
 * In the demo the browser is the whole database. A change is applied to the
 * copy of the plan kept on this device and the server is never called, so the
 * visitor sees the app answer him and nothing he does can reach a real
 * student's account. Every answer has the shape that call returns, because the
 * screens above it do not know they are in a demo.
 */
function demoAnswer<T>(path: string): T {
  const snapshot = loadLastKnownSnapshot();
  if (!snapshot) return { snapshot: null, change: null } as unknown as T;

  if (/\/onboarding\/draft$/.test(path)) return { saved: true, step: null } as unknown as T;
  if (/\/dev\/scenario$/.test(path)) return snapshot as unknown as T;

  const done = /\/plan\/nodes\/([^/]+)\/complete$/.exec(path);
  if (done && snapshot.plan?.days?.[0]) {
    const nodeId = decodeURIComponent(done[1]);
    const nodes = snapshot.plan.days[0].nodes.map((node) =>
      node.id === nodeId ? { ...node, status: "done" as const } : node,
    );
    const next: CoreBootstrapSnapshot = {
      ...snapshot,
      plan: {
        ...snapshot.plan,
        days: [{ ...snapshot.plan.days[0], nodes }, ...snapshot.plan.days.slice(1)],
      },
    };
    // Kept here, on this device, and nowhere else: the demo leaves no trace.
    markDemoNode(snapshot, nodeId, true);
    saveLastKnownSnapshot(next);
    return { snapshot: next, change: null } as unknown as T;
  }

  const reopen = /\/plan\/nodes\/([^/]+)\/reopen$/.exec(path);
  if (reopen && snapshot.plan?.days?.[0]) {
    const nodeId = decodeURIComponent(reopen[1]);
    markDemoNode(snapshot, nodeId, false);
    const nodes = snapshot.plan.days[0].nodes.map((node) =>
      node.id === nodeId ? { ...node, status: "upcoming" as const } : node,
    );
    const next: CoreBootstrapSnapshot = {
      ...snapshot,
      plan: {
        ...snapshot.plan,
        days: [{ ...snapshot.plan.days[0], nodes }, ...snapshot.plan.days.slice(1)],
      },
    };
    saveLastKnownSnapshot(next);
    return { snapshot: next } as unknown as T;
  }

  if (/\/events$/.test(path)) {
    return { snapshot, change: null, question: null } as unknown as T;
  }
  return { snapshot, change: null } as unknown as T;
}

/**
 * Did the request never reach the server, as opposed to the server answering
 * with a refusal? Only the first case is allowed to fall back to the plan saved on
 * this device: a 401 or a 500 is the server's own answer and must be shown.
 */
function isUnreachableServer(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const message = err instanceof Error ? err.message : "";
  return /failed to fetch|networkerror|load failed|fetch failed|نوصل للسيرفر/i.test(message);
}

/* Every call to the plan has a ceiling. Without one a request that never
   answers leaves the screen on its skeleton forever, with no error, no failed
   request and nothing the student can do about it. Twelve seconds is far more
   than a healthy call needs (the live ones answer in 0.1–0.3s) and short enough
   that a stuck one turns into a real error the screen can show. */
const API_TIMEOUT_MS = 15_000;
/* The plan is the biggest answer the app asks for, and on a slow mobile line it
   is the one that needs the most room: forty-five seconds, not thirty. */
/* الخطة ٨ ثواني مش ٤٥: طلب معلّق بيخلي الطالب قدام skeleton أبدي،
   والرسالة بعد ٨ ثواني أرحم من ٤٥. */
const BOOTSTRAP_TIMEOUT_MS = 15_000;

function timeoutSignal(ms = API_TIMEOUT_MS): AbortSignal | undefined {
  try {
    return AbortSignal.timeout(ms);
  } catch {
    return undefined;
  }
}

/** طلب الخطة اللي بدأ من الـHTML قبل الباندل: بياخده أول كومبوننت يطلبه. */
function takeEarlyBootstrap(): Promise<CoreBootstrapSnapshot | null> | null {
  const w = window as unknown as { __sieBoot?: Promise<unknown> | null };
  const pending = w.__sieBoot;
  if (!pending) return null;
  w.__sieBoot = null;
  /* الطلب اللي بدأ من الـHTML ممكن يعلّق من غير ما يفشل (شبكة بتقطع في نص
     الطلب). من غير مهلة هنا، الشاشة تفضل skeleton للأبد — وده أسوأ من رسالة
     خطأ. بعد ٨ ثواني بنعتبرها فشل ونقول للطالب. */
  const deadline = new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000));
  return Promise.race([
    pending.then((value) => {
      const body = value as { snapshot?: CoreBootstrapSnapshot } | null;
      if (!body) return null;
      return (body.snapshot ?? (body as CoreBootstrapSnapshot)) || null;
    }),
    deadline,
  ]);
}

function isTimeout(err: unknown): boolean {
  return (
    err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

/* بعد أي كتابة، أول bootstrap لازم ييجي من السيرفر مش من الكاش: الكاش في
   الميموري جوه الـisolate، وكتابة من isolate تاني مش بتوصله. */
let wroteSinceBootstrap = false;

async function reqJson<T>(path: string, init?: RequestInit, scenario?: string): Promise<T> {
  /* A ticked step, a chosen method and today's energy are the student's own
     record, so even the demo keeps them on the server: the guest store is
     per-device anyway, and a reload must not undo them. */
  const writesThrough = /\/(steps\/[^/]+\/toggle|method|energy-checkin)$/.test(path);
  if (isDemoMode() && (init?.method ?? "GET").toUpperCase() !== "GET" && !writesThrough) {
    return demoAnswer<T>(path);
  }
  const method = (init?.method ?? "GET").toUpperCase();
  const isBootstrap = /\/bootstrap$/.test(path) && method === "GET";
  const freshAfterWrite = isBootstrap && wroteSinceBootstrap;
  if (method !== "GET") wroteSinceBootstrap = true;
  if (isBootstrap) wroteSinceBootstrap = false;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, scenario), {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(freshAfterWrite ? { "x-sie-after-write": "1" } : {}),
        ...(init?.headers ?? {}),
      },
      signal: timeoutSignal(/\/bootstrap$/.test(path) ? BOOTSTRAP_TIMEOUT_MS : API_TIMEOUT_MS),
      ...init,
    });
  } catch (err) {
    // A timeout and a dead connection are the same thing to the student: the
    // server did not answer. Both become the sentence the screens already use,
    // and both let the plan saved on this device stand in.
    if (isTimeout(err) || err instanceof TypeError) {
      /* The screen shows what failed: the request's own path, so a repeat is
         diagnosable without the console. A timeout is a `TypeError` with
         status 0 on purpose: the server never answered, which is the same
         thing to the student as no connection, and it is what lets the plan
         saved on this device stand in. */
      const detail = `الطلب: ${path} · محاولة ${new Date().toLocaleTimeString("ar-EG")}`;
      const timeoutErr = new TypeError(`مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني|${detail}`);
      (timeoutErr as { status?: number }).status = 0;
      throw timeoutErr;
    }
    throw err;
  }
  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("استجابة غير صالحة من الخادم");
  }
  if (!res.ok) {
    const msg =
      typeof parsed === "object" && parsed !== null && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `خطأ ${res.status}`;
    /* الكود بيروح مع الخطأ، وإلا كل فشل بيبقى شبه التاني ومفيش تصنيف. */
    const httpErr = new Error(msg);
    (httpErr as { status?: number }).status = res.status;
    throw httpErr;
  }
  return parsed as T;
}

export const coreApiClient: CoreApiClient = {
  async getBootstrap(scenario) {
    const forcedState = readDevQueryParam("state");
    if (forcedState === "error") {
      throw new Error("تعذّر الاتصال مؤقتًا");
    }
    if (forcedState === "offline") {
      const cached = loadLastKnownSnapshot();
      if (cached) return { ...cached, plan: { ...cached.plan, lastKnown: true } };
      throw new Error("أنت غير متصل حاليًا");
    }
    try {
      /* الطلب اللي بدأ من الـHTML (لو موجود) بيتاخد مرة واحدة بس، وبعده
         المسار العادي. أي كتابة بتتخطّاه زي ما بتتخطى الكاش. */
      /* الطلب اللي بدأ من الـHTML: لو خلص بناخده، ولو عدّت مهلته بنقول
         للطالب على طول — إعادة الطلب هنا كانت بتضاعف الانتظار (٨+٨). */
      const early = takeEarlyBootstrap();
      let body: CoreBootstrapSnapshot | null = null;
      if (early) {
        body = await early;
        if (!body) {
          console.error("[boot] bootstrap did not answer within 15s");
          throw new Error("مش قادرين نحمّل الخطة دلوقتي — جرّب تاني");
        }
      } else {
        try {
          body = await reqJson<CoreBootstrapSnapshot>("/bootstrap", { method: "GET" }, scenario);
        } catch (firstErr) {
          /* محاولة تانية واحدة على الشبكة البطيئة أو ٥xx — مش على ٤xx. */
          const status = (firstErr as { status?: number }).status ?? 0;
          console.error("[boot] bootstrap failed", status || firstErr);
          /* Only an unreachable server or a 5xx is worth a second ask. A 401 or
             a 404 is the server's own answer and repeating it just wastes the
             student's time. One retry, a second apart. */
          if (status !== 0 && status < 500) throw firstErr;
          await new Promise((r) => setTimeout(r, 1000));
          body = await reqJson<CoreBootstrapSnapshot>("/bootstrap", { method: "GET" }, scenario);
        }
      }
      const snap = applyDemoProgress(body);
      /* `plan.lastKnown` بييجي من السيرفر كمان، والبانر في `AppShell` كان
         بيتعلّق بيه — فطالب متصل كان بيقرا «مفيش اتصال بالنت — دي آخر نسخة
         محفوظة من خطتك». الحقل ده معناه هنا حاجة واحدة بس: الرد ده جه من كاش
         الجهاز (المسارين فوق). أي رد ناجح من السيرفر بيصفّره، والخطة نفسها
         ما بتتغيّرش. */
      if (snap.plan) snap.plan.lastKnown = false;
      saveLastKnownSnapshot(snap);
      return snap;
    } catch (err) {
      /* A session that the server no longer accepts is not a network problem:
         retrying it is what turns a stale cookie into a dead screen. Clear it
         and send him to sign in, once. */
      if ((err as { status?: number }).status === 401) {
        /* الكوكي `sie_auth` HttpOnly: مفيش سكربت يقدر يمسحه، والكود هنا كان
           بيمسح اسم مالوش وجود (`sie_session`) فالكوكي الميت بيفضل مكانه —
           وكل تحميل بعده بيرد ٤٠١ ويرجّع لنفس الشاشة، وده اللي كان بيلفّ
           الطالب في حلقة. المسح بقى من السيرفر: `/auth/logout` بيرد
           `Set-Cookie: sie_auth=; Max-Age=0`. */
        try {
          await fetch(buildUrl("/auth/logout"), { method: "POST", credentials: "include" });
        } catch {
          /* حتى لو المسح فشل، الرحلة تروح للترحيب مرة واحدة: تحميل ميت واحد
             أهون من حلقة. */
        }
        if (!location.pathname.startsWith("/welcome")) location.assign("/welcome?expired=1");
        throw err;
      }
      // The app opens from the home screen with no network, so an unreachable
      // server is the normal case there, not an error to show. navigator.onLine
      // is not enough on its own: it stays true on a captive portal or a dead
      // connection, which is exactly when the saved plan is all there is.
      /* النسخة المحفوظة في `offline` بس. ٤٢٩ و٥xx معناهم إن السيرفر رد،
         وعرض خطة قديمة وقتها بيخلي الطالب يشتغل على خطة مش خطته. */
      const online = typeof navigator === "undefined" ? true : navigator.onLine;
      const kind = classifyError(err, online);
      const cached = loadLastKnownSnapshot();
      const { useCached, failure } = bootstrapDecision(kind, Boolean(cached));
      if (useCached && cached) return { ...cached, plan: { ...cached.plan, lastKnown: true } };
      throw new ApiFailureError(failure);
    }
  },

  async setExamDate(examId, date, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      `/exams/${encodeURIComponent(examId)}/date`,
      { method: "POST", body: JSON.stringify({ date, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async completeNode(nodeId, idempotencyKey, actualMin) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>(
      `/plan/nodes/${encodeURIComponent(nodeId)}/complete`,
      /* A task with no real duration sends no duration at all: `actualMin: 0`
         was rejected by the server (>=1) and the student saw a success message
         over a failed save. */
      {
        method: "POST",
        body: JSON.stringify(actualMin && actualMin > 0 ? { idempotencyKey, actualMin } : { idempotencyKey }),
      },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async reopenNode(nodeId, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      `/plan/nodes/${encodeURIComponent(nodeId)}/reopen`,
      { method: "POST", body: JSON.stringify({ idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  /* ---- the method layer: his ticks, his method, his energy ---- */
  async toggleMethodStep(nodeId, stepId, done, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      `/nodes/${encodeURIComponent(nodeId)}/steps/${encodeURIComponent(stepId)}/toggle`,
      { method: "POST", body: JSON.stringify({ done, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async setNodeMethod(nodeId, methodId, idempotencyKey, variant) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>(
      `/nodes/${encodeURIComponent(nodeId)}/method`,
      { method: "POST", body: JSON.stringify(variant ? { methodId, idempotencyKey, variant } : { methodId, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async checkinEnergy(level, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      "/energy-checkin",
      { method: "POST", body: JSON.stringify({ level, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async listMethods() {
    return reqJson<{ libraryVersion: number; methods: MethodRow[]; custom: CustomMethodRow[] }>("/methods");
  },

  async saveCustomMethod(input, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null; methodId: string }>(
      "/methods/custom",
      { method: "POST", body: JSON.stringify({ ...input, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async deleteCustomMethod(methodId) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      `/methods/custom/${encodeURIComponent(methodId)}`,
      { method: "DELETE" },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async draftMethod(input) {
    return reqJson<MethodDraft>("/methods/draft", { method: "POST", body: JSON.stringify(input) });
  },

  async markMissedOrNotUnderstood(nodeId, cause, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null; question: CoreBootstrapSnapshot["pendingQuestion"] }>(
      "/events",
      {
        method: "POST",
        body: JSON.stringify({
          type: "plan.missed",
          idempotencyKey,
          payload: { nodeId, cause },
        }),
      },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async rescheduleNode(nodeId, targetDate, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      "/events",
      {
        method: "POST",
        body: JSON.stringify({
          type: "student.rescheduled",
          idempotencyKey,
          payload: { nodeId, targetDate },
        }),
      },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async undoChange(changeId, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      "/plan/undo",
      { method: "POST", body: JSON.stringify({ changeId, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async getComparison(nodeId, scenario) {
    return reqJson<Comparison>(`/nodes/${encodeURIComponent(nodeId)}/why`, { method: "GET" }, scenario);
  },

  async answerQuestion(questionId, choiceId, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>(
      `/questions/${encodeURIComponent(questionId)}/answer`,
      { method: "POST", body: JSON.stringify({ choiceId, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async saveOnboarding(profile, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; profile: unknown }>("/onboarding", {
      method: "POST",
      body: JSON.stringify({ profile, idempotencyKey }),
    });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async saveOnboardingDraft(draft) {
    return reqJson<{ saved: boolean; step: number | null }>("/onboarding/draft", {
      method: "POST",
      /* آخر زرار في الأونبوردنج ميقفش شغال للأبد: نداء عالق بيتحوّل لفشل
         بعد ٨ ثواني، والشاشة بتقول للطالب «جرّب تاني» بدل زرار دوّار أبدي. */
      signal: timeoutSignal(8_000),
      body: JSON.stringify({ draft }),
    });
  },

  async resetOnboarding() {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>("/onboarding/reset", { method: "POST", body: "{}" });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async readOnboardingDraft() {
    return reqJson<{ draft: Record<string, unknown> | null }>("/onboarding/draft");
  },

  async submitInterview(answers, completed, step, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      "/interview/answers",
      { method: "POST", body: JSON.stringify({ answers, completed, step, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async updateSettings(patch, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot; change: CoreBootstrapSnapshot["changes"][number] | null }>(
      "/settings",
      { method: "POST", body: JSON.stringify({ ...patch, idempotencyKey }) },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async clearMemoryItem(memoryId) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>(
      `/memory/${encodeURIComponent(memoryId)}`,
      { method: "DELETE" },
    );
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async addTask(input, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>("/events", {
      method: "POST",
      body: JSON.stringify({ type: "student.task_added", idempotencyKey, payload: input }),
    });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async renameTask(nodeId, title, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>("/events", {
      method: "POST",
      body: JSON.stringify({ type: "student.task_renamed", idempotencyKey, payload: { nodeId, title } }),
    });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async moveTask(nodeId, date, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>("/events", {
      method: "POST",
      body: JSON.stringify({ type: "student.task_moved", idempotencyKey, payload: { nodeId, date } }),
    });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async deleteTask(nodeId, idempotencyKey) {
    const res = await reqJson<{ snapshot: CoreBootstrapSnapshot }>("/events", {
      method: "POST",
      body: JSON.stringify({ type: "student.task_deleted", idempotencyKey, payload: { nodeId } }),
    });
    saveLastKnownSnapshot(res.snapshot);
    return res;
  },

  async setDevScenario(scenario) {
    const snap = await reqJson<CoreBootstrapSnapshot>(
      "/scenario",
      { method: "POST", body: JSON.stringify({ scenario }) },
      scenario,
    );
    saveLastKnownSnapshot(snap);
    return snap;
  },
};
