import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { computeBootstrapSnapshot, switchSettingsAndReplan } from "../engine";
import { rankSubjectsByLateness } from "../planner";

/**
 * الشاشة ما تقولش حاجة مش حقيقية: مادة ليها خطوة في الخطة مش «فاضية»، والترتيب
 * بين المواد بيتحسب من اللي الطالب متأخر فيه فعلًا مش من ترتيب ثابت في الكود.
 */
describe("ترتيب المواد: اللي متأخر فيه أكتر الأول", () => {
  const rank = (input: {
    overdue?: Record<string, number>;
    remaining: Record<string, number>;
    exams?: Record<string, number>;
    urgent?: string[];
    catalog?: Record<string, number>;
  }) =>
    rankSubjectsByLateness({
      overdue: new Map(Object.entries(input.overdue ?? {})),
      remaining: new Map(Object.entries(input.remaining)),
      nearestExamDays: new Map(Object.entries(input.exams ?? {})),
      urgent: new Set(input.urgent ?? []),
      catalogIndex: new Map(Object.entries(input.catalog ?? {})),
    });

  it("المترحّل فوق الباقي: درس فات يومه متأخر فعلًا", () => {
    const r = rank({ overdue: { ARB: 1 }, remaining: { ARB: 1, ENG: 9 } });
    expect(r.get("ARB")!).toBeLessThan(r.get("ENG")!);
  });

  it("المادة اللي عندها دروس ناقصة أكتر بتيجي الأول", () => {
    const r = rank({ remaining: { ARB: 3, ENG: 7 } });
    expect(r.get("ENG")!).toBeLessThan(r.get("ARB")!);
  });

  it("الامتحان القريب بيسبق، حتى لو المادة التانية متأخرة أكتر", () => {
    const r = rank({ remaining: { ARB: 3, ENG: 7 }, exams: { ARB: 5 }, urgent: ["ARB"] });
    expect(r.get("ARB")!).toBeLessThan(r.get("ENG")!);
  });

  it("لو مفيش امتحان بتاريخ معروف، مابيتخترعش ترتيب بيه", () => {
    const withDate = rank({ remaining: { ARB: 3, ENG: 3 }, exams: { ENG: 9 }, catalog: { ARB: 0, ENG: 1 } });
    expect(withDate.get("ENG")!).toBeLessThan(withDate.get("ARB")!);
    const noDates = rank({ remaining: { ARB: 3, ENG: 3 }, catalog: { ARB: 0, ENG: 1 } });
    expect(noDates.get("ARB")!).toBeLessThan(noDates.get("ENG")!);
  });

  it("الترتيب ثابت لما كل حاجة متساوية — مش عشوائي", () => {
    const a = rank({ remaining: { ARB: 2, ENG: 2 }, catalog: { ARB: 1, ENG: 0 } });
    const b = rank({ remaining: { ENG: 2, ARB: 2 }, catalog: { ARB: 1, ENG: 0 } });
    expect([...a.entries()]).toEqual([...b.entries()]);
  });
});

describe("emptySubjects ما بتكدبش على الطالب", () => {
  /* الثابت على كل السيناريوهات: أي مادة ليها خطوة في الخطة مبتتسمّاش «فاضية».
     الحالة اللي اتقاست (تبديل Time/Task والعربي بيطلع فاضي وفيه ٣ دروس) مش
     بتتكرر من الـseed الحالي، فالتست بيحرس القاعدة نفسها مش الحالة الواحدة. */
  const scenarios = ["normal", "mode_switch", "backlog", "review_seen", "review_unseen", "dayDone", "empty"] as const;

  for (const scenario of scenarios) {
    it(`«${scenario}»: مفيش مادة متسمّاة فاضية وفيها خطوات`, () => {
      const state = createScenarioState(scenario);
      const snapshot = computeBootstrapSnapshot(state);
      const withWork = new Set(snapshot.plan.days.flatMap((day) => day.nodes.map((node) => node.subjectId)));
      for (const subjectId of snapshot.plan.emptySubjects ?? []) {
        expect(withWork.has(subjectId), `«${subjectId}» اتسمّت فاضية وفيها خطوات`).toBe(false);
      }
    });
  }

  it("بعد تبديل الوقت/المهام، نفس الثابت", () => {
    const start = createScenarioState("normal");
    const sw = switchSettingsAndReplan(start, { mode: "task" }, "sw_to_task");
    const snapshot = computeBootstrapSnapshot(sw.state);
    const withWork = new Set(snapshot.plan.days.flatMap((day) => day.nodes.map((node) => node.subjectId)));
    for (const subjectId of snapshot.plan.emptySubjects ?? []) {
      expect(withWork.has(subjectId), `«${subjectId}» اتسمّت فاضية وفيها خطوات`).toBe(false);
    }
  });
});
