import { getDateKeyInTimeZone } from "./date-time";
import { getSIECheckpointBranches, getSIEElectiveGroups, getSIETrack, SIE_CATALOG_META } from "./sie-catalog";

export type CairoSecondYearBaccalaureateExamProfile = {
  educationSystem?: string | null;
  gradeYear?: string | null;
  subjectIds?: string[] | null;
  selection?: unknown;
};

export type CairoExamUnitFocusLesson = {
  nodeId: string;
  title: string;
  branchId: string;
  branchTitle: string;
  lessonNumber?: string;
  sourceLabel?: string;
};

export type CairoExamUnitFocus = {
  unitNumber: 2;
  unitTitle: string;
  lessons: CairoExamUnitFocusLesson[];
  source: "student_guidance";
};

export type CairoSecondYearBaccalaureateExam = {
  date: string;
  dayName: string;
  subjectId: string;
  subjectName: string;
  category: "core" | "specialization";
  scope: "cairo_directorate_proposed";
  schoolConfirmed: false;
  unitFocus: CairoExamUnitFocus;
};

/** Extracts the actual Unit 2 checkpoints, showing each parent topic once. */
export function getCairoExamUnitTwoFocus(subjectId: string): CairoExamUnitFocus {
  const branches = getSIECheckpointBranches(subjectId);
  const choicesById = new Map(
    branches.flatMap(branch => branch.choices.map(choice => [choice.nodeId, { choice, branch }] as const)),
  );
  const canonical = new Map<string, { choice: (typeof branches)[number]["choices"][number]; branch: (typeof branches)[number] }>();

  for (const branch of branches) {
    for (const choice of branch.choices) {
      if (choice.unitNumber !== 2 || /_U1_/.test(choice.nodeId)) continue;
      const parent = choice.parentNodeId ? choicesById.get(choice.parentNodeId) : undefined;
      // Only collapse a child when its declared parent exists in this same catalogue.
      const resolved = parent && parent.branch.branchId === branch.branchId ? parent : { choice, branch };
      canonical.set(resolved.choice.nodeId, resolved);
    }
  }

  const lessons = [...canonical.values()].map(({ choice, branch }) => ({
    nodeId: choice.nodeId,
    title: choice.title,
    branchId: branch.branchId,
    branchTitle: branch.branchTitle,
    ...(choice.lessonNumber ? { lessonNumber: String(choice.lessonNumber) } : {}),
    ...(choice.sourceLabel ? { sourceLabel: choice.sourceLabel } : {}),
  }));
  const unitTitle = getSIECheckpointBranches(subjectId)
    .flatMap(branch => branch.choices)
    .find(choice => choice.unitNumber === 2 && choice.unitTitle?.trim())?.unitTitle?.trim();
  return {
    unitNumber: 2,
    unitTitle: unitTitle || (subjectId === "ENG1_G2_BAC" ? "Leisure Time" : "فهرس الوحدة الثانية غير متاح"),
    lessons,
    source: "student_guidance",
  };
}

const CORE_EXAMS: Array<Omit<CairoSecondYearBaccalaureateExam, "scope" | "schoolConfirmed" | "unitFocus">> = [
  { date: "2026-11-29", dayName: "الأحد", subjectId: "ARB_G2_BAC", subjectName: "اللغة العربية", category: "core" },
  { date: "2026-11-30", dayName: "الاثنين", subjectId: "ENG1_G2_BAC", subjectName: "اللغة الإنجليزية", category: "core" },
  { date: "2026-12-01", dayName: "الثلاثاء", subjectId: "HIS_G2_BAC", subjectName: "التاريخ المصري", category: "core" },
];

const SPECIALIZATION_EXAMS: Record<string, string> = {
  PHY_G2_BAC_PENDING: "الفيزياء",
  MATH_G2_BAC_PENDING: "الرياضيات",
  CHEM_G2_BAC_PENDING: "الكيمياء",
  PROG_AI_G2_BAC: "البرمجة والذكاء الاصطناعي",
  ACCOUNTING_G2_BAC_PENDING: "المحاسبة",
  BUSINESS_G2_BAC_PENDING: "إدارة الأعمال",
  PSYCHOLOGY_G2_BAC_PENDING: "علم النفس",
  SECOND_LANGUAGE_G2_BAC_PENDING: "اللغة الأجنبية الثانية",
};

