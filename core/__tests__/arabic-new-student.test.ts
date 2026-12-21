import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { computeBootstrapSnapshot, migrateCurriculum } from "../engine";
import { ARABIC_BRANCHES, branchesForStudent, neutralBranches } from "../arabic-branches";

/**
 * طالب مصري جديد بيسجّل: لازم يلاقي العربي في خطته من أول الكتاب.
 *
 * العيب اللي اتقفل هنا: خطة الحساب الجديد كانت بتاخد مؤشرات عمر الشخصية
 * (`ARABIC_BRANCHES`) كأنها إعدادات عامة، فكان بيطلع له «بلاغة: التشبيه» —
 * البند اللي بعد مؤشر عمر — أو مفيش عربي خالص.
 */
function newStudentPlan() {
  const state = createScenarioState("normal");
  /* حساب حقيقي جديد: مش seed، ومالوش موقف شخصي، ومالوش دروسات. */
  state.isSeed = false;
  state.student.personalScope = false;
  state.lessonStates = {};
  state.curriculumVersion = "";
  migrateCurriculum(state);
  return computeBootstrapSnapshot(state);
}

describe("العربي لطالب جديد", () => {
  it("الفروع العامة بتبدأ من أول الكتاب ومفيش مؤشر شخصي فيها", () => {
    const neutral = neutralBranches();
    expect(neutral.length).toBeGreaterThan(0);
    for (const branch of neutral) {
      expect(branch.cursor).toBeNull();
    }
    /* المؤشر الشخصي موجود في فروض الاختبار بس، ومش هو الافتراضي. */
    const balagha = ARABIC_BRANCHES.find((branch) => branch.id === "balagha");
    expect(balagha?.cursor).toBeTruthy();
    expect(branchesForStudent(false).every((branch) => branch.cursor === null)).toBe(true);
    expect(branchesForStudent(true)).toBe(ARABIC_BRANCHES);
  });

  it("الخطة فيها عربي كتير، مش عقدة واحدة", () => {
    const snapshot = newStudentPlan();
    const arabic = snapshot.plan.days.flatMap((day) => day.nodes).filter((node) => node.subjectName === "اللغة العربية");
    expect(arabic.length).toBeGreaterThan(1);
  });

  it("مش بيبدأ من بند بعد مؤشر عمر — التشبيه مش أول عربي", () => {
    const snapshot = newStudentPlan();
    const arabicIds = snapshot.plan.days
      .flatMap((day) => day.nodes)
      .filter((node) => node.subjectName === "اللغة العربية")
      .map((node) => node.id.replace(/^node_/, ""));
    expect(arabicIds).not.toEqual(["BAL_03"]);
    expect(arabicIds).toContain("BAL_01");
  });

  it("العربي مش بيتسمّى فاضي وهو في الخطة", () => {
    const snapshot = newStudentPlan();
    const withWork = new Set(snapshot.plan.days.flatMap((day) => day.nodes.map((node) => node.subjectId)));
    for (const subjectId of snapshot.plan.emptySubjects ?? []) {
      expect(withWork.has(subjectId), `«${subjectId}» اتسمّت فاضية وفيها خطوات`).toBe(false);
    }
  });
});
