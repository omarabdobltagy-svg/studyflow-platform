import { describe, expect, it } from "vitest";
import {
  PROMPT_VERSION,
  buildStepsPrompt,
  cutAtBoundary,
  lessonCodeFromNodeId,
  parseGeneratedSteps,
  sameLine,
  stepsForLessonDetailed,
  stripLeadingNoise,
  studyMethodFor,
  subjectNameForCode,
} from "../study-steps";
import { METHOD_LIBRARY_VERSION } from "../../core/ai/methods";

const lesson = { title: "بناء الدولة المصرية واستمرارها عبر التاريخ", pageStart: 9, pageEnd: 20 };

const good = JSON.stringify([
  { label: "اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية وحدّد ٣ منها", hint: "الخريطة جنب النص", minutes: 12 },
  { label: "اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", hint: "", minutes: 8 },
  { label: "اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", hint: "", minutes: 10 },
]);

describe("lessonCodeFromNodeId", () => {
  it("بياخد كود الدرس من مفتاح العقدة", () => {
    expect(lessonCodeFromNodeId("node_HIS_U1_L1")).toBe("HIS_U1_L1");
    expect(lessonCodeFromNodeId("node_PROG_P2_U3_L2")).toBe("PROG_P2_U3_L2");
  });
  it("بيقبل كود الدرس لوحده، لأن الشاشة بتبعته كده في بعض المسارات", () => {
    /* قبل كده كان بيرجع null، فالـendpoint كان بيقع على القالب الثابت والنص
       بيتولّد ومحدش شايفه. */
    expect(lessonCodeFromNodeId("HIS_U1_L1")).toBe("HIS_U1_L1");
    expect(lessonCodeFromNodeId("lesson_PROG_P2_U3_L2")).toBe("PROG_P2_U3_L2");
    expect(lessonCodeFromNodeId("  node_HIS_U1_L1  ")).toBe("HIS_U1_L1");
  });
  it("بيرجع null لأي مفتاح مش درس", () => {
    expect(lessonCodeFromNodeId("node_hw_PROG_HW_L6_THEORY")).toBeNull();
    expect(lessonCodeFromNodeId("hw_PROG_HW_L6_THEORY")).toBeNull();
    expect(lessonCodeFromNodeId("")).toBeNull();
  });
});

