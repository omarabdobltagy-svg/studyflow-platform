/**
 * خطوات المذاكرة من نص الدرس نفسه.
 *
 * القالب الثابت هو المشكلة: «حدّد ما يحتاج حفظًا» جملة مالهاش معنى في درس
 * تاريخ بعينه. الخطوة لازم تقول للطالب يعمل إيه في الدرس ده، على صفحته.
 *
 * التوليد بيحصل مرة واحدة لكل درس، وبيتخزن في `lesson_steps`. لو النص مش
 * موجود (درس لسه ما اتعملهوش استخراج)، بترجع `template` ومعاها علم إنها
 * مؤقتة — عشان الشاشة تقدر تقول الفرق، والطالب ما يشوفش «خطأ».
 */

import { pickModel } from "../core/ai/pickModel";
import {
  METHOD_LIBRARY_VERSION,
  chooseMethod,
  chooseMethodFor,
  methodMinutes,
  type MethodDef,
  type MethodStepDef,
  type MethodVariant,
} from "../core/ai/methods";
import { CATALOG_SUBJECTS } from "../core/catalog";

export type StudyStep = {
  id: string;
  order: number;
  label: string;
  hint: string;
  minutes: number;
};

export type StudyStepsResult = {
  steps: StudyStep[];
  origin: "lesson" | "template";
  code: string | null;
};

export const STEPS_MODEL = "@cf/qwen/qwen3.8-27b";
/** آخر ملاذ على Workers AI — نفس الحساب، من غير مفتاح ولا كارد. */
export const CF_FALLBACK_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
/** 3.8 flash — المعرّف من قايمة `v1beta/models` الحقيقية، مش مخمّن. */
export const OPENROUTER_MODEL = "z-ai/glm-5.3:free";
const FLASH_MODEL = "gemini-3.8-flash";
/** الاحتياطي الرخيص اللي أثبت إنه بيرد. */
export const LITE_MODEL = "gemini-3.5-flash-lite";
/* v2: الخطوات بتتولد جوه إطار طريقة من المكتبة، فالكاش القديم مش صالح.
   المحاضرات بتفضل على v2: تجديد الكاش كله مرة واحدة بيضرب الحصة (٢٠ طلب في
   اليوم على المفتاح المجاني)، فالمحاضرة بتقرا الكاش القديم زي ما هو.
   المراجعة مالهاش كاش قديم أصلًا، فبتتولد بالبرومبت الجديد من أول مرة تحت
   مفتاح ونسخة خاصين بيها. */
export const PROMPT_VERSION = "study-steps-v2";
export const REVIEW_PROMPT_VERSION = "study-steps-v3-review";

/** نوع العقدة في لغة الخطوات: محاضرة أول مرة، ولا مراجعة لدرس اتشاف. */
export type StudyStepKind = "lecture" | "review";

/** اسم المادة من كود الدرس، من الكتالوج. `HIS_U1_L1` → «التاريخ». */
export function subjectNameForCode(code: string | null): string | null {
  const prefix = String(code ?? "").split("_")[0].toUpperCase();
  if (!prefix) return null;
  const subject = CATALOG_SUBJECTS.find((entry) => entry.id.split("_")[0].startsWith(prefix));
  return subject?.nameAr ?? null;
}

/** الطريقة اللي المكتبة اختارتها للدرس ده، بشكلها اللي بيطلع في الرد. */
export type StudyMethod = {
  methodId: string;
  nameAr: string;
  nameEn: string;
  author: string;
  sourceShort: string;
  whenToUse: string;
  whyAr: string;
  /** ليه النسخة دي بالذات — الوقت ونوع الدرس. */
  variantWhyAr: string;
  /** كاملة (أول مرة) ولا مضغوطة (مراجعة أو وقت ضيّق). */
  variant: MethodVariant;
  /** دقايق الطريقة في النسخة دي، من المكتبة. */
  minutes: number;
  /** الخطوات الأصلية للطريقة، زي ما المكتبة كتبتها. */
  steps: MethodStepDef[];
  quickSteps: MethodStepDef[];
  quickMinutes: number;
  libraryVersion: number;
};

/**
 * الطريقة والنسخة للدرس: المادة + نوع الدرس + الوقت المتاح.
 *
 * `minutes` هو الوقت اللي الطالب فاضيه للخطوة، و`kind` بيقول الدرس ده أول مرة
 * ولا مراجعة. الاتنين اختياريين: النداء القديم بالكود لوحده بيفضل شغال،
 * وبيرجع محاضرة بلا وقت.
 */
export function studyMethodFor(
  code: string | null,
  options: { kind?: StudyStepKind; minutes?: number | null } = {},
): { method: StudyMethod | null; def: MethodDef | null } {
  const kind: StudyStepKind = options.kind ?? "lecture";
  const selection = chooseMethodFor({
    subjectName: subjectNameForCode(code),
    nodeKind: kind === "review" ? "review" : "lesson",
    minutes: options.minutes ?? null,
  });
  const def = selection.def;
  if (!def) return { method: null, def: null };
  const variantSteps = selection.variant === "full" ? def.steps : def.quickSteps;
  return {
    def,
    method: {
      methodId: def.id,
      nameAr: def.nameAr,
      nameEn: def.nameEn,
      author: def.author,
      sourceShort: def.sourceShort,
      whenToUse: def.whenToUse,
      whyAr: selection.whyAr,
      variantWhyAr: selection.variantWhyAr,
      variant: selection.variant,
      minutes: selection.minutes || methodMinutes(def, selection.variant),
      steps: variantSteps,
      quickSteps: def.quickSteps,
      quickMinutes: def.quickMinutes,
      libraryVersion: METHOD_LIBRARY_VERSION,
    },
  };
}

