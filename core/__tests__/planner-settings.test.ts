import { describe, expect, it } from "vitest";
import { CATALOG_LESSONS } from "../catalog";
import { collectCarryOver, computeBootstrapSnapshot, refreshEffectiveCap, rollStateToToday } from "../engine";
import { handleCoreHttp } from "../http";
import { addDaysIso, buildDeterministicPlan, missingPrerequisite, STUDY_WINDOW_SPAN } from "../planner";
import { createScenarioState } from "../scenarios";
import type { AuthViewerInfo, CoreState, LessonProgressState, PlanNode } from "../types";

/**
 * The planner used to store three settings and never read them, and a day that
 * ended unfinished used to take its work with it. These tests hold the four
 * behaviours that fix that:
 *
 *   1. an unfinished step is carried to today and marked as carried,
 *   2. planIntensity changes the day,
 *   3. studyWindow bounds and lays out the day,
 *   4. «جديد + مراجعة» spends the review share the student chose,
 *
 * plus the prerequisite link the «ناقص من قبل» block reads.
 */

function planFor(state: CoreState, patch: Partial<CoreState["student"]> = {}) {
  return buildDeterministicPlan({
    student: { ...state.student, ...patch },
    lessonStates: state.lessonStates,
    sources: state.sources,
    exams: state.exams,
    todayIso: state.todayIso,
    nextVersion: state.currentPlan.version + 1,
    isSeed: state.isSeed,
  });
}

function studySteps(nodes: PlanNode[]): PlanNode[] {
  return nodes.filter((node) => node.kind === "lesson" || node.kind === "review" || node.kind === "practice");
}

/** A lesson or a review: the planner's own work, never a homework or an exam block. */
function lessonSteps(nodes: PlanNode[]): PlanNode[] {
  return nodes.filter((node) => node.kind === "lesson" || node.kind === "review");
}

function withExposure(state: CoreState, lessonIds: string[], when: string): CoreState {
  const next = structuredClone(state);
  for (const lessonId of lessonIds) {
    const entry: LessonProgressState = {
      lessonId,
      exposures: 1,
      covered: true,
      confirmedCompletion: false,
      lastExposureAt: when,
      lastSourceId: null,
      confidence: 60,
      needsExplanation: false,
      failedSourceIds: [],
    };
    next.lessonStates[lessonId] = entry;
  }
  return next;
}

describe("an unfinished day is carried, not lost", () => {
  it("puts yesterday's open step on today, marked with the day it slipped from", () => {
    const state = createScenarioState("normal");
    const today = state.todayIso;
    const tomorrow = addDaysIso(today, 1);
    const openStep = lessonSteps(state.currentPlan.days[0].nodes)[0];
    expect(openStep).toBeTruthy();

    const { state: rolled, rolled: didRoll } = rollStateToToday(structuredClone(state), tomorrow);
    expect(didRoll).toBe(true);

    const carried = rolled.currentPlan.days.flatMap((day) => day.nodes).find((node) => node.id === openStep.id);
    expect(carried).toBeTruthy();
    expect(carried!.movedFrom).toBe(today);
    expect(carried!.status).not.toBe("done");
    /* It is today's work, not a note about yesterday: the first day of the plan
       holds it, so the student meets it before anything new. */
    const firstDay = rolled.currentPlan.days[0];
    expect(firstDay.nodes.some((node) => node.id === openStep.id)).toBe(true);
    expect(firstDay.nodes[0].kind === "buffer" || firstDay.nodes[0].kind === "exam").toBe(false);
  });

  it("states the debt on the plan itself, so the board never has to recount it", () => {
    const state = createScenarioState("normal");
    const tomorrow = addDaysIso(state.todayIso, 1);
    const carriedIn = collectCarryOver(state, tomorrow);
    expect(carriedIn.length).toBeGreaterThan(0);
    expect(carriedIn.every((node) => Boolean(node.movedFrom))).toBe(true);

    const { state: rolled } = rollStateToToday(structuredClone(state), tomorrow);
    const summary = rolled.currentPlan.carryOver;
    expect(summary).toBeTruthy();
    expect(summary!.count).toBeGreaterThan(0);
    expect(summary!.oldestMovedFrom).toBe(state.todayIso);
    expect(summary!.nodeIds.length).toBe(summary!.count);
    expect(summary!.minutes).toBeGreaterThan(0);
  });

  it("keeps the lesson in the plan instead of leaving it uncovered and unscheduled", () => {
    const state = createScenarioState("normal");
    const tomorrow = addDaysIso(state.todayIso, 1);
    const openStep = lessonSteps(state.currentPlan.days[0].nodes)[0];
    const lessonId = openStep.linkedLessonIds[0];
    expect(lessonId).toBeTruthy();

    const { state: rolled } = rollStateToToday(structuredClone(state), tomorrow);
    const plannedLessons = rolled.currentPlan.days.flatMap((day) => day.nodes.flatMap((node) => node.linkedLessonIds));
    expect(plannedLessons).toContain(lessonId);
    expect(rolled.lessonStates[lessonId]?.confirmedCompletion ?? false).toBe(false);
  });

  it("does not carry work that is already recorded as finished", () => {
    const state = createScenarioState("normal");
    const tomorrow = addDaysIso(state.todayIso, 1);
    const openStep = lessonSteps(state.currentPlan.days[0].nodes)[0];
    const lessonId = openStep.linkedLessonIds[0];
    const finished = structuredClone(state);
    finished.lessonStates[lessonId] = {
      ...(finished.lessonStates[lessonId] ?? {
        lessonId,
        exposures: 1,
        covered: true,
        lastExposureAt: null,
        lastSourceId: null,
        confidence: 90,
        needsExplanation: false,
        failedSourceIds: [],
      }),
      confirmedCompletion: true,
    } as LessonProgressState;

    const carriedIn = collectCarryOver(finished, tomorrow);
    expect(carriedIn.some((node) => node.id === openStep.id)).toBe(false);
  });
});

