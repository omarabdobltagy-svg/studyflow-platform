import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { applyCoreEvent } from "../engine";
import { mergeBundledReviews } from "../planner";
import type { PlanDay, PlanNode, StudySource } from "../types";

/**
 * المراجعة اللي بتغطي كذا درس = عقدة واحدة مدمجة.
 *
 * الكود كان بيوعد بالقاعدة دي في تعليقه وبيعمل عقدة لكل درس. التيستات دي
 * بتقيس الحالتين: اللي لازم تتدمج، واللي لازم تفضل منفصلة.
 */
function seen(state: ReturnType<typeof createScenarioState>, ids: string[]) {
  for (const id of ids) {
    state.lessonStates[id] = {
      ...state.lessonStates[id],
      exposures: 1,
      covered: false,
      confirmedCompletion: false,
      started: false,
      lastExposureAt: "2026-12-08T17:00:00.000Z",
      confidence: 88,
    };
  }
}

function reviewsOf(state: ReturnType<typeof createScenarioState>, sourceId: string) {
  return state.currentPlan.days
    .flatMap((day) => day.nodes)
    .filter((node) => node.kind === "review" && node.selectedSourceId === sourceId);
}

function bundledNodes(state: ReturnType<typeof createScenarioState>) {
  return state.currentPlan.days
    .flatMap((day) => day.nodes)
    .filter((node) => node.kind === "review" && (node.linkedLessonIds ?? []).length > 1);
}

/* --- وحدة: الدمج نفسه، على خطة مصنوعة --- */
const source = {
  id: "SRC_REV_X",
  kind: "review",
  subjectId: "HIS_G2_BAC",
  lessonIds: ["HIS_U2_L1", "HIS_U2_L2", "HIS_U2_L3"],
  actualDurationMin: 40,
  coverageRatio: 0.92,
  durationKnown: true,
} as unknown as StudySource;

function reviewNode(id: string, lessons: string[], sourceId: string | null = "SRC_REV_X"): PlanNode {
  return {
    id,
    kind: "review",
    title: `مراجعة ${lessons[0]}`,
    subjectId: "HIS_G2_BAC",
    subjectName: "التاريخ",
    linkedLessonIds: lessons,
    lessonLabels: lessons,
    estimatedMinutes: 40,
    dueDate: "",
    status: "upcoming",
    reason: "مراجعة",
    reasonRuleId: "RULE",
    reasonSource: "test",
    selectedSourceId: sourceId,
    source: "test",
    confidence: 90,
    created_at: "2026-12-21T00:00:00.000Z",
    version: 1,
    optionalDepth: false,
    prerequisiteLessonId: null,
    prerequisiteLessonTitle: null,
  } as unknown as PlanNode;
}

function dayOf(nodes: PlanNode[]): PlanDay {
  return { date: "2026-12-21", dayLabel: "", capMin: 120, loadMin: nodes.length * 40, isBuffer: false, examIds: [], nodes } as unknown as PlanDay;
}

