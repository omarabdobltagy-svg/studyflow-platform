import { CATALOG_LESSONS, CATALOG_SUBJECTS, CATALOG_TEACHERS } from "./catalog";
import { METHODS, METHOD_LIBRARY_VERSION } from "./ai/methods";
import { CUSTOM_METHOD_CAP, aiDraftSteps, customTotalMinutes, draftFromLibrarySteps, draftStepsFromText, normalizeCustomSteps } from "./ai/custom";
import { getMethod as getLibraryMethod, pickMethodId } from "./ai/methods";
import { DEFAULT_AI_MODEL } from "./ai";
import {
  CoreBoundaryError,
  applyCoreEvent,
  computeBootstrapSnapshot,
  rollStateToToday,
  applyGradedProgress,
  stampTodayFocus,
  repairExamDates,
  stampStudyWindow,
  refreshEffectiveCap,
  applyStartedProgress,
  applyStatedProgress,
  migrateCurriculum,
  seedStarterPlan,
  pruneUncapturedProgress,
  switchSettingsAndReplan,
  undoDecisionById,
  completionClaim,
  materializeManualTasks,
} from "./engine";
import { MAX_SILENT_STEPS, appendLog, movedSteps } from "./agent";
import { cairoTodayIso, createScenarioState, type ScenarioId } from "./scenarios";
import { addDaysIso, arNum } from "./planner";
import { computeFollowThrough, weekStartOf } from "./followthrough";
import { FOCUS_SYSTEMS, recommendFocus } from "./focus";
import type {
  AuthViewerInfo,
  CapOption,
  CoreState,
  NavDockPosition,
  PlanIntensity,
  PlanMode,
  StudyStyle,
  StudyWindow,
} from "./types";
import { parseCapOption } from "./types";

export interface CoreStateStore {
  load(studentKey: string): Promise<CoreState | null>;
  save(studentKey: string, state: CoreState): Promise<void>;
  /*
   * Drops one key. The guest draft needs it after a sign-up claims the work:
   * a device that kept the draft handed the next account the previous
   * student's plan. Optional so a store that only reads and writes still
   * satisfies the type.
   */
  clear?(studentKey: string): Promise<void>;
}

export interface CoreHttpRequest {
  method: string;
  path: string; // e.g. /api/core/bootstrap
  query: Record<string, string | undefined>;
  body: unknown;
  studentKey: string;
  viewer?: AuthViewerInfo;
  /** The visitor opened the demo: a full plan, and nothing may be written. */
  demo?: boolean;
  /** The platform's model, for the one place a method is drafted from his words. */
  aiRunner?: { run: (model: string, options: { messages: { role: "system" | "user"; content: string }[]; max_tokens?: number }) => Promise<unknown> } | null;
  aiModel?: string;
}

export interface CoreHttpResponse {
  status: number;
  body: unknown;
}

const VALID_SCENARIOS = new Set<string>([
  "normal",
  "empty",
  "dayDone",
  "unconfirmed",
  "backlog",
  "review_seen",
  "review_unseen",
  "exam10",
  "week_away",
  "unclear_announcement",
  "partial_interview",
  "mode_switch",
  "not_understood",
  "year_uncertain",
]);

