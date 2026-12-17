/**
 * One rule for the whole product: a reason sentence carries only facts that are
 * already computed from the plan. Invented precision (a percentage, "we saved
 * you N minutes", a forecast) never reaches the student, whatever wrote it.
 */
const FABRICATED_MARKERS = [/٪/, /%/, /وفّرنا/, /وفرنا/, /متوقع/];

export function hasFabricatedNumber(text: string): boolean {
  return FABRICATED_MARKERS.some((marker) => marker.test(text));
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