/**
 * Cairo's published November 2026 proposal for second-year Egyptian Baccalaureate.
 * Only subjects added to the aggregate are returned; Financial Culture and PE are omitted.
 * No school-specific timetable is inferred from the directorate-level proposal.
 */
export function getCairoSecondYearBaccalaureateExams(
  profile: CairoSecondYearBaccalaureateExamProfile | null | undefined,
): CairoSecondYearBaccalaureateExam[] {
  if (profile?.educationSystem !== "baccalaureate") return [];
  const gradeYear = String(profile.gradeYear ?? "").trim();
  const isSecondYear = gradeYear === SIE_CATALOG_META.gradeYear || /الصف الثاني الثانوي/.test(gradeYear);
  if (!isSecondYear) return [];

  const selected = new Set(Array.isArray(profile.subjectIds) ? profile.subjectIds : []);
  if (!selected.size) return [];

  const rawSelection = profile.selection && typeof profile.selection === "object" && !Array.isArray(profile.selection)
    ? profile.selection as Record<string, unknown>
    : {};
  const trackId = typeof rawSelection.trackId === "string" ? rawSelection.trackId : "";
  const track = trackId ? getSIETrack(trackId) : undefined;
  const requiredOrFixed = track ? (track.fixedSubjectIds ?? track.requiredSubjectIds) : [];
  const electiveOptions = track ? getSIEElectiveGroups(track.trackId).flat() : [];
  const persistedElective = typeof rawSelection.electiveSubjectId === "string"
    ? rawSelection.electiveSubjectId
    : "";
  const selectedElective = persistedElective && electiveOptions.some(subject => subject.subjectId === persistedElective)
    ? persistedElective
    : electiveOptions.find(subject => selected.has(subject.subjectId))?.subjectId ?? "";
  const effectiveSelected = new Set(track
    ? [...requiredOrFixed, ...(selectedElective ? [selectedElective] : [])].filter(subjectId => selected.has(subjectId))
    : [...selected]);

  const exams = CORE_EXAMS.filter(exam => effectiveSelected.has(exam.subjectId));
  const specialization = Object.entries(SPECIALIZATION_EXAMS)
    .filter(([subjectId]) => effectiveSelected.has(subjectId))
    .filter(([subjectId]) => !track || (
      subjectId === selectedElective
      || requiredOrFixed.includes(subjectId)
    ))
    .map(([subjectId, subjectName]) => ({
      date: "2026-12-02",
      dayName: "الأربعاء",
      subjectId,
      subjectName,
      category: "specialization" as const,
    }));

  return [...exams, ...specialization]
    .map(exam => ({
      ...exam,
      scope: "cairo_directorate_proposed" as const,
      schoolConfirmed: false as const,
      unitFocus: getCairoExamUnitTwoFocus(exam.subjectId),
    }))
    .sort((left, right) => left.date.localeCompare(right.date) || left.subjectName.localeCompare(right.subjectName, "ar"));
}

export function getCairoMonthlyExamCompletionKey(subjectId: string, date: string): string {
  return subjectId + "::" + date;
}

export function getUpcomingCairoSecondYearBaccalaureateExams(
  profile: CairoSecondYearBaccalaureateExamProfile | null | undefined,
  now: Date,
  completedExamKeys: readonly string[] = [],
): CairoSecondYearBaccalaureateExam[] {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return [];
  const cairoToday = getDateKeyInTimeZone(now, "Africa/Cairo");
  const completed = new Set(completedExamKeys);
  return getCairoSecondYearBaccalaureateExams(profile).filter(exam =>
    exam.date >= cairoToday
    && !completed.has(getCairoMonthlyExamCompletionKey(exam.subjectId, exam.date))
  );
}

export const CAIRO_BAC_EXAM_CALENDAR_NOTICE = {
  schoolName: "مدرسة المرج الثانوية بنين",
  schoolConfirmation: "unverified" as const,
  sourceLabel: "جدول مديرية التربية والتعليم بالقاهرة المقترح",
  excludedNonAggregateSubjects: ["الثقافة المالية", "التربية الرياضية"] as const,
};
