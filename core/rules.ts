import { daysUntilExamDate } from "../shared/cairo-baccalaureate-exam-calendar";
import { CURRICULUM_VERSION } from "./catalog";
import { channelsForTeacher } from "./catalog";
import type {
  Comparison,
  CriterionScore,
  Exam,
  Lesson,
  LessonProgressState,
  SourceRef,
  Student,
  StudySource,
  Teacher,
} from "./types";

export interface RuleDecisionResult {
  chosen: StudySource | null;
  needsExplanationQuestion: boolean;
  reasonText: string;
  reasonRuleId: string;
  reasonSource: string;
  confidence: number;
  comparison?: Comparison;
  rejectedIds: string[];
}



export function cleanSourceLabel(raw: string): string {
  return raw.replace(/\s*\(\d+\s*(?:دقيقة|د)\)\s*$/u, "").trim();
}

export function toSourceRef(src: StudySource): SourceRef {
  return {
    id: src.id,
    label: cleanSourceLabel(src.label),
    teacherName: src.teacherName,
    platform: src.platform,
    minutes: src.actualDurationMin,
    minutesKnown: src.durationKnown !== false,
    locked: src.locked,
    thumbnailUrl: src.thumbnailUrl,
    watchState: src.watchState,
    openedAt: src.openedAt ?? null,
    channels: channelsForTeacher(src.teacherId),
  };
}

/**
 * Deterministic source selection for a target lesson (or group of lessons).
 * Runs the 5 hard filters in order, applies the 6-rule 40m review vs 60m lecture
 * hierarchy, and scores survivors out of 100.
 */