/**
 * `node_HIS_U1_L1` أو `HIS_U1_L1` → `HIS_U1_L1`. أي حاجة تانية بترجع null.
 *
 * الشاشة كانت بتبعت الكود نفسه في بعض المسارات، والدالة كانت بترجّع null،
 * فالـendpoint كان بيقع على القالب الثابت من غير ما حد يعرف السبب — الخطوة
 * اللي الطالب بيشوفها بتفضل «حدّد ما يحتاج حفظًا» مهما اتظبط التوليد.
 */
export function lessonCodeFromNodeId(nodeId: string): string | null {
  const raw = String(nodeId ?? "").trim();
  /* البادئة اختيارية: `node_` زي ما الخطة بتبعت، و`lesson_` زي ما بعض النداءات
     بتكتب. الكود لوحده مقبول. `node_hw_…` بيفضل مرفوض لأن `hw` صغيرة. */
  /* عقدة المراجعة بتسمّي الدرس اللي بتراجعه: `node_review_PROG_U1_L2` معناها
     `PROG_U1_L2`. من غير السطر ده كل مراجعة كانت بترجع «مش مفتاح درس» وبتقع
     على القالب العام. */
  const stripped = raw.replace(/^(?:node|lesson)_/, "").replace(/^review_/, "");
  const match = /^([A-Z]{2,6}_[A-Za-z0-9_]+)$/.exec(stripped);
  return match ? match[1] : null;
}

/**
 * قص على حد: آخر جملة كاملة جوه الحد، وإلا آخر كلمة، وبعدها «…».
 *
 * `slice(0, 160)` كان بيقطع في نص الكلمة («والهواتف الذ»)، والطالب مش عارف
 * الجملة خلصت ولا لأ. الحد نفسه ما اتغيرش؛ اللي اتغير إن القطع بقى مقروء.
 */
export function cutAtBoundary(text: unknown, limit: number): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const head = clean.slice(0, limit);
  const sentenceEnd = Math.max(
    head.lastIndexOf("."),
    head.lastIndexOf("؟"),
    head.lastIndexOf("!"),
    head.lastIndexOf("؛"),
    head.lastIndexOf(":"),
  );
  /* جملة كاملة في أول نص الحد مش مفيدة: بتضيّع أكتر من نص المساحة. */
  if (sentenceEnd >= Math.floor(limit * 0.5)) {
    return `${head.slice(0, sentenceEnd + 1).trim()}…`;
  }
  const wordEnd = head.lastIndexOf(" ");
  const cut = wordEnd > 0 ? head.slice(0, wordEnd) : head;
  return `${cut.replace(/[\s،؛.,:!؟-]+$/, "").trim()}…`;
}

/** نفس الجملة مكتوبة مرتين: التشكيل والهمزات وتاء المربوطة مش بتفرق. */
export function sameLine(a: string, b: string): boolean {
  const norm = (value: string) =>
    String(value ?? "")
      .replace(/[\s،؛.,:!؟…\-]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .trim();
  const left = norm(a);
  return left.length > 0 && left === norm(b);
}

/**
 * الترقيم والرموز في أول السطر تتشال قبل اختبار فعل الأمر.
 *
 * الموديلات بتكتب «١. اقرأ…» و«- اقرأ…» و«• اقرأ…»، والقاعدة القديمة كانت
 * بتختبر الفعل على أول حرف، فترفض كل خطوة مرقّمة — وده عيب في الـparser مش في
 * الموديل. الشيل بيحصل مرة واحدة في الأول، ومش بيمسّ نص الخطوة نفسه بعد كده.
 */
export function stripLeadingNoise(raw: string): string {
  let text = raw.trim();
  for (let i = 0; i < 4; i += 1) {
    const before = text;
    /* رقم متبوع بنقطة/قوس/شرطة، أو رمز نقطة، أو إيموجي في الأول. */
    text = text
      .replace(/^[\u200e\u200f\s]+/u, "")
      .replace(/^[0-9\u0660-\u0669]{1,2}\s*[.)\-–—:·]\s*/u, "")
      .replace(/^[-–—•·*▪◦●○]\s*/u, "")
      .replace(/^\p{Extended_Pictographic}[\uFE0F\u200D]*\s*/u, "");
    if (text === before) break;
  }
  return text.trim();
}

/** الفعل لازم يبدأ بكلمة أمر، والمدة لازم تبقى معقولة. */
/* مفيش `\b` هنا: حدود الكلمة في JS مبنية على حروف لاتينية، فبعد كلمة عربية
   حدود مفيش، والشرط كان بيرفض كل خطوة. */
const IMPERATIVE = /^(اقرأ|اكتب|حدّد|حدد|افتح|أغلق|اغلق|استرجع|لخّص|لخص|ارسم|قارن|صنّف|صنف|اشرح|راجع|اختبر|عدّد|عدد|اربط|حلّل|حلل|استخرج|دوّن|دون|اسأل|طبّق|طبق)/;

/** أرقام عربية-هندية أو لاتينية → عدد. */
function toInt(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  if (typeof value !== "string") return NaN;
  const latin = value.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const found = /(\d{1,3})/.exec(latin);
  return found ? Number(found[1]) : NaN;
}

/**
 * المخرَج من الموديل مش محل ثقة: بيتقصّ، بيتكرّر، وبيطلع أحيانًا ٧ خطوات.
 * الدالة دي بتقبل ٣-٥ خطوات بس، كل واحدة فعل أمر، وكل واحدة فيها إشارة
 * للدرس نفسه (صفحة أو كلمة من عنوانه) — وإلا بترجع null ونروح للقالب.
 */
export type ParseResult = {
  steps: StudyStep[] | null;
  /** أول سبب رفض، بالعربي، عشان الـdebug يقول السبب بدل ما يسكت. */
  reason: string | null;
  /** كل بند اترفض وسببه — للتشخيص. */
  rejected: { label: string; why: string }[];
};