describe("parseGeneratedSteps", () => {
  it("بيقبل ٣-٥ خطوات فعل أمر فيها إشارة للدرس", () => {
    const steps = parseGeneratedSteps(good, lesson);
    expect(steps).toHaveLength(3);
    expect(steps?.[0].label).toContain("اقرأ");
    expect(steps?.[0].minutes).toBe(12);
  });

  it("بيرفض القوالب العامة اللي عمر رفضها", () => {
    const template = JSON.stringify([
      { label: "حدّد ما يحتاج حفظًا", minutes: 8 },
      { label: "اصنع بطاقة لكل عنصر", minutes: 8 },
      { label: "استرجع اليوم وغدًا", minutes: 8 },
    ]);
    expect(parseGeneratedSteps(template, lesson)).toBeNull();
  });

  it("بيرفض أقل من ٣ خطوات، والدقايق برة المدى، والمخرَج المكسور", () => {
    expect(parseGeneratedSteps(JSON.stringify([{ label: "اقرأ ص ٩ عن الدولة", minutes: 8 }]), lesson)).toBeNull();
    expect(
      parseGeneratedSteps(
        JSON.stringify([
          { label: "اقرأ ص ٩ عن الدولة وأركانها", minutes: 90 },
          { label: "اكتب أركان الدولة الأربعة", minutes: 8 },
          { label: "اشرح الدولة المصرية الحديثة", minutes: 8 },
        ]),
        lesson,
      ),
    ).toBeNull();
    expect(parseGeneratedSteps("مش JSON خالص", lesson)).toBeNull();
  });

  it("بيشيل الترقيم والرموز قبل اختبار فعل الأمر، والنص المخزّن منضّف", () => {
    /* الموديلات بترقّم: «١.» و«1.» و«-» و«•». القاعدة القديمة كانت بتختبر الفعل
       على أول حرف فترفضهم كلهم. */
    const numbered = JSON.stringify([
      { label: "١. اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية وحدّد ٣ منها", minutes: 12 },
      { label: "2) اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", minutes: 8 },
      { label: "• اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", minutes: 10 },
    ]);
    const steps = parseGeneratedSteps(numbered, lesson);
    expect(steps).toHaveLength(3);
    expect(steps?.[0].label.startsWith("اقرأ")).toBe(true);
    expect(steps?.[1].label.startsWith("اكتب")).toBe(true);
    expect(steps?.[2].label.startsWith("اشرح")).toBe(true);
    expect(stripLeadingNoise("♟️ ١. اقرأ الدولة")).toBe("اقرأ الدولة");
    expect(stripLeadingNoise("اقرأ الدولة")).toBe("اقرأ الدولة");
  });

  it("بيرفض أي رقم صفحة (مش بس اللي برة المدى)، وياخد نص الـhint لو الـlabel اسم", () => {
    /* رقم الصفحة بيمسك الطالب بطبعة معينة، فمرفوض حتى لو جوه المدى. */
    const outOfRange = JSON.stringify([
      { label: "اقرأ ص ١١ عن الدولة المصرية", hint: "", minutes: 8 },
      { label: "اكتب أركان الدولة الأربعة", hint: "", minutes: 8 },
      { label: "اشرح الدولة المصرية الحديثة", hint: "", minutes: 8 },
    ]);
    expect(parseGeneratedSteps(outOfRange, lesson)).toBeNull();

    /* العنوان اسم فعل والـhint أمر: الخطوة تاخد نص الـhint نفسه. */
    const nounLabel = JSON.stringify([
      { label: "قراءة مفهوم الدولة", hint: "اقرأ فقرة مفهوم الدولة المصرية وأركانها الأربعة", minutes: 8 },
      { label: "استنتاج أركان الدولة", hint: "استخرج من فقرة أركان الدولة المصرية ومكوناتها", minutes: 10 },
      { label: "تحديد واجبات المواطن", hint: "حدّد من فقرة واجبات الشعب تجاه الدولة المصرية", minutes: 7 },
    ]);
    const steps = parseGeneratedSteps(nounLabel, lesson);
    expect(steps).toHaveLength(3);
    expect(steps?.[0].label.startsWith("اقرأ")).toBe(true);
  });

  it("بيشيل أسوار الماركداون حوالين الـJSON", () => {
    const steps = parseGeneratedSteps("```json\n" + good + "\n```", lesson);
    expect(steps).toHaveLength(3);
  });
});

describe("buildStepsPrompt", () => {
  it("بيحط عنوان الدرس ونصه، ومبعتش مدى الصفحات، وبيطلب JSON", () => {
    const prompt = buildStepsPrompt({ ...lesson, text: "أهداف الدرس: يتعرّف مفهوم الدولة." });
    expect(prompt.user).toContain("بناء الدولة المصرية");
    expect(prompt.user).not.toContain("ص 9–20");
    expect(prompt.system).toContain("ممنوع رقم صفحة");
    expect(prompt.user).toContain("أهداف الدرس");
    expect(prompt.system).toContain("JSON");
  });
});

describe("قطع الـhint على حد", () => {
  it("مابيقطعش في نص الكلمة", () => {
    const text =
      "اقرا الفقرة الأولى وبعدين علّم على كل سبب ونتيجة، وبعد كده اقفل الكتاب واكتب اللي فهمته بأسلوبك، وبعدين افتح الكتاب وصحّح الناقص وقارن بين اللي كتبته واللي في الكتاب، وراجع التواريخ اللي نسيتها.";
    const cut = cutAtBoundary(text, 160);
    expect(cut.length).toBeLessThanOrEqual(162);
    expect(cut.endsWith("…")).toBe(true);
    const kept = cut.slice(0, -1).trim();
    expect(text.startsWith(kept)).toBe(true);
    expect([" ", "،", ".", "؛", ""]).toContain(text.charAt(kept.length));
  });

  it("بيسيب النص القصير زي ما هو", () => {
    expect(cutAtBoundary("الخريطة جنب النص", 160)).toBe("الخريطة جنب النص");
  });
});