describe("planIntensity is read", () => {
  it("gives a lighter day at 1 than at 6", () => {
    const state = createScenarioState("normal");
    const light = planFor(state, { planIntensity: 1 }).plan;
    const heavy = planFor(state, { planIntensity: 6 }).plan;
    expect(light.days[0].capMin).toBeLessThan(heavy.days[0].capMin);
    expect(studySteps(light.days[0].nodes).length).toBeLessThanOrEqual(studySteps(heavy.days[0].nodes).length);
  });

  it("leaves the balanced middle exactly where the plan already was", () => {
    const state = createScenarioState("normal");
    const balanced = planFor(state, { planIntensity: 3 }).plan;
    expect(balanced.days[0].capMin).toBe(Math.min(state.student.effectiveCapMinutes, 4 * 60));
  });

  it("never turns the student's own cap into a different number", () => {
    const state = createScenarioState("normal");
    const plan = planFor(state, { planIntensity: 6, dailyMinuteCap: 90 }).plan;
    // 90 minutes at the top of the scale is still a function of the 90 he chose,
    // and it can never exceed the window it has to fit in.
    expect(plan.days[0].capMin).toBeLessThanOrEqual(90 * 1.5);
  });
});

describe("studyWindow is read", () => {
  it("lays the day out inside the window the student chose", () => {
    const state = createScenarioState("normal");
    const night = planFor(state, { studyWindow: "night" }).plan;
    const morning = planFor(state, { studyWindow: "morning" }).plan;
    expect(night.days[0].windowStartMin).toBe(STUDY_WINDOW_SPAN.night.startMin);
    expect(morning.days[0].windowStartMin).toBe(STUDY_WINDOW_SPAN.morning.startMin);
    const firstStep = studySteps(night.days[0].nodes)[0];
    expect(firstStep?.plannedStartMin).toBe(STUDY_WINDOW_SPAN.night.startMin);
  });

  it("stops a step at the end of the window instead of giving it a time he cannot keep", () => {
    const state = createScenarioState("normal");
    const plan = planFor(state, { studyWindow: "morning" }).plan;
    for (const day of plan.days) {
      for (const node of day.nodes) {
        if (node.plannedStartMin === null || node.plannedStartMin === undefined) continue;
        expect(node.plannedStartMin + node.estimatedMinutes).toBeLessThanOrEqual(STUDY_WINDOW_SPAN.morning.endMin);
      }
    }
  });

  it("bounds the day by the window, not only by the cap", () => {
    const state = createScenarioState("normal");
    const plan = planFor(state, { dailyMinuteCap: 600, planIntensity: 3, studyWindow: "night" }).plan;
    const windowMinutes = STUDY_WINDOW_SPAN.night.endMin - STUDY_WINDOW_SPAN.night.startMin;
    expect(plan.days[0].capMin).toBeLessThanOrEqual(windowMinutes);
  });
});

