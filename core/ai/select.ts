/**
 * edge-worker/ai/select.ts
 *
 * محرك اختيار طريقة المذاكرة — **حتمي بالكامل**، مفيش LLM هنا.
 * نفس المدخلات = نفس الطريقة، ونفس سطر «ليه». كل قرار ليه breakdown بالأرقام
 * عشان أي حد (أو الـAI في م٢) يقدر يشرحه أو يراجعه.
 *
 * Drop-in: edge-worker/ai/select.ts — بيستورد methods.ts بس.
 */

import {
  METHODS,
  METHOD_LIBRARY_VERSION,
  MethodDef,
  PlanNodeKind,
  SubjectKind,
  getMethod,
  methodsFor,
} from "./methods";

/* -------------------------------------------------------------------------- */
/* أنواع البيانات                                                              */
/* -------------------------------------------------------------------------- */

/** 1 = واطية، 2 = متوسطة، 3 = عالية */
export type Energy = 1 | 2 | 3;

export interface MethodSignals {
  energy: Energy;
  energyFrom: "checkin" | "derived";
  /** دقايق متأخرة في التراكم (backlog.totalMinutes) */
  backlogMinutes: number;
  /** عدد المهام المتأخرة (backlog.overdueCount) */
  overdueCount: number;
  /** دقايق فاضلة النهاردة = capMin*intensity − minutesStudiedToday (أقل حاجة ٠) */
  timeLeftMin: number;
  /** المدة المخططة للكارت نفسه (node.estimateMin) — الميزانية = min(timeLeftMin, nodeEstimateMin) */
  nodeEstimateMin?: number | null;
  /** دقايق فاضلة لحد آخر studyWindow */
  minutesLeftInWindow: number;
  subjectKind: SubjectKind;
  nodeKind: PlanNodeKind;
  /** كام يوم على أقرب امتحان للمادة (null = مفيش) */
  examInDays: number | null;
  /** الدرس ده اتفتح/اتشاف قبل كده ولا أول مرة */
  exposure: "first" | "seen" | "unknown";
  /** معدل إتمام كل طريقة من تاريخ الطالب: methodId → 0..1 (افتراضي 0.5) */
  effectiveness: Record<string, number>;
}

export interface NodeMethodStep {
  id: string;
  order: number;
  label: string;
  hint: string;
  minutes: number;
  done: boolean;
  doneAt: string | null;
}

export interface NodeMethod {
  methodId: string;
  nameAr: string;
  nameEn?: string;
  author?: string;
  /** النسخة المعروضة: كاملة أو مضغوطة. */
  variant?: "full" | "quick";
  fullMinutes?: number;
  quickMinutes?: number;
  /** "ai" = المحرك اختارها (الافتراضي)، "student" = الطالب غيّرها بإيده */
  source: "ai" | "student";
  chosenAt: string;
  whyAr: string;
  confidence: "confirmed" | "probable";
  steps: NodeMethodStep[];
  signals: MethodSignals;
  libraryVersion: number;
}

export interface ScorePart {
  criterion:
    | "energyFit"
    | "timeFit"
    | "examProximity"
    | "exposureFit"
    | "subjectFit"
    | "backlogFit"
    | "effectiveness";
  label: string;
  points: number;
  max: number;
  noteAr: string;
}

export interface CandidateScore {
  methodId: string;
  nameAr: string;
  total: number;
  parts: ScorePart[];
}

export interface SelectionResult {
  methodId: string;
  nameAr: string;
  whyAr: string;
  confidence: "confirmed" | "probable";
  score: number;
  runnerUp: { methodId: string; nameAr: string; score: number } | null;
  candidates: CandidateScore[];
  signals: MethodSignals;
}

/* -------------------------------------------------------------------------- */
/* ١. معادلة الطاقة                                                           */
/* -------------------------------------------------------------------------- */

/**
 * خريطة الشدة — `settings.intensity` رقم من ١ لـ٦ (افتراضي ٣)، مش enum نصي.
 * من `core/types.ts:21` (PlanIntensity).
 */
export const INTENSITY_FACTOR: Record<number, number> = {
  1: 0.6,
  2: 0.75,
  3: 1,
  4: 1.15,
  5: 1.3,
  6: 1.5,
};

