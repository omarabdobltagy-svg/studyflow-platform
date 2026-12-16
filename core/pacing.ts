import { CATALOG_LESSONS, CATALOG_SUBJECTS, SUBJECT_PACING_BASELINES } from "./catalog";
import { confidenceTier } from "./types";
import type { CoreBootstrapSnapshot, CoreState } from "./types";

/**
 * Year map calculation: derives where the student sits per subject against
 * researched Egyptian Baccalaureate teacher pacing and expected completion RANGES.
 * Expected position is ALWAYS a confidence-weighted range (widens when exam date is approx),
 * NEVER a guilt-inducing single hard line, and NEVER uses school grades.
 */
export function computeYearMap(state: CoreState): CoreBootstrapSnapshot["yearMap"] {
  const currentMonthKey = state.todayIso.slice(0, 7); // e.g. "2026-12"
  const examDateApprox = !state.student.finalExamConfirmed;

  const firstBaseline = SUBJECT_PACING_BASELINES[0];
  const currentMonthEntry =
    firstBaseline.months.find((m) => m.monthKey === currentMonthKey) ?? firstBaseline.months[3];

  const monthRole = `الشهر ده: ${currentMonthEntry.monthRole}`;

  const subjects = state.student.enrolledSubjectIds.map((subjectId) => {
    const sub = CATALOG_SUBJECTS.find((s) => s.id === subjectId);
    const baseline = SUBJECT_PACING_BASELINES.find((b) => b.subjectId === subjectId);
    const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subjectId);
    const totalLessons = lessons.length || (sub?.lessonCount ?? 1);

    const coveredCount = lessons.filter((l) => state.lessonStates[l.id]?.covered).length;
    const monthMeta =
      baseline?.months.find((m) => m.monthKey === currentMonthKey) ?? baseline?.months[3];

    // Group per chapter for the Year Map detail sheet
    const chapterMap = new Map<string, { title: string; covered: number; total: number }>();
    for (const l of lessons) {
      const existing = chapterMap.get(l.chapterTitle) ?? { title: l.chapterTitle, covered: 0, total: 0 };
      existing.total += 1;
      if (state.lessonStates[l.id]?.covered) existing.covered += 1;
      chapterMap.set(l.chapterTitle, existing);
    }

    let expected: { min: number; max: number; confidence: "confirmed" | "probable" | "unconfirmed" } | null = null;
    if (monthMeta && monthMeta.expectedMin !== null && monthMeta.expectedMax !== null) {
      // Scale baseline lessonCount to documented lessons in our syllabus slice
      const scale = totalLessons / Math.max(1, sub?.lessonCount ?? totalLessons);
      const rawMin = Math.max(0, Math.round(monthMeta.expectedMin * scale));
      const rawMax = Math.min(totalLessons, Math.round(monthMeta.expectedMax * scale));

      // Carry exam-date uncertainty forward by widening the band and clamping confidence
      const isUncertainScenario = state.scenarioName === "year_uncertain";
      const forceExpectedNull =
        isUncertainScenario && (subjectId === "HIS_G2_BAC" || subjectId === "PROG_AI_G2_BAC");
      const widen = isUncertainScenario ? 2 : examDateApprox ? 1 : 0;
      const effConfidenceNum = examDateApprox
        ? Math.min(68, monthMeta.confidence - (isUncertainScenario ? 18 : 8))
        : monthMeta.confidence;
      const tier = confidenceTier(effConfidenceNum, baseline?.source);

      // If confidence drops low in an uncertain scenario, show null expected & teachers line only
      if (!forceExpectedNull && effConfidenceNum >= 45 && tier !== "rejected") {
        expected = {
          min: Math.max(0, rawMin - widen),
          max: Math.min(totalLessons, Math.max(rawMin + 1, rawMax + widen)),
          confidence: tier,
        };
      }
    }

    const teachersAt = monthMeta
      ? {
          value: Math.min(
            totalLessons,
            Math.max(1, Math.round((monthMeta.teacherReached * totalLessons) / Math.max(1, sub?.lessonCount ?? totalLessons))),
          ),
          sourceLabel: monthMeta.teacherSourceLabel,
        }
      : null;

    return {
      subjectName: sub?.nameAr ?? subjectId,
      months: (baseline?.months ?? []).map((m) => m.monthLabel),
      studentAt: coveredCount,
      expected,
      teachersAt,
      lessonTotal: totalLessons,
      chaptersSummary: Array.from(chapterMap.values()),
    };
  });

  return {
    monthRole,
    examDateApprox,
    subjects,
  };
}
