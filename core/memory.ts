import type { CoreQuestion, CoreState, MemoryItem } from "./types";

/**
 * Memory retention & scheduled decay per Master Prompt §2.7:
 * - Permanent: curriculum state per lesson, behavior, preferences (mode/cap/window), constraints, decisions.
 * - Forget on schedule:
 *   - raw announcement text after 90 days (keep kind, date, lessons)
 *   - free text after 30 days (keep inference)
 *   - unconfirmed inferences (<50% confidence) after 30 days
 *   - exams once passed
 *   - superseded preferences (kept in decision log)
 * - Behavior vs claims:
 *   - Weeks 1–2: student words govern cap
 *   - Week 3+ (>= 3 weeks tracked): real consistent session duration outranks claims, asking once before updating
 */
export function applyMemoryDecay(state: CoreState, nowIso: string): void {
  const nowMs = Date.parse(nowIso);

  state.memoryItems = state.memoryItems.filter((item) => {
    if (item.expiresAt && Date.parse(item.expiresAt) <= nowMs) return false;
    if (item.category === "announcement_text" && item.confidence < 50) {
      const ageDays = (nowMs - Date.parse(item.recordedAt)) / 86400000;
      if (ageDays > 30) return false;
    }
    return true;
  });

  // Strip raw announcement text older than 90 days while retaining kind, date, lessons
  for (const ann of state.announcements) {
    if (ann.expiresAt && Date.parse(ann.expiresAt) <= nowMs && ann.originalText !== "[نص الإعلان انتهت مدة حفظه]") {
      ann.originalText = "[نص الإعلان انتهت مدة حفظه]";
    }
  }

  // Drop passed exams from active pressure after date passes
  state.exams = state.exams.filter((ex) => !ex.date || ex.date >= state.todayIso);
}

export function checkBehavioralCapCalibration(state: CoreState): CoreQuestion | null {
  if (state.weeksTracked < 3 || state.actualSessionDurationsMin.length < 5) {
    return null;
  }
  const sorted = [...state.actualSessionDurationsMin].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const stated = state.student.effectiveCapMinutes;

  // Ask once if real behavior consistently stays significantly below claimed cap (e.g. 25 vs 60)
  if (stated - median >= 15 && !state.questions.some((q) => q.kind === "cap_calibration")) {
    const q: CoreQuestion = {
      id: `q_cap_cal_${state.todayIso}`,
      kind: "cap_calibration",
      targetId: "student.cap",
      text: `لاحظت إن جلساتك الفعلية حوالي ${median} دقيقة بدل ${stated} — نضبط الخطة على ${Math.max(30, Math.round(median / 15) * 15)} دقيقة؟`,
      contextLabel: "معايرة الميزانية اليومية حسب وقتك الفعلي",
      choices: [
        { id: "accept_calibrated", label: `أيوه، خليها ${Math.max(30, Math.round(median / 15) * 15)} دقيقة` },
        { id: "keep_stated", label: `لا، خلّيني على ${stated} دقيقة` },
        { id: "unsure", label: "مش متأكد" },
      ],
      askedAt: new Date().toISOString(),
    };
    state.questions.push(q);
    return q;
  }
  return null;
}

export function formatMemoryForUI(items: MemoryItem[], nowIso: string): {
  id: string;
  label: string;
  valueSummary: string;
  expiresIn: string | null;
  deletable: boolean;
}[] {
  const nowMs = Date.parse(nowIso);
  return items.map((m) => {
    let expiresIn: string | null = null;
    if (m.expiresAt) {
      // A date, not a duration: the row's own value already states the
      // retention in days, and two "90 يوم" on one line read as a mistake.
      const when = new Date(m.expiresAt);
      if (!Number.isNaN(when.getTime())) {
        expiresIn = `بيتمسح ${new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Africa/Cairo",
        }).format(when)}`;
      }
    }
    return {
      id: m.id,
      label: m.label,
      valueSummary: m.valueSummary,
      expiresIn,
      deletable: m.deletable,
    };
  });
}
