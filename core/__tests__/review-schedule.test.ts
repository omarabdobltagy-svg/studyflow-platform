import { describe, expect, it } from "vitest";
import { REVIEW_INTERVAL_DAYS, REVIEW_RETRY_DAYS, reviewDueOn } from "../planner";
import type { LessonProgressState } from "../types";

/**
 * المراجعة المتباعدة: الدرس اللي خلص مش بيختفي من الخطة.
 *
 * قبل كده المراجعة كانت بتتولّد للدرس اللي اتشاف وما اكتملش بس، فالطالب اللي
 * بيخلّص كل حاجة بيقعد على خطة فاضية لحد آخر السنة.
 */
function done(over: Partial<LessonProgressState> = {}): LessonProgressState {
  return {
    lessonId: "ARB_U1_L1",
    exposures: 1,
    covered: true,
    confirmedCompletion: true,
    lastExposureAt: "2026-12-01T09:00:00.000Z",
    lastSourceId: null,
    confidence: 80,
    needsExplanation: false,
    failedSourceIds: [],
    ...over,
  };
}

describe("مواعيد المراجعة", () => {
  it("الفترات في مكان واحد: ٧ و٣٠، والرجوع بعد ٣", () => {
    expect([...REVIEW_INTERVAL_DAYS]).toEqual([7, 30]);
    expect(REVIEW_RETRY_DAYS).toBe(3);
  });

  it("الدرس المكتمل مش مرشح في نفس يومه، ولا قبل ٧ أيام", () => {
    expect(reviewDueOn(done(), "2026-12-01")).toBe(false);
    expect(reviewDueOn(done(), "2026-12-07")).toBe(false);
    expect(reviewDueOn(done(), "2026-12-08")).toBe(true);
  });

  it("المراجعة التانية للدرس اللي الطالب قال عليه «مش فاهم»: بعد ٣٠ يوم من الأولى", () => {
    const first = done({ reviewedAt: ["2026-12-08T09:00:00.000Z"], needsExplanation: true });
    expect(reviewDueOn(first, "2027-01-06")).toBe(false);
    expect(reviewDueOn(first, "2027-01-07")).toBe(true);
  });

  it("درس عدّى تمام بياخد مراجعة واحدة: مفيش مراجعة تانية من غير «مش فاهم»", () => {
    const first = done({ reviewedAt: ["2026-12-08T09:00:00.000Z"], needsExplanation: false });
    expect(reviewDueOn(first, "2027-01-07")).toBe(false);
    expect(reviewDueOn(first, "2027-06-01")).toBe(false);
  });

  it("مرتين وبس — بعد كده الدرس بيخرج من قايمة المراجعة", () => {
    const twice = done({
      reviewedAt: ["2026-12-08T09:00:00.000Z", "2027-01-07T09:00:00.000Z"],
      needsExplanation: true,
    });
    expect(reviewDueOn(twice, "2027-03-01")).toBe(false);
  });

  it("اللي اتشاف وما اكتملش يرجع بعد ٣ أيام، مش في نفس اليوم", () => {
    const seen = done({ confirmedCompletion: false, covered: false, lastExposureAt: "2026-12-01T09:00:00.000Z" });
    expect(reviewDueOn(seen, "2026-12-01")).toBe(false);
    expect(reviewDueOn(seen, "2026-12-03")).toBe(false);
    expect(reviewDueOn(seen, "2026-12-04")).toBe(true);
  });

  it("اللي بدأه وما خلصهوش بيتكمّل مش بيتراجع", () => {
    const started = done({ confirmedCompletion: false, covered: false, started: true });
    expect(reviewDueOn(started, "2027-01-01")).toBe(false);
  });
});