/**
 * نافذة المذاكرة — تلات قيم بس، مفيش ساعات مخزنة (`core/types.ts:23`).
 * بنحوّلها لساعات بتوقيت القاهرة. النافذة اللي عدّت = ٠.
 */
export const STUDY_WINDOW_HOURS: Record<string, { start: number; end: number }> = {
  morning: { start: 6, end: 12 },
  afternoon: { start: 12, end: 18 },
  night: { start: 18, end: 24 },
};

/**
 * دقايق فاضلة في نافذة المذاكرة من ساعة معيّنة.
 * القاعدة: لو إحنا جوّه النافذة ⇒ الباقي؛ لو برّاها (قبلها أو بعدها) ⇒ ٠.
 * مفيش تخمين لنافذة اليوم اللي جاي — الوقت الفاضل الحقيقي جاي من `timeLeftToday`.
 */
export function minutesLeftInWindow(
  studyWindow: string,
  nowHour: number,
  nowMinute = 0,
): number {
  const w = STUDY_WINDOW_HOURS[studyWindow];
  if (!w) return 0;
  const now = nowHour * 60 + nowMinute;
  const start = w.start * 60;
  const end = w.end * 60;
  if (now < start || now >= end) return 0;
  return end - now;
}

/** الوقت الفاضل النهاردة = capMin × معامل الشدة − اللي ذاكره بالفعل. */
export function timeLeftToday(input: {
  capMin: number;
  intensity: number;
  minutesStudiedToday: number;
}): number {
  const factor = INTENSITY_FACTOR[input.intensity] || 1;
  return Math.max(0, Math.round(input.capMin * factor) - input.minutesStudiedToday);
}

/**
 * أقرب امتحان للمادة بالأيام. **قاعدة صارمة:** لو `dateIso` فاضي (امتحان متوقع)
 * بنرجع `null` وممنوع نخترع رقم — `hasExactDate`/`dateStatus` موجودين عشان كده.
 */
export function examInDaysFor(
  exams: { subjectName?: string | null; dateIso?: string | null }[],
  subjectName: string | null | undefined,
  todayIso: string,
): number | null {
  if (!subjectName) return null;
  const today = Date.parse(todayIso + "T00:00:00Z");
  if (!Number.isFinite(today)) return null;
  let best: number | null = null;
  for (const ex of exams) {
    if (!ex || ex.subjectName !== subjectName) continue;
    if (!ex.dateIso) continue; // متوقع → null، مش تخمين
    const t = Date.parse(ex.dateIso + "T00:00:00Z");
    if (!Number.isFinite(t)) continue;
    const days = Math.round((t - today) / 86400000);
    if (days < 0) continue;
    if (best === null || days < best) best = days;
  }
  return best;
}

/**
 * الطاقة النهاردة. القاعدة:
 *   ١. لو فيه check-in للطالب النهاردة → هو المصدر (مصدر الحقيقة).
 *   ٢. لو مفيش → تُشتق من إشارات موجودة، وبتتعلّم إنها derived عشان الواجهة
 *      تسأل مرة واحدة وتعرض النتيجة.
 *
 * الاشتقاق (بيبدأ من ٢ = متوسطة):
 *   − ١ لو التراكم كبير: overdueCount >= 5  أو backlogMinutes > 3×capMin
 *   − ١ لو الوقت متأخر: minutesLeftInWindow < 45
 *   + ١ لو بدأ بدري وشغّال: minutesStudiedToday > 0 و < capMin×0.5 و hour < 20
 *   clamp بين ١ و ٣
 *
 * ليه كده: مفيش في الداتا إشارة مباشرة للطاقة. المؤشرات دي (تراكم + وقت متأخر
 * + بداية بدري) هي اللي بتفرق فعليًا بين جلسة حقيقية وجلسة «بذاكر وأنا ميت».
 * وأي قيمة derived بتتعلّم — يعني مش بنقدّم تخمين كأنه حقيقة.
 */
