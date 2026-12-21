import { describe, expect, it } from "vitest";
import type { CoreBootstrapSnapshot } from "@core/types";
import { curriculumItemCount, planNumbers, planNumbersState } from "./planMath";

type Snap = CoreBootstrapSnapshot | undefined;

const snap = (parts: {
  root?: number;
  settings?: number;
  roadmap?: number;
  interviewCompleted?: boolean;
}): Snap =>
  ({
    todayIso: "2026-12-21",
    curriculumTaskCount: parts.root,
    settings: {
      curriculumTaskCount: parts.settings,
      interviewCompleted: parts.interviewCompleted ?? false,
    },
    roadmap: { curriculumTaskCount: parts.roadmap, subjects: [] },
  }) as unknown as CoreBootstrapSnapshot;

describe("curriculumItemCount", () => {
  it("بياخد العدّ من إعدادات السنابشن العادي", () => {
    expect(curriculumItemCount(snap({ settings: 144 }))).toBe(144);
  });

  it("لو الإعدادات ناقصة بيقرا جذر السنابشن بدل ما يرسم شرطة", () => {
    expect(curriculumItemCount(snap({ root: 144, interviewCompleted: true }))).toBe(144);
  });

  it("ولو الجذر ناقص كمان بيقرا الـroadmap", () => {
    expect(curriculumItemCount(snap({ roadmap: 144, interviewCompleted: true }))).toBe(144);
  });

  it("مفيش أي مصدر: بيرجع null مش رقم مخترع", () => {
    expect(curriculumItemCount(snap({ interviewCompleted: true }))).toBeNull();
    expect(curriculumItemCount(undefined)).toBeNull();
  });
});

describe("planNumbersState", () => {
  it("الزائر النضيف: جاهز", () => {
    expect(planNumbersState(snap({ settings: 144 }))).toBe("ready");
  });

  it("لسه ما خلّصش أونبوردنج: نص كلام للمستخدم", () => {
    expect(planNumbersState(snap({ interviewCompleted: false }))).toBe("incomplete");
  });

  it("خلّص أونبوردنج والعدّ ضايع: عيب", () => {
    expect(planNumbersState(snap({ interviewCompleted: true }))).toBe("broken");
  });

  it("قبل ما السنابشن يوصل: مفيش رسالة", () => {
    expect(planNumbersState(undefined)).toBe("loading");
  });
});

describe("planNumbers", () => {
  it("الأرقام بتتحسب من العدّ والتاريخ", () => {
    const numbers = planNumbers(snap({ settings: 144 }), "2027-05-01", 6);
    expect(numbers.items).toBe(144);
    expect(numbers.days).toBeGreaterThan(100);
    expect(numbers.itemsPerDay).toBeGreaterThan(0);
  });

  it("من غير عدّ مفيش أرقام يوم", () => {
    const numbers = planNumbers(snap({}), "2027-05-01", 6);
    expect(numbers.items).toBeNull();
    expect(numbers.itemsPerDay).toBeNull();
  });
});
