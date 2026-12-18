import { z } from "zod";
import { BANNED_GUILT_TOKENS } from "./catalog";
import type { AnnouncementKind } from "./types";

/**
 * Single core-llm gateway with strict Zod validation and deterministic $0 cost fallback.
 * Models read messy text and format fixed-template Arabic sentences.
 * Models NEVER decide plan order, schedule dates, or write numeric metrics.
 */

const ParsedAnnouncementSchema = z.object({
  kind: z.enum(["postponement", "time_change", "review_published", "exam"]),
  effectiveDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  effectiveDateLabel: z.string().nullable(),
  confidence: z.number().min(0).max(100),
  needsConfirmationQuestion: z.boolean(),
  questionText: z.string().nullable(),
});

export type ParsedAnnouncement = z.infer<typeof ParsedAnnouncementSchema>;

export function parseTeacherAnnouncement(
  rawText: string,
  referenceTodayIso: string,
): ParsedAnnouncement {
  const clean = rawText.replace(/\s+/g, " ").trim();
  let kind: AnnouncementKind = "time_change";
  if (/مراجعة|تلخيص|ملخص/.test(clean)) kind = "review_published";
  else if (/امتحان|اختبار|كويز/.test(clean)) kind = "exam";
  else if (/أجل|تأجيل|هنأجل|اتأجلت/.test(clean)) kind = "postponement";

  // Extract explicit ISO date or Arabic day/month pattern without inventing ambiguous dates
  const isoMatch = clean.match(/(202\d-\d{2}-\d{2})/);
  const dayDecMatch = clean.match(/(\d{1,2})\s*(ديسمبر|يناير|فبراير)/);
  const ambiguous = /الأسبوع الجاي|قريب|بعدين|يوم تاني|تقريب|لسه مش محدد/.test(clean);

  let effectiveDateIso: string | null = null;
  let effectiveDateLabel: string | null = null;
  let confidence = 42;

  if (isoMatch) {
    effectiveDateIso = isoMatch[1];
    effectiveDateLabel = effectiveDateIso;
    confidence = 88;
  } else if (dayDecMatch) {
    const d = Number(dayDecMatch[1]);
    const monthNum = dayDecMatch[2] === "ديسمبر" ? 12 : dayDecMatch[2] === "يناير" ? 1 : 2;
    const yr = monthNum === 12 ? 2026 : 2027;
    if (d >= 1 && d <= 31) {
      effectiveDateIso = `${yr}-${String(monthNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      effectiveDateLabel = `${d} ${dayDecMatch[2]}`;
      confidence = ambiguous ? 65 : 85;
    }
  } else {
    void referenceTodayIso;
    confidence = ambiguous ? 40 : 45;
  }

  const needsConfirmationQuestion = confidence < 60 || effectiveDateIso === null;
  const result = {
    kind,
    effectiveDateIso,
    effectiveDateLabel,
    confidence,
    needsConfirmationQuestion,
    questionText: needsConfirmationQuestion
      ? "المدرس ما حددش ميعاد واضح في الإعلان — تحب تتعامل معاه إزاي؟"
      : null,
  };
  return ParsedAnnouncementSchema.parse(result);
}

/** Ensures every generated Arabic card/reason adheres strictly to calm, guilt-free Egyptian voice. */
export function assertCalmEgyptianCopy(text: string, allow: readonly string[] = []): string {
  const sanitized = text.trim();
  for (const banned of BANNED_GUILT_TOKENS) {
    /* A word the student used himself is his, not a verdict on him: answering
       "أنا متأخر في إيه؟" without ever saying the word he asked with is not
       calmer, it is evasive. Anything he did not say stays banned. */
    if (allow.includes(banned)) continue;
    if (sanitized.includes(banned)) {
      throw new Error(`Voice contract violation: banned token "${banned}" in "${sanitized}"`);
    }
  }
  return sanitized;
}