describe("الـhint المكرر أو اللي بيقول الإجابة", () => {
  it("بيشيل الـhint لما يتحول لنص الخطوة", () => {
    /* الموديل بيكتب العنوان اسم ويحط الفعل في الـhint، والـparser بينقل الفعل
       للـlabel. قبل كده الـhint كان بيفضل مكانه، فالطالب بيقرا نفس السطر مرتين. */
    const payload = JSON.stringify([
      { label: "قراءة مفهوم الدولة", hint: "اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية", minutes: 12 },
      { label: "اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", hint: "", minutes: 8 },
      { label: "اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", hint: "", minutes: 10 },
    ]);
    const steps = parseGeneratedSteps(payload, lesson);
    expect(steps).toHaveLength(3);
    expect(steps?.[0].label).toBe("اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية");
    expect(steps?.[0].hint).toBe("");
  });

  it("بيشيل التوضيح اللي بيكرر الخطوة بحروف مختلفة", () => {
    const payload = JSON.stringify([
      { label: "اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية", hint: "اقرأ فقرة مرتكزات الموقع الجيوسياسي في نص الدولة المصرية!", minutes: 12 },
      { label: "اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", hint: "من غير ما تبص في الكتاب", minutes: 8 },
      { label: "اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", hint: "", minutes: 10 },
    ]);
    const steps = parseGeneratedSteps(payload, lesson);
    expect(steps?.[0].hint).toBe("");
    expect(steps?.[1].hint).toBe("من غير ما تبص في الكتاب");
  });

  it("sameLine بيمسك الهمزات والتاء المربوطة", () => {
    expect(sameLine("اقرا الدرس", "اقرأ الدرس")).toBe(true);
    expect(sameLine("الخلق جوهر الفضيلة", "الخلق جوهر الفضيله")).toBe(true);
    expect(sameLine("اقرا الدرس", "اقفل الكتاب")).toBe(false);
    expect(sameLine("", "")).toBe(false);
  });

  it("الـprompt بيقول للموديل إن الـhint للطريقة مش للإجابة", () => {
    const prompt = buildStepsPrompt({ ...lesson, text: "نص الدرس" });
    expect(prompt.system).toContain("مش للإجابة");
    expect(prompt.system).toContain("ممنوع يكرر نص الـlabel");
  });
});

