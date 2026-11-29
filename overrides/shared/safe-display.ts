const INTERNAL_STATE_MARKERS = [
  "teacherPublicUpdates", "monthlyExamScopes", "selectionJson", "includedNodeIds",
  "matchedSignals", "verificationState", "externalId", "pendingAlternativeReviewCandidates",
] as const;

const DATABASE_ERROR_MARKERS = [
  "Failed query:", "DrizzleQueryError", "SQLSTATE", "22001", "ER_DATA_TOO_LONG",
  "Data too long for column", "ER_TRUNCATED_WRONG_VALUE", "QueryFailedError",
  "SequelizeDatabaseError", "mysql2", "MySQL Error", "SQL error",
] as const;

function includesAny(value: string, markers: readonly string[]) {
  const normalized = value.toLowerCase();
  return markers.some(marker => normalized.includes(marker.toLowerCase()));
}

function looksLikeInternalPayload(value: string) {
  const text = value.trim();
  if (!text) return false;
  if (includesAny(text, DATABASE_ERROR_MARKERS)) return true;
  const containsInternalFields = includesAny(text, INTERNAL_STATE_MARKERS);
  if (!containsInternalFields) return false;
  const beginsAsPayload = /^[\[{]/.test(text);
  const hasStructuredPairs = /["']?[A-Za-z][A-Za-z0-9_]*["']?\s*:\s*(?:["'{]|\[|true\b|false\b|null\b|\d)/.test(text);
  return beginsAsPayload || hasStructuredPairs;
}

export function toSafeDisplayText(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const text = value.trim();
  if (!text) return fallback;
  if (includesAny(text, DATABASE_ERROR_MARKERS)) return fallback;

  const firstMarker = INTERNAL_STATE_MARKERS
    .map(marker => text.indexOf(marker))
    .filter(index => index >= 0)
    .sort((a, b) => a - b)[0];
  if (firstMarker !== undefined && firstMarker > 0) {
    const prefix = text.slice(0, firstMarker).trim().replace(/[,:;\s]+$/, "");
    if (prefix.length >= 8 && !looksLikeInternalPayload(prefix)) return prefix.slice(0, 320);
    return fallback;
  }
  if (looksLikeInternalPayload(text)) return fallback;
  return text.slice(0, 2_000);
}

export function toUserErrorMessage(value: unknown, fallback = "حدث خطأ أثناء تنفيذ الطلب. لم يتم حذف بياناتك المحفوظة."): string {
  const message = value instanceof Error ? value.message : value;
  return toSafeDisplayText(message, fallback);
}

export function toAssistantDisplayText(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  const fallback = "تعذّر عرض هذا الرد بصيغة مقروءة. أعد صياغة سؤالك وسأجيب بشكل مباشر.";
  // Do not paint a partially streamed internal object before its full keys arrive.
  if (/^\{\s*$/.test(text) || /^[\[{]\s*(?:["'][A-Za-z_]|[A-Za-z_][A-Za-z0-9_]*\s*:)/.test(text)) return fallback;
  return toSafeDisplayText(value, fallback);
}
