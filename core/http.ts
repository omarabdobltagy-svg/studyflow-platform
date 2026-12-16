import { CATALOG_TEACHERS } from "./catalog";
import {
  CoreBoundaryError,
  applyCoreEvent,
  computeBootstrapSnapshot,
  switchSettingsAndReplan,
  undoDecisionById,
} from "./engine";
import { createScenarioState, type ScenarioId } from "./scenarios";
import { addDaysIso } from "./planner";
import type { AuthViewerInfo, CapOption, CoreState, NavDockPosition, PlanMode, StudyWindow } from "./types";

export interface CoreStateStore {
  load(studentKey: string): Promise<CoreState | null>;
  save(studentKey: string, state: CoreState): Promise<void>;
}

export interface CoreHttpRequest {
  method: string;
  path: string; // e.g. /api/core/bootstrap
  query: Record<string, string | undefined>;
  body: unknown;
  studentKey: string;
  viewer?: AuthViewerInfo;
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

async function loadOrSeed(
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
  if (existing) return existing;
  const fresh = createScenarioState("normal");
  await store.save(studentKey, fresh);
  return fresh;
}

export async function handleCoreHttp(
  req: CoreHttpRequest,
  store: CoreStateStore,
): Promise<CoreHttpResponse> {
  try {
    const path = req.path.replace(/^\/api\/core/, "") || "/";
    const method = req.method.toUpperCase();
    const scenarioQuery = req.query.scenario;

    if (method === "GET" && (path === "/bootstrap" || path === "/plan")) {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const snap = computeBootstrapSnapshot(state, req.viewer);
      return { status: 200, body: path === "/plan" ? snap.plan : snap };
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
        payload: { nodeId, actualMin: bodyObj.actualMin },
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state, req.viewer), change: res.change ?? null },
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


    if (method === "GET" && path === "/onboarding/profile") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: { profile: state.onboardingProfile ?? null } };
    }

    if (method === "PUT" && path === "/onboarding/profile") {
      const bodyObj = (req.body ?? {}) as { profile?: unknown };
      if (!bodyObj.profile || typeof bodyObj.profile !== "object" || Array.isArray(bodyObj.profile)) {
        return { status: 400, body: { error: "INVALID_PROFILE" } };
      }
      const profile = bodyObj.profile as Record<string, unknown>;
      const encoded = JSON.stringify(profile);
      if (encoded.length > 100_000) {
        return { status: 413, body: { error: "PROFILE_TOO_LARGE" } };
      }
      const selection = profile.selection as Record<string, unknown> | undefined;
      const isRecord = (value: unknown): value is Record<string, unknown> =>
        Boolean(value) && typeof value === "object" && !Array.isArray(value);
      const subjectIds = Array.isArray(selection?.subjectIds)
        ? selection!.subjectIds.filter((value): value is string => typeof value === "string")
        : [];
      const completed = profile.completed === true;
      if (
        profile.version !== 1
        || typeof profile.studentName !== "string"
        || typeof profile.phone !== "string"
        || typeof profile.age !== "number"
        || !Number.isInteger(profile.age)
        || (completed && (profile.age < 5 || profile.age > 100))
        || (!completed && (profile.age < 0 || profile.age > 100))
        || (completed && (profile.studentName.trim().length < 2 || !/^\\+[1-9]\\d{7,14}$/.test(profile.phone)))
        || !["", "baccalaureate", "general_secondary"].includes(String(profile.educationSystem))
        || typeof profile.gradeYear !== "string"
        || typeof profile.track !== "string"
        || !isRecord(selection)
        || typeof selection.systemId !== "string"
        || typeof selection.trackId !== "string"
        || typeof selection.gradeYear !== "string"
        || typeof selection.age !== "number"
        || !isRecord(selection.teacherChoices)
        || !isRecord(selection.courseModes)
        || !isRecord(selection.teacherSchedules)
        || !Array.isArray(selection.teacherScheduleUnfixedSubjectIds)
      ) {
        return { status: 400, body: { error: "PROFILE_SCHEMA_MISMATCH" } };
      }
      if (completed) {
        const expectedSystem = selection.systemId === "EG_BACCALAUREATE"
          ? "baccalaureate"
          : selection.systemId === "EG_GENERAL_SECONDARY" ? "general_secondary" : "";
        if (
          !expectedSystem
          || expectedSystem !== profile.educationSystem
          || selection.age !== profile.age
          || subjectIds.length === 0
          || subjectIds.length > 12
          || !Array.isArray(profile.subjects)
          || profile.subjects.length !== subjectIds.length
          || !isRecord(profile.teacherSelections)
        ) {
          return { status: 400, body: { error: "PROFILE_DATA_MISMATCH" } };
        }
        const unfixed = new Set((selection.teacherScheduleUnfixedSubjectIds as unknown[]).filter((id): id is string => typeof id === "string"));
        for (const subjectId of subjectIds) {
          const mode = selection.courseModes[subjectId];
          const choice = selection.teacherChoices[subjectId];
          const schedule = selection.teacherSchedules[subjectId];
          if (
            (mode !== "center" && mode !== "online")
            || typeof choice !== "string"
            || !Array.isArray(schedule)
            || schedule.length > 14
            || (!schedule.length && !unfixed.has(subjectId))
          ) {
            return { status: 400, body: { error: "PROFILE_SETUP_INCOMPLETE" } };
          }
          const seenSlots = new Set<string>();
          for (const slot of schedule) {
            if (
              !isRecord(slot)
              || typeof slot.dayOfWeek !== "number"
              || !Number.isInteger(slot.dayOfWeek)
              || slot.dayOfWeek < 0
              || slot.dayOfWeek > 6
              || typeof slot.startTime !== "string"
              || !/^([01]\\d|2[0-3]):[0-5]\\d$/.test(slot.startTime)
            ) {
              return { status: 400, body: { error: "INVALID_LECTURE_SLOT" } };
            }
            const slotKey = slot.dayOfWeek + "::" + slot.startTime;
            if (seenSlots.has(slotKey)) {
              return { status: 400, body: { error: "DUPLICATE_LECTURE_SLOT" } };
            }
            seenSlots.add(slotKey);
          }
        }
      }
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      state.onboardingProfile = {
        ...(profile as any),
        completed,
        currentStep: typeof profile.currentStep === "number" ? Math.max(0, Math.min(5, Math.trunc(profile.currentStep))) : 0,
        updatedAt: new Date().toISOString(),
      } as typeof state.onboardingProfile;
      await store.save(req.studentKey, state);
      return { status: 200, body: { profile: state.onboardingProfile, saved: true } };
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

    if (method === "POST" && path === "/settings") {
      const bodyObj = (req.body ?? {}) as {
        idempotencyKey?: string;
        mode?: PlanMode;
        capMin?: CapOption;
        studyWindow?: StudyWindow;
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
          capMin: bodyObj.capMin,
          studyWindow: bodyObj.studyWindow,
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
      if (!q) return { status: 404, body: { error: "السؤال غير موجود" } };
      const choiceId = bodyObj.choiceId || "unsure";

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
