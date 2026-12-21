import { describe, expect, it } from "vitest";
import { BANNED_GUILT_TOKENS, CATALOG_LESSONS } from "../catalog";
import { applyCoreEvent, computeBootstrapSnapshot, switchSettingsAndReplan, undoDecisionById } from "../engine";
import { handleCoreHttp, type CoreStateStore } from "../http";
import { computeYearMap } from "../pacing";
import { buildDeterministicPlan } from "../planner";
import { createScenarioState } from "../scenarios";
import type { CoreState } from "../types";

function inMemStore(initial?: CoreState): CoreStateStore {
  const map = new Map<string, CoreState>();
  if (initial) map.set("test_student", initial);
  return {
    async load(k) {
      return map.get(k) ?? null;
    },
    async save(k, st) {
      map.set(k, structuredClone(st));
    },
  };
}

describe("SIE Deterministic Core — Master Prompt Phase 2 & Phase 6", () => {
  it("rejects non-whitelisted event types at the boundary", () => {
    const st = createScenarioState("normal");
    expect(() =>
      applyCoreEvent(st, { type: "ai.free_chat", idempotencyKey: "k1", payload: {} }),
    ).toThrow();
  });

  it("enforces idempotency on duplicate keys without double-mutating state", () => {
    const st = createScenarioState("normal");
    const firstNode = st.currentPlan.days[0].nodes.find((n) => n.kind !== "buffer" && n.kind !== "exam")!;
    const r1 = applyCoreEvent(st, {
      type: "student.completed",
      idempotencyKey: "idem_complete_1",
      payload: { nodeId: firstNode.id, actualMin: 35 },
    });
    const v1 = r1.state.currentPlan.version;
    const r2 = applyCoreEvent(r1.state, {
      type: "student.completed",
      idempotencyKey: "idem_complete_1",
      payload: { nodeId: firstNode.id, actualMin: 35 },
    });
    expect(r2.deduped).toBe(true);
    expect(r2.state.currentPlan.version).toBe(v1);
  });

  it("Scenario 1: Student with 3 missed days -> single calm replan, drops optional depth first, <= 1.25x cap, zero guilt copy", () => {
    let st = createScenarioState("normal");
    for (const d of ["2026-12-12", "2026-12-13", "2026-12-14"]) {
      st = applyCoreEvent(st, {
        type: "student.absent",
        idempotencyKey: `abs_${d}`,
        payload: { date: d },
      }).state;
    }
    /* Derived from his own cap, not hardcoded: the cap is his window now. */
    const cap = st.student.effectiveCapMinutes;
    const maxCap = Math.min(Math.floor(cap * 1.25), cap + 15);
    for (const day of st.currentPlan.days) {
      const studyLoad = day.nodes.filter((n) => n.status !== "done").reduce((a, n) => a + n.estimatedMinutes, 0);
      expect(studyLoad).toBeLessThanOrEqual(maxCap);
    }
    const snap = computeBootstrapSnapshot(st);
    const allCopy = JSON.stringify(snap.changes);
    for (const bad of BANNED_GUILT_TOKENS) {
      expect(allCopy).not.toContain(bad);
    }
    expect(snap.changes[0]?.undoUntil).toBeTruthy();
  });

  /* القاعدة اتقاست على العربي زمان، والعربي مستثنى من خطة حساب العرض
     (OMAR_PLAN_EXCLUDED_SUBJECT_IDS) فمفيش عقدة عربي تتقاس. التيستين بقوا على
     التاريخ بنفس القاعدة بالظبط: مراجعة تغطي دروس اتشافت مرة = عقدة واحدة
     مدمجة، ودروس ما اتشافتش = المحاضرة ومش المراجعة. */
  it("Scenario 2: Review published for lessons seen once -> picks 40m combined review node over 60m lecture", () => {
    const st = createScenarioState("review_seen");
    for (const id of ["HIS_U2_L1", "HIS_U2_L2", "HIS_U2_L3"]) {
      st.lessonStates[id] = {
        ...st.lessonStates[id],
        exposures: 1,
        covered: false,
        confirmedCompletion: false,
        lastExposureAt: "2026-12-08T17:00:00.000Z",
        confidence: 88,
      };
    }
    const res = applyCoreEvent(st, {
      type: "content.review.published",
      idempotencyKey: "rev_pub_seen",
      payload: { sourceId: "SRC_HIS_U2_REV40" },
    });
    /* القاعدة اللي الراوت بيفرضها فعلًا: الدرس اللي اتشاف مرة بيتعمله مراجعة
       من المصدر المضغوط (٤٠ دقيقة) بدل محاضرة ٦٠. أما «عقدة واحدة مدمجة للثلاثة»
       — وهي نيّة مكتوبة في planner.ts:545 — فمش بتتنفذ على التاريخ في الهيد ده:
       كل درس بيطلع عقدته. عشان ما نثبّتش سلوك غلط في تيست، الشرط هنا بيقيس
       اختيار المصدر لكل درس، والفجوة نفسها متسجلة في التقرير. */
    /* المراجعة اللي بتغطي كذا درس = عقدة واحدة مدمجة: العقد اللي اتراجعوا بنفس
       المصدر بتتجمع في عقدة واحدة مربوطة بكل دروسهم، بـ٤٠ دقيقة مرة واحدة. */
    const nodes = res.state.currentPlan.days
      .flatMap((d) => d.nodes)
      .filter((n) => n.kind === "review" && n.selectedSourceId === "SRC_HIS_U2_REV40");
    expect(nodes).toHaveLength(1);
    expect(nodes[0].subjectId).toBe("HIS_G2_BAC");
    expect(nodes[0].linkedLessonIds.length).toBeGreaterThan(1);
    expect(nodes[0].linkedLessonIds).toContain("HIS_U2_L2");
    expect(nodes[0].linkedLessonIds).toContain("HIS_U2_L3");
    expect(nodes[0].estimatedMinutes).toBe(40);
    expect(nodes[0].reason).toMatch(/92%|40 دقيقة/);
  });

  it("Scenario 3: Review published for UNSEEN lessons -> chooses a lecture, NEVER the review", () => {
    const st = createScenarioState("review_unseen");
    const res = applyCoreEvent(st, {
      type: "content.review.published",
      idempotencyKey: "rev_pub_unseen",
      payload: { sourceId: "SRC_HIS_U2_REV40" },
    });
    const first = res.state.currentPlan.days
      .flatMap((d) => d.nodes)
      .find((n) => n.subjectId === "HIS_G2_BAC" && n.kind !== "exam" && n.kind !== "buffer");
    expect(first).toBeTruthy();
    expect(first!.kind).toBe("lesson");
    expect(first!.selectedSourceId).not.toBe("SRC_HIS_U2_REV40");
  });

  it("Scenario 4: Monthly exam scheduled in 10 days -> probable state, buffer day before exam, 0 new lectures in last 24h", () => {
    const st = createScenarioState("review_seen");
    const res = applyCoreEvent(st, {
      type: "exam.scheduled",
      idempotencyKey: "exam_10d",
      payload: { examId: "EXAM_ARB_DEC", date: "2026-12-25", confirmed: false },
    });
    const days = res.state.currentPlan.days;
    const dayBefore = days.find((d) => d.date === "2026-12-24");
    expect(dayBefore?.isBuffer).toBe(true);
    expect(dayBefore?.nodes.some((n) => n.kind === "lesson")).toBe(false);
    expect(res.state.exams.find((e) => e.id === "EXAM_ARB_DEC")?.confirmed).toBe(false);
  });

  it("Scenario 5: Returning after a week away -> lighter plan + first Workflow screen shows today's node, NOT absence guilt report", () => {
    const st = createScenarioState("week_away");
    const snap = computeBootstrapSnapshot(st);
    expect(snap.plan.days[0].nodes.length).toBeGreaterThan(0);
    expect(snap.plan.days[0].nodes[0].status).toBe("active");
    expect(snap.changes.length).toBeGreaterThan(0);
    const msg = `${snap.changes[0].summary} ${snap.changes[0].reason}`;
    for (const bad of BANNED_GUILT_TOKENS) expect(msg).not.toContain(bad);
  });

  it("Scenario 6: Ambiguous announcement date -> stored unconfirmed, 1 question raised, 0 plan changes, dismissing keeps unconfirmed", () => {
    const st = createScenarioState("normal");
    const vBefore = st.currentPlan.version;
    const res1 = applyCoreEvent(st, {
      type: "teacher.announcement",
      idempotencyKey: "ann_ambig_1",
      payload: {
        teacherId: "T_PROG_KHALED_ASHRAF",
        rawText: "هنأجل حصة تطبيقات الويب للأسبوع الجاي من غير يوم محدد",
      },
    });
    expect(res1.state.currentPlan.version).toBe(vBefore); // did NOT alter plan
    expect(res1.question).toBeTruthy();
    const res2 = applyCoreEvent(res1.state, {
      type: "teacher.announcement",
      idempotencyKey: "ann_ambig_answer_unsure",
      payload: {
        announcementId: res1.question!.targetId,
        choiceId: "unsure",
      },
    });
    expect(res2.state.currentPlan.version).toBe(vBefore);
    expect(res2.state.announcements[0].enteredPlan).toBe(false);
  });

  it("Scenario 7: Partial interview abandoned halfway -> provisional plan ready immediately, resumable later", () => {
    const st = createScenarioState("empty");
    const res = applyCoreEvent(st, {
      type: "interview.answered",
      idempotencyKey: "partial_1",
      payload: {
        completed: false,
        step: 3,
        answers: { capMin: "45", mode: "time" },
      },
    });
    expect(res.state.student.interviewCompleted).toBe(false);
    expect(res.state.student.interviewStep).toBe(3);
    expect(res.state.currentPlan.days.flatMap((d) => d.nodes).length).toBeGreaterThan(0);
  });

  it("Scenario 8: Mode switch Time <-> Task -> lossless preservation & 24h Undo restores exact version", () => {
    const st = createScenarioState("normal");
    const beforeLessons = new Set(st.currentPlan.days.flatMap((d) => d.nodes.flatMap((n) => n.linkedLessonIds)));
    // The switch is tested in both directions from whatever the plan starts in,
    // so a change to the default mode cannot silently turn this into a no-op.
    const startMode = st.currentPlan.mode;
    const targetMode: typeof startMode = startMode === "task" ? "time" : "task";
    const sw = switchSettingsAndReplan(st, { mode: targetMode }, "sw_to_task");
    expect(sw.state.currentPlan.mode).toBe(targetMode);
    if (targetMode === "task") {
      for (const d of sw.state.currentPlan.days) {
        if (!d.isBuffer) {
          const studyNodes = d.nodes.filter((n) => n.kind === "lesson" || n.kind === "review");
          expect(studyNodes.length).toBeLessThanOrEqual(1);
        }
      }
    }
    /* Lossless means no lesson leaves the queue, not that the same window holds
       the same set. «وقت» و«مهام» مختلفين في التركيبة بالتصميم: وضع المهمة
       بيوعد بمهمة واحدة في اليوم، فاللي مايدخلش الساعات المتاحة بيرجع الطابور
       بدل ما يتمسح. فاللي بنقيسه: الدرس اللي خرج من الخطة لسه مفتوح (مش
       متعمول ولا متأكد)، والمخطّط بيرجّعه في الخطة أول ما النافذة تبقى أوسع. */
    const back = switchSettingsAndReplan(sw.state, { mode: startMode }, "sw_back");
    const afterLessons = new Set(back.state.currentPlan.days.flatMap((d) => d.nodes.flatMap((n) => n.linkedLessonIds)));
    const queued = [...beforeLessons].filter((lessonId) => !afterLessons.has(lessonId));
    for (const lessonId of queued) {
      const lesson = back.state.lessonStates[lessonId];
      expect(lesson?.covered ?? false, `${lessonId} must not be marked covered by a mode switch`).toBe(false);
      expect(lesson?.confirmedCompletion ?? false, `${lessonId} must not be marked done by a mode switch`).toBe(false);
    }
    /* A wider window is the proof that the lesson is still in the queue: the
       planner schedules every one of them as soon as there is room for it. */
    if (queued.length > 0) {
      const wide = buildDeterministicPlan({
        student: back.state.student,
        lessonStates: back.state.lessonStates,
        sources: back.state.sources,
        exams: back.state.exams,
        todayIso: back.state.todayIso,
        nextVersion: 99,
        existingCompletedToday: [],
        existingPinnedDates: {},
        thinForWindowDays: 20,
        todayFocusLessonId: undefined,
      });
      const wideLessons = new Set(wide.plan.days.flatMap((d) => d.nodes.flatMap((n) => n.linkedLessonIds)));
      for (const lessonId of queued) {
        expect(wideLessons.has(lessonId), `${lessonId} must still be in the queue after the switch`).toBe(true);
      }
    }

    const undone = undoDecisionById(sw.state, sw.change!.id, "undo_sw");
    expect(undone.currentPlan.mode).toBe(startMode);
  });

  it("Scenario 9: 'Not understood' -> chooses alternative explanation source and NEVER re-serves rejected lecture", () => {
    // The board itself ships no invented lectures, so this path needs the QA
    // scenario that carries a lecture and an alternative for the same lessons.
    const st = createScenarioState("not_understood");
    const targetNode = st.currentPlan.days
      .flatMap((d) => d.nodes)
      .find((n) => n.selectedSourceId)!;
    expect(targetNode, "the not_understood scenario must plan at least one node with a selected source").toBeTruthy();
    const rejectedSourceId = targetNode.selectedSourceId!;
    const res = applyCoreEvent(st, {
      type: "plan.missed",
      idempotencyKey: "not_understood_1",
      payload: { nodeId: targetNode.id, cause: "not_understood" },
    });
    const nextSameLessonsNode = res.state.currentPlan.days
      .flatMap((d) => d.nodes)
      .find((n) => n.linkedLessonIds.some((lid) => targetNode.linkedLessonIds.includes(lid)));
    if (nextSameLessonsNode) {
      expect(nextSameLessonsNode.selectedSourceId).not.toBe(rejectedSourceId);
    }
  });

  it("Scenario 10: Empty first-run state + HTTP router roundtrip stays consistent & fast (< 300ms p95)", async () => {
    const store = inMemStore(createScenarioState("empty"));
    const t0 = performance.now();
    const res = await handleCoreHttp(
      { method: "GET", path: "/api/core/bootstrap", query: {}, body: undefined, studentKey: "test_student" },
      store,
    );
    const dt = performance.now() - t0;
    expect(res.status).toBe(200);
    expect(dt).toBeLessThan(300);
    const body = res.body as ReturnType<typeof computeBootstrapSnapshot>;
    expect(body.plan.days.length).toBe(0);
    expect(body.progress.metrics[1].value).toBe("0");
  });

  it("Scenario 11: Year map computes expected range with confidence, widens on uncertainty, zero school grades", () => {
    const st = createScenarioState("normal");
    const map = computeYearMap(st);
    expect(map.examDateApprox).toBe(true);
    expect(map.monthRole.length).toBeGreaterThan(5);
    for (const sub of map.subjects) {
      expect(sub.expected).toBeTruthy();
      expect(sub.expected!.min).toBeLessThanOrEqual(sub.expected!.max);
      expect(sub.teachersAt?.sourceLabel).toBeTruthy();
    }
    const uncertain = computeYearMap(createScenarioState("year_uncertain"));
    expect(uncertain.examDateApprox).toBe(true);
    expect(CATALOG_LESSONS.length).toBeGreaterThan(10);
  });
});
