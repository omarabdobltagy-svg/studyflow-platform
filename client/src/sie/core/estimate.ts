/**
 * وقت المهمة في الواجهة — مصدر واحد للحقيقة.
 *
 * السيرفر بيقول لكل مهمة `estimateStatus`: `known` (مدة المنصة)، `derived`
 * (تقدير مشتق وموسوم)، `unknown` (مفيش رقم). الشاشات كانت بتقرا `estimateMin`
 * لوحده، فالصفر بيتقري «مفيش وقت» في مكان و«مجهول» في مكان تاني، والهيدر
 * والكارت كانوا بيقولوا رقمين مختلفين عن نفس اليوم. كل حساب أو عرض للوقت في
 * العميل لازم يعدي من هنا.
 */

export type EstimateStatus = "known" | "derived" | "unknown";

export type EstimateNode = {
  estimateMin?: number | null;
  estimateStatus?: EstimateStatus | null;
};

/** حالة الوقت للمهمة. الخطط القديمة ملها حقل: الرقم الموجب = معروف. */
export function estimateStatusOf(node: EstimateNode | null | undefined): EstimateStatus {
  const stated = node?.estimateStatus;
  if (stated === "known" || stated === "derived" || stated === "unknown") return stated;
  const minutes = Number(node?.estimateMin ?? 0);
  return Number.isFinite(minutes) && minutes > 0 ? "known" : "unknown";
}

/** الدقايق اللي تتحسب: صفر للمجهول، ومش رقم مخترع. */
export function knownMinutesOf(node: EstimateNode | null | undefined): number {
  const status = estimateStatusOf(node);
  if (status === "unknown") return 0;
  const minutes = Number(node?.estimateMin ?? 0);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

export type KnownSum = {
  /** مجموع الدقايق المعروفة (حقيقية أو مقدّرة). */
  minutes: number;
  /** عدد المهام اللي وقتها مش معروف — بيتقال جنب المجموع، مش بيتشال. */
  unknownCount: number;
};

export function sumKnownMinutes(nodes: (EstimateNode | null | undefined)[] | null | undefined): KnownSum {
  let minutes = 0;
  let unknownCount = 0;
  for (const node of nodes ?? []) {
    if (estimateStatusOf(node) === "unknown") {
      unknownCount += 1;
      continue;
    }
    minutes += knownMinutesOf(node);
  }
  return { minutes, unknownCount };
}

/**
 * نص الوقت لمهمة: «٤٥ دقيقة» / «حوالي ٤٥ دقيقة (تقدير)» / `null` = مش معروف.
 * `format` بتحوّل الرقم لنص الشاشة (أرقام عربية أو ساعات).
 */
export function estimateText(
  node: EstimateNode | null | undefined,
  format: (minutes: number) => string,
): string | null {
  const status = estimateStatusOf(node);
  if (status === "unknown") return null;
  const minutes = knownMinutesOf(node);
  if (minutes <= 0) return null;
  return status === "derived" ? `حوالي ${format(minutes)} (تقدير)` : format(minutes);
}

/** نص مجموع اليوم: «ساعتين و١٥ دقيقة + مهام مش معروفة». */
export function loadText(sum: KnownSum, format: (minutes: number) => string): string {
  const parts: string[] = [];
  if (sum.minutes > 0) parts.push(format(sum.minutes));
  if (sum.unknownCount > 0) parts.push(sum.minutes > 0 ? "+ مهام مش معروفة" : "مهام مش معروفة");
  return parts.join(" ");
}