export function deriveEnergy(input: {
  checkin?: Energy | null;
  capMin: number;
  backlogMinutes: number;
  overdueCount: number;
  minutesLeftInWindow: number;
  minutesStudiedToday: number;
  hour: number;
}): { energy: Energy; from: "checkin" | "derived"; whyAr: string } {
  if (input.checkin === 1 || input.checkin === 2 || input.checkin === 3) {
    return { energy: input.checkin, from: "checkin", whyAr: "على حسب اللي قلته النهاردة." };
  }

  const reasons: string[] = [];
  let e = 2;

  const bigBacklog =
    input.overdueCount >= 5 || input.backlogMinutes > Math.max(120, input.capMin * 3);
  if (bigBacklog) {
    e -= 1;
    reasons.push("التراكم كبير");
  }
  // تنبيه: الخصم ده بس وإحنا جوّه النافذة وآخرها. لو إحنا برّا النافذة أصلًا
  // (مثلًا الطالب بيفتح الصبح ونافذته بالليل) مش معناها إن طاقته واطية.
  if (input.minutesLeftInWindow > 0 && input.minutesLeftInWindow < 45) {
    e -= 1;
    reasons.push("آخر وقت النافذة");
  }
  if (input.hour >= 23 || input.hour < 5) {
    e -= 1;
    reasons.push("وقت متأخر جدًا");
  }
  if (
    input.minutesStudiedToday > 0 &&
    input.minutesStudiedToday < input.capMin * 0.5 &&
    input.hour >= 6 &&
    input.hour < 20
  ) {
    e += 1;
    reasons.push("بدأت بدري النهاردة");
  }

  const energy = (Math.max(1, Math.min(3, e)) as Energy);
  return {
    energy,
    from: "derived",
    whyAr: reasons.length ? "استنتجناها من: " + reasons.join(" + ") + "." : "مفيش إشارة قوية، ففترضناها متوسطة.",
  };
}

/* -------------------------------------------------------------------------- */
/* ٢. نوع المادة                                                              */
/* -------------------------------------------------------------------------- */

/**
 * تحويل مادة → SubjectKind. بيرجع للأسماء لو الـid مش معروف.
 * ملاحظة للباني: لو الـcatalog عنده حقل نوع جاهز، استخدمه بدل ده.
 */
export function subjectKindOf(subjectId: string, subjectNameAr?: string): SubjectKind {
  const id = (subjectId || "").toUpperCase();
  // الـids الحقيقية في الكاتالوج: ARB_G2_BAC, ENG1_G2_BAC, HIS_G2_BAC, PROG_AI_G2_BAC …
  if (id.indexOf("PROG") === 0 || id.indexOf("CS_") === 0) return "programming";
  if (id.indexOf("MATH") === 0 || id.indexOf("STAT") === 0) return "math";
  if (id.indexOf("HIS") === 0 || id.indexOf("GEO") === 0 || id.indexOf("PHIL") === 0) return "narrative";
  if (id.indexOf("ARB") === 0) return "applied-language";
  if (id.indexOf("ENG") === 0) return "language-vocab";

  const n = subjectNameAr || "";
  if (n.indexOf("برمج") >= 0) return "programming";
  if (n.indexOf("رياض") >= 0) return "math";
  if (n.indexOf("تاريخ") >= 0 || n.indexOf("جغراف") >= 0) return "narrative";
  if (n.indexOf("عرب") >= 0) return "applied-language";
  if (n.indexOf("إنجليز") >= 0 || n.indexOf("انجليز") >= 0) return "language-vocab";
  return "any";
}

/* -------------------------------------------------------------------------- */
/* ٢.١ تجميع الإشارات من الـsnapshot الحقيقي                                  */
/* -------------------------------------------------------------------------- */

/**
 * بتبني `MethodSignals` من حقول الـsnapshot اللي موجودة فعلًا.
 * كل حقل هنا متأكد من الكود أو من الداتا الحيّة — مفيش حقل مخترع.
 */
export interface SnapshotSignalsInput {
  todayIso: string;
  nowHour: number;
  nowMinute?: number;
  settings: {
    capMin: number;
    intensity: number;
    studyWindow: string;
    energyByDate?: Record<string, Energy>;
  };
  backlog: { overdueCount: number; totalMinutes: number };
  daily14: { date: string; actualMin: number }[];
  exams: { subjectName?: string | null; dateIso?: string | null }[];
  node: {
    kind: string;
    subjectId?: string | null;
    subjectName?: string | null;
    started?: boolean;
    startedPercent?: number | null;
    estimateMin?: number | null;
    source?: { watchState?: string | null } | null;
    lessonIds?: string[];
  };
  markedLessonIds?: string[];
  effectiveness?: Record<string, number>;
}

