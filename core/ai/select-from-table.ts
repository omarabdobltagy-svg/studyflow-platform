/**
 * edge-worker/ai/select-from-table.ts
 *
 * المحرك الجديد لمكتبة v5 — بيقرا `selector.choiceTable` حرفيًا.
 * ده بديل (مش إضافة) لمحرك التسجيل الوزني في select.ts:
 * المكتبة v5 فيها جدول اختيار صريح، فالتسجيل الوزني بيتعارض معاها.
 *
 * القواعد (من `selector.rules` في الملف):
 *  1. واجب → مفيش خطوات مذاكرة خالص.
 *  2. الأساسية من choiceTable لنفس (subjectKind، lessonType).
 *  3. فلتر طاقة: 1 → energyCost=1 بس · 2 → 1 و2 · 3 → أي حاجة.
 *  4. لو الأساسية اتشالت، أول بديل مقبول بالترتيب.
 *  5. لو مفيش → active_recall.
 *  6. الوقت: < ١٠ دقايق → quick · ١٠–٢٥ → full · > ٢٥ → full + جلسة تباعد بكرة.
 *
 * Drop-in: edge-worker/ai/select-from-table.ts — مفيش dependencies.
 */

export type V5SubjectKind =
  | "arabic-text"
  | "arabic-grammar"
  | "arabic-rhetoric"
  | "english-vocab"
  | "english-grammar"
  | "english-text"
  | "history"
  | "programming"
  | "math"
  | "science";

export type LessonType = "lecture" | "review" | "homework";
export type Variant = "full" | "quick";

export interface V5Step {
  order: number;
  label: string;
  action?: string;
  covers?: string;
  minutes: number;
}

export interface V5Method {
  id: string;
  nameAr: string;
  nameEn?: string;
  energyCost: 1 | 2 | 3;
  subjectKinds: string[];
  full: { minutes: number; steps: V5Step[] };
  quick: { minutes: number; steps: V5Step[] };
  stepsCount?: { full: number; quick: number };
  whyMatrix?: Record<string, Record<string, string>>;
  avoidWhenAr?: string;
  evidence?: string;
  whenToUse?: string;
}

export interface ChoiceRow {
  subjectKind: string;
  lecture: { primary: string | null; alternates: string[] };
  review: { primary: string | null; alternates: string[] };
  homework: { primary: string | null; alternates: string[] };
}

export interface V5Library {
  meta?: Record<string, unknown>;
  methods: V5Method[];
  selector: {
    version: number;
    choiceTable: ChoiceRow[];
    kindResolution?: { defaults?: Record<string, string> };
    [k: string]: unknown;
  };
}

export interface TableSelection {
  /** null = مفيش طريقة (واجب) */
  methodId: string | null;
  nameAr: string | null;
  variant: Variant | null;
  minutes: number | null;
  steps: V5Step[];
  stepsCount: number;
  /** السبب من whyMatrix؛ لو مفيش، سطر احتياطي */
  whyAr: string;
  /** إشارة «فيه جلسة تباعد بكرة» لما الوقت أكتر من ٢٥ دقيقة */
  spacedFollowUp: boolean;
  /** بدائل حقيقية للشيت — من choiceTable مش من حساب */
  alternates: { methodId: string; nameAr: string; minutes: number; energyCost: number }[];
  /** الطريقة اللي اتشالت بفلتر الطاقة (لو موجودة) — للتفسير */
  droppedByEnergy: string | null;
  lessonType: LessonType;
  subjectKind: string;
}

/* -------------------------------------------------------------------------- */
/* ١. تحديد نوع المادة من الدرس                                               */
/* -------------------------------------------------------------------------- */

/**
 * v5 بتقسّم العربي لتلات أنواع، والـ`defaults` لوحدها بتحوّل العربي كله لـarabic-text.
 * عشان كده بنقرا العنوان/الوحدة الأول، وبعدين نرجع للـdefaults.
 */
