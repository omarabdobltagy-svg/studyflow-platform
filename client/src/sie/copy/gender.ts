import { useSyncExternalStore } from "react";

/**
 * ذكر ولا أنثى — طبقة النصوص.
 *
 * الشاشة مبتكتبش «اكتب» و«اكتبي» في مكانين. كل جملة بتتغير بالجنس ليها مفتاح
 * هنا، والمفتاح ليه صيغتين. الشاشة بتنادي `g("start.restart")` وبس.
 *
 * ليه مفاتيح وملف واحد:
 * - الجملة اللي بتتغير بالجنس موجودة في مكان واحد، فمستحيل تتحسن في شاشة
 *   وتنسى في شاشة تانية.
 * - مراجعة النصوص (باشير أو عمر) بتقرا ملف واحد بدل ٩ ملفات.
 * - الجملة اللي شكلها واحد للاتنين **مالهاش مفتاح**. مش بنعمل زوج متطابق
 *   عشان يبان شغل: المفتاح معناه «فيه اختلاف فعلًا».
 *
 * الصيغة الافتراضية مذكر، وده نص المنتج الحالي بالحرف: طالب مالوش جنس محفوظ
 * (زائر لسه ما اتسألش، أو حساب قديم قبل الحقل) بيشوف نفس الكلام اللي كان
 * بيشوفه قبل الطبقة — مفيش انحدار.
 */

export type Gender = "m" | "f";

type Pair = { m: string; f: string };

export const GENDER_COPY = {
  /* ---- الترحيب: أول شاشة (امتحانك إمتى؟) ---- */
  "onboard.pick_date": { m: "حدد التاريخ بنفسك", f: "حددي التاريخ بنفسك" },
  "onboard.approx_sub": { m: "بنحسب على أسوأ حالة، وتغيّره وقت ما تحب", f: "بنحسب على أسوأ حالة، وتغيّريه وقت ما تحبي" },
  "onboard.mode.tasks": {
    m: "كل يوم عدد مهام، وخلصها وقت ما تخلص.",
    f: "كل يوم عدد مهام، وخلصيها وقت ما تخلصي.",
  },

  /* ---- قايمة الانتظار ---- */
  "waitlist.cta": { m: "سجّل حسابك", f: "سجّلي حسابك" },
  "waitlist.body": {
    m: "المنصة بتفتح على دفعات. سجّل حسابك ونحطك في القايمة، وهنبلغك أول ما دورك يجي.",
    f: "المنصة بتفتح على دفعات. سجّلي حسابك ونحطك في القايمة، وهنبلغك أول ما دورك يجي.",
  },
  "waitlist.review": { m: "راجع بياناتك", f: "راجعي بياناتك" },
  "waitlist.note": {
    m: "حسابك شغال ومحفوظ، وتقدر تدخل في أي وقت تشوف حالة القايمة.",
    f: "حسابك شغال ومحفوظ، وتقدري تدخلي في أي وقت تشوفي حالة القايمة.",
  },

  /* ---- حلقة البداية: النظام ← الخطة ---- */
  "start.restart": { m: "ابدأ من جديد", f: "ابدئي من جديد" },
  "start.later": { m: "كمّل بعدين", f: "كمّلي بعدين" },
  "start.save_plan": { m: "احفظ الخطة", f: "احفظي الخطة" },
  "start.save_plan_account": { m: "احفظ خطتك — إنشاء حساب", f: "احفظي خطتك — إنشاء حساب" },
  "start.plan.edit_answers": { m: "عدّل إجاباتي", f: "عدّلي إجاباتي" },
  "start.system.pick_first": {
    m: "اختار نظامك الأول عشان نعرض الشعب المتاحة.",
    f: "اختاري نظامك الأول عشان نعرض الشعب المتاحة.",
  },
  "start.system.other_note": { m: "هتكتب شعبتك وموادك بنفسك", f: "هتكتبي شعبتك وموادك بنفسك" },
  "start.missing_from_started": {
    m: "ناقص من {label} اللي أنت بدأته.",
    f: "ناقص من {label} اللي أنت بدأتيه.",
  },
  "wizard.name_placeholder": { m: "الاسم زي ما بتحب يظهر في ملفك", f: "الاسم زي ما بتحبي يظهر في ملفك" },
  "start.issue.pick_system": { m: "اختار نظامك الدراسي.", f: "اختاري نظامك الدراسي." },
  "start.issue.pick_year": { m: "اختار سنتك الدراسية.", f: "اختاري سنتك الدراسية." },
  "start.issue.type_track": { m: "اكتب اسم الشعبة أو المسار.", f: "اكتبي اسم الشعبة أو المسار." },
  "start.issue.pick_branch": { m: "اختار شعبتك.", f: "اختاري شعبتك." },
  "start.issue.pick_elective": {
    m: "اختار مادة تخصصك — الشعبة دي فيها مادة اختيارية.",
    f: "اختاري مادة تخصصك — الشعبة دي فيها مادة اختيارية.",
  },

  /* ---- إكمال الملف: واقف فين ---- */
  "start.where.title": { m: "إنت واقف فين؟", f: "إنت واقفة فين؟" },
  "start.where.pick_last": {
    m: "دوس على آخر درس واقف عنده — وخلاص.",
    f: "دوسي على آخر درس واقفة عنده — وخلاص.",
  },
  "start.where.pick_last_explain": {
    m: "دوس على آخر درس واقف عنده. اللي قبله بيتعلّم لوحده، واللي تشيله بيبقى فجوة.",
    f: "دوسي على آخر درس واقفة عنده. اللي قبله بيتعلّم لوحده، واللي تشيليه بيبقى فجوة.",
  },
  "start.where.choose": { m: "أو اختار:", f: "أو اختاري:" },
  "start.where.standing_here": { m: "إنت واقف هنا في", f: "إنت واقفة هنا في" },
  "start.headline.standing": {
    m: "إنت واقف عند {label} — «{title}»",
    f: "إنت واقفة عند {label} — «{title}»",
  },

  /* ---- خطوة الوقوف داخل «إكمال الملف» ---- */
  "start.progress.title": { m: "إنت واقف فين دلوقتي؟", f: "إنت واقفة فين دلوقتي؟" },
  "start.progress.set_stand": { m: "حدد وقوفك", f: "حددي وقوفك" },
  "start.progress.done_fixing": { m: "خلصت التصحيح", f: "خلصتي التصحيح" },
  "start.progress.add_subject": {
    m: "ضيف مادة واحدة على الأقل عشان نكمل.",
    f: "ضيفي مادة واحدة على الأقل عشان نكمل.",
  },

  /* ---- معالج الملف (/onboarding) ---- */
  "wizard.issue.name": { m: "اكتب اسم الطالب.", f: "اكتبي اسم الطالب." },
  "wizard.issue.birth": { m: "اختار تاريخ الميلاد.", f: "اختاري تاريخ الميلاد." },
  "wizard.issue.teacher": { m: "اختار مدرس {subject}.", f: "اختاري مدرس {subject}." },
  "wizard.issue.mode": { m: "حدد طريقة متابعة {subject}.", f: "حددي طريقة متابعة {subject}." },
  "wizard.issue.schedule": {
    m: "سجّل موعد محاضرة {subject} أو حدد إن الموعد لسه مش ثابت.",
    f: "سجّلي موعد محاضرة {subject} أو حددي إن الموعد لسه مش ثابت.",
  },
  "wizard.empty.system": {
    m: "اختار النظام الدراسي الأول عشان نعرض السنوات المتاحة.",
    f: "اختاري النظام الدراسي الأول عشان نعرض السنوات المتاحة.",
  },
  "wizard.empty.track": {
    m: "اختار المسار الأول عشان نعرض المواد.",
    f: "اختاري المسار الأول عشان نعرض المواد.",
  },
  "wizard.empty.subjects": { m: "اختار مواد الأول.", f: "اختاري مواد الأول." },
  "wizard.custom_teacher": {
    m: "مفيش مدرس متسجل للمادة دي في الكتالوج — اكتب اسم المدرس بنفسك.",
    f: "مفيش مدرس متسجل للمادة دي في الكتالوج — اكتبي اسم المدرس بنفسك.",
  },
  "wizard.save": { m: "احفظ ملفي", f: "احفظي ملفي" },
  "wizard.open_plan": { m: "افتح خطتي", f: "افتحي خطتي" },
  "wizard.done_body": {
    m: "حفظنا بياناتك ومدرسيك ومواعيدك في جلسة الزائر بتاعتك. تقدر ترجع تعدّل أي حاجة من الإعدادات بعدين.",
    f: "حفظنا بياناتك ومدرسيك ومواعيدك في جلسة الزائر بتاعتك. تقدري ترجعي تعدّلي أي حاجة من الإعدادات بعدين.",
  },
  "wizard.age_hint": { m: "بنحسب سنّك أول ما تختار التاريخ", f: "بنحسب سنّك أول ما تختاري التاريخ" },
} as const satisfies Record<string, Pair>;