describe("سبب القالب", () => {
  const row = { code: "HIS_U1_L1", title: lesson.title, page_start: 9, page_end: 20, text: "نص الدرس عن بناء الدولة المصرية".repeat(20) };
  const dbWith = (value: unknown) => ({
    prepare: () => ({ bind: () => ({ first: async () => value, run: async () => ({}) }) }),
  });

  it("بيقول cache-only لما نطلب من غير توليد", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith(null) }, "HIS_U1_L1", { generate: false });
    expect(outcome.steps).toBeNull();
    expect(outcome.reason).toBe("cache-only");
    expect(outcome.detail).toContain("متولّدة");
  });

  it("بيقول no-text لما الدرس ملوش نص", async () => {
    const outcome = await stepsForLessonDetailed({ DB: dbWith(null) }, "HIS_U1_L1", {});
    expect(outcome.steps).toBeNull();
    expect(outcome.reason).toBe("no-text");
  });

  it("بيقول model-error لما كل الموديلات تفشل، ومعاه السبب", async () => {
    const db = { prepare: (sql: string) => ({ bind: () => ({ first: async () => (sql.includes("lesson_texts") ? row : null), run: async () => ({}) }) }) };
    const outcome = await stepsForLessonDetailed({ DB: db }, "HIS_U1_L1", {});
    expect(outcome.steps).toBeNull();
    expect(outcome.reason).toBe("model-error");
    expect(outcome.detail).toMatch(/مفتاح|OPENROUTER|GEMINI/);
    expect(outcome.detail?.length ?? 0).toBeLessThanOrEqual(160);
  });

  it("بيولّد ويكتب في الكاش لما موديل يرد خطوات مقبولة", async () => {
    let written = 0;
    const db = {
      prepare: (sql: string) => ({
        bind: () => ({
          first: async () => (sql.includes("lesson_texts") ? row : null),
          run: async () => {
            if (sql.includes("INSERT INTO lesson_steps")) written += 1;
            return {};
          },
        }),
      }),
    };
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: good }] } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    try {
      const outcome = await stepsForLessonDetailed({ DB: db, GEMINI_API_KEY: "test-key" }, "HIS_U1_L1", {});
      expect(outcome.reason).toBeNull();
      expect(outcome.from).toBe("lesson");
      expect(outcome.steps).toHaveLength(3);
      expect(written).toBe(1);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("مكتبة الطرق", () => {
  it("بيجيب اسم المادة من كود الدرس", () => {
    expect(subjectNameForCode("HIS_U1_L1")).toBe("التاريخ");
    expect(subjectNameForCode("PROG_P2_U3_L2")).toBe("البرمجة والذكاء الاصطناعي");
    expect(subjectNameForCode(null)).toBeNull();
  });

  it("بيختار طريقة من المكتبة بأسمائها وخطواتها الأصلية ومصدرها", () => {
    const { method } = studyMethodFor("HIS_U1_L1");
    expect(method).not.toBeNull();
    expect(method?.methodId).toBeTruthy();
    expect(method?.nameAr.length ?? 0).toBeGreaterThan(3);
    expect(method?.sourceShort.length ?? 0).toBeGreaterThan(2);
    expect(method?.steps.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(method?.quickSteps.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(method?.libraryVersion).toBe(METHOD_LIBRARY_VERSION);
  });

  it("الجدول بيتقرا لكل مادة، ولكل اختيار سبب من المكتبة", () => {
    for (const code of ["HIS_U1_L1", "ARB_U1_L1", "ENG1_U1_L1", "PROG_P2_U3_L2"]) {
      const method = studyMethodFor(code).method;
      expect(method, code).not.toBeNull();
      expect(method?.whyAr.length ?? 0, code).toBeGreaterThan(10);
    }
    /* ملاحظة: التاريخ والعربي النصي بيرجعوا نفس الطريقة (sq3r) لأن ده اختيار
       المكتبة نفسها في CHOICE_TABLE — مش افتراض مني. */
  });

  it("إطار الطريقة بيدخل الـprompt، والخطوات تفضل من الدرس", () => {
    const def = studyMethodFor("HIS_U1_L1").def!;
    const prompt = buildStepsPrompt({ ...lesson, text: "نص الدرس" }, def);
    expect(prompt.system).toContain("الطريقة المختارة");
    expect(prompt.system).toContain(def.nameAr);
    expect(prompt.system).toContain("ممنوع تكتب خطوات الطريقة العامة");
  });

  it("رد القالب بيقول السبب وبياخد الطريقة معاه", async () => {
    const dbWith = (value: unknown) => ({
      prepare: () => ({ bind: () => ({ first: async () => value, run: async () => ({}) }) }),
    });
    const outcome = await stepsForLessonDetailed({ DB: dbWith(null) }, "HIS_U1_L1", { generate: false });
    expect(outcome.reason).toBe("cache-only");
    expect(outcome.method?.nameAr).toBeTruthy();
  });
});

/**
 * نص الـprompt والفلتر هما اللي بيحددوا الخطوات، والكاش بيفتكر النتيجة.
 * `PROMPT_VERSION` هو اللي بيكسر الكاش — فلو النص اتغيّر من غير ما الرقم
 * يتغيّر، الإصلاح بيوصل للحسابات الجديدة بس والقديمة بتفضل على الخطوات
 * القديمة للأبد. التيست ده بيفشل في الحالة دي ويقول إيه اللي ناقص.
 */
describe("بصمة الـprompt", () => {
  const PROMPT_VERSION_NOW = "study-steps-v4-nopages";
  const PROMPT_HASH_NOW = "1qeuq98";

  const hash = (value: string): string => {
    let h = 0x811c9dc5;
    for (let i = 0; i < value.length; i += 1) {
      h ^= value.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36);
  };

  it("أي تعديل في نص الـprompt لازم معاه رفع PROMPT_VERSION", () => {
    const prompt = buildStepsPrompt({
      title: "بناء الدولة المصرية واستمرارها عبر التاريخ",
      pageStart: 9,
      pageEnd: 20,
      text: "أهداف الدرس: يتعرّف مفهوم الدولة.",
    });
    const fingerprint = hash(`${prompt.system}\n---\n${prompt.user}`);
    expect({ version: PROMPT_VERSION, hash: fingerprint }).toEqual({
      version: PROMPT_VERSION_NOW,
      hash: PROMPT_HASH_NOW,
    });
  });
});