describe("دمج المراجعة", () => {
  it("تلات عقد لنفس المصدر = عقدة واحدة مربوطة بالتلاتة، و٤٠ دقيقة", () => {
    const day = dayOf([
      reviewNode("r1", ["HIS_U2_L1"]),
      reviewNode("r2", ["HIS_U2_L2"]),
      reviewNode("r3", ["HIS_U2_L3"]),
    ]);
    mergeBundledReviews([day], [source]);
    expect(day.nodes).toHaveLength(1);
    expect(day.nodes[0].linkedLessonIds).toEqual(["HIS_U2_L1", "HIS_U2_L2", "HIS_U2_L3"]);
    expect(day.nodes[0].estimatedMinutes).toBe(40);
    expect(day.loadMin).toBe(40);
  });

  it("عقدتين بس على درس واحد لكل واحدة: مفيش دمج", () => {
    const day = dayOf([reviewNode("r1", ["HIS_U2_L1"]), reviewNode("r2", ["HIS_U2_L2"], null)]);
    mergeBundledReviews([day], [source]);
    expect(day.nodes).toHaveLength(2);
  });

  it("تغطية أقل من ٨٠٪: مفيش دمج", () => {
    const weak = { ...source, coverageRatio: 0.5 } as unknown as StudySource;
    const day = dayOf([reviewNode("r1", ["HIS_U2_L1"]), reviewNode("r2", ["HIS_U2_L2"])]);
    mergeBundledReviews([day], [weak]);
    expect(day.nodes).toHaveLength(2);
  });

  it("درس جوه العقدة مش من دروس المصدر: مفيش دمج", () => {
    const day = dayOf([reviewNode("r1", ["HIS_U2_L1"]), reviewNode("r2", ["HIS_U4_L2"])]);
    mergeBundledReviews([day], [source]);
    expect(day.nodes).toHaveLength(2);
  });

  it("مصدر مش مراجعة متعددة: مفيش دمج", () => {
    const single = { ...source, lessonIds: ["HIS_U2_L1"] } as unknown as StudySource;
    const day = dayOf([reviewNode("r1", ["HIS_U2_L1"]), reviewNode("r2", ["HIS_U2_L1"])]);
    mergeBundledReviews([day], [single]);
    expect(day.nodes).toHaveLength(2);
  });

  it("في خطة حقيقية: الدروس اللي اتراجعوا بنفس المصدر بيطلعوا عقدة واحدة", () => {
    const state = createScenarioState("review_seen");
    seen(state, ["HIS_U2_L1", "HIS_U2_L2", "HIS_U2_L3"]);
    const res = applyCoreEvent(state, {
      type: "content.review.published",
      idempotencyKey: "bundle_seen",
      payload: { sourceId: "SRC_HIS_U2_REV40" },
    });
    /* اللي اتخطط فعلًا بيتجمع في عقدة واحدة، مش عقدة لكل درس. الدرس اللي
       موعده النهاردة بياخد مراجعته في يومه، والباقي بيتجمع — فممكن يطلع
       عقدتين: مراجعة يومها، وباقة الـ٤٠ دقيقة. المهم إن الباقة موجودة
       وبتشيل أكتر من درس، مش عقدة لكل درس. */
    const bundled = bundledNodes(res.state).filter((node) =>
      (node.linkedLessonIds ?? []).every((id) => id.startsWith("HIS_U2")),
    );
    /* أرقام مش انطباع: عقدتين بالظبط — مراجعة HIS_U2_L1 في يومها (مستحقة
       النهاردة)، وباقة HIS_U2_L2+HIS_U2_L3 بـ٤٠ دقيقة. أي تغيير في الشكل
       بيكسر السطر ده بدل ما يعدي. */
    expect(bundled).toHaveLength(1);
    expect(bundled[0].linkedLessonIds).toEqual(["HIS_U2_L2", "HIS_U2_L3"]);
    expect(bundled[0].estimatedMinutes).toBe(40);
    /* الدرس المستحق النهاردة (HIS_U2_L1) مش مدفون جوه الباقة: ليه عقدته في
       يومه، ١٥ دقيقة، وبنفس الـid. */
    const ownDay = res.state.currentPlan.days
      .flatMap((day) => day.nodes)
      .filter((node) => node.kind === "review" && (node.linkedLessonIds ?? []).includes("HIS_U2_L1"));
    expect(ownDay).toHaveLength(1);
    expect(ownDay[0].estimatedMinutes).toBe(15);
    expect(ownDay[0].dueDate).toBe(res.state.todayIso);
  });

  it("في خطة حقيقية: درس واحد اتشاف، مفيش دمج", () => {
    const state = createScenarioState("review_seen");
    seen(state, ["HIS_U2_L2"]);
    const res = applyCoreEvent(state, {
      type: "content.review.published",
      idempotencyKey: "bundle_single",
      payload: { sourceId: "SRC_HIS_U2_REV40" },
    });
    /* الدرس الواحد في التاريخ مابيتجمّعش. الفحص محصور في HIS_U2، زي التيست
       اللي قبله: الخطة بقت سنة كاملة، فمصدر عربي بيغطي ٣ دروس بقى بيتجمع
       فعلًا — وده شغل الباقة، مش عيب في حالة «درس واحد». */
    const bundled = bundledNodes(res.state).filter((node) =>
      (node.linkedLessonIds ?? []).every((id) => id.startsWith("HIS_U2")),
    );
    expect(bundled).toHaveLength(0);
  });
});
