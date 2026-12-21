import { describe, expect, it } from "vitest";
import { CATALOG_LESSONS } from "../catalog";
import { BRANCH_COVERS } from "../arabic-branch-covers";
import { computeBootstrapSnapshot, migrateCurriculum } from "../engine";
import { createScenarioState } from "../scenarios";
import type { CoreState } from "../types";

/**
 * الخطة كانت بتتقص عند ١٤–٢١ يوم: ٥٦ عقدة ليها تاريخ، والباقي من المنهج
 * بيتشال من غير يوم، والسنة بتتعرض بشهرين محتوى وتمانية فاضيين. التيست ده
 * بيقيس الشكل الجديد: الخطة بتوصل لآخر السنة، وكل عقدة ليها يوم، وأيام الراحة
 * اللي اختارها الطالب مابتاخدش دروس.
 */
function omarLike(): CoreState {
  const state = createScenarioState("normal");
  state.isSeed = false;
  state.student.enrolledSubjectIds = ["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC"];
  state.student.finalExamApproxDate = "2027-05-27";
  state.student.finalExamConfirmed = false;
  state.student.studyDaysPerWeek = 5;
  state.student.chosenDailyMinutes = 60;
  state.plannerVersion = 0;
  migrateCurriculum(state);
  return state;
}

describe("خطة السنة", () => {
  it("بتمشي لحد يوم الامتحان مش ٢١ يوم", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const days = snapshot.plan.days;
    expect(days.length).toBeGreaterThan(150);
    expect(days.at(-1)?.date).toBe("2027-05-27");
  });

  it("كل عقدة ليها يوم", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const nodes = snapshot.plan.days.flatMap((day) => day.nodes);
    expect(nodes.length).toBeGreaterThan(100);
    expect(nodes.filter((node) => !node.dueDate)).toHaveLength(0);
  });

  it("المحتوى بيوصل لآخر السنة: ٦ شهور ورا بعض مش شهرين", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const months = new Set<string>();
    for (const day of snapshot.plan.days) {
      if ((day.nodes ?? []).length > 0) months.add(day.date.slice(0, 7));
    }
    expect([...months].sort()).toEqual(["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
  });

  it("أيام الراحة اللي اختارها مابتاخدش دروس", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const onRest = snapshot.plan.days.filter((day) => {
      const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
      const rest = weekday === 5 || weekday === 6;
      return rest && (day.nodes ?? []).some((node) => node.kind === "lesson" || node.kind === "review");
    });
    expect(onRest).toHaveLength(0);
  });

  it("صفر درس بره الخطة: كل دروس الكتالوج المستحقة ليها عقدة", () => {
    const state = omarLike();
    const snapshot = computeBootstrapSnapshot(state);
    const placed = new Set<string>();
    for (const day of snapshot.plan.days) {
      for (const node of day.nodes) {
        placed.add(node.id.replace(/^node_/, ""));
        for (const id of node.linkedLessonIds ?? []) placed.add(id);
      }
    }
    const outside = CATALOG_LESSONS.filter((lesson) => {
      if (!["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC"].includes(lesson.subjectId)) return false;
      if (BRANCH_COVERS[lesson.id]) return false;
      if (state.lessonStates[lesson.id]?.confirmedCompletion) return false;
      return !placed.has(lesson.id);
    });
    expect(outside.map((lesson) => lesson.id)).toEqual([]);
  });

  it("الطريقة بتتحسب لأسبوعين قدّام بس — العقد البعيدة بتوفر الحمولة", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const near = snapshot.plan.days.slice(0, 14).flatMap((day) => day.nodes);
    const far = snapshot.plan.days.slice(21).flatMap((day) => day.nodes);
    expect(near.filter((node) => node.method).length).toBeGreaterThan(0);
    expect(far.filter((node) => node.method)).toHaveLength(0);
  });

  it("إعادة التوليد مش بتعلّم أي درس خلص", () => {
    const snapshot = computeBootstrapSnapshot(omarLike());
    const done = snapshot.plan.days.flatMap((day) => day.nodes).filter((node) => node.status === "done");
    expect(done).toHaveLength(0);
  });
});
