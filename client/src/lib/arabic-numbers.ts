/**
 * Latin digits everywhere, including the legacy planner pages: the app prints
 * one numbering system, so these helpers format Arabic words with 0-9.
 */
const NUMBER_FORMATTER = new Intl.NumberFormat("ar-EG-u-nu-latn");
const INTEGER_FORMATTER = new Intl.NumberFormat("ar-EG-u-nu-latn", { maximumFractionDigits: 0 });

export function toArabicDigits(value: string | number): string {
  return String(value);
}

export function formatArabicNumber(value: number | string | null | undefined, fallback = "0"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(n)) return NUMBER_FORMATTER.format(n);
  return String(value);
}

export function formatArabicPercent(value: number | null | undefined): string {
  const safe = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return `${INTEGER_FORMATTER.format(safe)}%`;
}
