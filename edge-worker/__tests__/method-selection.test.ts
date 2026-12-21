import { describe, expect, it } from "vitest";
import {
  PROMPT_VERSION,
  REVIEW_PROMPT_VERSION,
  buildStepsPrompt,
  lessonCodeFromNodeId,
  stepsForLessonDetailed,
  studyMethodFor,
} from "../study-steps";

/**
 * اختيار الطريقة بالمدخلات التلاتة اللي عمر طلبها: المادة، والوقت، ونوع الدرس.
 *
 * قبل كده كان بالمادة بس، والنسخة المضغوطة على طول، وعقد المراجعة بلا خطوات.
 */
const cases = [
  { label: "عربي · أول مرة · ٦٠ دقيقة", code: "ARB_U1_L1", kind: "lecture" as const, minutes: 60 },
  { label: "عربي · أول مرة · ١٥ دقيقة", code: "ARB_U1_L1", kind: "lecture" as const, minutes: 15 },
  { label: "عربي · مراجعة", code: "ARB_U1_L1", kind: "review" as const, minutes: null },
  { label: "برمجة · أول مرة · ٩٠ دقيقة", code: "PROG_P2_U3_L2", kind: "lecture" as const, minutes: 90 },
  { label: "برمجة · أول مرة · ٢٠ دقيقة", code: "PROG_P2_U3_L2", kind: "lecture" as const, minutes: 20 },
  { label: "تاريخ · أول مرة · مفيش وقت", code: "HIS_U1_L1", kind: "lecture" as const, minutes: null },
  { label: "إنجليزي · مراجعة · ٣٠ دقيقة", code: "ENG1_U1_L1", kind: "review" as const, minutes: 30 },
  { label: "عربي · أول مرة · ٨ دقايق", code: "ARB_U1_L1", kind: "lecture" as const, minutes: 8 },
  { label: "عربي · أول مرة · ٥ دقايق", code: "ARB_U1_L1", kind: "lecture" as const, minutes: 5 },
  { label: "برمجة · أول مرة · ١٠ دقايق", code: "PROG_P2_U3_L2", kind: "lecture" as const, minutes: 10 },
];

describe("اختيار الطريقة والنسخة", () => {
  it("الجدول اللي اتقاس — مثبّت كتوقّعات", () => {
    const table = cases.map((item) => {
      const { method } = studyMethodFor(item.code, { kind: item.kind, minutes: item.minutes });
      return [item.label, method?.methodId, method?.variant, method?.minutes, method?.steps.length];
    });
    expect(table).toEqual([
      ["عربي · أول مرة · ٦٠ دقيقة", "sq3r", "full", 30, 4],
      ["عربي · أول مرة · ١٥ دقيقة", "sq3r", "quick", 9, 3],
      ["عربي · مراجعة", "active_recall", "quick", 7, 3],
      ["برمجة · أول مرة · ٩٠ دقيقة", "feynman", "full", 17, 4],
      ["برمجة · أول مرة · ٢٠ دقيقة", "feynman", "full", 17, 4],
      ["تاريخ · أول مرة · مفيش وقت", "sq3r", "full", 30, 4],
      ["إنجليزي · مراجعة · ٣٠ دقيقة", "active_recall", "quick", 7, 3],
      ["عربي · أول مرة · ٨ دقايق", "sq3r", "quick", 9, 3],
      ["عربي · أول مرة · ٥ دقايق", "sq3r", "quick", 9, 3],
      ["برمجة · أول مرة · ١٠ دقايق", "feynman", "quick", 6, 3],
    ]);
  });

  it("المادة بتغيّر الطريقة — مش طريقة واحدة للكل", () => {
    const arabic = studyMethodFor("ARB_U1_L1", { kind: "lecture", minutes: 60 }).method?.methodId;
    const prog = studyMethodFor("PROG_P2_U3_L2", { kind: "lecture", minutes: 60 }).method?.methodId;
    const history = studyMethodFor("HIS_U1_L1", { kind: "lecture", minutes: 60 }).method?.methodId;
    const ids = new Set([arabic, prog, history].filter(Boolean));
    expect(ids.size).toBeGreaterThanOrEqual(2);
  });

  it("الوقت بيغيّر النسخة: ٦٠ دقيقة كاملة، ١٥ مضغوطة", () => {
    const full = studyMethodFor("ARB_U1_L1", { kind: "lecture", minutes: 60 }).method;
    const quick = studyMethodFor("ARB_U1_L1", { kind: "lecture", minutes: 15 }).method;
    expect(full?.variant).toBe("full");
    expect(quick?.variant).toBe("quick");
    expect(full!.steps.length).toBeGreaterThan(quick!.steps.length);
    expect(quick!.minutes).toBeLessThan(full!.minutes);
    expect(quick!.variantWhyAr).toContain("15");
    expect(full!.variantWhyAr).toContain("60");
  });

  it("نوع الدرس بيغيّر النسخة: المراجعة مضغوطة دايمًا", () => {
    const review = studyMethodFor("ARB_U1_L1", { kind: "review", minutes: 90 }).method;
    expect(review?.variant).toBe("quick");
    expect(review!.variantWhyAr).toContain("شفته قبل كده");
  });

  it("المراجعة بتاخد طريقة مختلفة عن المحاضرة لما الجدول بيقول كده", () => {
    const lecture = studyMethodFor("ARB_U1_L1", { kind: "lecture", minutes: 60 }).method?.methodId;
    const review = studyMethodFor("ARB_U1_L1", { kind: "review", minutes: 60 }).method?.methodId;
    expect(lecture).toBeTruthy();
    expect(review).toBeTruthy();
    expect(review).not.toBe(lecture);
  });
});