export function resolveSubjectKind(input: {
  subjectId?: string | null;
  subjectName?: string | null;
  lessonTitle?: string | null;
  unitName?: string | null;
  defaults?: Record<string, string>;
}): string {
  const title = `${input.lessonTitle || ""} ${input.unitName || ""}`;
  const subject = (input.subjectName || "").trim();
  const id = (input.subjectId || "").toUpperCase();

  const isArabic = /عرب/.test(subject) || id.indexOf("ARB") === 0;
  const isEnglish = /إنجليز|انجليز/.test(subject) || id.indexOf("ENG") === 0;

  if (isArabic) {
    if (/نحو|إعراب|اعراب|صرف/.test(title)) return "arabic-grammar";
    if (/بلاغة|تشبيه|استعارة|كناية|مجاز|بديع/.test(title)) return "arabic-rhetoric";
    return "arabic-text";
  }
  if (isEnglish) {
    if (/كلمات|مفردات|vocab|vocabulary/i.test(title)) return "english-vocab";
    if (/قواعد|grammar|tense|passive|conditionals?/i.test(title)) return "english-grammar";
    return "english-text";
  }
  if (/تاريخ/.test(subject) || id.indexOf("HIS") === 0) return "history";
  if (/برمج/.test(subject) || id.indexOf("PROG") === 0) return "programming";
  if (/رياض/.test(subject) || id.indexOf("MATH") === 0) return "math";
  if (/علوم|فيزياء|كيمياء|أحياء/.test(subject)) return "science";

  const d = input.defaults || {};
  if (d[subject]) return d[subject];
  return "history";
}

/* -------------------------------------------------------------------------- */
/* ٢. تحديد نوع الجلسة                                                        */
/* -------------------------------------------------------------------------- */

export function resolveLessonType(nodeKind: string, title?: string | null): LessonType {
  const t = title || "";
  if (nodeKind === "practice") return /واجب|homework|assignment/i.test(t) ? "homework" : "review";
  if (nodeKind === "review" || nodeKind === "exam") return "review";
  if (nodeKind === "buffer") return "review";
  return "lecture";
}

/* -------------------------------------------------------------------------- */
/* ٣. الاختيار من الجدول                                                      */
/* -------------------------------------------------------------------------- */

function energyLimit(energy: 1 | 2 | 3): number {
  return energy; // 1→1 · 2→2 · 3→3 (يعني أي حاجة)
}