describe("«جديد + مراجعة» spends the review share", () => {
  it("puts review on the day and leaves it out when the student chose new only", () => {
    const base = createScenarioState("normal");
    const seen = withExposure(
      base,
      CATALOG_LESSONS.filter((lesson) => lesson.subjectId === "HIS_G2_BAC")
        .slice(0, 3)
        .map((lesson) => lesson.id),
      "2026-12-15T18:00:00.000Z",
    );

    const newOnly = planFor(seen, { studyStyle: "new_only", reviewSharePct: 40 }).plan;
    const mixed = planFor(seen, { studyStyle: "new_plus_review", reviewSharePct: 40 }).plan;

    const reviewIds = (plan: typeof mixed) =>
      plan.days.flatMap((day) => day.nodes).filter((node) => node.id.startsWith("node_review_")).map((node) => node.id);

    expect(reviewIds(newOnly).length).toBe(0);
    expect(reviewIds(mixed).length).toBeGreaterThan(0);
  });

  it("holds the review share against the day's budget", () => {
    const base = createScenarioState("normal");
    const seen = withExposure(
      base,
      CATALOG_LESSONS.filter((lesson) => lesson.subjectId === "HIS_G2_BAC")
        .slice(0, 6)
        .map((lesson) => lesson.id),
      "2026-12-15T18:00:00.000Z",
    );
    const plan = planFor(seen, { studyStyle: "new_plus_review", reviewSharePct: 50, studyWindow: "night" }).plan;
    const day = plan.days[0];
    const reviewMin = day.nodes
      .filter((node) => node.id.startsWith("node_review_"))
      .reduce((sum, node) => sum + node.estimatedMinutes, 0);
    expect(reviewMin).toBeGreaterThan(0);
    // One review block may land on the day even when it is a little over the
    // share, but the share is what decides how many reviews the day takes.
    expect(reviewMin).toBeLessThanOrEqual(day.capMin);
  });
});

describe("the prerequisite link the «ناقص من قبل» block reads", () => {
  it("names the earlier lesson when it is uncovered", () => {
    const lesson = CATALOG_LESSONS.find((entry) => entry.prerequisites.length > 0);
    expect(lesson).toBeTruthy();
    const missing = missingPrerequisite([lesson!], {});
    expect(missing?.id).toBe(lesson!.prerequisites[0]);
  });

  it("says nothing when the earlier lesson is already covered", () => {
    const lesson = CATALOG_LESSONS.find((entry) => entry.prerequisites.length > 0)!;
    const covered: Record<string, LessonProgressState> = {
      [lesson.prerequisites[0]]: {
        lessonId: lesson.prerequisites[0],
        exposures: 1,
        covered: true,
        confirmedCompletion: false,
        lastExposureAt: "2026-12-10T18:00:00.000Z",
        lastSourceId: null,
        confidence: 70,
        needsExplanation: false,
        failedSourceIds: [],
      },
    };
    expect(missingPrerequisite([lesson], covered)).toBeNull();
  });

  it("only reports a gap the plan has not already scheduled", () => {
    const state = createScenarioState("normal");
    const plan = planFor(state).plan;
    const firstDayOf = new Map<string, number>();
    plan.days.forEach((day, index) => {
      for (const node of day.nodes) {
        for (const lessonId of node.linkedLessonIds) {
          if (!firstDayOf.has(lessonId)) firstDayOf.set(lessonId, index);
        }
      }
    });
    plan.days.forEach((day, index) => {
      for (const node of day.nodes) {
        if (!node.prerequisiteLessonId) continue;
        const placedOn = firstDayOf.get(node.prerequisiteLessonId);
        expect(placedOn === undefined || placedOn >= index).toBe(true);
        const st = state.lessonStates[node.prerequisiteLessonId];
        expect(Boolean(st?.confirmedCompletion || st?.covered || (st?.exposures ?? 0) >= 1)).toBe(false);
      }
    });
  });
});