export function parseGeneratedStepsDetailed(
  raw: string,
  lesson: { title: string; pageStart: number | null; pageEnd: number | null; text?: string },
): ParseResult {
  const rejected: { label: string; why: string }[] = [];
  const fail = (reason: string): ParseResult => ({ steps: null, reason, rejected });
  const text = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return fail("مفيش مصفوفة JSON في مخرَج الموديل");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return fail("JSON مكسور");
  }
  if (!Array.isArray(parsed)) return fail("المخرَج مش مصفوفة");

  /* كلمات الدرس نفسه: لما نمنع أرقام الصفحات برة المدى، الموديل بيسيب الصفحة
     خالص، فخطوة زي «حدّد مكونات السلطة في مصر» بتبقى بلا إشارة للعنوان وهي
     واخدة من نص الدرس. الإشارة لكلمة من النص إشارة للدرس. */
  const textWords = new Set(
    (lesson.text ?? "")
      .replace(/[^\u0621-\u064A\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 5)
      .slice(0, 4000),
  );

  const titleWords = lesson.title
    .replace(/[^\u0621-\u064A\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3);

  const steps: StudyStep[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) {
      rejected.push({ label: String(item).slice(0, 40), why: "البند مش كائن" });
      continue;
    }
    const record = item as Record<string, unknown>;
    /* الترقيم والرموز بتتشال قبل أي اختبار، والنص المنضّف هو اللي بيتخزن. */
    let label = stripLeadingNoise(String(record.label ?? record.step ?? ""));
    let hint = stripLeadingNoise(String(record.hint ?? ""));
    const minutes = toInt(record.minutes);
    /* الموديل بيكتب العنوان اسم («قراءة مفهوم الدولة») ويحط الفعل في الـhint.
       الخطوة اللي الطالب بيقراها لازم تبقى أمر، فناخد نص الموديل نفسه من الـhint
       بدل ما نرفض الخطوة. */
    if (!IMPERATIVE.test(label) && IMPERATIVE.test(hint)) {
      label = hint;
      /* الـhint بقى هو نص الخطوة. لو ساب في مكانه، الطالب بيقرا نفس السطر
         مرتين — وده اللي كان بيطلع «اتأكد من الفهم» فوق «اتأكد من الفهم». */
      hint = "";
    }
    if (label.length < 12) {
      rejected.push({ label: label.slice(0, 40), why: "أقصر من ١٢ حرف" });
      continue;
    }
    if (!IMPERATIVE.test(label)) {
      rejected.push({ label: label.slice(0, 40), why: "مش بيبدأ بفعل أمر" });
      continue;
    }
    if (!Number.isFinite(minutes) || minutes < 3 || minutes > 30) {
      rejected.push({ label: label.slice(0, 40), why: "المدة برة ٣–٣٠" });
      continue;
    }
    /* الخطوة لازم تشاور على الدرس: صفحة، أو كلمة من عنوانه. */
    /* الأرقام في النص عربية-هندية: `\d` في JS مابيمسكهاش. */
    /* أي رقم صفحة برة مدى الدرس = رقم مخترع. الفلتر على النص اللي هيتخزن، وعلى
       الـhint كمان لو الـhint هو اللي بقى نص الخطوة. */
    const outOfRange = (text: string): string | null => {
      if (lesson.pageStart === null || lesson.pageEnd === null) return null;
      const pattern = new RegExp(`(?:ص|صفحة)\\s*([0-9\u0660-\u0669]{1,4})`, "g");
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        const value = toInt(match[1]);
        if (!Number.isFinite(value)) continue;
        if (value < lesson.pageStart || value > lesson.pageEnd) return match[1];
      }
      return null;
    };
    const badPage = outOfRange(label) ?? outOfRange(hint);
    if (badPage) {
      rejected.push({ label: label.slice(0, 40), why: `صفحة برة المدى: ${badPage}` });
      continue;
    }
    const mentionsPage =
      lesson.pageStart !== null &&
      new RegExp(`(ص|صفحة)\\s*[0-9\u0660-\u0669]{1,3}`).test(label);
    const mentionsTitle =
      titleWords.some((word) => label.includes(word)) ||
      [...textWords].some((word) => label.includes(word));
    /* شرط «صفحة أو كلمة من العنوان» بيحمي من خطوة مخترعة في درس عربي/تاريخي
       عنده صفحات وعنوان عربي. درس إنجليزي عنوانه لاتيني ومفيش له ترقيم صفحات
       عربي: المولّد بيكتب الخطوة بالعربي (وده المطلوب) فمابيقدرش يطابق كلمة
       إنجليزية، والفلتر كان بيرفض ٣ بنود سليمة من ٣. القاعدة دي بتتخطى الشرط
       لما يكون الدرس نفسه لاتيني بالكامل. */
    const latinLesson = !/[؀-ۿ]/.test(`${lesson.title} ${lesson.text ?? ""}`.slice(0, 600));
    if (!latinLesson && !mentionsPage && !mentionsTitle) {
      rejected.push({ label: label.slice(0, 40), why: "مش بيشاور على صفحة ولا كلمة من العنوان" });
      continue;
    }
    /* توضيح بيقول الإجابة، أو بيكرر الخطوة، مش توضيح: بيتشال. الخطوة نفسها
       بتفضل — النص اللي الطالب بيقراه هو اللي لازم يبقى سليم. */
    const hintText = cutAtBoundary(hint, 160);
    const keepHint = hintText.length > 0 && !sameLine(hintText, label) && !hintText.includes(label);
    steps.push({
      id: `s${steps.length + 1}`,
      order: steps.length + 1,
      label,
      hint: keepHint ? hintText : "",
      minutes,
    });
    if (steps.length === 5) break;
  }
  if (steps.length < 3) {
    return {
      steps: null,
      reason: `قبلنا ${steps.length} خطوة بس من ${parsed.length} بند، والمطلوب ٣ على الأقل`,
      rejected,
    };
  }
  return { steps, reason: null, rejected };
}