export function selectFromTable(
  library: V5Library,
  input: {
    nodeKind: string;
    title?: string | null;
    subjectId?: string | null;
    subjectName?: string | null;
    unitName?: string | null;
    /** دقايق الكارت (node.estimateMin) أو الوقت الفاضل، الأقل */
    minutes: number;
    energy: 1 | 2 | 3;
  },
): TableSelection {
  const subjectKind = resolveSubjectKind({
    subjectId: input.subjectId,
    subjectName: input.subjectName,
    lessonTitle: input.title,
    unitName: input.unitName,
    defaults: library.selector.kindResolution?.defaults,
  });
  const lessonType = resolveLessonType(input.nodeKind, input.title);

  const byId = (id: string | null): V5Method | null => {
    if (!id) return null;
    for (const m of library.methods) if (m.id === id) return m;
    return null;
  };

  // القاعدة ١: الواجب مش جلسة مذاكرة
  if (lessonType === "homework") {
    return {
      methodId: null,
      nameAr: null,
      variant: null,
      minutes: null,
      steps: [],
      stepsCount: 0,
      whyAr: "الواجب مش جلسة مذاكرة — بيتحل على منصة المدرس، والكارت ده للتذكير والتنفيذ بس.",
      spacedFollowUp: false,
      alternates: [],
      droppedByEnergy: null,
      lessonType,
      subjectKind,
    };
  }

  const row =
    library.selector.choiceTable.find((r) => r.subjectKind === subjectKind) ||
    library.selector.choiceTable.find((r) => r.subjectKind === "history") ||
    null;
  const cell = row ? row[lessonType] : { primary: null, alternates: [] };

  const limit = energyLimit(input.energy);
  const accepted = (id: string | null): V5Method | null => {
    const m = byId(id);
    if (!m) return null;
    return m.energyCost <= limit ? m : null;
  };

  // القاعدة ٢–٥
  let chosen: V5Method | null = accepted(cell.primary);
  let droppedByEnergy: string | null = null;
  if (!chosen && cell.primary && byId(cell.primary)) {
    droppedByEnergy = cell.primary;
  }
  if (!chosen) {
    for (const alt of cell.alternates || []) {
      chosen = accepted(alt);
      if (chosen) break;
    }
  }
  if (!chosen) {
    // القاعدة ٥ بتقول active_recall، بس لو الـactive_recall نفسه فوق سقف الطاقة
    // بناخد أرخص طريقة مقبولة — عشان مفيش طريقة بتتفرض على طاقة أقل منها.
    const ar = byId("active_recall");
    if (ar && ar.energyCost <= limit) chosen = ar;
    else {
      const affordable = library.methods
        .filter((m) => m.energyCost <= limit)
        .sort((a, b) => a.energyCost - b.energyCost);
      chosen = affordable[0] || ar || library.methods[0] || null;
    }
  }
  if (!chosen) {
    return {
      methodId: null,
      nameAr: null,
      variant: null,
      minutes: null,
      steps: [],
      stepsCount: 0,
      whyAr: "مفيش طريقة مناسبة متاحة.",
      spacedFollowUp: false,
      alternates: [],
      droppedByEnergy,
      lessonType,
      subjectKind,
    };
  }

  // القاعدة ٦: النسخة حسب الوقت
  const variant: Variant = input.minutes < 10 ? "quick" : "full";
  const pack = variant === "quick" ? chosen.quick : chosen.full;
  const spacedFollowUp = input.minutes > 25;

  const whyFromMatrix =
    chosen.whyMatrix &&
    chosen.whyMatrix[lessonType] &&
    (chosen.whyMatrix[lessonType][input.subjectName || ""] ||
      chosen.whyMatrix[lessonType][subjectKind]);
  const whyAr = whyFromMatrix
    ? String(whyFromMatrix)
    : spacedFollowUp
      ? `«${chosen.nameAr}» مناسبة للمادة دي، والجلسة كاملة (${pack.minutes} دقيقة) ومعاها رجعة بكرة.`
      : `«${chosen.nameAr}» مناسبة للمادة دي في الوقت اللي عندك.`;

  // بدائل حقيقية: الأساسية + بدائل الجدول، مفلترة بالطاقة، من غير المختارة
  const alternates: TableSelection["alternates"] = [];
  const candidates = [cell.primary, ...(cell.alternates || [])];
  for (const id of candidates) {
    if (!id || id === chosen.id) continue;
    const m = accepted(id);
    if (!m) continue;
    if (alternates.some((a) => a.methodId === m.id)) continue;
    alternates.push({
      methodId: m.id,
      nameAr: m.nameAr,
      minutes: m.full.minutes,
      energyCost: m.energyCost,
    });
    if (alternates.length >= 3) break;
  }
  // لو الجدول مفيش فيه بدائل مقبولة بالطاقة، الشيت مش هيفضل فاضي:
  // بنعرض أرخص ٣ طرق مقبولة من المكتبة.
  if (alternates.length === 0) {
    const affordable = library.methods
      .filter((m) => m.energyCost <= limit && m.id !== chosen!.id)
      .sort((a, b) => a.energyCost - b.energyCost);
    for (const m of affordable) {
      alternates.push({ methodId: m.id, nameAr: m.nameAr, minutes: m.full.minutes, energyCost: m.energyCost });
      if (alternates.length >= 3) break;
    }
  }

  return {
    methodId: chosen.id,
    nameAr: chosen.nameAr,
    variant,
    minutes: pack.minutes,
    steps: pack.steps,
    stepsCount: (chosen.stepsCount && chosen.stepsCount[variant]) || pack.steps.length,
    whyAr,
    spacedFollowUp,
    alternates,
    droppedByEnergy,
    lessonType,
    subjectKind,
  };
}