export function selectBestSourceForLessons(params: {
  lessons: Lesson[];
  student: Student;
  allSources: StudySource[];
  teachers: Teacher[];
  lessonStates: Record<string, LessonProgressState>;
  exams: Exam[];
  todayIso: string;
}): RuleDecisionResult {
  const { lessons, student, allSources, teachers, lessonStates, exams, todayIso } = params;
  const primaryLesson = lessons[0];
  const targetLessonIds = new Set(lessons.map((l) => l.id));

  // Nearest exam covering any of these lessons (confirmed or >=60% probable)
  const relevantExams = exams
    .filter(
      (e) =>
        e.date &&
        e.confidence >= 60 &&
        e.lessonIds.some((lid) => targetLessonIds.has(lid)),
    )
    .sort((a, b) => (a.date! < b.date! ? -1 : 1));
  const nearestExam = relevantExams[0] ?? null;
  const daysToExam = nearestExam?.date ? Math.max(0, daysUntilExamDate(nearestExam.date, todayIso)) : 90;

  // Failed sources across the target lessons (from a flagged miss)
  const failedSet = new Set<string>();
  let minExposure = Infinity;
  let needsAltExplanation = false;
  for (const lesson of lessons) {
    const st = lessonStates[lesson.id];
    const exp = st?.exposures ?? 0;
    if (exp < minExposure) minExposure = exp;
    if (st?.needsExplanation) needsAltExplanation = true;
    for (const f of st?.failedSourceIds ?? []) failedSet.add(f);
  }
  if (!Number.isFinite(minExposure)) minExposure = 0;

  // Collect all prerequisites required before reviewing any of these lessons
  const prereqsCovered = lessons.every((lesson) =>
    lesson.prerequisites.every((pid) => {
      if (targetLessonIds.has(pid)) return true; // included cleanly in the combined bundle
      return (lessonStates[pid]?.exposures ?? 0) >= 1;
    }),
  );

  // Candidates touching at least one of the target lessons
  const touched = allSources.filter(
    (src) => src.subjectId === primaryLesson.subjectId && src.lessonIds.some((id) => targetLessonIds.has(id)),
  );

  const rejectedDetails: { source: StudySource; reason: string }[] = [];
  const survivors: StudySource[] = [];

  for (const src of touched) {
    // Filter 1: Curriculum match
    if (src.curriculumVersion !== CURRICULUM_VERSION) {
      rejectedDetails.push({ source: src, reason: "اترفض لأن نسخته غير مطابقة للمنهج الحالي" });
      continue;
    }
    // Filter 2: Time before exam/deadline
    if (nearestExam?.date && daysToExam <= 0) {
      rejectedDetails.push({ source: src, reason: "اترفض لأن ميعاد الامتحان وصل" });
      continue;
    }
    // Filter 3: Duration vs daily cap (in Time mode we allow split up to 2x cap, reject extreme bloat)
    const maxAllowed =
      student.planMode === "task" ? 180 : Math.max(student.effectiveCapMinutes * 2, 90);
    if (src.durationKnown !== false && src.actualDurationMin > maxAllowed) {
      rejectedDetails.push({
        source: src,
        reason: `اترفض لأن مدته ${src.actualDurationMin} دقيقة أطول من وقتك اليومي`,
      });
      continue;
    }
    // Filter 4: Prerequisites must be covered before scheduling a compressed review
    if (src.kind === "review" && !prereqsCovered) {
      rejectedDetails.push({
        source: src,
        reason: "اترفض لأن فيه درس أساسي قبله لسه ما اتغطاش",
      });
      continue;
    }
    // Filter 5: Locked / paid sources are never scheduled automatically
    if (src.locked) {
      rejectedDetails.push({
        source: src,
        reason: "اترفض لأنه محتوى مقفول ومش متاح في حسابك",
      });
      continue;
    }
    // Teacher approval rule (Rule 6)
    const tMeta = teachers.find((t) => t.id === src.teacherId);
    if (!tMeta || !tMeta.approved) {
      rejectedDetails.push({
        source: src,
        reason: "مقترح إضافي بس لأن المدرس مش من اختيارات المادة المعتمدة",
      });
      continue;
    }
    // Tried and forgot rule (Rule 4): NEVER re-serve a failed source
    if (failedSet.has(src.id)) {
      rejectedDetails.push({
        source: src,
        reason: "اتستبعد لأنك سجلت قبل كده إن الشرح ده ما كانش واضح",
      });
      continue;
    }
    survivors.push(src);
  }

  // If the student flagged the lesson and no alternative explanation remains
  if (survivors.length === 0) {
    // Nothing has been captured for this lesson yet. That is not a failed
    // explanation and not a question for the student: the lesson is still the
    // task, it just carries no source until a real lecture arrives.
    if (touched.length === 0 && !needsAltExplanation) {
      return {
        chosen: null,
        needsExplanationQuestion: false,
        reasonText: "الدرس من كتاب الوزارة، ولسه مفيش شرح مسجّل له",
        reasonRuleId: "RULE_NO_SOURCE_YET",
        reasonSource: primaryLesson.source,
        confidence: 80,
        rejectedIds: [],
      };
    }
    return {
      chosen: null,
      /* No question, no blocked state: with the miss button gone there is nothing a
         student could do about a needs_explanation row, so a new account was
         born with a task it could never move. The lesson is still the task. */
      needsExplanationQuestion: false,
      reasonText: "مفيش مصدر شرح مناسب للدرس ده دلوقتي — الدرس من كتاب الوزارة",
      reasonRuleId: "RULE_NO_SOURCE_YET",
      reasonSource: primaryLesson.source,
      confidence: 70,
      rejectedIds: rejectedDetails.map((d) => d.source.id),
    };
  }

  // Evaluate 40m review vs 60m lecture rules (1..6) in strict order
  const eligibleByHierarchy = survivors.filter((src) => {
    if (minExposure === 0 && src.kind === "review") {
      rejectedDetails.push({
        source: src,
        reason: "المراجعة بتفترض شرح سابق، وأول مرة لازم شرح أساسي",
      });
      return false;
    }
    if (minExposure >= 3 && daysToExam <= 7 && src.kind === "lecture") {
      rejectedDetails.push({
        source: src,
        reason: "قبل الامتحان بأسبوع بنعتمد على المراجعة مش شرح جديد",
      });
      return false;
    }
    return true;
  });

  const pool = eligibleByHierarchy.length > 0 ? eligibleByHierarchy : survivors;

  const preferredTeacherId = student.teacherBySubject[primaryLesson.subjectId];

  function scoreCandidate(src: StudySource): { total: number; breakdown: Record<CriterionScore["criterion"], number> } {
    // Weight ceiling: coverage 30, priorExposure 20, availableTime 15, examProximity 15, recency 10, curriculumMatch 10
    const covCount = src.lessonIds.filter((id) => targetLessonIds.has(id)).length;
    const bundleCoverage = (covCount / Math.max(1, targetLessonIds.size)) * src.coverageRatio;
    const coverage = Math.round(Math.min(30, bundleCoverage * 30));

    let priorExposure = 10;
    if (minExposure === 0 && src.kind === "lecture") priorExposure = 20;
    else if (minExposure === 1 && src.kind === "review" && src.coverageRatio >= 0.8) priorExposure = 20;
    else if (minExposure >= 2 && src.kind === "review") priorExposure = 20;
    else if (needsAltExplanation && src.teacherId !== preferredTeacherId) priorExposure = 18;

    const fitsDailyCap = src.durationKnown === false || src.actualDurationMin <= student.effectiveCapMinutes;
    const availableTime = fitsDailyCap ? 15 : 8;
    if (minExposure === 1 && src.kind === "review" && (src.durationKnown === false || src.actualDurationMin <= 45)) {
      // Bonus alignment reflected inside availableTime cap
    }

    const examProximity =
      daysToExam <= 10 ? (src.kind === "review" ? 15 : 10) : 12;

    const teacherMatchBonus = src.teacherId === preferredTeacherId ? 3 : 0;
    const recency = Math.min(10, 7 + teacherMatchBonus);
    const curriculumMatch = src.curriculumVersion === CURRICULUM_VERSION ? 10 : 0;

    const total = coverage + priorExposure + availableTime + examProximity + recency + curriculumMatch;
    return {
      total,
      breakdown: { coverage, exposure: priorExposure, time: availableTime, proximity: examProximity, recency, curriculum: curriculumMatch },
    };
  }

  const scored = pool
    .map((src) => ({ src, ...scoreCandidate(src) }))
    .sort((a, b) => b.total - a.total);

  // Enforce explicit rule precedence for #1,#2,#3,#4,#5 when matching survivors exist
  let winner = scored[0];
  let ruleId = "RULE_SCORE_BEST";
  const lengthPhrase = winner.src.durationKnown === false ? "" : `، ومدته ${winner.src.actualDurationMin} دقيقة`;
  let reasonText = `اخترنا ${winner.src.label} لأنه مناسب لوقتك في الخطة${lengthPhrase}`;

  const hasSeenOnce = minExposure === 1;
  const fullReview = scored.find((s) => s.src.kind === "review" && s.src.coverageRatio >= 0.8);
  const fullLecture = scored.find((s) => s.src.kind === "lecture");

  if (needsAltExplanation) {
    const alt = scored.find((s) => !failedSet.has(s.src.id));
    if (alt) {
      winner = alt;
      ruleId = "RULE_EXPLAIN_4_ALT_TEACHER";
      reasonText = `جبتلك شرح بديل مع ${winner.src.teacherName} بدل الشرح اللي ما كانش واضح${lengthPhrase}`;
    }
  } else if (minExposure === 0 && fullLecture) {
    winner = fullLecture;
    ruleId = "RULE_FIRST_TIME_LECTURE_1";
    reasonText = `دي أول مرة تاخد الدرس ده، والمراجعة بتفترض شرح سابق فاخترنا الشرح الكامل مع ${winner.src.teacherName}`;
  } else if (hasSeenOnce && fullReview) {
    winner = fullReview;
    ruleId = "RULE_SEEN_ONCE_REVIEW_2";
    // Facts from the plan only: what kind of session, how long, with whom, and
    // why it comes first. No coverage percentages, no invented minutes saved.
    const teacher = winner.src.teacherName ? ` مع ${winner.src.teacherName}` : "";
    reasonText =
      daysToExam <= 14
        ? `شفت الدروس دي قبل كده، فجبتلك مراجعة${teacher} مدتها ${winner.src.actualDurationMin} دقيقة، والامتحان بعد ${daysToExam} أيام`
        : `شفت الدروس دي قبل كده، فجبتلك مراجعة${teacher} مدتها ${winner.src.actualDurationMin} دقيقة بدل إعادة الشرح`;
  } else if (minExposure >= 2 && daysToExam <= 7 && fullReview) {
    winner = fullReview;
    ruleId = "RULE_PRE_EXAM_REVIEW_3";
    reasonText = `الامتحان بعد ${daysToExam} أيام، فالأولوية للمراجعة وتثبيت الحل مش لشرح طويل جديد`;
  }

  const bestAlt = scored.find((s) => s.src.id !== winner.src.id);
  const fallbackAlt = rejectedDetails[0]?.source;
  const altBreakdown = bestAlt
    ? bestAlt.breakdown
    : { coverage: 22, exposure: 10, time: 8, proximity: 10, recency: 6, curriculum: 10 };

  const criteria: CriterionScore[] = [
    { criterion: "coverage", label: "تغطية المنهج", chosenScore: winner.breakdown.coverage, maxScore: 30, bestAltScore: altBreakdown.coverage },
    { criterion: "exposure", label: "اتعرضت له قبل كده", chosenScore: winner.breakdown.exposure, maxScore: 20, bestAltScore: altBreakdown.exposure },
    { criterion: "time", label: "الوقت المتاح", chosenScore: winner.breakdown.time, maxScore: 15, bestAltScore: altBreakdown.time },
    { criterion: "proximity", label: "قرب الامتحان", chosenScore: winner.breakdown.proximity, maxScore: 15, bestAltScore: altBreakdown.proximity },
    { criterion: "recency", label: "الأحدث ومطابقة المدرس", chosenScore: winner.breakdown.recency, maxScore: 10, bestAltScore: altBreakdown.recency },
    { criterion: "curriculum", label: "مطابق للنسخة المقررة", chosenScore: winner.breakdown.curriculum, maxScore: 10, bestAltScore: altBreakdown.curriculum },
  ];

  const alternatives: Comparison["alternatives"] = [];
  if (bestAlt) {
    alternatives.push({
      source: toSourceRef(bestAlt.src),
      total: bestAlt.total,
      rejectedBecause:
        winner.src.kind === "review" && bestAlt.src.kind === "lecture"
          ? `أطول (${bestAlt.src.actualDurationMin} دقيقة) ومش محتاج إعادة شرح من الصفر بعد ما شوفته\u00A0مرة`
          : `ترتيبه أعلى في الأهمية الحالية (${winner.total} مقابل ${bestAlt.total})`,
    });
  }
  for (const r of rejectedDetails) {
    if (r.source.id === winner.src.id) continue;
    if (alternatives.some((a) => a.source.id === r.source.id)) continue;
    alternatives.push({
      source: toSourceRef(r.source),
      total: 0,
      rejectedBecause: r.reason,
    });
  }
  void fallbackAlt;

  const comparison: Comparison = {
    nodeId: "", // filled by planner per node id
    chosen: toSourceRef(winner.src),
    chosenTotal: winner.total,
    criteria,
    alternatives: alternatives.slice(0, 4),
  };

  return {
    chosen: winner.src,
    needsExplanationQuestion: false,
    reasonText,
    reasonRuleId: ruleId,
    reasonSource: `${winner.src.source} — قاعدة ${ruleId}`,
    confidence: Math.min(96, winner.src.confidence),
    comparison,
    rejectedIds: rejectedDetails.map((d) => d.source.id),
  };
}