export function parseGeneratedSteps(raw: string, lesson: { title: string; pageStart: number | null; pageEnd: number | null; text?: string }): StudyStep[] | null {
  return parseGeneratedStepsDetailed(raw, lesson).steps;
}

/** الطلب: نص الدرس + عنوانه + صفحاته، والمطلوب مخرَج JSON بس. */
export function buildStepsPrompt(
  lesson: { title: string; pageStart: number | null; pageEnd: number | null; text: string },
  method?: MethodDef | null,
  options: { kind?: StudyStepKind; variant?: MethodVariant; minutes?: number | null } = {},
): { system: string; user: string } {
  const kind: StudyStepKind = options.kind ?? "lecture";
  const variant: MethodVariant = options.variant ?? "quick";
  /* النسخة الكاملة ٤ خطوات، والمضغوطة ٣: نفس أرقام المكتبة، عشان الخطوات
     المولّدة تمشي على إطار الطريقة اللي الطالب شايفها. */
  const stepCount = variant === "full" ? "٤ خطوات بالظبط" : "٣ خطوات بالظبط";
  const pages = lesson.pageStart && lesson.pageEnd ? `ص ${lesson.pageStart}–${lesson.pageEnd}` : "الصفحات اللي في النص";
  /* القص عند ١٢٠٠٠ حرف ممكن يقطع زوج surrogate في النص، وGoogle بترفض الطلب
     كله بـ400 «invalid argument». بنقص على حدود الحروف الكاملة. */
  const body = Array.from(lesson.text)
    .slice(0, 6000)
    .join("")
    /* المحارف اليتيمة (surrogate نصّه، أو حرف تحكّم) بتخلّي Google ترفض الطلب
       كله بـ400 «invalid argument» من غير ما تقول أي وسيط غلط. */
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, "")
    .replace(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ");
  return {
    system: [
      "أنت بتكتب خطوات مذاكرة لطالب ثانوي مصري.",
      "كل خطوة فعل أمر واحد على حاجة في الدرس ده بالتحديد — صفحة، فكرة، مصطلح، أو سؤال من نصه.",
      "ممنوع أي جملة عامة تصلح لأي درس (زي «حدّد ما يحتاج حفظًا» أو «اصنع بطاقة لكل عنصر»).",
      stepCount + ". كل خطوة ٣-٢٥ دقيقة.",
      kind === "review"
        ? "الدرس ده الطالب شافه قبل كده، ودي مراجعة: الخطوات استرجاع وتغطية (اسأل نفسك، اكتب من غير ما تبص، سدّ الفجوة) — ممنوع خطوة «اقرأ الدرس» كأنها أول مرة."
        : "الدرس ده أول مرة يذاكره: ابدأ بقراءة موجّهة، وبعدها فهم، وبعدها استرجاع.",
      options.minutes && options.minutes > 0
        ? `الوقت المتاح للخطوات دي ${options.minutes} دقيقة. مجموع دقايق الخطوات ما يزيدش عنه.`
        : "",
      /* المدى في الـprompt نفسه: الفلتر شبكة أمان، مش الحل. الموديل كان بيكتب
         «ص ٥٦٧» في درس صفحاته ٩–٢٠. */
      lesson.pageStart && lesson.pageEnd
        ? `الصفحات المتاحة في الدرس هي ${lesson.pageStart}–${lesson.pageEnd} فقط. ممنوع تذكر أي رقم صفحة برة المدى ده.`
        : "ممنوع تذكر رقم صفحة مش موجود في النص.",
      "كل خطوة لازم تبدأ بفعل أمر مباشر (اقرأ، اكتب، حدّد، قارن، اشرح…)، مش اسم فعل.",
      /* الـhint كان بيتحول لنص الخطوة لما الـlabel يطلع اسم، فبقى الطالب بيقرا
         نفس السطر مرتين. ولو الـhint قال الإجابة، مبقاش فيه سبب إن الطالب
         يفكر — الاتنين اتقفلوا من هنا ومن الـparser. */
      /* الطريقة من المكتبة بتحدد ترتيب الخطوات، ومحتواها من الدرس. الخطوات
         العامة للطريقة نفسها معروضة في الرد لوحده، مش بدل خطوات الدرس. */
      method
        ? `الطريقة المختارة: ${method.nameAr}. إطارها الأصلي بالترتيب: ${method.steps.map((step) => step.label).join(" ← ")}.`
        : "امشي على ترتيب منطقي: قراءة ← فهم ← استرجاع.",
      method
        ? "خطواتك لازم تمشي في نفس ترتيب إطار الطريقة ده، بس كل خطوة على محتوى الدرس ده بالتحديد: صفحة، أو فكرة، أو مصطلح من نصه. ممنوع تكتب خطوات الطريقة العامة زي ما هي."
        : "",
      "الـhint توضيح للطريقة مش للإجابة: ممنوع يذكر الناتج أو الإجابة اللي الطالب المفروض يوصلها بنفسه، وممنوع يكرر نص الـlabel. لو مفيش حاجة تضيفها، سيب الـhint فاضي \"\".",
      "ردّ بـJSON فقط، بالشكل: [{\"label\":\"...\",\"hint\":\"...\",\"minutes\":8}]",
    ].join("\n"),
    user: `الدرس: ${lesson.title}\n${pages}\n\nالنص:\n${body}`,
  };
}

export type LessonTextRow = { code: string; title: string; page_start: number | null; page_end: number | null; text: string };

/** الصف من D1 بأسماء الأعمدة (page_start) والشكل اللي المحلّل بيقراه
 *  (pageStart). التحويل في مكان واحد بدل ما كل نداء يعمل نسخته. */
function toLessonShape(row: LessonTextRow): { title: string; pageStart: number | null; pageEnd: number | null; text: string } {
  return { title: row.title, pageStart: row.page_start, pageEnd: row.page_end, text: row.text };
}

