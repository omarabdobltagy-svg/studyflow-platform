const AR_NUMBER_FORMATTER = new Intl.NumberFormat("ar-EG");
const AR_INTEGER_FORMATTER = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
const EASTERN_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

export function toArabicDigits(value: string | number): string {
  return String(value).replace(/\d/g, d => EASTERN_DIGITS[Number(d)] ?? d);
}

export function formatArabicNumber(value: number | string | null | undefined, fallback = "٠"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(num)) return AR_NUMBER_FORMATTER.format(num);
  return toArabicDigits(String(value));
}

export function formatArabicPercent(value: number | null | undefined): string {
  const safe = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return `${AR_INTEGER_FORMATTER.format(safe)}٪`;
}