const NODE_KINDS: PlanNodeKind[] = ["lesson", "practice", "review", "exam", "buffer"];

export function buildSignals(input: SnapshotSignalsInput): {
  signals: MethodSignals;
  energyWhyAr: string;
} {
  const today = input.todayIso;

  const minutesStudiedToday =
    (input.daily14.find((d) => d.date === today) || { actualMin: 0 }).actualMin || 0;

  const timeLeft = timeLeftToday({
    capMin: input.settings.capMin,
    intensity: input.settings.intensity,
    minutesStudiedToday,
  });

  const leftInWindow = minutesLeftInWindow(
    input.settings.studyWindow,
    input.nowHour,
    input.nowMinute || 0,
  );

  const energyOut = deriveEnergy({
    checkin: input.settings.energyByDate ? input.settings.energyByDate[today] : null,
    capMin: input.settings.capMin,
    backlogMinutes: input.backlog.totalMinutes,
    overdueCount: input.backlog.overdueCount,
    minutesLeftInWindow: leftInWindow,
    minutesStudiedToday,
    hour: input.nowHour,
  });

  // التعرّض: شاف الفيديو ⇒ seen · بدأ الكارت ⇒ seen · مفيش مصدر ⇒ first
  const marked = input.markedLessonIds || [];
  const lessonMarked = (input.node.lessonIds || []).some((id) => marked.indexOf(id) >= 0);
  let exposure: MethodSignals["exposure"] = "unknown";
  if (input.node.source && input.node.source.watchState === "watched") exposure = "seen";
  else if (input.node.started || input.node.startedPercent !== null && input.node.startedPercent !== undefined)
    exposure = "seen";
  else if (lessonMarked) exposure = "seen";
  else if (!input.node.source) exposure = "first";

  const kind = (NODE_KINDS.indexOf(input.node.kind as PlanNodeKind) >= 0
    ? input.node.kind
    : "lesson") as PlanNodeKind;

  return {
    signals: {
      energy: energyOut.energy,
      energyFrom: energyOut.from,
      backlogMinutes: input.backlog.totalMinutes || 0,
      overdueCount: input.backlog.overdueCount || 0,
      timeLeftMin: timeLeft,
      nodeEstimateMin: input.node.estimateMin ?? null,
      minutesLeftInWindow: leftInWindow,
      subjectKind: subjectKindOf(input.node.subjectId || "", input.node.subjectName || ""),
      nodeKind: kind,
      examInDays: examInDaysFor(input.exams, input.node.subjectName, today),
      exposure,
      effectiveness: input.effectiveness || {},
    },
    energyWhyAr: energyOut.whyAr,
  };
}

/* -------------------------------------------------------------------------- */
/* ٣. التسجيل                                                                 */
/* -------------------------------------------------------------------------- */