export async function loadOrSeed(
  store: CoreStateStore,
  studentKey: string,
  scenarioParam?: string,
): Promise<CoreState> {
  if (scenarioParam && VALID_SCENARIOS.has(scenarioParam)) {
    const existing = await store.load(studentKey);
    if (existing && existing.scenarioName === scenarioParam) {
      return existing;
    }
    const fresh = createScenarioState(scenarioParam as ScenarioId);
    await store.save(studentKey, fresh);
    return fresh;
  }
  const existing = await store.load(studentKey);
  if (existing) {
    // A stored plan can predate the lesson list it was built against: the board
    // moved from the hand-written catalog to the official books, and a plan
    // built on the old one names lessons that are no longer there. Rebuild it
    // here, before anything reads it, so an existing student gets the new board
    // on his next load rather than only a fresh account getting it.
    // Progress that nothing can be shown for is dropped before the plan reads
    // it, so the plan resumes where he actually is and not where a seed said.
    const focusStamped = stampTodayFocus(existing);
    /* An unconfirmed exam date that drifted from its own catalogue is put back
       before the plan is rebuilt, so the exam marker lands on the right day. */
    const examsRepaired = repairExamDates(existing);
    const windowStamped = stampStudyWindow(existing);
    /* The budget the plan is built from is derived from the cap, the intensity
       and the window, so it is brought up to date before the plan reads it. */
    const capRefreshed = refreshEffectiveCap(existing);
    const graded = applyGradedProgress(existing);
    const { applied } = applyStatedProgress(existing);
    const started = applyStartedProgress(existing);
    const { pruned } = pruneUncapturedProgress(existing);
    // A dropped completion changes which lessons are still ahead, so the stored
    // plan has to be rebuilt against the corrected states rather than left to
    // resume from a lesson that was never done.
    if (
      pruned.length > 0 ||
      applied.length > 0 ||
      started.applied.length > 0 ||
      graded.applied.length > 0 ||
      focusStamped ||
      examsRepaired ||
      windowStamped ||
      capRefreshed
    )
      existing.curriculumVersion = "";
    const { migrated } = migrateCurriculum(existing);
    const { state, rolled } = rollStateToToday(existing, cairoTodayIso());
    /* First entry: the plan is built from the subjects and the minutes he has,
       and the interview becomes an offer on top of it instead of a wall. */
    const seeded = seedStarterPlan(state);
    if (rolled) {
      // A new day is the agent's own move: log it so it shows in «التغييرات».
      const before = (existing.currentPlan.days[0]?.nodes ?? []).map((n) => n.id);
      const after = (state.currentPlan.days[0]?.nodes ?? []).map((n) => n.id);
      const at = new Date().toISOString();
      state.agent = {
        lastRunAt: at,
        log: appendLog(state.agent?.log ?? [], {
          at,
          action: movedSteps(before, after) > MAX_SILENT_STEPS ? "propose_change" : "replan",
          before,
          after,
          why: "بدأ يوم جديد، فرتّبت خطة النهاردة من جديد",
        }),
      };
    }
    /* His own tasks are not the planner's inputs, so they are written back onto
       the days after the plan has been rebuilt for today. */
    materializeManualTasks(state);
    if (rolled || migrated || seeded || pruned.length > 0 || applied.length > 0 || graded.applied.length > 0 || focusStamped || examsRepaired || windowStamped || capRefreshed)
      await store.save(studentKey, state);
    return state;
  }
  /* زائر جديد بيبدأ فاضي: «normal» هي حالة عرض فيها محاضرات عمر ونشاطه،
     ولو بدأت بيها كل زائر، الحساب الجديد بيورث النشاط ده مع أول تسجيل. */
  /* ومش بنحفظها هنا. الحالة الفاضية بتتبني من نفس البذرة بنفس الشكل مع كل
     طلب، فحفظها مش بيحفظ حاجة — بس بيصدر كتابة لكل زائر جديد. والزائر الجديد
     بيبقى لكل طلب من غير كوكيز (sid جديد كل مرة)، فكل لمسة على أي راوت قراءة
     كانت بتكتب نسخة كاملة من الحالة في التخزين. أول كتابة حقيقية هي اللي
     بتحفظ. */
  return createScenarioState("empty");
}