export type GenderKey = keyof typeof GENDER_COPY;

/* ---- الحالة ----
   الجنس بيتقرا في الرسم، ومش بيتنقل prop في كل مكوّن. المخزن ده هو المصدر
   الوحيد: الشاشة اللي اختار فيها الطالب بتكتب فيه، و`g` بيقرا منه، والـhook
   بيخلّي الشاشات اللي بتعرض نصوص تتحدث لما يتغيّر. */

let current: Gender | null = null;
const listeners = new Set<() => void>();

export function setGender(next: Gender | null): void {
  if (next === current) return;
  current = next;
  listeners.forEach((notify) => notify());
}

export function getGender(): Gender | null {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** الشاشة اللي بتعرض نصوص جنسية بتحط السطر ده عشان تتحدث لو الجنس اتغيّر. */
export function useGender(): Gender | null {
  return useSyncExternalStore(subscribe, getGender, getGender);
}

/**
 * النص بصيغته للجنس المطلوب. `gender` اختياري: من غيرها بنقرا الحالة، ولو
 * الحالة لسه فاضية بنرجع للمذكر — نفس نص المنتج قبل الطبقة.
 */
export function g(
  key: GenderKey,
  gender?: Gender | null,
  vars?: Record<string, string | number>,
): string {
  const pick: Gender = gender ?? current ?? "m";
  const pair: Pair = GENDER_COPY[key];
  let text: string = pair[pick];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}

/** للمراجعة: كل مفتاح بصيغتيه — بيستخدمه الاختبار وشاشة المعاينة. */
export function genderCopyTable(): Array<{ key: GenderKey; m: string; f: string }> {
  return (Object.keys(GENDER_COPY) as GenderKey[]).map((key) => ({
    key,
    m: GENDER_COPY[key].m,
    f: GENDER_COPY[key].f,
  }));
}