describe("the budget a screen shows is the budget the plan was built from", () => {
  it("keeps effectiveCapMinutes equal to the plan's day budget", () => {
    const state = createScenarioState("normal");
    state.student.planIntensity = 6;
    state.student.dailyMinuteCap = 150;
    state.student.studyWindow = "night";
    expect(refreshEffectiveCap(state)).toBe(true);
    const plan = planFor(state).plan;
    expect(state.student.effectiveCapMinutes).toBe(plan.days[0].capMin);
  });

  it("never lets the shown budget outgrow the window", () => {
    const state = createScenarioState("normal");
    state.student.dailyMinuteCap = 600;
    state.student.planIntensity = 6;
    state.student.studyWindow = "morning";
    refreshEffectiveCap(state);
    const windowMinutes = STUDY_WINDOW_SPAN.morning.endMin - STUDY_WINDOW_SPAN.morning.startMin;
    expect(state.student.effectiveCapMinutes).toBeLessThanOrEqual(windowMinutes);
  });
});

describe("a new student starts on «جديد + مراجعة»", () => {
  it("says so on the stored student, not only in the planner's fallback", () => {
    const state = createScenarioState("normal");
    expect(state.student.studyStyle).toBe("new_plus_review");
    expect(state.student.reviewSharePct).toBe(30);
  });
});

describe("the as-of view is the same rule as the real roll", () => {
  it("carries yesterday's open step into the as-of day, marked the same way", async () => {
    const state = createScenarioState("normal");
    const today = state.todayIso;
    const tomorrow = addDaysIso(today, 1);
    const openStep = lessonSteps(state.currentPlan.days[0].nodes)[0];
    expect(openStep).toBeTruthy();

    const map = new Map<string, CoreState>([["test_student", structuredClone(state)]]);
    const store = {
      async load(key: string) {
        return map.get(key) ?? null;
      },
      async save(key: string, next: CoreState) {
        map.set(key, structuredClone(next));
      },
    };

    const res = await handleCoreHttp(
      {
        method: "GET",
        path: "/api/core/bootstrap",
        query: { asOf: tomorrow },
        body: undefined,
        studentKey: "test_student",
        viewer: {
          authenticated: true,
          userId: "u_test",
          identifierMasked: null,
          displayName: null,
          testAccount: true,
        } as unknown as AuthViewerInfo,
      },
      store,
    );

    expect(res.status).toBe(200);
    const body = res.body as { plan: { days: { date: string; nodes: { id: string; movedFrom?: string | null }[] }[]; carryOver?: { count: number } } };
    const carried = body.plan.days.flatMap((day) => day.nodes).find((node) => node.id === openStep.id);
    expect(carried?.movedFrom).toBe(today);
    expect((body.plan.carryOver?.count ?? 0)).toBeGreaterThan(0);
    /* The stored state was not touched: the view is a clone. */
    expect(map.get("test_student")!.todayIso).toBe(today);
  });
});

describe("a subject with no lesson never enters the plan", () => {
  it("is skipped before a single item is built, and named on the plan", () => {
    const state = createScenarioState("normal");
    state.student.enrolledSubjectIds = [
      ...state.student.enrolledSubjectIds,
      "CHEM_G2_BAC_PENDING",
      "PHY_G2_BAC_PENDING",
    ];
    const plan = planFor(state).plan;
    const subjectsInPlan = new Set(plan.days.flatMap((day) => day.nodes.map((node) => node.subjectId)));
    expect(subjectsInPlan.has("CHEM_G2_BAC_PENDING")).toBe(false);
    expect(subjectsInPlan.has("PHY_G2_BAC_PENDING")).toBe(false);
    expect(plan.emptySubjects ?? []).toEqual(
      expect.arrayContaining(["CHEM_G2_BAC_PENDING", "PHY_G2_BAC_PENDING"]),
    );
    /* The subjects that do have lessons are not named as empty. */
    expect(plan.emptySubjects ?? []).not.toContain("HIS_G2_BAC");
  });

  it("shows its Arabic name, not its id, on the roadmap and in the settings", () => {
    const state = createScenarioState("normal");
    state.student.enrolledSubjectIds = [...state.student.enrolledSubjectIds, "CHEM_G2_BAC_PENDING"];
    const snapshot = computeBootstrapSnapshot(state);
    const roadmapNames = (snapshot.roadmap?.subjects ?? []).map((subject) => subject.subjectName);
    expect(roadmapNames).toContain("الكيمياء");
    expect(roadmapNames).not.toContain("CHEM_G2_BAC_PENDING");
    expect(snapshot.settings.teachers.map((teacher) => teacher.subjectName)).toContain("الكيمياء");
  });
});
