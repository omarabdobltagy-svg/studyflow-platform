/**
 * كل رقم في حلقة الأونبوردنج بيتحسب هنا، من بيانات الحساب نفسه.
 *
 * مفيش رقم منه ثابت: بنود المنهج من `roadmap`، متوسط دقيقة البند من تقديرات
 * الدروس اللي في نفس الـroadmap، والأيام من التاريخ اللي الطالب اختاره.
 */
import type { CoreBootstrapSnapshot } from "@core/types";
import { arDigits, hoursAr } from "../../copy/ar";

export type PlanModeKey = "tasks" | "time" | "both";

export const MODE_LABELS: Record<PlanModeKey, string> = {
  tasks: "بالمهام",
  time: "بالوقت",
  both: "الاتنين مع بعض",
};

/** بنود المنهج = نفس العدّ اللي الخطة بتتوزّع عليه. */
export function curriculumItemCount(snapshot: CoreBootstrapSnapshot | undefined): number | null {
  /* الكتالوج كامل للمواد المسجّلة، مش اللي دخل خطة النهاردة. */
  const total = (snapshot?.settings as { curriculumTaskCount?: number } | undefined)?.curriculumTaskCount;
  return typeof total === "number" && total > 0 ? total : null;
}

/** متوسط زمن البند، من تقديرات الدروس نفسها (مش رقم مكتوب في الكومبوننت). */
export function averageItemMinutes(snapshot: CoreBootstrapSnapshot | undefined): number | null {
  const lessons = (snapshot?.roadmap?.subjects ?? []).flatMap((subject) =>
    (subject.units ?? []).flatMap((unit) => unit.lessons ?? []),
  );
  const mins = lessons.map((lesson) => lesson.estimatedMinutes).filter((value) => typeof value === "number" && value > 0);
  if (mins.length === 0) return null;
  const sum = mins.reduce((total, value) => total + value, 0);
  return Math.max(5, Math.round(sum / mins.length));
}

/** أيام التقويم بين النهاردة والتاريخ المختار (مش فرق ميلي ثانية). */
export function daysBetween(todayIso: string, examIso: string): number {
  const [ty, tm, td] = todayIso.slice(0, 10).split("-").map(Number);
  const [ey, em, ed] = examIso.slice(0, 10).split("-").map(Number);
  const a = Date.UTC(ty, (tm ?? 1) - 1, td ?? 1);
  const b = Date.UTC(ey, (em ?? 1) - 1, ed ?? 1);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export type PlanNumbers = {
  items: number | null;
  days: number | null;
  /** أيام المذاكرة الفعلية — هي المقام اللي بنقسم عليه. */
  studyDays: number | null;
  minutesPerItem: number | null;
  itemsPerDay: number | null;
  minutesPerDay: number | null;
  /** `plan`: الرقم من الخطة اللي رجعت من المحرك. `estimate`: محسوب من المتوسط. */
  source: "plan" | "estimate";
};

/**
 * أرقام الأسبوع من الخطة الحقيقية: بنود أول ٧ أيام ÷ أيام المذاكرة اللي فيها.
 * الشاشة كانت بتعرض متوسطًا مشتقًا (إجمالي المنهج ÷ أيام السنة)، فالطالب
 * يقرأ «٤ بنود في الأسبوع» والخطة تعطيه ٦. الرقم من الخطة نفسها. */
function fromPlan(snapshot: CoreBootstrapSnapshot | undefined): Pick<PlanNumbers, "itemsPerDay" | "minutesPerDay" | "studyDays"> | null {
  const days = snapshot?.plan?.days ?? [];
  if (days.length === 0) return null;
  const week = days.slice(0, 7);
  const items = week.flatMap((day) => day.nodes ?? []);
  if (items.length === 0) return null;
  const studyDays = week.filter((day) => (day.nodes ?? []).length > 0).length || 1;
  const minutes = items.reduce((sum, node) => sum + Math.max(0, (node as { estimateMin?: number }).estimateMin ?? 0), 0);
  return {
    studyDays,
    itemsPerDay: Math.max(1, Math.round(items.length / studyDays)),
    minutesPerDay: minutes > 0 ? Math.round(minutes / studyDays) : null,
  };
}

export function planNumbers(
  snapshot: CoreBootstrapSnapshot | undefined,
  examIso: string | null,
  studyDaysPerWeek = 6,
): PlanNumbers {
  const items = curriculumItemCount(snapshot);
  const minutesPerItem = averageItemMinutes(snapshot);
  const todayIso = snapshot?.todayIso ?? new Date().toISOString().slice(0, 10);
  const days = examIso ? daysBetween(todayIso, examIso) : null;
  const real = fromPlan(snapshot);
  if (real) {
    return {
      items,
      days,
      studyDays: real.studyDays,
      minutesPerItem,
      itemsPerDay: real.itemsPerDay,
      minutesPerDay: real.minutesPerDay,
      source: "plan",
    };
  }
  if (!items || !days) {
    return { items, days, studyDays: null, minutesPerItem, itemsPerDay: null, minutesPerDay: null, source: "estimate" };
  }
  /* أيام المذاكرة الفعلية = أيام التقويم × نسبة الأيام اللي بيدرس فيها. */
  const studyDays = Math.max(1, Math.round((days * studyDaysPerWeek) / 7));
  const itemsPerDay = Math.max(1, Math.ceil(items / studyDays));
  const minutesPerDay = minutesPerItem ? itemsPerDay * minutesPerItem : null;
  return { items, days, studyDays, minutesPerItem, itemsPerDay, minutesPerDay, source: "estimate" };
}

/**
 * مجموع اليوم بالساعة، مش بالدقيقة: «ساعة وربع» · «ساعة وتلت» · «ساعة ونص».
 * القاعدة في copy/ar.ts، والـformat القديم كان بيكتب «ساعة و٢٠ دقيقة» — ممنوع.
 * مدة أصغر من ساعة تفضل بالدقايق، لأن دي مهمة واحدة مش مجموع يوم.
 */
export function formatMinutes(minutes: number | null): string {
  if (!minutes) return "—";
  const total = Math.round(minutes);
  if (total >= 60) return hoursAr(total);
  return `${arDigits(total)} دقيقة`;
}

export function formatDayCount(days: number | null): string {
  if (days === null) return "—";
  return arDigits(days);
}

/** «مهمة واحدة» / «مهمتين» / «٤ مهام» — العربي مش بجمع واحد. */
export function formatTaskCount(count: number | null): string {
  if (count === null) return "—";
  if (count === 1) return "مهمة واحدة";
  if (count === 2) return "مهمتين";
  if (count <= 10) return `${arDigits(count)} مهام`;
  return `${arDigits(count)} مهمة`;
}