const RETRIEVAL_FIRST = ["blind-recall", "interleaved-drill", "cards-spaced"];
const RETRIEVAL_ONLY = ["blind-recall", "interleaved-drill"];
const INPUT_FIRST = ["sq3r", "worked-fading", "rule-examples-recall", "cards-spaced"];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** أرقام عربية-هندية زي باقي الواجهة */
function ar(n: number): string {
  return String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

function daysAr(days: number): string {
  if (days <= 0) return "النهاردة";
  if (days === 1) return "بكرة";
  if (days === 2) return "بعد يومين";
  return `بعد ${ar(days)} يوم`;
}

function scoreMethod(m: MethodDef, s: MethodSignals): CandidateScore {
  const parts: ScorePart[] = [];

  // ٣٠ — مطابقة الطاقة: كل درجة فرق = ١٠ نقط
  const energyFit = clamp(30 - 10 * Math.abs(m.energyCost - s.energy), 0, 30);
  parts.push({
    criterion: "energyFit",
    label: "مطابقة الطاقة",
    points: energyFit,
    max: 30,
    noteAr:
      m.energyCost === s.energy
        ? "مستوى التركيب اللي محتاجاه = طاقتك."
        : m.energyCost > s.energy
          ? "محتاجة تركيز أعلى من طاقتك النهاردة."
          : "أخف من طاقتك — ممكن تستغل الباقي في حاجة تانية.",
  });

  // ٢٠ — مطابقة الوقت على ميزانية الكارت: budget = min(timeLeftMin, nodeEstimateMin)
  // الطريقة اللي أطول من الميزانية بتخصم بقوة (مش هتخلص)، واللي أقصر بكتير بتخصم شوية
  // (وقت مهدور) — لكن الفرق الكبير في الاتجاهين مش متساوي، عشان نمنع «مسح سريع» تكسب
  // لمجرد إنها أقصر طريقة.
  const budget = Math.min(
    s.timeLeftMin > 0 ? s.timeLeftMin : m.baseMinutes,
    s.nodeEstimateMin && s.nodeEstimateMin > 0 ? s.nodeEstimateMin : m.baseMinutes,
  );
  let timeFit = 0;
  if (budget >= m.baseMinutes && budget <= m.baseMinutes * 1.6) timeFit = 20;
  else if (budget > m.baseMinutes * 1.6) timeFit = 14; // فيه وقت زيادة: مش مشكلة، بس مش مثالي
  else timeFit = 20 - clamp(((m.baseMinutes - budget) / 5) * 2, 0, 20);
  parts.push({
    criterion: "timeFit",
    label: "مطابقة الوقت",
    points: Math.round(timeFit),
    max: 20,
    noteAr:
      budget < m.baseMinutes
        ? "الطريقة أطول من وقت الكارت."
        : budget > m.baseMinutes * 1.6
          ? "فيه وقت زيادة — الطريقة أقصر من المتاح."
          : "المدة مناسبة للوقت المتاح.",
  });

  // ٢٠ — قرب الامتحان: الاسترجاع بياخد الوزن لما الامتحان يقرب
  let exam = 4;
  const retrieval = RETRIEVAL_FIRST.indexOf(m.id) >= 0;
  if (s.examInDays !== null) {
    if (s.examInDays <= 3) exam = retrieval ? 20 : 5;
    else if (s.examInDays <= 14) exam = retrieval ? 12 : 8;
    else exam = 4;
  }
  parts.push({
    criterion: "examProximity",
    label: "قرب الامتحان",
    points: exam,
    max: 20,
    noteAr:
      s.examInDays === null
        ? "مفيش امتحان قريب مسجّل للمادة."
        : s.examInDays <= 3
          ? "امتحان قريب: الاسترجاع أنفع من الشرح الجديد."
          : "الامتحان لسه بعيد.",
  });

  // ١٥ — التعرّض: أول مرة → طرق بتبدأ بمثال/نص؛ اتشاف → استرجاع.
  // قاعدة مهمة: الاسترجاع الأعمى على مادة مشوفتهاش = صفر فايدة، فبياخد ٠ لو exposure مش "seen".
  const inputFirst = INPUT_FIRST.indexOf(m.id) >= 0;
  const retrievalOnly = RETRIEVAL_ONLY.indexOf(m.id) >= 0;
  let exposureFit = 7;
  if (s.exposure === "seen") exposureFit = retrievalOnly ? 15 : inputFirst ? 6 : 7;
  else exposureFit = retrievalOnly ? 0 : inputFirst ? 15 : 7;
  parts.push({
    criterion: "exposureFit",
    label: "أول مرة ولا مراجعة",
    points: exposureFit,
    max: 15,
    noteAr:
      s.exposure === "first"
        ? "أول تعرّض للدرس، فالطريقة لازم تبدأ بمثال أو نص."
        : s.exposure === "seen"
          ? "شفت الدرس قبل كده، فالاسترجاع أنفع."
          : "مش عارفين إذا كنت شفت الدرس ولا لأ.",
  });

  // ٨ — مطابقة المادة: الطريقة المكتوبة للمادة دي بالاسم بتاخد زيادة.
  // ده اللي بيمنع طريقة عامة (اشرح بصوتك) تغلب طريقة مخصوصة (كروت متباعدة) في الإنجليزي.
  const subjectSpecific =
    m.subjectKinds.indexOf("any") < 0 && m.subjectKinds.indexOf(s.subjectKind) >= 0;
  parts.push({
    criterion: "subjectFit",
    label: "مطابقة المادة",
    points: subjectSpecific ? 8 : 0,
    max: 8,
    noteAr: subjectSpecific ? "الطريقة دي مكتوبة لنوع المادة ده." : "طريقة عامة مش مخصوصة للمادة.",
  });

  // ١٠ — ضغط التراكم: تراكم كبير → طرق قصيرة
  let backlogFit = 6;
  const bigBacklog = s.overdueCount >= 5 || s.backlogMinutes > 180;
  if (bigBacklog) backlogFit = m.baseMinutes <= 25 ? 10 : 3;
  parts.push({
    criterion: "backlogFit",
    label: "التراكم",
    points: backlogFit,
    max: 10,
    noteAr: bigBacklog ? "تراكم كبير — الطرق القصيرة بتخلّص حاجة النهاردة." : "التراكم تحت السيطرة.",
  });

  // ١٥ — فعاليتها مع الطالب نفسه
  const eff = typeof s.effectiveness[m.id] === "number" ? s.effectiveness[m.id] : 0.5;
  const effPoints = Math.round(clamp(eff, 0, 1) * 15);
  parts.push({
    criterion: "effectiveness",
    label: "بتخلصها فعلًا",
    points: effPoints,
    max: 15,
    noteAr:
      eff >= 0.7
        ? "طريقة بتكمّلها عادةً."
        : eff <= 0.3
          ? "جرّبتها قبل كده ووقفت في نصها."
          : "مفيش تاريخ كافي عنها.",
  });

  const total = parts.reduce((a, p) => a + p.points, 0);
  return { methodId: m.id, nameAr: m.nameAr, total, parts };
}

/* -------------------------------------------------------------------------- */
/* ٤. سطر «ليه» — قوالب حتمية                                                 */
/* -------------------------------------------------------------------------- */

function buildWhyAr(m: MethodDef, s: MethodSignals, second: CandidateScore | null): string {
  const bits: string[] = [];
  const bigBacklog = s.overdueCount >= 5 || s.backlogMinutes > 180;

  if (s.energy === 1) bits.push("طاقتك واطية");
  if (bigBacklog) bits.push("وفيه تراكم");
  if (s.timeLeftMin < m.baseMinutes) bits.push(`وفاضل ${ar(s.timeLeftMin)} دقيقة`);

  let why = "";
  if (bits.length) {
    why = bits.join(" ") + `، فاخترنا «${m.nameAr}» (${ar(m.baseMinutes)} دقيقة)`;
  } else if (s.examInDays !== null && s.examInDays <= 14 && RETRIEVAL_FIRST.indexOf(m.id) >= 0) {
    why = `امتحان ${daysAr(s.examInDays)}، و«${m.nameAr}» بيراجع بالاسترجاع مش بالقراءة`;
  } else if (s.exposure === "first" && INPUT_FIRST.indexOf(m.id) >= 0) {
    why = `أول مرة تذاكر الدرس، و«${m.nameAr}» بيبدأ بمثال/نص قبل ما تختبر نفسك`;
  } else if (m.subjectKinds.indexOf("any") < 0 && m.subjectKinds.indexOf(s.subjectKind) >= 0) {
    why = `«${m.nameAr}» مخصوصة للمادة دي، ومتظبطة على وقتك وطاقتك النهاردة`;
  } else {
    why = `«${m.nameAr}» أنسب لطريقة المادة في الوقت والطاقة اللي عندك النهاردة`;
  }

  if (second) why += ` — أقرب بديل «${second.nameAr}»`;
  return why + ".";
}

/* -------------------------------------------------------------------------- */
/* ٥. الاختيار                                                                */
/* -------------------------------------------------------------------------- */

export function selectMethod(input: {
  nodeKind: PlanNodeKind;
  signals: MethodSignals;
  /** الطريقة اللي الطالب اختارها بإيده — لو موجودة بترجع زي ما هي */
  override?: { methodId: string } | null;
}): SelectionResult {
  const s = input.signals;

  if (input.override) {
    const m = getMethod(input.override.methodId);
    if (m) {
      return {
        methodId: m.id,
        nameAr: m.nameAr,
        whyAr: "الطريقة اللي اخترتها بإيدك.",
        confidence: "confirmed",
        score: 0,
        runnerUp: null,
        candidates: [],
        signals: s,
      };
    }
  }

  let pool = methodsFor(input.nodeKind, s.subjectKind);
  // لو النوع ضيّق أوي ومفيش ولا طريقة مناسبة، نوسّع لـ"any"
  if (pool.length === 0) pool = methodsFor(input.nodeKind, "any");
  if (pool.length === 0) pool = METHODS.slice();

  // «مسح سريع» طريقة إنقاذ، مش منافسة: مسموحة بس لما الوقت ضيّق أو التراكم كبير.
  // من غير البوابة دي بتكسب أي تعادل لأنها الأرخص طاقةً — وده غلط (شوف مراجعة العقد
  // الخمسة في 01-METHOD-API-AND-PICKER.md).
  const rescueAllowed =
    s.timeLeftMin < 30 ||
    s.overdueCount >= 5 ||
    s.backlogMinutes > 180 ||
    (s.minutesLeftInWindow > 0 && s.minutesLeftInWindow < 60) ||
    (s.nodeEstimateMin !== undefined && s.nodeEstimateMin !== null && s.nodeEstimateMin < 30);
  if (!rescueAllowed) pool = pool.filter((m) => m.id !== "quick-scan");
  if (pool.length === 0) pool = METHODS.slice();

  const scored = pool
    .map((m) => scoreMethod(m, s))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      // كسر التعادل: ترتيب المكتبة (ثابت وحتمي). «مسح سريع» آخر واحدة فبتخسر التعادل.
      return METHODS.indexOf(getMethod(a.methodId)!) - METHODS.indexOf(getMethod(b.methodId)!);
    });

  const best = scored[0];
  const second = scored.length > 1 ? scored[1] : null;
  const method = getMethod(best.methodId)!;
  const margin = second ? best.total - second.total : 999;

  return {
    methodId: method.id,
    nameAr: method.nameAr,
    whyAr: buildWhyAr(method, s, second),
    // فرق ١٠ نقط أو أكتر = واثق. أقل = probable (والواجهة بتقول «ممكن نغيّرها»)
    confidence: margin >= 10 ? "confirmed" : "probable",
    score: best.total,
    runnerUp: second ? { methodId: second.methodId, nameAr: second.nameAr, score: second.total } : null,
    candidates: scored,
    signals: s,
  };
}