type Db = { prepare(query: string): { bind(...values: unknown[]): { first<T = unknown>(): Promise<T | null>; run(): Promise<unknown> } } };
type Ai = { run(model: string, options: unknown): Promise<unknown> };

/** بيئة التوليد: Workers AI، ومفتاح Google لـHydrogen. */
export type StepsEnv = {
  DB?: Db;
  AI?: Ai;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENROUTER_API_KEY?: string;
};

type ModelReply = { text: string; finishReason: string | null; usage: unknown; error: string | null };

/**
 * نداء موديل واحد. اللي على Workers AI (`@cf/...`) بيروح للـbinding، والباقي
 * (Hydrogen) بيروح لـGoogle بـ`generateContent` — نفس نمط `geminiRunner` في
 * الـworker، بس هنا عشان مايبقاش فيه استيراد دائري.
 */
async function runModel(env: StepsEnv, model: string, prompt: { system: string; user: string }): Promise<ModelReply> {
  if (model.startsWith("@cf/")) {
    if (!env.AI) return { text: "", finishReason: null, usage: null, error: "الـAI binding مش موجود" };
    try {
      const reply = (await env.AI.run(model, {
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
        max_tokens: 700,
        temperature: 0.3,
      })) as Record<string, unknown> | string;
      if (typeof reply === "string") return { text: reply, finishReason: null, usage: null, error: null };
      const choices = (reply as { choices?: { message?: { content?: string | null }; finish_reason?: string }[] }).choices;
      const content = choices?.[0]?.message?.content;
      const text = content ?? (reply as { response?: string }).response ?? "";
      return {
        text: typeof text === "string" ? text : "",
        finishReason: choices?.[0]?.finish_reason ?? null,
        usage: (reply as { usage?: unknown }).usage ?? null,
        error: null,
      };
    } catch (error) {
      return { text: "", finishReason: null, usage: null, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
    }
  }
  /* OpenRouter: صيغة OpenAI، والموديلات المجانية معرّفها فيه شرطة مائلة. */
  if (model.includes("/") && !model.startsWith("gemini")) {
    const orKey = env.OPENROUTER_API_KEY ?? "";
    if (!orKey) return { text: "", finishReason: null, usage: null, error: "مفيش OPENROUTER_API_KEY على الـworker" };
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${orKey}`,
          "HTTP-Referer": "https://mehwar-omar.studyflow-omar.workers.dev",
          "X-Title": "Mehwar",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              /* json_object forces an object, the prompt asks for an array, so
                 GLM returned ONE step (measured: 33s, 336 chars, 1 step) and the
                 parser rejects fewer than 3. Wrapping the array in "steps"
                 keeps json_object valid, and the parser reads from the first
                 [ to the last ], so it parses exactly as before. */
              content:
                prompt.system +
                '\nمهم: ردّ بكائن JSON بالشكل {"steps":[{"label":"…","hint":"…","minutes":8}]} — المصفوفة جوه "steps".',
            },
            { role: "user", content: prompt.user },
          ],
          max_tokens: 3000,
          temperature: 0.3,
          response_format: { type: "json_object" },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        choices?: { message?: { content?: string }; finish_reason?: string }[];
        usage?: unknown;
        error?: { message?: string };
      };
      if (!res.ok) {
        return { text: "", finishReason: null, usage: body?.usage ?? null, error: `HTTP ${res.status}: ${body?.error?.message ?? "خطأ من OpenRouter"} | ${JSON.stringify(body).slice(0, 400)}` };
      }
      const text = body.choices?.[0]?.message?.content ?? "";
      return { text, finishReason: body.choices?.[0]?.finish_reason ?? null, usage: body?.usage ?? null, error: null };
    } catch (error) {
      return { text: "", finishReason: null, usage: null, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
    }
  }
  const key = env.GEMINI_API_KEY ?? "";
  if (!key) return { text: "", finishReason: null, usage: null, error: "مفيش GEMINI_API_KEY على الـworker" };
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: [{ role: "user", parts: [{ text: prompt.user }] }],
        generationConfig: {
          /* ١٢٠٠ كانت بتخلص في التفكير: 3.8 flash صرف ١١٥٢ توكن تفكير وفضل
             للمخرج ٤٨، فرجع JSON مقطوع. السقف اتفتح، والتفكير اتقفل على flash
             نفسه — الخطوات محتاجة مخرج، مش شرح. */
          maxOutputTokens: 3000,
          temperature: 0.3,
          responseMimeType: "application/json",
          /* flash-lite بيرفض thinkingConfig بـ400 INVALID_ARGUMENT (من غير ما
             يسمّي الحقل)، فبيتبعت للـflash بس. */
          ...(/flash/.test(model) && !/lite/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      usageMetadata?: unknown;
      error?: { message?: string };
    };
    if (!res.ok) {
      /* جسم الرد كامل: رسالة «invalid argument» لوحدها مش بتقول أي وسيط غلط. */
      return { text: "", finishReason: null, usage: body?.usageMetadata ?? null, error: `HTTP ${res.status}: ${body?.error?.message ?? "خطأ من Google"} | ${JSON.stringify(body).slice(0, 700)}` };
    }
    const text = (body.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
    return { text, finishReason: body.candidates?.[0]?.finishReason ?? null, usage: body?.usageMetadata ?? null, error: null };
  } catch (error) {
    return { text: "", finishReason: null, usage: null, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

/**
 * إعادة المحاولة لموديل واحد بس، وعلى سبب واحد بس.
 *
 * Hydrogen بيرجع 503 «ضغط عالي» وهو مزنوق، فمحاولة إضافية بعد نص ثانية
 * بتكلّف حاجة بسيطة. أما 429 (الحصة خلصت) وMAX_TOKENS (المخرج اتقطع) فمش
 * حالات عارضة: نفس النداء هيرجع نفس الحاجة، وإعادة المحاولة بتضيّع وقت
 * الطالب على الفاضي. وأول 429 في عمر الـisolate بيقفل المحاولة خالص.
 */
const quotaExhausted = new Set<string>();
async function runModelWithRetry(env: StepsEnv, model: string, prompt: { system: string; user: string }): Promise<ModelReply> {
  if (quotaExhausted.has(model)) {
    return { text: "", finishReason: null, usage: null, error: `HTTP 429: الحصة اليومية خلصت (${model})` };
  }
  const first = await runModel(env, model, prompt);
  if (first.error !== null && /\b429\b|quota/i.test(first.error)) {
    quotaExhausted.add(model);
    return first;
  }
  const retryable = model === (env.GEMINI_MODEL ?? "gemini-4-hydrogen")
    && first.error !== null
    && /503|high demand|overloaded/i.test(first.error);
  if (!retryable) return first;
  await new Promise((resolve) => setTimeout(resolve, 500));
  return runModel(env, model, prompt);
}

/** السلسلة: Hydrogen أساسي للمهام الثقيلة، Qwen مساعد. */
export function stepsChain(env: StepsEnv): string[] {
  /* Hydrogen الأول. بعده lite لأنه بيرد فعلًا، وQwen آخر ملاذ: بيرجع نص فاضي
     وبيحرق ~٣٧٢ نيورون في النداء. */
  /* Hydrogen اتشال من السلسلة بالقياس: حصته المجانية ٢٠ طلب في اليوم، وبعد ما
     خلصت بقى كل نداء بيروح عليه ويضيّع ٩٢ms مرة و٢٠.٧ ثانية مرة على 429 من
     غير أي نص. اللي بيرد فعلًا: 3.8 flash (اختيار عمر) وأسرع منه lite. */
  const hydrogen = env.GEMINI_MODEL ?? "gemini-4-hydrogen";
  /* الترتيب: Hydrogen، وبعده 3.8 flash (اختيار عمر)، وبعده flash-lite.
     Qwen اتشال من السلسلة بالقياس: بيرجع نص فاضي (`finish_reason: length`)
     وبياخد ~٢٠ ثانية و~٣٧٢ نيورون في كل نداء — وكان بيدفع الطلب الكلي فوق
     الـ١٠٠ ثانية لما Hydrogen يرد 503. */
  /* 3.8 flash الأول: خطواته أدق (٤ خطوات بتغطي الدرس كله مقابل ٣ عند lite).
     التوليد بيحصل مرة واحدة لكل درس وبيتكاش، فالتكلفة الزمنية مرة واحدة. */
  /* GLM المجاني من OpenRouter بين هيدروجين و3.8 flash: حصته ٥٠ في اليوم،
     ولما يرجع 429 بنقفز للي بعده من غير retry. */
  /* الحلقة الأخيرة على Workers AI: نفس الحساب، الـbinding جوه الوركر، حصة
     يومية مجانية من غير كارد ومفتاح. qwen3.8 اتقاس قبل كده ورجّع نص فاضي،
     فالمخبور هنا llama 3.3 70b — instruct بنفس صيغة OpenAI اللي runModel
     بيتعامل معاها. لو رجّع نص فاضي أو JSON مكسور، الخطوات بترجع للقالب زي
     أي فشل تاني، والمكسب إن السلسلة مش بتموت لما حصص جوجل وأوبن راوتر تخلص. */
  const workersAi = env.AI ? CF_FALLBACK_MODEL : null;
  return [hydrogen, OPENROUTER_MODEL, FLASH_MODEL, LITE_MODEL, workersAi].filter((model): model is string => Boolean(model));
}

export async function readLessonText(db: Db | undefined, code: string): Promise<LessonTextRow | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare("SELECT code, title, page_start, page_end, text FROM lesson_texts WHERE code = ?")
      .bind(code)
      .first<LessonTextRow>();
    return row ?? null;
  } catch {
    /* قاعدة لسه ما اترقّتش: مفيش نص، فالقالب. */
    return null;
  }
}

export async function readCachedSteps(
  db: Db | undefined,
  code: string,
  version: string = PROMPT_VERSION,
): Promise<StudyStep[] | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare("SELECT steps_json, prompt_version FROM lesson_steps WHERE code = ?")
      .bind(code)
      .first<{ steps_json: string; prompt_version: string }>();
    if (!row || row.prompt_version !== version) return null;
    const parsed = JSON.parse(row.steps_json) as StudyStep[];
    return Array.isArray(parsed) && parsed.length >= 3 ? parsed : null;
  } catch {
    return null;
  }
}

export async function writeCachedSteps(
  db: Db | undefined,
  code: string,
  steps: StudyStep[],
  model: string = STEPS_MODEL,
  version: string = PROMPT_VERSION,
): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare("INSERT INTO lesson_steps (code, steps_json, model, prompt_version, generated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET steps_json = excluded.steps_json, model = excluded.model, prompt_version = excluded.prompt_version, generated_at = excluded.generated_at")
      .bind(code, JSON.stringify(steps), model, version, new Date().toISOString())
      .run();
  } catch {
    /* الكاش مش شرط: أسوأ حاجة إننا نولّد تاني. */
  }
}

export type StepsDebug = {
  code: string;
  model: string;
  promptVersion: string;
  hasText: boolean;
  textChars: number;
  /** نص الموديل زي ما رجع بالحرف، من غير أي تعديل. */
  raw: string | null;
  /** شكل الرد كامل لما `raw` فاضي — عشان نشوف الحقول الحقيقية. */
  rawReply: string | null;
  /** استهلاك الـtokens لو الموديل رجّعه. */
  usage: unknown;
  /** رسالة الاستثناء لو النداء نفسه فشل. */
  aiError: string | null;
  /** سبب رفض الـparser، بالعربي. */
  parseReason: string | null;
  rejected: { label: string; why: string }[];
  steps: StudyStep[] | null;
  /** مين اللي رد فعلاً: معرّف الموديل، أو null لو كل السلسلة فشلت. */
  answeredBy: string | null;
  /** كل محاولة في السلسلة، بالترتيب. */
  attempts: {
    model: string;
    error: string | null;
    finishReason: string | null;
    usage: unknown;
    textLen: number;
    parseReason: string | null;
  }[];
};

/**
 * نفس مسار التوليد، بس بيرجّع كل حاجة شافها: نص الموديل الخام، ورسالة
 * الاستثناء، وسبب رفض الـparser. مبيغيّرش الـprompt ولا الفلتر ومبيكتبش في
 * الكاش — عشان يفضل تشخيص، مش توليد.
 */
/**
 * توليد مسبق لكل الدروس، دفعة كل نداء.
 *
 * 3.8 flash بياخد ~٤٢ ثانية للدرس، فطلبه والشاشة مفتوحة غلط. هنا بنولّد في
 * الخلفية بنفس الـprompt ونفس الـparser بالظبط (نفس الكود، مش نسخة تانية)،
 * والطالب بيلاقي الخطوات في الكاش فورًا. درس فاشل بيتسجل فشله وبيتخطى —
 * مفيش تسلسل بيوقف الدفعة، إلا لو المفتاح رد 429: ساعتها الدفعة كلها بتقف.
 */
export type PregenResult = {
  done: number;
  remaining: number;
  failures: { code: string; reason: string }[];
  stoppedOnRateLimit: boolean;
};

export async function pregenStepsBatch(env: StepsEnv, limit = 6): Promise<PregenResult> {
  const empty: PregenResult = { done: 0, remaining: 0, failures: [], stoppedOnRateLimit: false };
  const db = env.DB as unknown as {
    prepare(sql: string): { bind(...v: unknown[]): { all<T = unknown>(): Promise<{ results?: T[] }> } };
  } | undefined;
  if (!db) return empty;
  const pendingSql =
    "SELECT l.code AS code FROM lesson_texts l LEFT JOIN lesson_steps s ON s.code = l.code AND s.prompt_version = ?1 WHERE s.code IS NULL AND length(trim(l.text)) > 200 ORDER BY l.code";
  let codes: string[] = [];
  let remainingBefore = 0;
  try {
    const rows = await db.prepare(`${pendingSql} LIMIT ?2`).bind(PROMPT_VERSION, limit).all<{ code: string }>();
    codes = (rows.results ?? []).map((row) => row.code);
    const counted = await db.prepare(`SELECT count(*) AS n FROM (${pendingSql})`).bind(PROMPT_VERSION).all<{ n: number }>();
    remainingBefore = Number(counted.results?.[0]?.n ?? 0);
  } catch {
    return empty;
  }
  let done = 0;
  let stopped = false;
  const failures: { code: string; reason: string }[] = [];
  for (const code of codes) {
    const lesson = await readLessonText(env.DB, code);
    if (!lesson) {
      failures.push({ code, reason: "مفيش نص" });
      continue;
    }
    const prompt = buildStepsPrompt(toLessonShape(lesson));
    let ok = false;
    let reason = "مفيش نص";
    let quotaHit = false;
    for (const model of stepsChain(env)) {
      const reply = await runModelWithRetry(env, model, prompt);
      /* 429 على موديل واحد مش نهاية الدفعة: بنكمّل على اللي بعده. الدفعة بتقف
         بس لما السلسلة كلها تكون خلصت حصتها. */
      if (reply.error && /\b429\b|quota/i.test(reply.error)) {
        quotaHit = true;
        reason = reply.error;
        continue;
      }
      if (!reply.text) {
        reason = reply.error ?? "نص فاضي";
        continue;
      }
      const parsed = parseGeneratedStepsDetailed(reply.text, toLessonShape(lesson));
      if (parsed.steps && parsed.steps.length >= 3) {
        await writeCachedSteps(env.DB, code, parsed.steps, model);
        ok = true;
        break;
      }
      reason = parsed.reason ?? "مرفوض";
    }
    if (!ok && quotaHit && reason && /429|quota/i.test(reason)) {
      stopped = true;
      break;
    }
    if (ok) done += 1;
    else failures.push({ code, reason });
  }
  return { done, remaining: Math.max(0, remainingBefore - done), failures, stoppedOnRateLimit: stopped };
}

export async function debugStepsForLesson(env: { DB?: Db; AI?: Ai }, code: string): Promise<StepsDebug> {
  const base: StepsDebug = {
    code,
    model: STEPS_MODEL,
    promptVersion: PROMPT_VERSION,
    hasText: false,
    textChars: 0,
    raw: null,
    rawReply: null,
    usage: null,
    aiError: null,
    parseReason: null,
    rejected: [],
    steps: null,
    answeredBy: null,
    attempts: [],
  };
  const lesson = await readLessonText(env.DB, code);
  if (!lesson) return { ...base, parseReason: "مفيش نص للدرس في lesson_texts" };
  base.hasText = true;
  base.textChars = (lesson.text ?? "").length;
  const prompt = buildStepsPrompt(toLessonShape(lesson));
  const attempts: { model: string; ms: number; error: string | null; finishReason: string | null; usage: unknown; textLen: number; raw: string; parseReason: string | null }[] = [];
  for (const model of stepsChain(env)) {
    /* العدّاد لكل موديل: من غيره «٨٥ ثانية» رقم واحد من غير ما نعرف فين راح. */
    const t0 = Date.now();
    const reply = await runModelWithRetry(env, model, prompt);
    const ms = Date.now() - t0;
    const parsed = reply.text ? parseGeneratedStepsDetailed(reply.text, toLessonShape(lesson)) : { steps: null, reason: "مفيش نص", rejected: [] };
    /* الرد الخام لكل محاولة: الرفض من غير النص اللي اترفض تشخيص أعمى. */
    attempts.push({ model, ms, error: reply.error, finishReason: reply.finishReason, usage: reply.usage, textLen: reply.text.length, raw: reply.text.slice(0, 1200), parseReason: parsed.reason });
    if (!reply.error && reply.text && parsed.steps) {
      return { ...base, raw: reply.text, rawReply: null, usage: reply.usage, rejected: parsed.rejected, steps: parsed.steps, answeredBy: model, attempts };
    }
    if (!base.raw && reply.text) base.raw = reply.text;
    /* أسباب الرفض من آخر محاولة رجّعت نص — من غيرها الـdebug بيقول «صفر خطوة»
       ومش بيقول ليه. */
    if (reply.text && parsed.rejected.length > 0) base.rejected = parsed.rejected;
    if (!base.aiError && reply.error) base.aiError = reply.error;
    if (!base.parseReason && parsed.reason) base.parseReason = parsed.reason;
  }
  return { ...base, answeredBy: null, attempts };
}


/**
 * ليه الخطوات رجعت القالب. السبب بيطلع مع الرد، مش بيتسكت عنه.
 *
 * الـendpoint كان بيرجّع `origin: "template"` وبس: الشاشة بتعرض القالب، ومفيش
 * حاجة تقول إن التوليد فشل ولا ليه — لا في اللوج ولا في الرد. النوع ده بيسمّي
 * الحلقة اللي وقعت.
 */
export type StepsReason = "no-text" | "cache-only" | "rejected" | "model-error" | "bad-node";

export type StepsOutcome = {
  steps: StudyStep[] | null;
  from: "cache" | "lesson" | null;
  reason: StepsReason | null;
  /** آخر سبب فشل بالعربي، مقصوص ومتظبط — من غير أجسام رد ولا مفاتيح. */
  detail: string | null;
  /** الطريقة اللي المكتبة اختارتها للدرس — بتفضل معروضة حتى لو الخطوات من الكاش. */
  method: StudyMethod | null;
};

/** رسالة الفشل للطالب/اللوج: سطر واحد، من غير JSON ولا توكن. */
function shortError(value: string | null | undefined): string | null {
  const text = String(value ?? "")
    .replace(/\{[\s\S]*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0 ? text.slice(0, 160) : null;
}

/**
 * الخطوات لدرس: كاش → توليد → كاش.
 *
 * نفس المسار القديم بالظبط، بس بيرجّع معاه الحلقة اللي وقفت والسبب. `null` في
 * `steps` معناها القالب، و`reason` بتقول ليه.
 */
export async function stepsForLessonDetailed(
  env: { DB?: Db; AI?: Ai },
  code: string,
  options: { generate?: boolean; kind?: StudyStepKind; minutes?: number | null } = {},
): Promise<StepsOutcome> {
  /* الطريقة بتتحدد من المادة ونوع الدرس والوقت، وهي pure — فبتتحسب مرة وتنزل
     مع كل رد، من الكاش أو من التوليد. */
  const kind: StudyStepKind = options.kind ?? "lecture";
  const { method, def } = studyMethodFor(code, { kind, minutes: options.minutes ?? null });
  /* الكاش مفتاحه الكود + النوع + النسخة: مراجعة الدرس مش نسخة من محاضرته.
     المحاضرة مفتاحها الكود لوحده زي v2 بالظبط، عشان الكاش القديم يتقرا. */
  const review = kind === "review";
  const cacheKey = review ? `${code}#review#${method?.variant ?? "quick"}` : code;
  const cacheVersion = review ? REVIEW_PROMPT_VERSION : PROMPT_VERSION;
  const cached = await readCachedSteps(env.DB, cacheKey, cacheVersion);
  if (cached) return { steps: cached, from: "cache", reason: null, detail: null, method };
  if (options.generate === false) {
    return { steps: null, from: null, reason: "cache-only", detail: "مفيش خطوات متولّدة للدرس ده لسه", method };
  }
  const lesson = await readLessonText(env.DB, code);
  if (!lesson) {
    return { steps: null, from: null, reason: "no-text", detail: "مفيش نص مستخرج للدرس ده لسه", method };
  }
  const prompt = buildStepsPrompt(toLessonShape(lesson), def, {
    kind,
    variant: method?.variant ?? "quick",
    minutes: options.minutes ?? null,
  });
  /* Hydrogen الأول، وQwen بعده. أول موديل يرجّع خطوات مقبولة بيكسب، والباقي
     ما بيتنداش — الـneuron والـquota بيتحسبوا على كل نداء. */
  let lastError: string | null = null;
  let lastReject: string | null = null;
  for (const model of stepsChain(env)) {
    const reply = await runModelWithRetry(env, model, prompt);
    if (reply.error || !reply.text) {
      lastError = reply.error ?? lastError;
      continue;
    }
    const parsed = parseGeneratedStepsDetailed(reply.text, toLessonShape(lesson));
    if (!parsed.steps) {
      lastReject = parsed.reason ?? lastReject;
      continue;
    }
    /* الموديل اللي رد فعلاً بيتسجّل — الصف كان بيقول Qwen وهو ما ردّش. */
    await writeCachedSteps(env.DB, cacheKey, parsed.steps, model, cacheVersion);
    return { steps: parsed.steps, from: "lesson", reason: null, detail: null, method };
  }
  if (lastReject) return { steps: null, from: null, reason: "rejected", detail: shortError(lastReject), method };
  return { steps: null, from: null, reason: "model-error", detail: shortError(lastError) ?? "كل الموديلات فشلت", method };
}

/** الخطوات لدرس، أو `null` للقالب. الشكل القديم — اللي عايز السبب يستخدم اللي فوق. */
export async function stepsForLesson(
  env: { DB?: Db; AI?: Ai },
  code: string,
  options: { generate?: boolean } = {},
): Promise<StudyStep[] | null> {
  return (await stepsForLessonDetailed(env, code, options)).steps;
}
