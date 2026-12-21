import { describe, expect, it } from "vitest";
import { buildStepsPrompt, lessonCodeFromNodeId, parseGeneratedSteps, stripLeadingNoise } from "../study-steps";

const lesson = { title: "بناء الدولة المصرية واستمرارها عبر التاريخ", pageStart: 9, pageEnd: 20 };

const good = JSON.stringify([
  { label: "اقرأ ص ١١ عن مرتكزات الموقع الجيوسياسي وحدّد ٣ منها", hint: "الخريطة جنب النص", minutes: 12 },
  { label: "اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", hint: "", minutes: 8 },
  { label: "اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", hint: "", minutes: 10 },
]);

describe("lessonCodeFromNodeId", () => {
  it("بياخد كود الدرس من مفتاح العقدة", () => {
    expect(lessonCodeFromNodeId("node_HIS_U1_L1")).toBe("HIS_U1_L1");
    expect(lessonCodeFromNodeId("node_PROG_P2_U3_L2")).toBe("PROG_P2_U3_L2");
  });
  it("بيرجع null لأي مفتاح مش درس", () => {
    expect(lessonCodeFromNodeId("node_hw_PROG_HW_L6_THEORY")).toBeNull();
    expect(lessonCodeFromNodeId("HIS_U1_L1")).toBeNull();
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
      { label: "١. اقرأ ص ١١ عن مرتكزات الموقع الجيوسياسي وحدّد ٣ منها", minutes: 12 },
      { label: "2) اكتب من الذاكرة أركان الدولة الأربعة بعد قراءة الدرس", minutes: 8 },
      { label: "• اشرح الفرق بين الدولة المصرية الحديثة والدولة القديمة", minutes: 10 },
    ]);
    const steps = parseGeneratedSteps(numbered, lesson);
    expect(steps).toHaveLength(3);
    expect(steps?.[0].label.startsWith("اقرأ")).toBe(true);
    expect(steps?.[1].label.startsWith("اكتب")).toBe(true);
    expect(steps?.[2].label.startsWith("اشرح")).toBe(true);
    expect(stripLeadingNoise("♟️ ١. اقرأ ص ٩")).toBe("اقرأ ص ٩");
    expect(stripLeadingNoise("اقرأ ص ٩")).toBe("اقرأ ص ٩");
  });

  it("بيرفض أي صفحة برة مدى الدرس، وياخد نص الـhint لو الـlabel اسم", () => {
    /* الموديل كتب «ص ٥٦٧» في درس صفحاته ٩–٢٠ — رقم مخترع، والخطوة تترفض. */
    const outOfRange = JSON.stringify([
      { label: "اقرأ ص ٥٦٧ عن الدولة", hint: "", minutes: 8 },
      { label: "اكتب أركان الدولة الأربعة", hint: "", minutes: 8 },
      { label: "اشرح الدولة المصرية الحديثة", hint: "", minutes: 8 },
    ]);
    expect(parseGeneratedSteps(outOfRange, lesson)).toBeNull();

    /* العنوان اسم فعل والـhint أمر: الخطوة تاخد نص الـhint نفسه. */
    const nounLabel = JSON.stringify([
      { label: "قراءة مفهوم الدولة", hint: "اقرأ ص ١٠ عن مفهوم الدولة وأركانها الأربعة", minutes: 8 },
      { label: "استنتاج أركان الدولة", hint: "استخرج من ص ١٢ أركان الدولة ومكوناتها", minutes: 10 },
      { label: "تحديد واجبات المواطن", hint: "حدّد من ص ١٤ واجبات الشعب تجاه الدولة", minutes: 7 },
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
  it("بيحط عنوان الدرس وصفحاته ونصه، وبيطلب JSON", () => {
    const prompt = buildStepsPrompt({ ...lesson, text: "أهداف الدرس: يتعرّف مفهوم الدولة." });
    expect(prompt.user).toContain("بناء الدولة المصرية");
    expect(prompt.user).toContain("ص 9–20");
    expect(prompt.user).toContain("أهداف الدرس");
    expect(prompt.system).toContain("JSON");
  });
});