describe("عقد المراجعة", () => {
  it("بتتقري: كود الدرس + نوع مراجعة", () => {
    expect(lessonCodeFromNodeId("node_review_HIS_U2_L2")).toBe("HIS_U2_L2");
    expect(lessonCodeFromNodeId("node_HIS_U2_L2")).toBe("HIS_U2_L2");
  });

  it("الـprompt بيفرّق بين المراجعة وأول مرة، وبيطلب عدد خطوات النسخة", () => {
    const lesson = { title: "التشبيه", pageStart: 9, pageEnd: 20, text: "نص الدرس" };
    const review = buildStepsPrompt(lesson, null, { kind: "review", variant: "quick", minutes: 15 });
    expect(review.system).toContain("مراجعة");
    expect(review.system).toContain("٣ خطوات بالظبط");
    expect(review.system).toContain("15");
    const first = buildStepsPrompt(lesson, null, { kind: "lecture", variant: "full", minutes: 60 });
    expect(first.system).toContain("٤ خطوات بالظبط");
    expect(first.system).toContain("أول مرة");
  });
});

describe("المراجعة ليها خطوات، مش bad-node", () => {
  const row = { code: "HIS_U2_L2", title: "الحملة الفرنسية", page_start: 30, page_end: 40, text: "نص الدرس".repeat(40) };
  const cachedSteps = [
    { id: "s1", order: 1, label: "اسأل نفسك عن أسباب الحملة من غير ما تبص", hint: "", minutes: 3 },
    { id: "s2", order: 2, label: "اكتب اللي فاكره عن محمد علي وقارنه", hint: "", minutes: 4 },
    { id: "s3", order: 3, label: "سدّ الفجوة من صفحة 34", hint: "", minutes: 3 },
  ];
  function dbWith(cacheKeyHit: string | null) {
    return {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          async first() {
            if (sql.includes("lesson_texts")) return row;
            if (sql.includes("lesson_steps")) {
              return String(values[0]) === cacheKeyHit ? { steps_json: JSON.stringify(cachedSteps), prompt_version: REVIEW_PROMPT_VERSION } : null;
            }
            return null;
          },
          async run() {
            return {};
          },
        }),
      }),
    };
  }

  it("عقدة مراجعة بتاخد خطوات من كاش المراجعة، بطريقة الاسترجاع", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith("HIS_U2_L2#review#quick") as never }, "HIS_U2_L2", {
      generate: false,
      kind: "review",
      minutes: 30,
    });
    expect(outcome.steps).toHaveLength(3);
    expect(outcome.from).toBe("cache");
    expect(outcome.method?.variant).toBe("quick");
    expect(outcome.method?.methodId).toBe("active_recall");
  });

  it("كاش المحاضرة مش بيتقرا كأنه مراجعة", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith("HIS_U2_L2#lecture#full") as never }, "HIS_U2_L2", {
      generate: false,
      kind: "review",
      minutes: 30,
    });
    expect(outcome.steps).toBeNull();
    expect(outcome.reason).toBe("cache-only");
  });
});

describe("الكاش التدريجي: المحاضرات على القديم، المراجعة بس بتتجدد", () => {
  const row = { code: "ARB_U1_L1", title: "التشبيه", page_start: 9, page_end: 20, text: "نص الدرس".repeat(40) };
  const oldSteps = [
    { id: "s1", order: 1, label: "اقرأ التشبيه من صفحة 9 وحدّد طرفي الجملة", hint: "", minutes: 8 },
    { id: "s2", order: 2, label: "اكتب مثالين للتشبيه من عندك", hint: "", minutes: 5 },
    { id: "s3", order: 3, label: "قارن مثالك بمثال الكتاب", hint: "", minutes: 5 },
  ];
  function dbWith(hitKey: string, hitVersion: string) {
    return {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          async first() {
            if (sql.includes("lesson_texts")) return row;
            if (sql.includes("lesson_steps")) {
              /* الاستعلام بياخد الكود بس، والنسخة بتتقارن في الكود بعد القراءة. */
              return String(values[0]) === hitKey
                ? { steps_json: JSON.stringify(oldSteps), prompt_version: hitVersion }
                : null;
            }
            return null;
          },
          async run() {
            return {};
          },
        }),
      }),
    };
  }

  it("المحاضرة بتقرا الكاش بمفتاح الكود لوحده — مفيش تجديد جماعي", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith("ARB_U1_L1", PROMPT_VERSION) as never }, "ARB_U1_L1", {
      generate: false,
      kind: "lecture",
      minutes: 60,
    });
    expect(outcome.steps).toHaveLength(3);
    expect(outcome.from).toBe("cache");
  });

  it("نفس الكاش مابيتقراش كمراجعة — المراجعة ليها مفتاحها ونسختها", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith("ARB_U1_L1", PROMPT_VERSION) as never }, "ARB_U1_L1", {
      generate: false,
      kind: "review",
      minutes: 30,
    });
    expect(outcome.steps).toBeNull();
    expect(outcome.reason).toBe("cache-only");
  });
});
