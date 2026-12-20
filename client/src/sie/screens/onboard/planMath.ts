/**
 * كل رقم في حلقة الأونبوردنج بيتحسب هنا، من بيانات الحساب نفسه.
 *
 * مفيش رقم منه ثابت: بنود المنهج من `roadmap`، متوسط دقيقة البند من تقديرات
 * الدروس اللي في نفس الـroadmap، والأيام من التاريخ اللي الطالب اختاره.
 */
import type { CoreBootstrapSnapshot } from "@core/types";
import { arDigits } from "../../copy/ar";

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
};

export function planNumbers(
  snapshot: CoreBootstrapSnapshot | undefined,
  examIso: string | null,
  studyDaysPerWeek = 6,
): PlanNumbers {
  const items = curriculumItemCount(snapshot);
  const minutesPerItem = averageItemMinutes(snapshot);
  const todayIso = snapshot?.todayIso ?? new Date().toISOString().slice(0, 10);
  const days = examIso ? daysBetween(todayIso, examIso) : null;
  if (!items || !days) return { items, days, studyDays: null, minutesPerItem, itemsPerDay: null, minutesPerDay: null };
  /* أيام المذاكرة الفعلية = أيام التقويم × نسبة الأيام اللي بيدرس فيها. */
  const studyDays = Math.max(1, Math.round((days * studyDaysPerWeek) / 7));
  const itemsPerDay = Math.max(1, Math.ceil(items / studyDays));
  const minutesPerDay = minutesPerItem ? itemsPerDay * minutesPerItem : null;
  return { items, days, studyDays, minutesPerItem, itemsPerDay, minutesPerDay };
}

/** «٣ ساعات و١٠ دقايق» — ساعات ودقايق، مش رقم عشري. */
export function formatMinutes(minutes: number | null): string {
  if (!minutes) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return `${arDigits(rest)} دقيقة`;
  const hoursAr = hours === 1 ? "ساعة" : hours === 2 ? "ساعتين" : `${arDigits(hours)} ساعات`;
  if (rest === 0) return hoursAr;
  return `${hoursAr} و${arDigits(rest)} دقيقة`;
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