export async function handleCoreHttp(
  req: CoreHttpRequest,
  store: CoreStateStore,
): Promise<CoreHttpResponse> {
  try {
    const path = req.path.replace(/^\/api\/core/, "") || "/";
    const method = req.method.toUpperCase();
    const scenarioQuery = req.query.scenario;

    /* The demo is read-only by construction, not by the client's good manners:
       whatever a visitor taps, nothing here writes to a store. */
    if (req.demo && method !== "GET" && method !== "HEAD") {
      return { status: 403, body: { demo: true, errorAr: "الوضع التجريبي للقراءة بس" } };
    }

    /* ?asOf=YYYY-MM-DD moves the clock for a test account, for reading only.
       The day it moves to carries whatever the days before it left undone, so
       the redistribution can be seen without waiting a day. Nothing here is
       saved: the state is cloned, the clone is read, the clone is thrown away. */
    const asOfRaw = typeof req.query.asOf === "string" ? req.query.asOf.trim() : "";
    const asOf = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(asOfRaw) ? asOfRaw : null;
    if (asOf) {
      if (method !== "GET" && method !== "HEAD") {
        return { status: 403, body: { errorAr: "asOf للقراءة بس" } };
      }
      if (!req.viewer?.testAccount) {
        return { status: 403, body: { errorAr: "asOf متاح لحسابات الاختبار بس" } };
      }
    }
    const readState = async () => {
      /* The demo is rebuilt from its own seed on every request: no stored state
         is read, so the plan cannot drift between a first visit and a reload,
         and nothing a visitor taps can move it. */
      const loaded = req.demo
        ? createScenarioState("normal")
        : await loadOrSeed(store, req.studentKey, scenarioQuery);
      if (!asOf || !loaded.currentPlan) return loaded;
      if (asOf <= loaded.todayIso) return loaded;
      if (!loaded.currentPlan.days.some((day) => day.date === asOf)) return loaded;
      /* The as-of day is the plan's own next day, built by the same roll that
         runs at midnight, so unfinished work is carried by one rule and not by a
         second copy of it that can drift from the real plan. Still a clone: the
         clone is read and thrown away, nothing is saved. */
      const view = structuredClone(loaded);
      return rollStateToToday(view, asOf).state;
    };

    // A single honest number about where this student is: how many of the
    // lessons in his own subjects he has actually finished. It is computed from
    // his state every time, never stored, so it can never drift from the plan.
    if (method === "GET" && path === "/position") {
      if (!req.viewer?.authenticated || !req.viewer.userId) {
        return { status: 200, body: { authenticated: false } };
      }
      const state = await readState();
      const enrolled = new Set(state.student.enrolledSubjectIds);
      let covered = 0;
      let total = 0;
      const subjects: Array<{ subjectId: string; nameAr: string; covered: number; total: number }> = [];
      for (const subject of CATALOG_SUBJECTS) {
        if (!enrolled.has(subject.id)) continue;
        const lessons = CATALOG_LESSONS.filter((lesson) => lesson.subjectId === subject.id);
        let subCovered = 0;
        for (const lesson of lessons) {
          if (completionClaim(state.lessonStates[lesson.id]) !== "none") subCovered += 1;
        }
        covered += subCovered;
        total += lessons.length;
        subjects.push({ subjectId: subject.id, nameAr: subject.nameAr, covered: subCovered, total: lessons.length });
      }
      return {
        status: 200,
        body: {
          authenticated: true,
          displayName: req.viewer.displayName ?? null,
          covered,
          total,
          subjects,
        },
      };
    }

    // His own words for the week. Written by him, never generated, and kept with
    // the week it belongs to so next Monday starts clean.
    if (method === "POST" && path === "/commitment") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const raw = (req.body as { text?: unknown } | undefined)?.text;
      const text = typeof raw === "string" ? raw.trim().slice(0, 280) : "";
      state.weeklyCommitment = text
        ? { text, weekStart: weekStartOf(state.todayIso), at: new Date().toISOString() }
        : null;
      await store.save(req.studentKey, state);
      return { status: 200, body: { ok: true, commitment: state.weeklyCommitment } };
    }

    // What focus system fits the item he is on right now, and why. Read only:
    // it answers with a rule and a sentence, and starts nothing.
    if (method === "GET" && path === "/focus") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const nodes = state.currentPlan.days[0]?.nodes ?? [];
      const requestedId = req.query.nodeId;
      const node = (requestedId ? nodes.find((n) => n.id === requestedId) : undefined) ?? nodes.find((n) => n.status !== "done");
      if (!node) return { status: 200, body: { recommendation: null } };
      const follow = computeFollowThrough(state);
      const recommendation = recommendFocus({
        title: node.title,
        kind: node.kind,
        estimateMinutes: node.estimatedMinutes,
        subjectName: node.subjectName,
        missedStreak: follow.missedStreak,
        capMinutes: state.student.effectiveCapMinutes ?? null,
      });
      return { status: 200, body: { nodeId: node.id, title: node.title, recommendation, systems: FOCUS_SYSTEMS } };
    }

    if (method === "GET" && (path === "/bootstrap" || path === "/plan")) {
      const state = await readState();
      const snap = computeBootstrapSnapshot(state, req.viewer);
      return { status: 200, body: path === "/plan" ? snap.plan : snap };
    }

    if (path === "/priority-weights") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      // The items are the ones the progress screen renders and the planner
      // weights: the children of each lecture, not the plan nodes.
      const itemsOf = (snapshot: ReturnType<typeof computeBootstrapSnapshot>) =>
        snapshot.progress.programLectures.units.flatMap((unit) =>
          unit.lectures.flatMap((lecture) =>
            lecture.children.map((child) => ({
              id: child.id,
              title: child.title,
              kind: child.kind,
              lecture: lecture.title ?? `محاضرة ${arNum(lecture.order)}`,
              lectureOrder: lecture.order,
              level: child.priority.level,
            })),
          ),
        );

      if (method === "GET") {
        const current = itemsOf(computeBootstrapSnapshot(state, req.viewer));
        const defaults = new Map(
          itemsOf(computeBootstrapSnapshot({ ...state, priorityWeights: {} }, req.viewer)).map((item) => [
            item.id,
            item.level,
          ]),
        );
        return {
          status: 200,
          body: {
            weights: state.priorityWeights ?? {},
            items: current.map((item) => ({
              ...item,
              currentLevel: item.level,
              defaultLevel: defaults.get(item.id) ?? item.level,
            })),
          },
        };
      }

      if (method === "POST") {
        // level: null removes the student's own weight, so the item goes back
        // to the plan's rule. He can always undo his own choice.
        const bodyObj = (req.body ?? {}) as { itemId?: string; level?: string | null };
        const itemId = bodyObj.itemId;
        const known = Boolean(itemId) && itemsOf(computeBootstrapSnapshot(state, req.viewer)).some(
          (item) => item.id === itemId,
        );
        if (!itemId || !known) {
          return { status: 400, body: { error: "البند مش موجود في محاضراتك" } };
        }
        const level = bodyObj.level;
        const nextWeights = { ...(state.priorityWeights ?? {}) };
        if (level === null) {
          delete nextWeights[itemId];
        } else if (level === "low" || level === "medium" || level === "high") {
          nextWeights[itemId] = level;
        } else {
          return { status: 400, body: { error: "الوزن لازم يكون منخفض أو متوسط أو عالي، أو null للمسح" } };
        }
        state.priorityWeights = nextWeights;
        await store.save(req.studentKey, state);
        return { status: 200, body: computeBootstrapSnapshot(state, req.viewer) };
      }
    }

    if (method === "GET" && path === "/decisions") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state, req.viewer).changes };
    }

    if (method === "GET" && path === "/curriculum/graph") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state, req.viewer).yearMap };
    }

    if (method === "GET" && path === "/memory") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state, req.viewer).settings.memory };
    }

    if (method === "GET" && path === "/onboarding") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: { profile: state.guestProfile ?? null } };
    }

    if (method === "POST" && path === "/onboarding/reset") {
      /* «ابدأ من جديد» asks the questions again, so the answers and the plan
         they produced go too. Completed lessons stay: the student re-answering
         the setup is not a claim that they never studied. */
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      state.onboardingDraft = null;
      state.guestProfile = null;
      state.currentPlan = { ...state.currentPlan, version: state.currentPlan.version + 1, days: [] };
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state, req.viewer) } };
    }

    if (path === "/onboarding/draft") {
      if (method === "GET") {
        const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
        return { status: 200, body: { draft: state.onboardingDraft ?? null } };
      }
      if (method === "POST") {
        const bodyObj = (req.body ?? {}) as { draft?: Record<string, unknown> };
        const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
        state.onboardingDraft = bodyObj.draft ?? null;
        await store.save(req.studentKey, state);
        return { status: 200, body: { saved: true, step: state.onboardingDraft?.step ?? null } };
      }
    }

    if (method === "POST" && path === "/onboarding") {
      const bodyObj = (req.body ?? {}) as {
        profile?: Record<string, unknown>;
        idempotencyKey?: string;
      };
      const profile = (bodyObj.profile ?? {}) as Record<string, unknown>;
      const subjectIds = Array.isArray(profile.subjectIds)
        ? (profile.subjectIds as string[]).filter((id) => CATALOG_SUBJECTS.some((s) => s.id === id))
        : [];
      if (subjectIds.length === 0) {
        return { status: 400, body: { error: "لا توجد مواد صالحة" } };
      }
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const teacherBySubject: Record<string, string> = {};
      const selections = (profile.teacherSelections ?? {}) as Record<string, unknown>;
      for (const [subjectId, value] of Object.entries(selections)) {
        if (typeof value !== "string") continue;
        const match = CATALOG_TEACHERS.find((t) => t.id === value && t.subjectId === subjectId);
        if (match) teacherBySubject[subjectId] = match.id;
      }
      /* If what the account held until now was the demo, the answers replace
         it: keeping the demo's lesson states is what made the canvas show the
         demo plan right after the student approved a plan built from their own
         answers. */
      const wasSeed = state.isSeed;
      if (state.isSeed) {
        state.lessonStates = {};
        state.evidences = [];
        state.decisions = [];
        state.questions = [];
        /* The demo plan's content is dropped, but the plan object itself
           stays: the replan reads its version, and a plan that was set to
           undefined made every guest who answered the questions before
           signing up crash on save (500) — his answers were never stored. */
        state.currentPlan = { ...state.currentPlan, days: [] };
      }
      state.student.enrolledSubjectIds = subjectIds;
      /* A teacher the student never picked is not his teacher: whatever came
         from the demo account goes, and only the choices in these answers stay.
         Without this every new account opened «المدرسين» and found teachers
         already there, with lectures it never watched. */
      if (wasSeed) state.student.teacherBySubject = {};
      state.student.teacherBySubject = { ...(state.student.teacherBySubject ?? {}), ...teacherBySubject };
      state.student.interviewCompleted = true;
      /* الوتيرة اللي اختارها بنفسه في «أيامك ووقتك» كانت بتتوه: الشاشة بتبعتها
         والخطة مابتعرفهاش، فالمولّد كان بيفترض سقفه هو اختياره. بنحفظها مع
         الإجابات عشان السنة كلها تتوزّع على الأيام اللي هو فعلاً بيدرس فيها. */
      const wantedDays = Number((profile as { studyDays?: unknown }).studyDays);
      if (Number.isFinite(wantedDays) && wantedDays >= 3 && wantedDays <= 7) {
        state.student.studyDaysPerWeek = Math.round(wantedDays);
      }
      const wantedMinutes = Number((profile as { dayMinutes?: unknown }).dayMinutes);
      if (Number.isFinite(wantedMinutes) && wantedMinutes >= 15 && wantedMinutes <= 480) {
        state.student.chosenDailyMinutes = Math.round(wantedMinutes);
      }
      // From here the plan is built from the student's own subjects and teachers,
      // so it is no longer demo content: the "بيانات تجريبية" mark comes off.
      state.isSeed = false;
      state.guestProfile = {
        studentName: typeof profile.studentName === "string" ? profile.studentName : null,
        phone: typeof profile.phone === "string" ? profile.phone : null,
        /* الجنس بييجي من سؤال الترحيب. أي قيمة غير m/f بتتسجل null — مفيش
           تخمين ومفيش قيمة افتراضية بتتكتب مكان الطالب. */
        gender: profile.gender === "m" || profile.gender === "f" ? profile.gender : null,
        age: typeof profile.age === "number" ? profile.age : null,
        systemId: (profile.systemId as string) ?? null,
        gradeYear: (profile.gradeYear as string) ?? null,
        trackId: (profile.trackId as string) ?? null,
        electiveSubjectIds: Array.isArray(profile.electiveSubjectIds) ? (profile.electiveSubjectIds as string[]) : [],
        subjectIds,
        courseModes: (profile.courseModes as Record<string, unknown>) ?? {},
        teacherSchedules: (profile.teacherSchedules as Record<string, unknown>) ?? {},
        teacherScheduleUnfixed: (profile.teacherScheduleUnfixed as Record<string, unknown>) ?? {},
        savedAt: new Date().toISOString(),
      };
      const res = switchSettingsAndReplan(
        state,
        { teacherBySubject },
        bodyObj.idempotencyKey || `onb_${Date.now()}`,
      );
      res.state.guestProfile = state.guestProfile;
      res.state.onboardingDraft = null;
      await store.save(req.studentKey, res.state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(res.state), profile: res.state.guestProfile } };
    }

    if (method === "GET" && path.startsWith("/nodes/") && path.endsWith("/why")) {
      const nodeId = decodeURIComponent(path.slice("/nodes/".length, -"/why".length));
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const snap = computeBootstrapSnapshot(state, req.viewer);
      const comp = snap.comparisons[nodeId];
      if (!comp) return { status: 404, body: { error: "المقارنة غير متاحة لهذه الخطوة" } };
      return { status: 200, body: comp };
    }

    if (method === "POST" && path === "/scenario") {
      const bodyObj = (req.body ?? {}) as { scenario?: string };
      const sc = bodyObj.scenario && VALID_SCENARIOS.has(bodyObj.scenario) ? (bodyObj.scenario as ScenarioId) : "normal";
      const fresh = createScenarioState(sc);
      await store.save(req.studentKey, fresh);
      return { status: 200, body: computeBootstrapSnapshot(fresh, req.viewer) };
    }

    if (method === "POST" && path === "/events") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, req.body);
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: {
          snapshot: computeBootstrapSnapshot(res.state, req.viewer),
          change: res.change ?? null,
          question: res.question ?? null,
          deduped: res.deduped,
        },
      };
    }

    if (method === "POST" && path.startsWith("/plan/nodes/") && path.endsWith("/complete")) {
      const nodeId = decodeURIComponent(path.slice("/plan/nodes/".length, -"/complete".length));
      const bodyObj = (req.body ?? {}) as { idempotencyKey?: string; actualMin?: number };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.completed",
        idempotencyKey: bodyObj.idempotencyKey || `complete_${nodeId}_${Date.now()}`,
        /* Optional: a completion is a fact about the task, not about a number
           we may not have. */
        payload: { nodeId, actualMin: typeof bodyObj.actualMin === "number" && bodyObj.actualMin >= 1 ? bodyObj.actualMin : undefined },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    if (method === "POST" && path.startsWith("/plan/nodes/") && path.endsWith("/reopen")) {
      const nodeId = decodeURIComponent(path.slice("/plan/nodes/".length, -"/reopen".length));
      const bodyObj = (req.body ?? {}) as { idempotencyKey?: string };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.node_reopened",
        idempotencyKey: bodyObj.idempotencyKey || `reopen_${nodeId}_${Date.now()}`,
        payload: { nodeId },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    /* ---- the method layer: pick a method, tick a step, say your energy ---- */
    if (method === "GET" && (path === "/methods" || path === "/methods/")) {
      const methodState = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const own = (methodState.customMethods ?? []).map((m) => ({
        id: m.id,
        nameAr: m.nameAr,
        steps: m.steps,
        stepCount: m.steps.length,
        minutes: customTotalMinutes(m),
        subjectKinds: m.subjectKinds,
        nodeKinds: m.nodeKinds,
        isCustom: true,
        updatedAt: m.updatedAt,
      }));
      return {
        status: 200,
        body: {
          libraryVersion: METHOD_LIBRARY_VERSION,
          custom: own,
          methods: METHODS.map((m) => ({
            id: m.id,
            nameAr: m.nameAr,
            nameEn: m.nameEn,
            author: m.author,
            evidence: m.evidence,
            whenToUse: m.whenToUse,
            sourceShort: m.sourceShort,
            baseMinutes: m.baseMinutes,
            quickMinutes: m.quickMinutes,
            subjectKinds: m.v5SubjectKinds ?? m.subjectKinds,
            avoidWhenAr: m.avoidWhenAr,
            stepsCount: m.stepsCount,
            nodeKinds: m.nodeKinds,
            energyCost: m.energyCost,
            stepCount: m.steps.length,
            quickStepCount: m.quickSteps.length,
            /* مصدر واحد للخطوات: نفس اللي اللوحة بتعرضه، عشان الشيت يعرف
               العدد قبل الاختيار بدل ما يخمّن. */
            steps: m.steps,
            quickSteps: m.quickSteps,
          })),
        },
      };
    }

    /* ---- طريقتك إنت: بيكتبها، بيحكيها، أو بيطلبها بضغطة ---- */
    if (method === "POST" && (path === "/methods/draft" || path === "/methods/draft/")) {
      const bodyObj = (req.body ?? {}) as {
        descriptionAr?: string;
        subjectName?: string;
        minutes?: number;
        nodeKind?: string;
      };
      const description = (bodyObj.descriptionAr ?? "").trim();
      const minutes = Math.min(120, Math.max(5, Math.round(Number(bodyObj.minutes) || 20)));
      const subjectName = (bodyObj.subjectName ?? "").trim();
      if (description.length >= 3) {
        const byModel = req.aiRunner
          ? await aiDraftSteps(req.aiRunner, req.aiModel || DEFAULT_AI_MODEL, { descriptionAr: description, minutes, subjectName })
          : null;
        if (byModel) {
          return { status: 200, body: { nameAr: byModel.nameAr, steps: byModel.steps, generatedBy: "ai" } };
        }
        const steps = draftStepsFromText(description, minutes);
        if (steps.length === 0) {
          return { status: 400, body: { errorAr: "مش قادر أطلع خطوات من الكلام ده — اكتبها إنت وأنا بحفظها" } };
        }
        return {
          status: 200,
          body: { nameAr: subjectName ? `طريقتك في ${subjectName}` : "طريقتك", steps, generatedBy: "local" },
        };
      }
      /* بضغطة: المادة والوقت ونوع الدرس، والمنصة تقترح من المكتبة */
      const nodeKind = bodyObj.nodeKind === "review" ? "review" : "lesson";
      const lib = getLibraryMethod(pickMethodId(subjectName, nodeKind as Parameters<typeof pickMethodId>[1]));
      if (!lib) return { status: 400, body: { errorAr: "محتاج مادة أو وقت الأول" } };
      return {
        status: 200,
        body: {
          nameAr: subjectName ? `طريقتك في ${subjectName}` : "طريقتك",
          steps: draftFromLibrarySteps(lib.steps, minutes),
          generatedBy: "library",
          basedOn: lib.nameAr,
        },
      };
    }

    if (method === "POST" && (path === "/methods/custom" || path === "/methods/custom/")) {
      const bodyObj = (req.body ?? {}) as {
        id?: string;
        nameAr?: string;
        steps?: { label?: string; hint?: string; minutes?: number }[];
        subjectKinds?: string[];
        nodeKinds?: string[];
        idempotencyKey?: string;
      };
      if (!normalizeCustomSteps(bodyObj.steps)) {
        return { status: 400, body: { errorAr: "الطريقة محتاجة خطوة واحدة على الأقل، وأربع خطوات بالكتير" } };
      }
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const list = state.customMethods ?? [];
      const editing = bodyObj.id && list.some((m) => m.id === bodyObj.id);
      if (!editing && list.length >= CUSTOM_METHOD_CAP) {
        return { status: 422, body: { errorAr: `عندك ${CUSTOM_METHOD_CAP} طريقة — امسح واحدة الأول` } };
      }
      const id = editing ? bodyObj.id! : `own_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
      const res = applyCoreEvent(state, {
        type: "student.custom_method_saved",
        idempotencyKey: bodyObj.idempotencyKey || `custom_${id}_${Date.now()}`,
        payload: {
          method: {
            id,
            nameAr: (bodyObj.nameAr ?? "").trim() || "طريقتي",
            steps: bodyObj.steps ?? [],
            subjectKinds: bodyObj.subjectKinds ?? [],
            nodeKinds: bodyObj.nodeKinds ?? [],
          },
        },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null, methodId: id },
      };
    }

    if (method === "DELETE" && path.startsWith("/methods/custom/")) {
      const methodId = decodeURIComponent(path.slice("/methods/custom/".length));
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.custom_method_deleted",
        idempotencyKey: `custom_del_${methodId}_${Date.now()}`,
        payload: { methodId },
      });
      await store.save(req.studentKey, res.state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null } };
    }

    if (method === "POST" && path.startsWith("/nodes/") && path.endsWith("/method")) {
      const nodeId = decodeURIComponent(path.slice("/nodes/".length, -"/method".length));
      const bodyObj = (req.body ?? {}) as { methodId?: string; variant?: "full" | "quick"; idempotencyKey?: string };
      if (!bodyObj.methodId) return { status: 400, body: { errorAr: "اختار طريقة الأول" } };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.method_chosen",
        idempotencyKey: bodyObj.idempotencyKey || `method_${nodeId}_${bodyObj.methodId}_${Date.now()}`,
        payload: { nodeId, methodId: bodyObj.methodId, variant: bodyObj.variant },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    if (method === "POST" && path.startsWith("/nodes/") && path.includes("/steps/") && path.endsWith("/toggle")) {
      const rest = path.slice("/nodes/".length, -"/toggle".length);
      const cut = rest.indexOf("/steps/");
      const nodeId = decodeURIComponent(rest.slice(0, cut));
      const stepId = decodeURIComponent(rest.slice(cut + "/steps/".length));
      const bodyObj = (req.body ?? {}) as { done?: boolean; idempotencyKey?: string };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.method_step_toggled",
        idempotencyKey: bodyObj.idempotencyKey || `step_${nodeId}_${stepId}_${bodyObj.done ? 1 : 0}_${Date.now()}`,
        payload: { nodeId, stepId, done: Boolean(bodyObj.done) },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer) },
      };
    }

    if (method === "POST" && (path === "/energy-checkin" || path === "/energy-checkin/")) {
      const bodyObj = (req.body ?? {}) as { level?: number; date?: string; idempotencyKey?: string };
      const level = Number(bodyObj.level);
      if (![1, 2, 3].includes(level)) return { status: 400, body: { errorAr: "الطاقة لازم ١ أو ٢ أو ٣" } };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.energy_checkin",
        idempotencyKey: bodyObj.idempotencyKey || `energy_${state.todayIso}_${level}_${Date.now()}`,
        payload: { level: level as 1 | 2 | 3, date: bodyObj.date },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer) },
      };
    }

    if (method === "POST" && path === "/plan/replan") {
      const bodyObj = (req.body ?? {}) as { idempotencyKey?: string; absentDate?: string; forceRebalance?: boolean };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      if (bodyObj.forceRebalance) {
        const seedOffsets = [-2, -1];
        for (const off of seedOffsets) {
          const dt = addDaysIso(state.todayIso, off);
          if (!state.recentAbsentDates.includes(dt)) {
            state.recentAbsentDates.push(dt);
          }
        }
      }
      const res = applyCoreEvent(state, {
        type: "student.absent",
        idempotencyKey: bodyObj.idempotencyKey || `replan_${Date.now()}`,
        payload: { date: bodyObj.absentDate || state.todayIso },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    if (method === "POST" && path === "/plan/undo") {
      const bodyObj = (req.body ?? {}) as { changeId?: string; idempotencyKey?: string };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const next = undoDecisionById(state, bodyObj.changeId, bodyObj.idempotencyKey || `undo_${Date.now()}`);
      await store.save(req.studentKey, next);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(next, req.viewer) } };
    }

    if (method === "POST" && path.startsWith("/lessons/") && path.endsWith("/toggle")) {
      const lessonId = decodeURIComponent(path.slice("/lessons/".length, -"/toggle".length));
      const bodyObj = (req.body ?? {}) as { completed?: boolean; idempotencyKey?: string };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.lesson_toggled",
        idempotencyKey: bodyObj.idempotencyKey || `lesson_toggle_${lessonId}_${Date.now()}`,
        payload: { lessonId, completed: bodyObj.completed !== false },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    if (method === "POST" && path === "/interview/answers") {
      const bodyObj = (req.body ?? {}) as {
        answers?: Record<string, string>;
        completed?: boolean;
        step?: number;
        idempotencyKey?: string;
      };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "interview.answered",
        idempotencyKey: bodyObj.idempotencyKey || `interview_${Date.now()}`,
        payload: {
          answers: bodyObj.answers ?? {},
          completed: bodyObj.completed ?? true,
          step: bodyObj.step,
        },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    /* The student's own exam date. The catalog's dates are estimates or a
       published window; this is the one date the platform did not make up. */
    if (method === "POST" && path.startsWith("/exams/") && path.endsWith("/date")) {
      const examId = decodeURIComponent(path.slice("/exams/".length, -"/date".length));
      const bodyObj = (req.body ?? {}) as { date?: string | null };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const exam = state.exams.find((entry) => entry.id === examId);
      if (!exam) return { status: 404, body: { errorAr: "الامتحان ده مش موجود" } };
      const raw = typeof bodyObj.date === "string" ? bodyObj.date.trim() : "";
      const date = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw) ? raw : null;
      exam.date = date;
      if (date) {
        exam.confirmed = true;
        exam.dateSource = "أدخله الطالب";
        exam.dateLabel = date;
        exam.confidence = 100;
      } else {
        exam.confirmed = false;
        exam.dateSource = "الطالب شال التاريخ";
        exam.dateLabel = "من غير تاريخ";
        exam.confidence = 40;
      }
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state, req.viewer) } };
    }

    if (method === "POST" && path === "/settings") {
      const bodyObj = (req.body ?? {}) as {
        idempotencyKey?: string;
        mode?: PlanMode;
        capMin?: CapOption;
        intensity?: PlanIntensity;
        studyWindow?: StudyWindow;
        studyStyle?: StudyStyle;
        reviewSharePct?: number;
        navPosition?: NavDockPosition;
        teacherChoice?: { subjectId: string; teacherName: string };
      };
      if (bodyObj.navPosition !== undefined && !req.viewer?.authenticated) {
        return {
          status: 401,
          body: { error: "لازم تسجل دخول الأول عشان تغيّر مكان شريط التنقل" },
        };
      }
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const teacherPatch: Record<string, string> | undefined = bodyObj.teacherChoice
        ? (() => {
            const match = CATALOG_TEACHERS.find(
              (t) =>
                t.subjectId === bodyObj.teacherChoice!.subjectId &&
                t.nameAr === bodyObj.teacherChoice!.teacherName,
            );
            return match ? { [bodyObj.teacherChoice!.subjectId]: match.id } : undefined;
          })()
        : undefined;
      const validNav =
        bodyObj.navPosition === "top" || bodyObj.navPosition === "bottom" ? bodyObj.navPosition : undefined;
      const res = switchSettingsAndReplan(
        state,
        {
          mode: bodyObj.mode,
          capMin: parseCapOption(bodyObj.capMin) ?? undefined,
          intensity:
            typeof bodyObj.intensity === "number" && bodyObj.intensity >= 1 && bodyObj.intensity <= 6
              ? (bodyObj.intensity as PlanIntensity)
              : undefined,
          studyWindow: bodyObj.studyWindow,
          studyStyle:
            bodyObj.studyStyle === "new_only" || bodyObj.studyStyle === "new_plus_review"
              ? bodyObj.studyStyle
              : undefined,
          reviewSharePct:
            typeof bodyObj.reviewSharePct === "number" && Number.isFinite(bodyObj.reviewSharePct)
              ? bodyObj.reviewSharePct
              : undefined,
          navPosition: validNav,
          teacherBySubject: teacherPatch,
        },
        bodyObj.idempotencyKey || `settings_${Date.now()}`,
      );
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
      };
    }

    if (method === "DELETE" && path.startsWith("/memory/")) {
      const memId = decodeURIComponent(path.slice("/memory/".length));
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const target = state.memoryItems.find((m) => m.id === memId);
      if (!target) return { status: 404, body: { error: "العنصر غير موجود" } };
      if (!target.deletable) return { status: 400, body: { error: "الإعداد الأساسي لا يُحذف" } };
      state.memoryItems = state.memoryItems.filter((m) => m.id !== memId);
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state, req.viewer) } };
    }

    if (method === "POST" && path.startsWith("/questions/") && path.endsWith("/answer")) {
      const qId = decodeURIComponent(path.slice("/questions/".length, -"/answer".length));
      const bodyObj = (req.body ?? {}) as { choiceId?: string; idempotencyKey?: string };
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const q = state.questions.find((x) => x.id === qId);
      const choiceId = bodyObj.choiceId || "unsure";
      /* سؤال الطاقة مش متخزّن في `questions`: بيتحسب وقت قراءة الـsnapshot.
         فالإجابة عليه لازم تروح لنفس الحدث اللي بيحفظ الطاقة ويبني الخطة تاني،
         مش ترجع ٤٠٤ والشيب يفضل برتقالي. */
      const energyQuestion = /^q_energy_(\d{4}-\d{2}-\d{2})$/.exec(qId);
      if (!q && energyQuestion) {
        const level = Number(choiceId);
        if (![1, 2, 3].includes(level)) {
          return { status: 400, body: { errorAr: "الطاقة لازم ١ أو ٢ أو ٣" } };
        }
        const energyRes = applyCoreEvent(state, {
          type: "student.energy_checkin",
          idempotencyKey: bodyObj.idempotencyKey || `energy_${qId}_${Date.now()}`,
          payload: { level: level as 1 | 2 | 3, date: energyQuestion[1] },
        });
        await store.save(req.studentKey, energyRes.state);
        return {
          status: 200,
          body: { snapshot: computeBootstrapSnapshot(energyRes.state, req.viewer), change: energyRes.change ?? null },
        };
      }
      if (!q) return { status: 404, body: { error: "السؤال غير موجود" } };

      if (q.kind === "announcement_date") {
        const res = applyCoreEvent(state, {
          type: "teacher.announcement",
          idempotencyKey: bodyObj.idempotencyKey || `q_${qId}_${Date.now()}`,
          payload: { announcementId: q.targetId, choiceId },
        });
        await store.save(req.studentKey, res.state);
        return {
          status: 200,
          body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
        };
      }

      q.answeredChoiceId = choiceId;
      if (choiceId === "unsure") q.dismissed = true;
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state, req.viewer), change: null } };
    }

    return { status: 404, body: { error: `المسار ${path} غير معروف في نواة القرار` } };
  } catch (err) {
    if (err instanceof CoreBoundaryError) {
      return { status: err.status, body: { error: err.message } };
    }
    const msg = err instanceof Error ? err.message : "خطأ داخلي في نواة القرار";
    return { status: 500, body: { error: msg } };
  }
}
