/**
 * One rule for the whole product: a reason sentence carries only facts that are
 * already computed from the plan. Invented precision (a percentage, "we saved
 * you N minutes", a forecast) never reaches the student, whatever wrote it.
 */
const FABRICATED_MARKERS = [/%/, /%/, /وفّرنا/, /وفرنا/, /متوقع/];

/**
 * Digits are allowed only when the plan itself says them: a lecture number from
 * a lesson title, a session's minutes, the day cap, the days to an exam. Anything
 * else is invented precision and is refused. Without the allowlist this check
 * threw away real sentences like "واجب محاضرة 8" and, with them, the whole
 * analysis.
 */
export function hasFabricatedNumber(text: string, allowedNumbers?: ReadonlySet<string>): boolean {
  if (FABRICATED_MARKERS.some((marker) => marker.test(text))) return true;
  if (!allowedNumbers) return false;
  const digits = text.match(/\d+/g) ?? [];
  return digits.some((group) => !allowedNumbers.has(group) && !allowedNumbers.has(String(Number(group))));
}

/** Every number the plan itself contains, as written. */
export function numbersInPlan(values: readonly unknown[]): Set<string> {
  const allowed = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "number" && Number.isFinite(value)) allowed.add(String(value));
    else if (typeof value === "string") for (const group of value.match(/\d+/g) ?? []) allowed.add(group);
  };
  for (const value of values) collect(value);
  return allowed;
}

/** Facts-only sentence built from the plan, used when a reason is rejected. */
export function fallbackReason(input: {
  kind: "lecture" | "review" | "exam" | "other";
  teacherName?: string | null;
  actualDurationMin?: number | null;
  daysToExam?: number | null;
}): string {
  const kindWord =
    input.kind === "review" ? "مراجعة" : input.kind === "lecture" ? "شرح" : input.kind === "exam" ? "امتحان" : "جلسة";
  const teacher = input.teacherName ? ` مع ${input.teacherName}` : "";
  const minutes = input.actualDurationMin ? ` مدتها ${input.actualDurationMin} دقيقة` : "";
  const exam =
    input.daysToExam !== null && input.daysToExam !== undefined && input.daysToExam >= 0
      ? `، والامتحان بعد ${input.daysToExam} أيام`
      : "";
  return `جبتلك ${kindWord}${teacher}${minutes}${exam}`;
}

export function guardReason(text: string | null | undefined, fallback: string): string {
  if (!text || hasFabricatedNumber(text)) return fallback;
  return text;
}