/** أفضل بدائل للمختارة — تتخزن في `node.method.alternatives` عشان الشيت ميحسبش حاجة. */
export function alternativesFor(
  selection: SelectionResult,
  limit = 3,
): { methodId: string; nameAr: string; minutes: number; score: number }[] {
  return selection.candidates
    .filter((c) => c.methodId !== selection.methodId)
    .slice(0, limit)
    .map((c) => ({
      methodId: c.methodId,
      nameAr: c.nameAr,
      minutes: (getMethod(c.methodId) || { baseMinutes: 0 }).baseMinutes,
      score: c.total,
    }));
}

/* -------------------------------------------------------------------------- */
/* ٦. تحويل النتيجة لـnode.method                                              */
/* -------------------------------------------------------------------------- */

export function buildNodeMethod(
  selection: SelectionResult,
  opts: { source?: "ai" | "student"; now?: string; keepDone?: NodeMethodStep[]; variant?: "full" | "quick" } = {},
): NodeMethod {
  const m = getMethod(selection.methodId)!;
  const now = opts.now || new Date().toISOString();
  const previous = opts.keepDone || [];
  const variant = opts.variant ?? "full";
  const picked = variant === "quick" ? m.quickSteps : m.steps;
  return {
    methodId: m.id,
    nameAr: m.nameAr,
    source: opts.source || "ai",
    chosenAt: now,
    whyAr: selection.whyAr,
    confidence: selection.confidence,
    variant,
    fullMinutes: m.baseMinutes,
    quickMinutes: m.quickMinutes,
    nameEn: m.nameEn,
    author: m.author,
    steps: picked.map((st) => {
      const old = previous.find((p) => p.order === st.order && p.label === st.label);
      return {
        id: `${m.id}_${st.order}`,
        order: st.order,
        label: st.label,
        hint: st.hint,
        minutes: st.minutes,
        done: old ? old.done : false,
        doneAt: old ? old.doneAt : null,
      };
    }),
    signals: selection.signals,
    libraryVersion: METHOD_LIBRARY_VERSION,
  };
}
