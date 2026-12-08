import DashboardLayout from "@/components/DashboardLayout";
import {
  ConfirmationBadge,
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { trpc } from "@/lib/trpc";
import {
  ENGLISH_LESSON_CATEGORIES,
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointProgressBranches,
  getSIECheckpointProgressOptions,
  getSIECheckpointUnits,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
  normalizeSIECheckpointFrontier,
  type EnglishLessonCategory,
  type SIECheckpointChoice,
} from "@shared/sie-catalog";
import {
  calculateLearningGap,
  getNextLearningTarget,
  mergeLegacyLinearBranchProgress,
  selectLegacyLinearFrontier,
} from "@shared/sie-learning-progress";
import {
  CANONICAL_LESSON_PROGRESS_STATES,
  getCanonicalLessonProgressLabel,
  getEffectiveStudentLessonState,
  isCanonicalLessonComplete,
  isCanonicalLessonProgressState,
  isStudentLessonState,
  summarizeCanonicalLessonStates,
  toCanonicalLessonProgressState,
  type CanonicalLessonProgressState,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import {
  BookOpenCheck,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Loader2,
  Play,
  Search,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type ProgressRecordItem = {
  subjectId: string;
  branchId: string;
  nodeId: string;
  state: string;
  blockerReason?: string | null;
  homeworkCompleted?: boolean;
  examPassed?: boolean;
  masteryConfirmed?: boolean;
};

type Sq3rStep = "survey" | "question" | "read" | "recite" | "review";

const SQ3R_STEPS: Array<{ key: Sq3rStep; label: string }> = [
  { key: "survey", label: "استطلع (Survey)" },
  { key: "question", label: "اسأل (Question)" },
  { key: "read", label: "اقرأ (Read)" },
  { key: "recite", label: "سمّع (Recite)" },
  { key: "review", label: "راجع (Review)" },
];

const QUICK_STATES: CanonicalLessonProgressState[] = [
  "in_progress",
  "completed",
  "awaiting_homework",
  "blocked",
  "confirmed_mastery",
];

function resolveCanonicalState(params: {
  record?: ProgressRecordItem;
  learningLegacyState?: unknown;
  effectiveLegacyState: StudentLessonState;
}): CanonicalLessonProgressState {
  if (params.record && isCanonicalLessonProgressState(params.record.state)) {
    return params.record.state;
  }
  const legacy = isStudentLessonState(params.learningLegacyState)
    ? params.learningLegacyState
    : params.effectiveLegacyState;
  return toCanonicalLessonProgressState({
    legacyState: legacy,
    homeworkCompleted: params.record?.homeworkCompleted,
    examPassed: params.record?.examPassed,
    masteryConfirmed: params.record?.masteryConfirmed,
    blockerReason: params.record?.blockerReason,
  });
}

function normalizeFrontierSearch(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ـ/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function Study() {
  const utils = trpc.useUtils();
  const { openLessonDetail } = useShell();

  const profile = trpc.studentProfile.get.useQuery();
  const learning = trpc.learning.get.useQuery();
  const progressSummary = trpc.progress.summary.useQuery();
  const activeSessionQuery = trpc.study.activeSession.useQuery();
  const booksQuery = trpc.books.list.useQuery();

  const initialStudyParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [subjectId, setSubjectId] = useState(initialStudyParams?.get("subject") || "");
  const [branchId, setBranchId] = useState(initialStudyParams?.get("branch") || "");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [studyViewMode, setStudyViewMode] = useState<"units" | "lessons">(
    initialStudyParams?.get("branch") ? "lessons" : "units",
  );
  const [englishCategoryFilter, setEnglishCategoryFilter] = useState<
    "all" | EnglishLessonCategory
  >("all");
  const [selectedBookId, setSelectedBookId] = useState<number | "">("");
  const [selectedSq3rStep, setSelectedSq3rStep] = useState<Sq3rStep>("read");
  const [sessionNotes, setSessionNotes] = useState("");
  const [progressGuideDismissed, setProgressGuideDismissed] = useState(false);

  const subjects = useMemo(
    () =>
      (profile.data?.subjectIds ?? []).filter(
        id => id !== "SECOND_LANGUAGE_G2_BAC_PENDING",
      ),
    [profile.data?.subjectIds],
  );

  useEffect(() => {
    if (!subjectId && subjects.length) setSubjectId(subjects[0]);
  }, [subjects, subjectId]);

  const progressList = trpc.progress.list.useQuery(
    subjectId ? { subjectId } : undefined,
    { enabled: Boolean(subjectId) },
  );

  const books = booksQuery.data ?? [];
  useEffect(() => {
    if (selectedBookId === "" && books.length > 0) {
      setSelectedBookId(books[0].id);
    }
  }, [books, selectedBookId]);

  const selection = (profile.data?.selection || {}) as Record<string, any>;
  const courseProgressMap = (selection.learningCourseProgress || {}) as Record<string, any>;
  const currentCourseProgress = courseProgressMap[subjectId] || {};
  const branchProgressMap = (currentCourseProgress.branches || {}) as Record<
    string,
    Record<string, any>
  >;
  const lessonStateByBranch = ((learning.data as any)?.lessonStateByBranch?.[subjectId] ??
    {}) as Record<string, { byNode?: Record<string, unknown> }>;

  const savedTeacherId =
    ((selection.teacherChoices || {}) as Record<string, string>)[subjectId] ||
    (profile.data?.teacherSelections || {})[subjectId];
  const selectedTeacherId =
    savedTeacherId && savedTeacherId !== "__SKIP__" ? savedTeacherId : undefined;
  const teacherObj = selectedTeacherId ? getSIETeacher(selectedTeacherId) : undefined;
  const savedTeacherNames = (selection.customTeacherNames || {}) as Record<string, string>;
  const teacherReferenceNameBase = (savedTeacherNames[subjectId] || "").trim();
  const displayTeacherName = teacherObj?.nameAr || teacherReferenceNameBase || "";

  const savedCourseModes = (selection.courseModes || {}) as Record<
    string,
    "center" | "online"
  >;
  const persistedCourseMode =
    savedCourseModes[subjectId] || currentCourseProgress.courseMode || "online";
  const [courseModeOverrides, setCourseModeOverrides] = useState<
    Record<string, "center" | "online">
  >({});
  const courseMode = courseModeOverrides[subjectId] ?? persistedCourseMode;

  const allBranches = useMemo(
    () => (subjectId ? getSIECheckpointProgressBranches(subjectId) : []),
    [subjectId],
  );
  // Enforce Arabic 4-branch boundary & English ordering via catalog helper
  const branches = useMemo(
    () => (subjectId ? getSIEStudentVisibleBranches(subjectId) : []),
    [subjectId],
  );
  const units = useMemo(
    () => (subjectId ? getSIECheckpointUnits(subjectId) : []),
    [subjectId],
  );
  const curriculumLessonCount = useMemo(
    () => branches.reduce((total, b) => total + b.choices.length, 0),
    [branches],
  );

  const currentBranch =
    branches.find(b => b.branchId === branchId) ??
    branches[0] ??
    allBranches.find(b => b.branchId === branchId);
  const branchChoices = currentBranch?.choices ?? [];
  const currentBranchId = currentBranch?.branchId ?? "";
  const currentBranchPointLabel =
    currentBranch?.branchType === "official_section" ? "موضوع" : "درس";

  useEffect(() => {
    if (!branches.length) {
      setBranchId("");
      return;
    }
    if (!branches.some(b => b.branchId === branchId)) {
      setBranchId(branches[0].branchId);
    }
  }, [subjectId, branches, branchId]);

  useEffect(() => {
    setEnglishCategoryFilter("all");
  }, [subjectId, currentBranchId]);

  const progressByNode = useMemo(() => {
    const map = new Map<string, ProgressRecordItem>();
    for (const rec of (progressList.data?.records ?? []) as ProgressRecordItem[]) {
      if (!subjectId || rec.subjectId === subjectId) {
        map.set(rec.nodeId, rec);
      }
    }
    return map;
  }, [progressList.data?.records, subjectId]);

  const isLinearSubject =
    subjectId === "HIS_G2_BAC" || subjectId === "PROG_AI_G2_BAC";
  const legacyLinearRecords = isLinearSubject ? Object.values(branchProgressMap) : [];
  const legacyLinearProgress = isLinearSubject
    ? {
        ...(selectLegacyLinearFrontier(
          branchChoices,
          legacyLinearRecords,
          "lastCompletedLessonId",
        )
          ? {
              lastCompletedLessonId: selectLegacyLinearFrontier(
                branchChoices,
                legacyLinearRecords,
                "lastCompletedLessonId",
              ),
            }
          : {}),
        ...(selectLegacyLinearFrontier(
          branchChoices,
          legacyLinearRecords,
          "teacherTeachingFrontierId",
          {
            teacherOnly: true,
            teacherId: selectedTeacherId ?? null,
            teacherName: teacherReferenceNameBase,
          },
        )
          ? {
              teacherTeachingFrontierId: selectLegacyLinearFrontier(
                branchChoices,
                legacyLinearRecords,
                "teacherTeachingFrontierId",
                {
                  teacherOnly: true,
                  teacherId: selectedTeacherId ?? null,
                  teacherName: teacherReferenceNameBase,
                },
              ),
            }
          : {}),
        ...(selectLegacyLinearFrontier(
          branchChoices,
          legacyLinearRecords,
          "schoolClassFrontierId",
        )
          ? {
              schoolClassFrontierId: selectLegacyLinearFrontier(
                branchChoices,
                legacyLinearRecords,
                "schoolClassFrontierId",
              ),
            }
          : {}),
      }
    : {};

  const currentBranchProgress = currentBranchId
    ? isLinearSubject
      ? mergeLegacyLinearBranchProgress(
          branchChoices,
          branchProgressMap[currentBranchId] ?? {},
          legacyLinearProgress,
        )
      : branchProgressMap[currentBranchId] || {}
    : {};

  const [studentFrontierDrafts, setStudentFrontierDrafts] = useState<
    Record<string, string>
  >({});
  const [teacherFrontierDrafts, setTeacherFrontierDrafts] = useState<
    Record<string, string>
  >({});
  const [schoolFrontierDrafts, setSchoolFrontierDrafts] = useState<
    Record<string, string>
  >({});
  const studentFrontierDraftKey = subjectId + "::" + currentBranchId;
  const legacyStudentState =
    ((selection.teacherProgressState || {}) as Record<string, Record<string, any>>)[
      subjectId
    ] || {};

  const belongsToCurrentBranch = (value: unknown): value is string =>
    typeof value === "string" &&
    (value === "__NOT_STARTED__" ||
      branchChoices.some(lesson => lesson.nodeId === value));

  const legacyStudentFrontier =
    [
      currentCourseProgress.lastCompletedLessonId,
      ((selection.teacherFrontiers || {}) as Record<string, string>)[subjectId],
      legacyStudentState.studentAttendedFrontier,
    ].find(belongsToCurrentBranch) ?? "__UNKNOWN__";

  const resolveSavedFrontier = (
    field:
      | "lastCompletedLessonId"
      | "teacherTeachingFrontierId"
      | "schoolClassFrontierId",
    confirmationKey:
      | "studentFrontierConfirmedAt"
      | "teacherFrontierConfirmedAt"
      | "schoolFrontierConfirmedAt",
    legacyValue: unknown,
  ) => {
    const branchValue = currentBranchProgress[field];
    if (belongsToCurrentBranch(branchValue)) return branchValue;
    if (branchValue === "__UNKNOWN__" && currentBranchProgress[confirmationKey]) {
      return "__UNKNOWN__";
    }
    return belongsToCurrentBranch(legacyValue) ? legacyValue : "__UNKNOWN__";
  };

  const savedStudentFrontierId = normalizeSIECheckpointFrontier(
    subjectId,
    currentBranchId,
    resolveSavedFrontier(
      "lastCompletedLessonId",
      "studentFrontierConfirmedAt",
      legacyStudentFrontier,
    ),
  );
  const savedTeacherFrontierId = normalizeSIECheckpointFrontier(
    subjectId,
    currentBranchId,
    resolveSavedFrontier(
      "teacherTeachingFrontierId",
      "teacherFrontierConfirmedAt",
      currentCourseProgress.teacherTeachingFrontierId,
    ),
  );
  const savedSchoolFrontierId = normalizeSIECheckpointFrontier(
    subjectId,
    currentBranchId,
    resolveSavedFrontier(
      "schoolClassFrontierId",
      "schoolFrontierConfirmedAt",
      currentCourseProgress.schoolClassFrontierId,
    ),
  );

  const lastCompletedLessonId = Object.prototype.hasOwnProperty.call(
    studentFrontierDrafts,
    studentFrontierDraftKey,
  )
    ? studentFrontierDrafts[studentFrontierDraftKey]
    : savedStudentFrontierId;
  const teacherTeachingFrontierId = Object.prototype.hasOwnProperty.call(
    teacherFrontierDrafts,
    studentFrontierDraftKey,
  )
    ? teacherFrontierDrafts[studentFrontierDraftKey]
    : savedTeacherFrontierId;
  const schoolClassFrontierId = Object.prototype.hasOwnProperty.call(
    schoolFrontierDrafts,
    studentFrontierDraftKey,
  )
    ? schoolFrontierDrafts[studentFrontierDraftKey]
    : savedSchoolFrontierId;

  const hasStudentFrontierSelection =
    lastCompletedLessonId !== "__UNKNOWN__" ||
    Boolean(currentBranchProgress.studentFrontierConfirmedAt) ||
    Object.prototype.hasOwnProperty.call(
      studentFrontierDrafts,
      studentFrontierDraftKey,
    );

  const branchChoiceOptions = useMemo(
    () =>
      subjectId && currentBranchId
        ? getSIECheckpointProgressOptions(subjectId, currentBranchId)
        : [],
    [subjectId, currentBranchId],
  );

  const currentGap = calculateLearningGap(branchChoices, {
    studentFrontierId: lastCompletedLessonId || null,
    teacherTeachingFrontierId,
    schoolClassFrontierId:
      courseMode === "center" ? schoolClassFrontierId : "__UNKNOWN__",
  });

  const savedLessonStates = (currentBranchProgress.lessonStates ?? {}) as Record<
    string,
    { state?: StudentLessonState; updatedAt?: string }
  >;
  const lessonStateModelVersion = Number(
    currentBranchProgress.lessonStateModelVersion ?? 0,
  );

  const getLessonCanonicalState = (
    choice: SIECheckpointChoice,
    targetBranchId = currentBranchId,
    targetChoices = branchChoices,
  ): CanonicalLessonProgressState => {
    const record = progressByNode.get(choice.nodeId);
    const branchSaved = branchProgressMap[targetBranchId] ?? {};
    const targetFrontier =
      targetBranchId === currentBranchId
        ? lastCompletedLessonId
        : typeof branchSaved.lastCompletedLessonId === "string"
          ? branchSaved.lastCompletedLessonId
          : "__UNKNOWN__";
    const effectiveLegacy = getEffectiveStudentLessonState({
      choices: targetChoices,
      nodeId: choice.nodeId,
      studentFrontierId: targetFrontier,
      lessonStateModelVersion: Number(
        branchSaved.lessonStateModelVersion ?? lessonStateModelVersion,
      ),
      saved: (branchSaved.lessonStates ?? {})[choice.nodeId] ?? savedLessonStates[choice.nodeId],
    });
    return resolveCanonicalState({
      record,
      learningLegacyState: lessonStateByBranch[targetBranchId]?.byNode?.[choice.nodeId],
      effectiveLegacyState: effectiveLegacy,
    });
  };

  const branchCanonicalSummary = useMemo(
    () =>
      summarizeCanonicalLessonStates(
        branchChoices.map(choice => getLessonCanonicalState(choice)),
      ),
    [branchChoices, progressByNode, lessonStateByBranch, lastCompletedLessonId],
  );

  const nextStudentLesson =
    typeof currentGap.studentPosition === "number"
      ? branchChoices[currentGap.studentPosition]
      : undefined;

  // Mutations
  const completeProgressPickerGuide =
    trpc.studentProfile.completeProgressPickerGuide.useMutation({
      onSuccess: async () => {
        await utils.studentProfile.get.invalidate();
        setProgressGuideDismissed(true);
      },
    });

  const updateLessonState = trpc.progress.updateLessonState.useMutation({
    onSuccess: async updated => {
      await Promise.all([
        utils.progress.list.invalidate(),
        utils.progress.summary.invalidate(),
        utils.learning.get.invalidate(),
        utils.studentProfile.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      if (updated) {
        toast.success(
          `تم حفظ حالة الدرس: ${getCanonicalLessonProgressLabel(
            updated.state as CanonicalLessonProgressState,
          )}`,
        );
      }
    },
    onError: error => toast.error(error.message || "تعذّر حفظ حالة الدرس."),
  });

  const saveBranchFrontier = trpc.learning.updateBranchFrontier.useMutation({
    onSuccess: async (_result, variables) => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.progress.summary.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      const savedDraftKey = variables.subjectId + "::" + variables.branchId;
      if (Object.prototype.hasOwnProperty.call(variables, "studentFrontierId")) {
        setStudentFrontierDrafts(c => {
          const n = { ...c };
          delete n[savedDraftKey];
          return n;
        });
      }
      if (
        Object.prototype.hasOwnProperty.call(variables, "teacherTeachingFrontierId")
      ) {
        setTeacherFrontierDrafts(c => {
          const n = { ...c };
          delete n[savedDraftKey];
          return n;
        });
      }
      if (Object.prototype.hasOwnProperty.call(variables, "schoolClassFrontierId")) {
        setSchoolFrontierDrafts(c => {
          const n = { ...c };
          delete n[savedDraftKey];
          return n;
        });
      }
      toast.success("تم حفظ موضع المنهج ومزامنته.");
    },
    onError: error => toast.error(error.message || "تعذّر حفظ موضع المنهج."),
  });

  const saveUnitFrontier = trpc.learning.updateBranchFrontier.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.progress.summary.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
    },
  });

  const updateTeacherSelection =
    trpc.studentProfile.updateTeacherSelection.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.studentProfile.get.invalidate(),
          utils.learning.get.invalidate(),
          utils.plans.currentDaily.invalidate(),
        ]);
        toast.success("تم حفظ طريقة الدراسة.");
      },
      onError: error => {
        setCourseModeOverrides(c => {
          const n = { ...c };
          delete n[subjectId];
          return n;
        });
        toast.error(error.message || "تعذّر حفظ طريقة الدراسة.");
      },
    });

  // Study Session Mutations (trpc.study.*)
  const startSessionMutation = trpc.study.startSession.useMutation({
    onSuccess: async () => {
      await utils.study.activeSession.invalidate();
      toast.success("بدأت جلسة المذاكرة النشطة.");
    },
    onError: error => toast.error(error.message || "تعذّر بدء الجلسة."),
  });

  const finishSessionMutation = trpc.study.finishSession.useMutation({
    onSuccess: async result => {
      await Promise.all([
        utils.study.activeSession.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      setSessionNotes("");
      toast.success(
        `اكتملت الجلسة بنجاح (${Math.max(1, Math.round(result.durationSeconds / 60))} دقيقة).`,
      );
    },
    onError: error => toast.error(error.message || "تعذّر إنهاء الجلسة."),
  });

  const completeStepMutation = trpc.study.completeStep.useMutation({
    onSuccess: async () => {
      await utils.study.activeSession.invalidate();
      toast.success("تم تسجيل خطوة SQ3R للكتاب.");
    },
    onError: error => toast.error(error.message || "تعذّر تسجيل الخطوة."),
  });

  const autoSaveFingerprintRef = useRef("");
  useEffect(() => {
    const studentDrafted = Object.prototype.hasOwnProperty.call(
      studentFrontierDrafts,
      studentFrontierDraftKey,
    );
    const teacherDrafted = Object.prototype.hasOwnProperty.call(
      teacherFrontierDrafts,
      studentFrontierDraftKey,
    );
    const schoolDrafted =
      courseMode === "center" &&
      Object.prototype.hasOwnProperty.call(
        schoolFrontierDrafts,
        studentFrontierDraftKey,
      );
    if (
      (!studentDrafted && !teacherDrafted && !schoolDrafted) ||
      !subjectId ||
      !currentBranchId ||
      !branchChoices.length ||
      saveBranchFrontier.isPending ||
      profile.isLoading
    ) {
      return;
    }

    const input = {
      subjectId,
      branchId: currentBranchId,
      ...(studentDrafted ? { studentFrontierId: lastCompletedLessonId } : {}),
      ...(teacherDrafted ? { teacherTeachingFrontierId } : {}),
      ...(schoolDrafted ? { schoolClassFrontierId } : {}),
    };
    const fingerprint = JSON.stringify(input);
    if (autoSaveFingerprintRef.current === fingerprint) return;
    autoSaveFingerprintRef.current = fingerprint;
    saveBranchFrontier.mutate(input);
  }, [
    subjectId,
    currentBranchId,
    branchChoices.length,
    lastCompletedLessonId,
    teacherTeachingFrontierId,
    schoolClassFrontierId,
    courseMode,
    studentFrontierDrafts,
    teacherFrontierDrafts,
    schoolFrontierDrafts,
    studentFrontierDraftKey,
    saveBranchFrontier.isPending,
    profile.isLoading,
  ]);

  const setLastCompletedLessonId = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setStudentFrontierDrafts(c => ({ ...c, [studentFrontierDraftKey]: value }));
  };
  const setTeacherFrontier = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setTeacherFrontierDrafts(c => ({ ...c, [studentFrontierDraftKey]: value }));
  };
  const setSchoolFrontier = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setSchoolFrontierDrafts(c => ({ ...c, [studentFrontierDraftKey]: value }));
  };

  const frontierIndex = (value: string) =>
    branchChoiceOptions.findIndex(option => option.value === value);
  const stepFrontier = (value: string, direction: "previous" | "next") => {
    const idx = frontierIndex(value);
    if (idx < 0) {
      return direction === "next" && value === "__NOT_STARTED__"
        ? branchChoiceOptions[0]?.value ?? value
        : value;
    }
    return branchChoiceOptions[idx + (direction === "next" ? 1 : -1)]?.value ?? value;
  };
  const canMovePrevious = (value: string) => frontierIndex(value) > 0;
  const canMoveNext = (value: string) => {
    const idx = frontierIndex(value);
    return idx >= 0
      ? idx < branchChoiceOptions.length - 1
      : value === "__NOT_STARTED__" && branchChoiceOptions.length > 0;
  };

  const changeCourseMode = (nextMode: "center" | "online") => {
    if (!subjectId || updateTeacherSelection.isPending || nextMode === courseMode) {
      return;
    }
    setCourseModeOverrides(c => ({ ...c, [subjectId]: nextMode }));
    updateTeacherSelection.mutate({
      subjectId,
      courseMode: nextMode,
      teacherId: selectedTeacherId ?? null,
      teacherName: teacherReferenceNameBase,
    });
  };

  const handleOpenLesson = (
    choice: SIECheckpointChoice,
    targetBranchId: string,
    targetBranchTitle: string,
    state: CanonicalLessonProgressState,
  ) => {
    const record = progressByNode.get(choice.nodeId);
    openLessonDetail({
      subjectId,
      subjectName,
      branchId: targetBranchId,
      branchName: displayBranchTitle(targetBranchTitle),
      nodeId: choice.nodeId,
      lessonTitle: displayCurriculumTitle(choice.title),
      teacherId: selectedTeacherId ?? null,
      teacherName: displayTeacherName || null,
      state,
      blockerReason: record?.blockerReason ?? null,
      homeworkCompleted: Boolean(record?.homeworkCompleted),
      examPassed: Boolean(record?.examPassed),
      masteryConfirmed:
        Boolean(record?.masteryConfirmed) || state === "confirmed_mastery",
      confirmationStatus:
        currentBranchProgress.studentFrontierConfirmedAt ||
        currentBranchProgress.teacherFrontierConfirmedAt
          ? "confirmed"
          : "estimated",
    });
  };

  const handleInlineStateChange = (
    choice: SIECheckpointChoice,
    targetBranchId: string,
    nextState: CanonicalLessonProgressState,
  ) => {
    updateLessonState.mutate({
      subjectId,
      branchId: targetBranchId,
      nodeId: choice.nodeId,
      state: nextState,
      ...(nextState === "confirmed_mastery" ? { masteryConfirmed: true } : {}),
      ...(nextState === "blocked"
        ? { blocked: true }
        : { blocked: false, blockerReason: null }),
      ...(nextState === "awaiting_homework"
        ? { awaitingHomework: true, homeworkCompleted: false }
        : {}),
      ...(nextState === "awaiting_exam"
        ? { awaitingExam: true, examPassed: false }
        : {}),
      source: "student_self_report",
    });
  };

  const completeUnit = async (
    unit: ReturnType<typeof getSIECheckpointUnits>[number],
  ) => {
    if (saveUnitFrontier.isPending) return;
    try {
      for (const unitBranch of unit.branches) {
        const branch = allBranches.find(item => item.branchId === unitBranch.branchId);
        if (!branch || !unitBranch.choices.length) continue;
        const finalNode = unitBranch.choices[unitBranch.choices.length - 1];
        const targetIndex = branch.choices.findIndex(
          item => item.nodeId === finalNode.nodeId,
        );
        const savedValue = branchProgressMap[branch.branchId]?.lastCompletedLessonId;
        const normalizedSaved =
          typeof savedValue === "string"
            ? normalizeSIECheckpointFrontier(subjectId, branch.branchId, savedValue)
            : "__UNKNOWN__";
        const savedIndex =
          normalizedSaved === "__NOT_STARTED__"
            ? -1
            : branch.choices.findIndex(item => item.nodeId === normalizedSaved);
        if (targetIndex < 0 || savedIndex >= targetIndex) continue;
        await saveUnitFrontier.mutateAsync({
          subjectId,
          branchId: branch.branchId,
          studentFrontierId: finalNode.nodeId,
        });
      }
      toast.success(`تم تسجيل وصول الشرح لنهاية ${unit.title}.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "تعذّر تسجيل إكمال الوحدة.",
      );
    }
  };

  const openUnitLessons = (
    unit: ReturnType<typeof getSIECheckpointUnits>[number],
  ) => {
    const visibleMatch = unit.branches.find(ub =>
      branches.some(b => b.branchId === ub.branchId),
    );
    if (visibleMatch) {
      setBranchId(visibleMatch.branchId);
    }
    setStudyViewMode("lessons");
  };

  const subjectName = getSIESubject(subjectId)?.nameAr || subjectId;
  const visibleSubjects = subjects.filter(id =>
    normalizeFrontierSearch(getSIESubject(id)?.nameAr || id).includes(
      normalizeFrontierSearch(subjectSearch),
    ),
  );

  const visibleBranchIndex = branches.findIndex(b => b.branchId === currentBranchId);
  const visibleBranchPosition = visibleBranchIndex >= 0 ? visibleBranchIndex + 1 : 0;
  const branchDisplayTitle = currentBranch?.branchTitle
    ? displayBranchTitle(currentBranch.branchTitle)
    : "الفرع الحالي";

  const filteredBranchChoices = useMemo(() => {
    if (subjectId !== "ENG1_G2_BAC" || englishCategoryFilter === "all") {
      return branchChoices;
    }
    return branchChoices.filter(
      choice => getEnglishLessonCategory(choice) === englishCategoryFilter,
    );
  }, [branchChoices, subjectId, englishCategoryFilter]);

  const subjectOverallSummary = useMemo(() => {
    const states = branches.flatMap(b =>
      b.choices.map(c => getLessonCanonicalState(c, b.branchId, b.choices)),
    );
    return summarizeCanonicalLessonStates(states);
  }, [branches, progressByNode, lessonStateByBranch, branchProgressMap]);

  const setupCoachmarkVersion = Number(selection.setupCoachmarkVersion ?? 0);
  const showProgressPickerGuide =
    setupCoachmarkVersion >= 1 &&
    !selection.progressPickerGuideCompletedAt &&
    !progressGuideDismissed &&
    studyViewMode === "lessons" &&
    branchChoices.length > 0;

  const activeSession = activeSessionQuery.data;

  return (
    <DashboardLayout
      title="المذاكرة والتقدم السبعي"
      description="تتبّع كل درس بالحالات السبع القياسية، مزامنة موضعك مع المدرس، وإدارة جلسات المذاكرة."
    >
      <div className="min-w-0 space-y-5" dir="rtl">
        {profile.isError && (
          <EmptyStateCard
            tone="danger"
            compact
            title="تعذّر تحميل ملفك الدراسي"
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void profile.refetch()}
              >
                إعادة المحاولة
              </Button>
            }
          />
        )}

        {/* Subject Selector */}
        <GlassPanel accent="gold" padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="المادة الدراسية"
            title="اختر المادة لتتبّع دروسها"
            description="كل مواد ملفك ظاهرة بوضوح؛ العربية ملتزمة بالفروع الأربعة المعتمدة فقط، والإنجليزية مصنّفة بفئاتها الحقيقية."
            badge={
              subjectId ? (
                <ConfirmationBadge
                  size="sm"
                  status={
                    currentBranchProgress.studentFrontierConfirmedAt
                      ? "confirmed"
                      : "estimated"
                  }
                />
              ) : undefined
            }
          />

          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--sf-ink-muted)]" />
            <Input
              value={subjectSearch}
              onChange={e => setSubjectSearch(e.target.value)}
              placeholder="ابحث عن مادة..."
              aria-label="البحث عن مادة"
              data-testid="study-subject-search"
              className="h-11 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] pr-9 text-sm"
            />
            {subjectSearch && (
              <button
                type="button"
                aria-label="مسح البحث"
                onClick={() => setSubjectSearch("")}
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--sf-ink-muted)] hover:bg-[var(--sf-bg-surface)]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {visibleSubjects.map(id => {
              const active = id === subjectId;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={"study-subject-" + id}
                  aria-pressed={active}
                  onClick={() => {
                    setSubjectId(id);
                    setBranchId("");
                    setStudyViewMode("units");
                  }}
                  className={
                    "min-h-[46px] rounded-xl border px-3 py-2.5 text-xs font-bold transition sm:text-sm " +
                    (active
                      ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] ring-1 ring-[var(--sf-gold-border)]"
                      : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)] hover:text-[var(--sf-ink-primary)]")
                  }
                >
                  {getSIESubject(id)?.nameAr || id}
                </button>
              );
            })}
          </div>
          {!visibleSubjects.length && (
            <p className="rounded-xl bg-[var(--sf-bg-base)] p-3 text-center text-xs text-[var(--sf-ink-muted)]">
              لا توجد مادة مطابقة لبحثك.
            </p>
          )}
        </GlassPanel>

        {/* 7-State Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="إتقان مؤكد + مكتمل"
            value={
              subjectOverallSummary.completed +
              subjectOverallSummary.confirmedMastery
            }
            hint={`من أصل ${subjectOverallSummary.total} درس في المادة`}
            icon={<BookOpenCheck className="size-4" />}
            tone="completed"
          />
          <MetricTile
            label="قيد الدراسة"
            value={subjectOverallSummary.inProgress}
            hint="دروس جاري العمل عليها"
            icon={<BookOpenText className="size-4" />}
            tone="gold"
          />
          <MetricTile
            label="بانتظار واجب / اختبار"
            value={
              subjectOverallSummary.awaitingHomework +
              subjectOverallSummary.awaitingExam
            }
            hint={`واجب: ${subjectOverallSummary.awaitingHomework} · اختبار: ${subjectOverallSummary.awaitingExam}`}
            icon={<Clock3 className="size-4" />}
            tone="warning"
          />
          <MetricTile
            label="دروس متوقفة (Blocked)"
            value={subjectOverallSummary.blocked}
            hint={
              progressSummary.data
                ? `إجمالي السجلات المحفوظة: ${progressSummary.data.persistedRecordCount}`
                : "سجلات التقدم"
            }
            icon={<Sparkles className="size-4" />}
            tone={subjectOverallSummary.blocked > 0 ? "danger" : "wine"}
          />
        </section>

        {/* Active Study Session (trpc.study.*) */}
        <SurfaceCard variant="wine" padding="md" className="space-y-3">
          <SectionHeader
            eyebrow="جلسة المذاكرة النشطة (SQ3R)"
            title="تتبّع جلسات المذاكرة الفعلية"
            description="اربط جلسة المذاكرة بأحد كتب مكتبتك لتسجيل الوقت وخطوات SQ3R في قاعدة البيانات."
            badge={
              activeSession ? (
                <StatusBadge status="running" label="جلسة نشطة الآن" />
              ) : (
                <StatusBadge status="ready" label="جاهز للبدء" />
              )
            }
          />

          {activeSession ? (
            <div className="space-y-3 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  الخطوة الحالية:{" "}
                  <strong className="text-[var(--sf-gold-bright)]">
                    {SQ3R_STEPS.find(s => s.key === activeSession.step)?.label ??
                      activeSession.step}
                  </strong>
                </span>
                <span className="text-[var(--sf-ink-muted)]">
                  بدأت:{" "}
                  {new Intl.DateTimeFormat("ar-EG", {
                    timeZone: "Africa/Cairo",
                    timeStyle: "short",
                  }).format(new Date(activeSession.createdAt))}
                </span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={sessionNotes}
                  onChange={e => setSessionNotes(e.target.value)}
                  placeholder="ملاحظات ختام الجلسة (اختياري)..."
                  className="h-10 min-w-0 flex-1 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-xs"
                />
                <Button
                  type="button"
                  disabled={finishSessionMutation.isPending}
                  onClick={() =>
                    finishSessionMutation.mutate({
                      sessionId: activeSession.id,
                      notes: sessionNotes || null,
                    })
                  }
                  className="sf-btn-wine min-h-[40px] gap-1.5 rounded-xl text-xs"
                >
                  {finishSessionMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Square className="size-3.5" />
                  )}
                  إنهاء الجلسة وحفظها
                </Button>
              </div>
            </div>
          ) : books.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="اختر الكتاب"
                value={selectedBookId}
                onChange={e => setSelectedBookId(Number(e.target.value))}
                className="min-h-[40px] min-w-[160px] flex-1 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-xs font-semibold text-[var(--sf-ink-primary)] sm:flex-initial"
              >
                {books.map(book => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
              </select>
              <select
                aria-label="خطوة SQ3R"
                value={selectedSq3rStep}
                onChange={e => setSelectedSq3rStep(e.target.value as Sq3rStep)}
                className="min-h-[40px] rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-xs font-semibold text-[var(--sf-ink-primary)]"
              >
                {SQ3R_STEPS.map(step => (
                  <option key={step.key} value={step.key}>
                    {step.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                disabled={
                  selectedBookId === "" || startSessionMutation.isPending
                }
                onClick={() => {
                  if (selectedBookId === "") return;
                  startSessionMutation.mutate({
                    bookId: Number(selectedBookId),
                    step: selectedSq3rStep,
                  });
                }}
                className="sf-btn-gold min-h-[40px] gap-1.5 rounded-xl text-xs"
              >
                <Play className="size-3.5" />
                بدء جلسة مذاكرة
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={
                  selectedBookId === "" || completeStepMutation.isPending
                }
                onClick={() => {
                  if (selectedBookId === "") return;
                  completeStepMutation.mutate({
                    bookId: Number(selectedBookId),
                    step: selectedSq3rStep,
                  });
                }}
                className="min-h-[40px] gap-1.5 rounded-xl border-[var(--sf-gold-border)] text-xs"
              >
                <Check className="size-3.5" />
                إتمام الخطوة سريعًا
              </Button>
            </div>
          ) : (
            <p className="text-xs text-[var(--sf-ink-secondary)]">
              أضف كتابًا في المكتبة إذا أردت ربط مؤقت جلسات SQ3R به، أو تابع تسجيل تقدم دروس المنهج أدناه مباشرة.
            </p>
          )}
        </SurfaceCard>

        {/* Units vs Lessons Navigation */}
        <SurfaceCard padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border-subtle)] pb-4">
            <div className="min-w-0">
              <p className="eyebrow">استعراض المنهج</p>
              <h2 className="mt-1 text-base font-bold text-[var(--sf-ink-primary)] sm:text-lg">
                الوحدات والدروس المعتمدة — {subjectName}
              </h2>
              <p className="mt-1 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                انقر على أي درس لفتح لوحة التفاصيل الكاملة، أو اختر حالته السبعية مباشرة ليُحفظ فورًا في MySQL.
              </p>
            </div>

            <div
              className="flex rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1"
              role="tablist"
              aria-label="عرض المنهج"
            >
              <button
                type="button"
                role="tab"
                data-testid="study-view-units"
                aria-selected={studyViewMode === "units"}
                onClick={() => setStudyViewMode("units")}
                className={
                  "min-h-[38px] rounded-lg px-3 text-xs font-bold transition " +
                  (studyViewMode === "units"
                    ? "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "text-[var(--sf-ink-secondary)]")
                }
              >
                الوحدات ({units.length})
              </button>
              <button
                type="button"
                role="tab"
                data-testid="study-view-lessons"
                aria-selected={studyViewMode === "lessons"}
                onClick={() => setStudyViewMode("lessons")}
                className={
                  "min-h-[38px] rounded-lg px-3 text-xs font-bold transition " +
                  (studyViewMode === "lessons"
                    ? "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "text-[var(--sf-ink-secondary)]")
                }
              >
                الفروع والدروس ({curriculumLessonCount})
              </button>
            </div>
          </div>

          {profile.isLoading ? (
            <RouteSkeleton variant="cards" cards={3} />
          ) : studyViewMode === "units" ? (
            units.length === 0 ? (
              <EmptyStateCard
                compact
                title="لم تُربط وحدات معتمدة لهذه المادة بعد"
                description="لن نخترع دروسًا غير موثقة في الفهرس."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {units.map((unit, idx) => {
                  const unitChoices = unit.branches.flatMap(ub =>
                    ub.choices.map(c => ({
                      choice: c,
                      branchId: ub.branchId,
                      branchTitle: ub.branchTitle,
                      branchAllChoices:
                        allBranches.find(b => b.branchId === ub.branchId)
                          ?.choices ?? ub.choices,
                    })),
                  );
                  const unitStates = unitChoices.map(item =>
                    getLessonCanonicalState(
                      item.choice,
                      item.branchId,
                      item.branchAllChoices,
                    ),
                  );
                  const unitSummary = summarizeCanonicalLessonStates(unitStates);
                  const doneCount =
                    unitSummary.completed + unitSummary.confirmedMastery;
                  const pct = unitSummary.total
                    ? Math.round((doneCount / unitSummary.total) * 100)
                    : 0;

                  return (
                    <article
                      key={unit.unitId}
                      data-testid={"study-unit-" + unit.unitId}
                      className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-[var(--sf-gold)]">
                              {unit.isOfficialUnit
                                ? "وحدة الكتاب الرسمي"
                                : "مسار فرعي"}
                            </span>
                            <h3 className="mt-0.5 text-sm font-bold text-[var(--sf-ink-primary)]">
                              {unit.title}
                            </h3>
                          </div>
                          <span className="num flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-xs font-bold text-[var(--sf-gold-bright)]">
                            {idx + 1}
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-xs text-[var(--sf-ink-secondary)]">
                            <span>
                              {doneCount} من {unitSummary.total} مكتمل/متقن
                            </span>
                            <span className="num font-bold text-[var(--sf-gold-bright)]">
                              {pct}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--sf-bg-elevated)]">
                            <div
                              className="h-full rounded-full bg-[var(--sf-gold)] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {unitChoices.slice(0, 6).map(item => {
                            const state = getLessonCanonicalState(
                              item.choice,
                              item.branchId,
                              item.branchAllChoices,
                            );
                            const engCategory =
                              subjectId === "ENG1_G2_BAC"
                                ? getEnglishCategoryBadgeLabel(
                                    getEnglishLessonCategory(item.choice),
                                  )
                                : null;
                            return (
                              <button
                                key={item.choice.nodeId}
                                type="button"
                                onClick={() =>
                                  handleOpenLesson(
                                    item.choice,
                                    item.branchId,
                                    item.branchTitle,
                                    state,
                                  )
                                }
                                className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-2.5 py-2 text-right transition hover:border-[var(--sf-gold-border)]"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-[var(--sf-ink-primary)]">
                                    {displayCurriculumTitle(item.choice.title)}
                                  </p>
                                  {engCategory && (
                                    <span className="text-[10px] text-[var(--sf-gold)]">
                                      {engCategory}
                                    </span>
                                  )}
                                </div>
                                <StatusBadge size="sm" status={state} />
                              </button>
                            );
                          })}
                          {unitChoices.length > 6 && (
                            <p className="text-[11px] text-[var(--sf-ink-muted)]">
                              + {unitChoices.length - 6} دروس إضافية داخل الوحدة
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 border-t border-[var(--sf-border-subtle)] pt-3">
                        <Button
                          type="button"
                          data-testid={"study-open-unit-" + unit.unitId}
                          variant="outline"
                          size="sm"
                          onClick={() => openUnitLessons(unit)}
                          className="min-h-[38px] rounded-xl text-xs"
                        >
                          عرض الدروس
                        </Button>
                        <Button
                          type="button"
                          data-testid={"study-complete-unit-" + unit.unitId}
                          disabled={saveUnitFrontier.isPending}
                          onClick={() => void completeUnit(unit)}
                          className="sf-btn-gold min-h-[38px] rounded-xl text-xs"
                        >
                          وصول لنهاية الشرح
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            /* Branches & 7-State Lesson List */
            <div className="space-y-5">
              {/* Study Mode + Branch Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--sf-ink-primary)]">
                    طريقة المتابعة في {subjectName}
                  </p>
                  <p className="text-[11px] text-[var(--sf-ink-secondary)]">
                    {displayTeacherName
                      ? `المدرس المحدد: أ. ${displayTeacherName}`
                      : "يمكنك تسجيل التقدم الذاتي أو تحديد موضع المدرس"}
                  </p>
                </div>
                <div className="flex gap-2" role="group" aria-label="طريقة الدراسة">
                  <button
                    type="button"
                    aria-pressed={courseMode === "online"}
                    onClick={() => changeCourseMode("online")}
                    className={
                      "min-h-[36px] rounded-xl border px-3 text-xs font-semibold " +
                      (courseMode === "online"
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)]")
                    }
                  >
                    أونلاين
                  </button>
                  <button
                    type="button"
                    aria-pressed={courseMode === "center"}
                    onClick={() => changeCourseMode("center")}
                    className={
                      "min-h-[36px] rounded-xl border px-3 text-xs font-semibold " +
                      (courseMode === "center"
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)]")
                    }
                  >
                    سنتر / مجموعة
                  </button>
                </div>
              </div>

              {branches.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--sf-ink-secondary)]">
                    <span>
                      الفروع المعتمدة ({visibleBranchPosition} / {branches.length})
                    </span>
                    {subjectId === "ARB_G2_BAC" && (
                      <span className="text-[var(--sf-gold)]">
                        النحو · البلاغة · النصوص · التعبير فقط
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {branches.map((branch, idx) => {
                      const active = branch.branchId === currentBranchId;
                      return (
                        <button
                          key={branch.branchId}
                          type="button"
                          data-testid={"study-branch-" + branch.branchId}
                          aria-pressed={active}
                          onClick={() => setBranchId(branch.branchId)}
                          className={
                            "flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-right text-xs font-bold transition " +
                            (active
                              ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                              : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                          }
                        >
                          <span className="num flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--sf-border-default)] text-[10px]">
                            {idx + 1}
                          </span>
                          <span className="min-w-0 break-words">
                            {displayBranchTitle(branch.branchTitle)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* English Category Filter */}
              {subjectId === "ENG1_G2_BAC" && branchChoices.length > 0 && (
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="تصنيف دروس الإنجليزية"
                >
                  <button
                    type="button"
                    aria-pressed={englishCategoryFilter === "all"}
                    onClick={() => setEnglishCategoryFilter("all")}
                    className={
                      "min-h-[34px] rounded-full border px-3 text-[11px] font-semibold " +
                      (englishCategoryFilter === "all"
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]")
                    }
                  >
                    كل التصنيفات
                  </button>
                  {ENGLISH_LESSON_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={englishCategoryFilter === cat}
                      onClick={() => setEnglishCategoryFilter(cat)}
                      className={
                        "min-h-[34px] rounded-full border px-3 text-[11px] font-semibold " +
                        (englishCategoryFilter === cat
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]")
                      }
                    >
                      {getEnglishCategoryBadgeLabel(cat)}
                    </button>
                  ))}
                </div>
              )}

              {/* Frontier Pickers */}
              {branchChoices.length > 0 && (
                <div className="space-y-4 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-4">
                  {showProgressPickerGuide && (
                    <div className="rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-3 text-xs">
                      <p className="font-bold text-[var(--sf-gold-bright)]">
                        موضعان منفصلان: موضعك في الشرح vs موضع المدرس
                      </p>
                      <p className="mt-1 leading-5 text-[var(--sf-ink-secondary)]">
                        مشاهدة الشرح لا تعني إتمام المذاكرة؛ حدّد حالة كل درس بالحالات السبع أسفل هذا القسم.
                      </p>
                      <div className="mt-2 flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setProgressGuideDismissed(true)}
                          className="h-8 rounded-lg text-[11px]"
                        >
                          إخفاء
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => completeProgressPickerGuide.mutate(undefined)}
                          className="sf-btn-gold h-8 rounded-lg text-[11px]"
                        >
                          فهمت
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    <SearchableFrontierPicker
                      testId="student-frontier"
                      label="آخر درس وصلت له في الشرح"
                      value={hasStudentFrontierSelection ? lastCompletedLessonId : ""}
                      onChange={setLastCompletedLessonId}
                      disabled={saveBranchFrontier.isPending}
                      onPrevious={() =>
                        setLastCompletedLessonId(
                          stepFrontier(lastCompletedLessonId, "previous"),
                        )
                      }
                      onNext={() =>
                        setLastCompletedLessonId(
                          stepFrontier(lastCompletedLessonId || "__UNKNOWN__", "next"),
                        )
                      }
                      previousDisabled={!canMovePrevious(lastCompletedLessonId)}
                      nextDisabled={!canMoveNext(lastCompletedLessonId)}
                      options={[
                        { value: "__NOT_STARTED__", label: "لم أبدأ هذا الفرع" },
                        { value: "__UNKNOWN__", label: "موضعي غير معروف" },
                        ...branchChoiceOptions,
                      ]}
                    />

                    <SearchableFrontierPicker
                      testId="teacher-frontier"
                      label="موضع المدرس في هذا الفرع"
                      value={teacherTeachingFrontierId}
                      onChange={setTeacherFrontier}
                      disabled={saveBranchFrontier.isPending}
                      onPrevious={() =>
                        setTeacherFrontier(
                          stepFrontier(teacherTeachingFrontierId, "previous"),
                        )
                      }
                      onNext={() =>
                        setTeacherFrontier(
                          stepFrontier(teacherTeachingFrontierId, "next"),
                        )
                      }
                      previousDisabled={!canMovePrevious(teacherTeachingFrontierId)}
                      nextDisabled={!canMoveNext(teacherTeachingFrontierId)}
                      options={[
                        { value: "__UNKNOWN__", label: "لا أعرف / غير متاح" },
                        { value: "__NOT_STARTED__", label: "لم يبدأ التدريس بعد" },
                        ...branchChoiceOptions,
                      ]}
                    />

                    {courseMode === "center" && (
                      <div className="md:col-span-2">
                        <SearchableFrontierPicker
                          testId="school-frontier"
                          label="موضع السنتر / المجموعة (اختياري)"
                          value={schoolClassFrontierId}
                          onChange={setSchoolFrontier}
                          disabled={saveBranchFrontier.isPending}
                          onPrevious={() =>
                            setSchoolFrontier(
                              stepFrontier(schoolClassFrontierId, "previous"),
                            )
                          }
                          onNext={() =>
                            setSchoolFrontier(
                              stepFrontier(schoolClassFrontierId, "next"),
                            )
                          }
                          previousDisabled={!canMovePrevious(schoolClassFrontierId)}
                          nextDisabled={!canMoveNext(schoolClassFrontierId)}
                          options={[
                            { value: "__UNKNOWN__", label: "لا أعرف حتى الآن" },
                            {
                              value: "__NOT_STARTED__",
                              label: "لم يبدأ السنتر / المجموعة",
                            },
                            ...branchChoiceOptions,
                          ]}
                        />
                      </div>
                    )}
                  </div>

                  {/* Gap Summary Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-3 text-xs text-[var(--sf-ink-secondary)]">
                    <span>
                      فجوة الشرح:{" "}
                      <strong className="text-[var(--sf-gold-bright)]">
                        {currentGap.status !== "calculated"
                          ? "غير محسوبة بعد"
                          : currentGap.gapCount! > 0
                            ? `${currentGap.gapCount} ${currentBranchPointLabel}`
                            : currentGap.aheadCount! > 0
                              ? `متقدم بـ ${currentGap.aheadCount} ${currentBranchPointLabel}`
                              : "متوازن مع المرجع"}
                      </strong>
                    </span>
                    {nextStudentLesson && (
                      <span>
                        التالي:{" "}
                        <strong className="text-[var(--sf-ink-primary)]">
                          {displayCurriculumTitle(nextStudentLesson.title)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* 7-State Lesson Tracker List */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                    دروس {branchDisplayTitle} ({filteredBranchChoices.length})
                  </h3>
                  <span className="text-xs text-[var(--sf-ink-secondary)]">
                    مكتمل وإتقان مؤكد:{" "}
                    {branchCanonicalSummary.completed +
                      branchCanonicalSummary.confirmedMastery}{" "}
                    / {branchCanonicalSummary.total}
                  </span>
                </div>

                {filteredBranchChoices.length === 0 ? (
                  <EmptyStateCard
                    compact
                    title="لا توجد دروس مطابقة"
                    description="جرّب تغيير التصنيف أو اختيار فرع آخر."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {filteredBranchChoices.map((choice, idx) => {
                      const state = getLessonCanonicalState(choice);
                      const record = progressByNode.get(choice.nodeId);
                      const isPending =
                        updateLessonState.isPending &&
                        updateLessonState.variables?.nodeId === choice.nodeId;
                      const engCat =
                        subjectId === "ENG1_G2_BAC"
                          ? getEnglishCategoryBadgeLabel(
                              getEnglishLessonCategory(choice),
                            )
                          : null;

                      return (
                        <article
                          key={choice.nodeId}
                          data-testid={"study-lesson-" + choice.nodeId}
                          className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 transition hover:border-[var(--sf-gold-border)]"
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenLesson(
                                  choice,
                                  currentBranchId,
                                  currentBranch?.branchTitle ?? branchDisplayTitle,
                                  state,
                                )
                              }
                              className="min-w-0 flex-1 text-right focus-visible:outline-none"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="num flex size-6 shrink-0 items-center justify-center rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-[11px] font-bold text-[var(--sf-gold-bright)]">
                                  {choice.lessonNumber ?? idx + 1}
                                </span>
                                <span className="break-words text-sm font-bold text-[var(--sf-ink-primary)]">
                                  {displayCurriculumTitle(choice.title)}
                                </span>
                                <StatusBadge size="sm" status={state} />
                                {engCat && (
                                  <span className="sf-gold-pill text-[10px]">
                                    {engCat}
                                  </span>
                                )}
                              </div>
                              {record?.blockerReason && (
                                <p className="mt-1 text-[11px] text-[var(--sf-state-danger)]">
                                  سبب التوقف: {record.blockerReason}
                                </p>
                              )}
                            </button>

                            <div className="flex shrink-0 items-center gap-2">
                              <label className="min-w-0 flex-1 sm:w-44">
                                <span className="sr-only">
                                  تحديث حالة {choice.title}
                                </span>
                                <select
                                  data-testid={"study-lesson-state-" + choice.nodeId}
                                  value={state}
                                  disabled={isPending}
                                  onChange={e =>
                                    handleInlineStateChange(
                                      choice,
                                      currentBranchId,
                                      e.target.value as CanonicalLessonProgressState,
                                    )
                                  }
                                  className="min-h-[40px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 text-xs font-semibold text-[var(--sf-ink-primary)]"
                                >
                                  {CANONICAL_LESSON_PROGRESS_STATES.map(s => (
                                    <option key={s} value={s}>
                                      {getCanonicalLessonProgressLabel(s)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  handleOpenLesson(
                                    choice,
                                    currentBranchId,
                                    currentBranch?.branchTitle ?? branchDisplayTitle,
                                    state,
                                  )
                                }
                                aria-label={`فتح تفاصيل ${choice.title}`}
                                className="min-h-[40px] shrink-0 rounded-xl border-[var(--sf-gold-border)] px-2.5 text-xs"
                              >
                                <ExternalLink className="size-3.5 text-[var(--sf-gold)]" />
                              </Button>
                            </div>
                          </div>

                          {/* Quick-tap 7-state pills */}
                          <div className="flex flex-wrap gap-1.5 border-t border-[var(--sf-border-subtle)] pt-2.5">
                            {QUICK_STATES.map(quickState => {
                              const active = state === quickState;
                              return (
                                <button
                                  key={quickState}
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    handleInlineStateChange(
                                      choice,
                                      currentBranchId,
                                      quickState,
                                    )
                                  }
                                  className={
                                    "min-h-[30px] rounded-full border px-2.5 text-[11px] font-semibold transition " +
                                    (active
                                      ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                                      : "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                                  }
                                >
                                  {getCanonicalLessonProgressLabel(quickState)}
                                </button>
                              );
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </SurfaceCard>
      </div>
    </DashboardLayout>
  );
}

type ChoiceButtonOption = { value: string; label: string; description?: string };

function SearchableFrontierPicker({
  testId,
  label,
  value,
  onChange,
  options,
  disabled = false,
  visibleOptionLimit = 6,
  onPrevious,
  onNext,
  previousDisabled = false,
  nextDisabled = false,
}: {
  testId?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ChoiceButtonOption[];
  disabled?: boolean;
  visibleOptionLimit?: number;
  onPrevious?: () => void;
  onNext?: () => void;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [showAllOptions, setShowAllOptions] = useState(false);

  const normalizedQuery = normalizeFrontierSearch(query);
  const isStatusOption = (option: ChoiceButtonOption) =>
    option.value === "__UNKNOWN__" || option.value === "__NOT_STARTED__";
  const statusOptions = options.filter(isStatusOption);
  const curriculumOptions = options.filter(o => !isStatusOption(o));
  const visibleOptions = normalizedQuery
    ? options.filter(option =>
        normalizeFrontierSearch(
          option.label + " " + (option.description ?? ""),
        ).includes(normalizedQuery),
      )
    : [
        ...statusOptions,
        ...(showAllOptions
          ? curriculumOptions
          : curriculumOptions.slice(0, visibleOptionLimit)),
      ];
  const hiddenOptionCount = Math.max(
    0,
    curriculumOptions.length - visibleOptionLimit,
  );

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-[var(--sf-ink-primary)] sm:text-sm">
          {label}
        </p>
        {(onPrevious || onNext) && (
          <div className="flex shrink-0 gap-1">
            {onPrevious && (
              <Button
                type="button"
                data-testid={testId ? testId + "-previous" : undefined}
                size="sm"
                variant="outline"
                disabled={disabled || previousDisabled}
                onClick={onPrevious}
                className="h-8 rounded-lg px-2 text-[11px]"
              >
                <ChevronRight className="ml-1 size-3.5" />
                السابق
              </Button>
            )}
            {onNext && (
              <Button
                type="button"
                data-testid={testId ? testId + "-next" : undefined}
                size="sm"
                variant="outline"
                disabled={disabled || nextDisabled}
                onClick={onNext}
                className="h-8 rounded-lg px-2 text-[11px]"
              >
                التالي
                <ChevronLeft className="mr-1 size-3.5" />
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--sf-ink-muted)]" />
        <Input
          data-testid={testId ? testId + "-search" : undefined}
          value={query}
          onChange={e => setQuery(e.target.value)}
          disabled={disabled}
          placeholder="ابحث باسم الدرس..."
          aria-label={"البحث في " + label}
          className="h-10 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] pr-9 pl-9 text-xs"
        />
        {query && (
          <button
            type="button"
            aria-label="مسح البحث"
            onClick={() => setQuery("")}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--sf-ink-muted)]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className="grid max-h-[280px] gap-2 overflow-y-auto overscroll-contain sm:grid-cols-2">
        {visibleOptions.map(option => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              data-testid={testId ? testId + "-option-" + option.value : undefined}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={
                "flex min-h-[44px] min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-semibold transition " +
                (selected
                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
              }
            >
              <span className="min-w-0 break-words">{option.label}</span>
              <span
                className={
                  "flex size-5 shrink-0 items-center justify-center rounded-full border " +
                  (selected
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]"
                    : "border-[var(--sf-border-default)]")
                }
              >
                {selected && <Check className="size-3" />}
              </span>
            </button>
          );
        })}
      </div>

      {!normalizedQuery && hiddenOptionCount > 0 && !showAllOptions && (
        <Button
          type="button"
          data-testid={testId ? testId + "-show-all" : undefined}
          variant="outline"
          size="sm"
          className="w-full rounded-xl text-xs"
          onClick={() => setShowAllOptions(true)}
        >
          إظهار باقي الدروس ({hiddenOptionCount})
        </Button>
      )}
      {!normalizedQuery && showAllOptions && hiddenOptionCount > 0 && (
        <Button
          type="button"
          data-testid={testId ? testId + "-show-less" : undefined}
          variant="ghost"
          size="sm"
          className="w-full rounded-xl text-xs"
          onClick={() => setShowAllOptions(false)}
        >
          عرض خيارات أقل
        </Button>
      )}
    </div>
  );
}
