import { describe, expect, it } from "vitest";
import { derivedLessonMinutes, lessonDurationMin, medianKnownLessonMinutes } from "../lesson-durations";

/**
 * «مش معروف» ≠ صفر. اللي هنا بيقيس الجزء اللي في `lesson-durations.ts`: المدة
 * الحقيقية لما تكون معروفة، وتقدير مشتق وموسوم لما تكون مش معروفة، و`null`
 * لما مفيش أي أساس للتقدير.
 */
describe("مدة الدرس ومصدرها", () => {
  it("بيرجّع المدة الحقيقية للدروس اللي في جدول المنصة", () => {
    expect(lessonDurationMin("التشبيه")).toBe(33);
    expect(lessonDurationMin("بلاغة: التشبيه")).toBe(33);
  });

  it("بيرجّع null لما المنصة ما ادّتش مدة — مش صفر", () => {
    expect(lessonDurationMin("الحملة الفرنسية على مصر")).toBeNull();
    expect(lessonDurationMin("")).toBeNull();
  });

  it("وسيط المدد المعروفة رقم حقيقي من الجدول، مش مخترع", () => {
    const median = medianKnownLessonMinutes();
    expect(median).not.toBeNull();
    expect(median!).toBeGreaterThan(0);
    /* الوسيط لازم يقع بين أقصر وأطول مدة معروفة. */
    expect(median!).toBeGreaterThanOrEqual(28);
    expect(median!).toBeLessThanOrEqual(129);
  });

  it("التقدير المشتق بيطلع في مدى معقول، ومش من غير أساس", () => {
    const derived = derivedLessonMinutes({ subjectName: "التاريخ", skillCount: 3, lessonCount: 1 });
    expect(derived).not.toBeNull();
    expect(derived!).toBeGreaterThanOrEqual(15);
    expect(derived!).toBeLessThanOrEqual(90);
    /* درس ملوش مهارات ولا دروس مربوطة: مفيش تقدير، والواجهة تقول «مش معروف». */
    expect(derivedLessonMinutes({ subjectName: "التاريخ", skillCount: 0, lessonCount: 0 })).toBeNull();
  });
});
