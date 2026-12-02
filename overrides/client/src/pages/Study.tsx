import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { Input } from "@/components/ui/input";

import { trpc } from "@/lib/trpc";
import {
  getSIECheckpointProgressBranches,
  getSIEStudentVisibleBranches,
  getSIECheckpointProgressOptions,
  getSIECheckpointUnits,
  getSIESubject,
  normalizeSIECheckpointFrontier,
} from "@shared/sie-catalog";
import {
  calculateLearningGap,
  getNextLearningTarget,
  mergeLegacyLinearBranchProgress,
  selectLegacyLinearFrontier,
} from "@shared/sie-learning-progress";
import {
  getEffectiveStudentLessonState,
  getStudentLessonStateLabel,
  isStudentLessonState,
  summarizeStudentLessonStates,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import { BookOpenText, Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { normalizeStudySearch } from "@/lib/study-ui-state";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export default function Study() {
  const reduceMotion = useReducedMotion();
  const utils = trpc.useUtils();
  const profile = trpc.studentProfile.get.useQuery(undefined, {
    refetchInterval: query => {
      const savedSelection = query.state.data?.selection as Record<string, any> | undefined;
      const acceptedIds = new Set(Array.isArray(savedSelection?.acceptedAlternativeReviewVideoIds)
        ? savedSelection?.acceptedAlternativeReviewVideoIds.filter((value: unknown): value is string => typeof value === "string")
        : []);
      const selectedTeacherIds = new Set(Object.values({
        ...((query.state.data?.teacherSelections ?? {}) as Record<string, unknown>),
        ...((savedSelection?.teacherChoices ?? {}) as Record<string, unknown>),
      }).filter((value): value is string => typeof value === "string" && Boolean(value)));
      const updates = Array.isArray(savedSelection?.teacherPublicUpdates) ? savedSelection.teacherPublicUpdates : [];
      const analysisStillRunning = updates.some((update: any) => {
        const videoId = typeof update.externalId === "string" ? update.externalId : "";
        const status = String(update.contentAnalysis?.status ?? "processing");
        const descriptionAlreadyVerified = Array.isArray(update.descriptionMatch?.topics)
          && update.descriptionMatch.topics.length > 0;
        if (descriptionAlreadyVerified) return false;
        const selectedTeacherVideo = typeof update.teacherId === "string" && selectedTeacherIds.has(update.teacherId);
        return (acceptedIds.has(videoId) || selectedTeacherVideo) && status !== "complete" && status !== "failed";
      });
      return analysisStillRunning ? 3_500 : false;
    },
  });
  const learning = trpc.learning.get.useQuery();
  const initialStudyParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [subjectId, setSubjectId] = useState(initialStudyParams?.get("subject") || "");
  const [branchId, setBranchId] = useState(initialStudyParams?.get("branch") || "");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [expandedEnglishUnitId, setExpandedEnglishUnitId] = useState<string | null>(null);
  const [selectedEnglishLesson, setSelectedEnglishLesson] = useState<{
    branchId: string;
    nodeId: string;
    title: string;
    unitLabel: string;
    lessonLabel: string;
  } | null>(null);
  const [studyViewMode, setStudyViewMode] = useState<"units" | "lessons">(
    initialStudyParams?.get("branch") ? "lessons" : "units"
  );
  const subjects = profile.data?.subjectIds || [];
  const selection = (profile.data?.selection || {}) as Record<string, any>;
  const courseProgressMap = (selection.learningCourseProgress || {}) as Record<string, any>;
  const currentCourseProgress = courseProgressMap[subjectId] || {};
  const branchProgressMap = (currentCourseProgress.branches || {}) as Record<string, Record<string, any>>;
  const lessonStateByBranch = ((learning.data as any)?.lessonStateByBranch?.[subjectId] ?? {}) as Record<string, { byNode?: Record<string, unknown> }>;
  const learningGapByBranch = ((learning.data as any)?.gapByBranch?.[subjectId] ?? {}) as Record<string, { studentPosition?: number | null }>;
  const savedTeacherId = ((selection.teacherChoices || {}) as Record<string, string>)[subjectId]
    || (profile.data?.teacherSelections || {})[subjectId];
  const selectedTeacherId = savedTeacherId && savedTeacherId !== "__SKIP__" ? savedTeacherId : undefined;
  const savedTeacherNames = (selection.customTeacherNames || {}) as Record<string, string>;
  const teacherReferenceNameBase = (savedTeacherNames[subjectId] || "").trim();
  const savedCourseModes = (selection.courseModes || {}) as Record<string, "center" | "online">;
  const persistedCourseMode = savedCourseModes[subjectId] || currentCourseProgress.courseMode || "online";
  const [courseModeOverrides, setCourseModeOverrides] = useState<Record<string, "center" | "online">>({});
  const courseMode = courseModeOverrides[subjectId] ?? persistedCourseMode;
  const allBranches = useMemo(() => getSIECheckpointProgressBranches(subjectId), [subjectId]);
  const branches = useMemo(() => getSIEStudentVisibleBranches(subjectId), [subjectId]);
  const units = useMemo(() => getSIECheckpointUnits(subjectId), [subjectId]);
  const curriculumLessonCount = useMemo(
    () => units.reduce((total, unit) => total + unit.lessonCount, 0),
    [units],
  );
  const [branchTransition, setBranchTransition] = useState<{ from: string; to: string } | null>(null);
  useEffect(() => {
    if (!branchTransition) return;
    const timer = window.setTimeout(() => setBranchTransition(null), 3_200);
    return () => window.clearTimeout(timer);
  }, [branchTransition]);
  const currentBranch = branches.find(branch => branch.branchId === branchId)
    ?? allBranches.find(branch => branch.branchId === branchId)
    ?? branches[0];
  const branchChoices = currentBranch?.choices ?? [];
  const currentBranchId = currentBranch?.branchId ?? "";
  const currentBranchPointLabel = currentBranch?.branchType === "official_section" ? "موضوع" : "درس";
  const isLinearSubject = subjectId === "HIS_G2_BAC" || subjectId === "PROG_AI_G2_BAC";
  const legacyLinearRecords = isLinearSubject ? Object.values(branchProgressMap) : [];
  const legacyLinearProgress = isLinearSubject ? {
    ...(selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "lastCompletedLessonId")
      ? { lastCompletedLessonId: selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "lastCompletedLessonId") } : {}),
    ...(selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "teacherTeachingFrontierId", {
      teacherOnly: true,
      teacherId: selectedTeacherId ?? null,
      teacherName: teacherReferenceNameBase,
    }) ? {
      teacherTeachingFrontierId: selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "teacherTeachingFrontierId", {
        teacherOnly: true,
        teacherId: selectedTeacherId ?? null,
        teacherName: teacherReferenceNameBase,
      }),
    } : {}),
    ...(selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "schoolClassFrontierId")
      ? { schoolClassFrontierId: selectLegacyLinearFrontier(branchChoices, legacyLinearRecords, "schoolClassFrontierId") } : {}),
    ...(selectedTeacherId ? { teacherId: selectedTeacherId } : {}),
    ...(teacherReferenceNameBase ? { teacherName: teacherReferenceNameBase } : {}),
  } : {};
  const currentBranchProgress = currentBranchId
    ? isLinearSubject
      ? mergeLegacyLinearBranchProgress(branchChoices, branchProgressMap[currentBranchId] ?? {}, legacyLinearProgress)
      : branchProgressMap[currentBranchId] || {}
    : {};
  const subjectIndex = Math.max(0, subjects.indexOf(subjectId));
  const isEnglishSkillBranch = subjectId === "ENG1_G2_BAC"
    && ["ENG_VOCABULARY", "ENG_GRAMMAR", "ENG_GRE", "ENG_STORY"].includes(currentBranchId);
  const visibleBranchAnchor = currentBranchId;
  const visibleBranchIndex = branches.findIndex(branch => branch.branchId === visibleBranchAnchor);
  const visibleBranchPosition = visibleBranchIndex >= 0 ? visibleBranchIndex + 1 : 0;
  const nextVisibleBranch = visibleBranchIndex >= 0 ? branches[visibleBranchIndex + 1] : undefined;
  const branchDisplayTitle = subjectId === "ARB_G2_BAC" && currentBranchId === "ARB_READING"
    ? "نصوص الوحدة"
    : currentBranch?.branchTitle
      ? displayBranchTitle(currentBranch.branchTitle)
      : "الفرع الحالي";
  const [studentFrontierDrafts, setStudentFrontierDrafts] = useState<Record<string, string>>({});
  const [teacherFrontierDrafts, setTeacherFrontierDrafts] = useState<Record<string, string>>({});
  const [schoolFrontierDrafts, setSchoolFrontierDrafts] = useState<Record<string, string>>({});

  const studentFrontierDraftKey = subjectId + "::" + currentBranchId;
  const legacyStudentState = ((selection.teacherProgressState || {}) as Record<string, Record<string, any>>)[subjectId] || {};
  const belongsToCurrentBranch = (value: unknown): value is string =>
    typeof value === "string" &&
    (value === "__NOT_STARTED__" || branchChoices.some(lesson => lesson.nodeId === value));
  const legacyStudentFrontierCandidates = [
    currentCourseProgress.lastCompletedLessonId,
    ((selection.teacherFrontiers || {}) as Record<string, string>)[subjectId],
    legacyStudentState.studentAttendedFrontier,
  ];
  const legacyStudentFrontier = legacyStudentFrontierCandidates.find(belongsToCurrentBranch) ?? "__UNKNOWN__";
  const resolveSavedFrontier = (
    field: "lastCompletedLessonId" | "teacherTeachingFrontierId" | "schoolClassFrontierId",
    confirmationKey: "studentFrontierConfirmedAt" | "teacherFrontierConfirmedAt" | "schoolFrontierConfirmedAt",
    legacyValue: unknown,
  ) => {
    const branchValue = currentBranchProgress[field];
    if (belongsToCurrentBranch(branchValue)) return branchValue;
    if (branchValue === "__UNKNOWN__" && currentBranchProgress[confirmationKey]) return "__UNKNOWN__";
    return belongsToCurrentBranch(legacyValue) ? legacyValue : "__UNKNOWN__";
  };
  const savedStudentFrontierId = normalizeSIECheckpointFrontier(subjectId, currentBranchId, resolveSavedFrontier(
    "lastCompletedLessonId", "studentFrontierConfirmedAt", legacyStudentFrontier,
  ));
  const savedTeacherFrontierId = normalizeSIECheckpointFrontier(subjectId, currentBranchId, resolveSavedFrontier(
    "teacherTeachingFrontierId", "teacherFrontierConfirmedAt", currentCourseProgress.teacherTeachingFrontierId,
  ));
  const teacherTeachingFrontierId = Object.prototype.hasOwnProperty.call(teacherFrontierDrafts, studentFrontierDraftKey)
    ? teacherFrontierDrafts[studentFrontierDraftKey] : savedTeacherFrontierId;
  const savedSchoolFrontierId = normalizeSIECheckpointFrontier(subjectId, currentBranchId, resolveSavedFrontier(
    "schoolClassFrontierId", "schoolFrontierConfirmedAt", currentCourseProgress.schoolClassFrontierId,
  ));
  const schoolClassFrontierId = Object.prototype.hasOwnProperty.call(schoolFrontierDrafts, studentFrontierDraftKey)
    ? schoolFrontierDrafts[studentFrontierDraftKey] : savedSchoolFrontierId;
  const lastCompletedLessonId = Object.prototype.hasOwnProperty.call(studentFrontierDrafts, studentFrontierDraftKey)
    ? studentFrontierDrafts[studentFrontierDraftKey]
    : savedStudentFrontierId;
  const hasStudentFrontierSelection = lastCompletedLessonId !== "__UNKNOWN__"
    || Boolean(currentBranchProgress.studentFrontierConfirmedAt)
    || Object.prototype.hasOwnProperty.call(studentFrontierDrafts, studentFrontierDraftKey);
  const hasTeacherFrontierSelection = teacherTeachingFrontierId !== "__UNKNOWN__"
    || Boolean(currentBranchProgress.teacherFrontierConfirmedAt)
    || Object.prototype.hasOwnProperty.call(teacherFrontierDrafts, studentFrontierDraftKey);
  const hasSchoolFrontierSelection = schoolClassFrontierId !== "__UNKNOWN__"
    || Boolean(currentBranchProgress.schoolFrontierConfirmedAt)
    || Object.prototype.hasOwnProperty.call(schoolFrontierDrafts, studentFrontierDraftKey);
  const wasFrontierPairConfirmed = Boolean(
    currentBranchProgress.studentFrontierConfirmedAt && currentBranchProgress.teacherFrontierConfirmedAt
  );
  const branchChoiceOptions = getSIECheckpointProgressOptions(subjectId, currentBranchId);
  const currentBranchLastLessonId = branchChoices[branchChoices.length - 1]?.nodeId;
  const hasReachedEndOfCurrentBranch = Boolean(currentBranchLastLessonId && lastCompletedLessonId === currentBranchLastLessonId);
  const autoSaveFingerprintRef = useRef("");
  const setLastCompletedLessonId = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setStudentFrontierDrafts(current => ({ ...current, [studentFrontierDraftKey]: value }));
  };

  const currentGap = calculateLearningGap(branchChoices, {
    studentFrontierId: lastCompletedLessonId || null,
    teacherTeachingFrontierId,
    schoolClassFrontierId: courseMode === "center" ? schoolClassFrontierId : "__UNKNOWN__",
  });
  const savedLessonStates = (currentBranchProgress.lessonStates ?? {}) as Record<string, { state?: StudentLessonState; updatedAt?: string }>;
  const lessonStateModelVersion = Number(currentBranchProgress.lessonStateModelVersion ?? 0);
  const getLessonState = (nodeId: string) => getEffectiveStudentLessonState({
    choices: branchChoices,
    nodeId,
    studentFrontierId: lastCompletedLessonId,
    lessonStateModelVersion,
    saved: savedLessonStates[nodeId],
  });
  const lessonStateSummary = summarizeStudentLessonStates(branchChoices.map(choice => getLessonState(choice.nodeId)));
  const studentFrontierIndex = lastCompletedLessonId === "__NOT_STARTED__"
    ? -1
    : branchChoices.findIndex(choice => choice.nodeId === lastCompletedLessonId);
  const nextStudentLesson = typeof currentGap.studentPosition === "number"
    ? branchChoices[currentGap.studentPosition]
    : undefined;
  const studentFrontierDisplayLabel = branchChoiceOptions.find(option => option.value === lastCompletedLessonId)?.label
    ?? currentGap.studentFrontierTitle;
  const teacherFrontierDisplayLabel = branchChoiceOptions.find(option => option.value === teacherTeachingFrontierId)?.label
    ?? currentGap.referenceFrontierTitle;
  const hasReachedEndOfBranch = currentGap.studentPosition === branchChoices.length && branchChoices.length > 0;


  useEffect(() => {
    if (!subjectId && subjects.length) setSubjectId(subjects[0]);
  }, [subjects, subjectId]);

  useEffect(() => {
    if (!allBranches.length) {
      setBranchId("");
      return;
    }
    // Hidden legacy ARB_READING is still reachable through a unit's lesson detail view,
    // but it is intentionally absent from the standalone branch selector.
    if (!allBranches.some(branch => branch.branchId === branchId)) {
      setBranchId(branches[0]?.branchId ?? allBranches[0].branchId);
    }
  }, [subjectId, branches, allBranches, branchId]);

  const saveBranchFrontier = trpc.learning.updateBranchFrontier.useMutation({
    onSuccess: async (result, variables) => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      const savedDraftKey = variables.subjectId + "::" + variables.branchId;
      const clearSavedDraft = (drafts: Record<string, string>) => {
        const next = { ...drafts };
        if (Object.prototype.hasOwnProperty.call(variables, "studentFrontierId")) delete next[savedDraftKey];
        return next;
      };
      const clearTeacherDraft = (drafts: Record<string, string>) => {
        const next = { ...drafts };
        if (Object.prototype.hasOwnProperty.call(variables, "teacherTeachingFrontierId")) delete next[savedDraftKey];
        return next;
      };
      const clearSchoolDraft = (drafts: Record<string, string>) => {
        const next = { ...drafts };
        if (Object.prototype.hasOwnProperty.call(variables, "schoolClassFrontierId")) delete next[savedDraftKey];
        return next;
      };
      setStudentFrontierDrafts(clearSavedDraft);
      setTeacherFrontierDrafts(clearTeacherDraft);
      setSchoolFrontierDrafts(clearSchoolDraft);
      const pairConfirmedNow = Boolean(
        result.record?.studentFrontierConfirmedAt && result.record?.teacherFrontierConfirmedAt
      );
      const pairJustCompleted = pairConfirmedNow && !wasFrontierPairConfirmed
        && (result.savedStudent || result.savedTeacher);
      if (pairJustCompleted && variables.subjectId === "ARB_G2_BAC") {
        const savedBranchIndex = allBranches.findIndex(item => item.branchId === variables.branchId);
        const nextBranch = savedBranchIndex >= 0
          ? allBranches.slice(savedBranchIndex + 1).find(candidate =>
              branches.some(visible => visible.branchId === candidate.branchId)
            )
          : branches[0];
        if (nextBranch) {
          const fromLabel = variables.branchId === "ARB_READING"
            ? "نصوص الوحدة"
            : displayBranchTitle(allBranches[savedBranchIndex]?.branchTitle ?? "الفرع الحالي");
          const toLabel = displayBranchTitle(nextBranch.branchTitle);
          setBranchTransition({ from: fromLabel, to: toLabel });
          setBranchId(nextBranch.branchId);
          toast.success("تم حفظ موضعك — ننتقل الآن إلى " + toLabel + ".");
          return;
        }
        const nextTarget = getNextLearningTarget(subjects, subjectId, branches, currentBranchId);
        if (nextTarget) {
          const nextLabel = nextTarget.branchId
            ? displayBranchTitle(allBranches.find(item => item.branchId === nextTarget.branchId)?.branchTitle ?? "الفرع التالي")
            : getSIESubject(nextTarget.subjectId)?.nameAr;
          setBranchTransition({ from: branchDisplayTitle, to: nextLabel || "المادة التالية" });
          setSubjectId(nextTarget.subjectId);
          setBranchId(nextTarget.branchId || "");
          toast.success("اكتملت فروع العربي؛ انتقلنا إلى المادة التالية.");
          return;
        }
        toast.success("تم حفظ آخر موضع في جميع فروع العربي.");
      } else if (pairJustCompleted && branchChoices.length > 0) {
        if (isEnglishSkillBranch) {
          toast.success(currentBranchId === "ENG_VOCABULARY"
            ? "أنهيت دروس Vocabulary المفهرسة داخل الوحدات."
            : "أنهيت دروس Grammar المفهرسة داخل الوحدات.");
          return;
        }
        const nextTarget = getNextLearningTarget(subjects, subjectId, branches, currentBranchId);
        if (nextTarget) {
          setSubjectId(nextTarget.subjectId);
          setBranchId(nextTarget.branchId || "");
          const nextLabel = nextTarget.branchId
            ? displayBranchTitle(branches.find(item => item.branchId === nextTarget.branchId)?.branchTitle ?? "الفرع التالي")
            : getSIESubject(nextTarget.subjectId)?.nameAr;
          setBranchTransition({ from: branchDisplayTitle, to: nextLabel || "المادة التالية" });
          toast.success("أنهيت موضوعات هذا الفرع؛ انتقلنا إلى " + (nextLabel || "الموضع التالي") + ".");
          return;
        }
        toast.success("أنهيت كل نقاط المنهج المفهرسة في مسارك الحالي.");
      } else if (result.savedStudent) {
        const nextLesson = typeof result.learningGap?.studentPosition === "number"
          ? branchChoices[result.learningGap.studentPosition]
          : undefined;
        toast.success(nextLesson
          ? "تم حفظ آخر موضوع أنهيته. التالي عليك: " + nextLesson.title + "."
          : "تم حفظ آخر موضوع أنهيته في هذا الفرع.");
      } else if (result.savedTeacher) toast.success("تم حفظ موضع المدرس لهذا الفرع.");
      else toast.success("تم حفظ التقدم.");
    },
    onError: error => toast.error(error.message || "تعذّر حفظ موضع المنهج."),
  });
  const updateLessonLearningState = trpc.learning.updateLessonLearningState.useMutation({
    onSuccess: async (result, variables) => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.ai.inbox.invalidate(),
      ]);
      const reconciliation = result.taskReconciliation;
      if (reconciliation?.questionsCreated > 0) {
        toast.info("المساعد عنده سؤال بخصوص مهمة مرتبطة بالدرس. افتح جرس الرسائل أعلى المنصة.");
      } else if (reconciliation?.resolvedCount > 0) {
        toast.success("تم تحديث حالة الدرس، والمساعد أغلق " + reconciliation.resolvedCount + " مهمة مذاكرة قديمة مرتبطة به.");
      } else {
        toast.success("تم تحديث حالة الدرس؛ الخطة هتراعي إنك شاهدته أو ذاكرته فعلًا.");
      }
    },
    onError: error => toast.error(error.message || "تعذّر تحديث حالة الدرس."),
  });
  const saveUnitFrontier = trpc.learning.updateBranchFrontier.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
    },
  });
  const completeUnit = async (unit: ReturnType<typeof getSIECheckpointUnits>[number]) => {
    if (saveUnitFrontier.isPending) return;
    try {
      for (const unitBranch of unit.branches) {
        const branch = allBranches.find(item => item.branchId === unitBranch.branchId);
        if (!branch || !unitBranch.choices.length) continue;
        const finalNode = unitBranch.choices[unitBranch.choices.length - 1];
        const targetIndex = branch.choices.findIndex(item => item.nodeId === finalNode.nodeId);
        const savedValue = branchProgressMap[branch.branchId]?.lastCompletedLessonId;
        const normalizedSaved = typeof savedValue === "string"
          ? normalizeSIECheckpointFrontier(subjectId, branch.branchId, savedValue)
          : "__UNKNOWN__";
        const savedIndex = normalizedSaved === "__NOT_STARTED__" ? -1 : branch.choices.findIndex(item => item.nodeId === normalizedSaved);
        if (targetIndex < 0 || savedIndex >= targetIndex) continue;
        await saveUnitFrontier.mutateAsync({
          subjectId,
          branchId: branch.branchId,
          studentFrontierId: finalNode.nodeId,
        });
      }
      await Promise.all([utils.studentProfile.get.invalidate(), utils.learning.get.invalidate()]);
      const currentUnitIndex = units.findIndex(item => item.unitId === unit.unitId);
      const nextUnit = currentUnitIndex >= 0 ? units[currentUnitIndex + 1] : undefined;
      if (nextUnit) {
        openUnitLessons(nextUnit);
        toast.success("تم تسجيل وصول الشرح إلى نهاية " + unit.title + " — انتقلنا إلى " + nextUnit.title + ".");
      } else {
        setStudyViewMode("units");
        toast.success("تم تسجيل وصولك لنهاية شرح " + unit.title + ". راجع حالة المذاكرة لكل درس على حدة.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تسجيل إكمال الوحدة.");
    }
  };
  const openUnitLessons = (unit: ReturnType<typeof getSIECheckpointUnits>[number]) => {
    const nextBranch = unit.branches.find(unitBranch => {
      const branch = allBranches.find(item => item.branchId === unitBranch.branchId);
      if (!branch || !unitBranch.choices.length) return false;
      const last = unitBranch.choices[unitBranch.choices.length - 1];
      const saved = branchProgressMap[branch.branchId]?.lastCompletedLessonId;
      const normalized = typeof saved === "string" ? normalizeSIECheckpointFrontier(subjectId, branch.branchId, saved) : "__UNKNOWN__";
      const savedIndex = normalized === "__NOT_STARTED__" ? -1 : branch.choices.findIndex(item => item.nodeId === normalized);
      const targetIndex = branch.choices.findIndex(item => item.nodeId === last.nodeId);
      return savedIndex < targetIndex;
    }) ?? unit.branches[0];
    if (nextBranch) {
      const fromLabel = currentBranch?.branchTitle ? displayBranchTitle(currentBranch.branchTitle) : "الوحدة الحالية";
      setBranchTransition({ from: fromLabel, to: displayBranchTitle(nextBranch.branchTitle) });
      setBranchId(nextBranch.branchId);
    }
    setStudyViewMode("lessons");
  };
  const openEnglishCatalogLesson = (
    choice: {
      nodeId: string;
      title: string;
      unitTitle?: string;
      unitNumber?: number;
      lessonNumber?: string | number;
      courseSequenceNumber?: number;
    },
    branchId: string,
    fallbackUnitTitle: string,
    lessonLabel: string,
  ) => {
    const unitName = choice.unitTitle || fallbackUnitTitle;
    const unitPrefix = typeof choice.unitNumber === "number" ? "Unit " + choice.unitNumber + " · " : "";
    setSelectedEnglishLesson({
      branchId,
      nodeId: choice.nodeId,
      title: displayCurriculumTitle(choice.title),
      unitLabel: unitPrefix + unitName,
      lessonLabel,
    });
    setBranchTransition(null);
    setBranchId(branchId);
    setStudyViewMode("lessons");
  };


  const updateTeacherSelection = trpc.studentProfile.updateTeacherSelection.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.ai.inbox.invalidate(),
      ]);
      toast.success("تم حفظ اختيار المدرس وطريقة المتابعة.");
    },
    onError: error => {
      setCourseModeOverrides(current => { const next = { ...current }; delete next[subjectId]; return next; });
      toast.error(error.message || "تعذّر حفظ طريقة الدراسة.");
    },
  });
  const changeCourseMode = (nextMode: "center" | "online") => {
    if (!subjectId || updateTeacherSelection.isPending || nextMode === courseMode) return;
    setCourseModeOverrides(current => ({ ...current, [subjectId]: nextMode }));
    updateTeacherSelection.mutate({
      subjectId,
      courseMode: nextMode,
      teacherId: selectedTeacherId ?? null,
      teacherName: teacherReferenceNameBase,
    });
  };
  const setTeacherFrontier = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setTeacherFrontierDrafts(current => ({ ...current, [studentFrontierDraftKey]: value }));
  };
  const setSchoolFrontier = (value: string) => {
    autoSaveFingerprintRef.current = "";
    setSchoolFrontierDrafts(current => ({ ...current, [studentFrontierDraftKey]: value }));
  };
  const frontierIndex = (value: string) => branchChoiceOptions.findIndex(option => option.value === value);
  const stepFrontier = (value: string, direction: "previous" | "next") => {
    const index = frontierIndex(value);
    if (index < 0) return direction === "next" && value === "__NOT_STARTED__"
      ? branchChoiceOptions[0]?.value ?? value
      : value;
    return branchChoiceOptions[index + (direction === "next" ? 1 : -1)]?.value ?? value;
  };
  const canMovePrevious = (value: string) => frontierIndex(value) > 0;
  const canMoveNext = (value: string) => {
    const index = frontierIndex(value);
    return index >= 0
      ? index < branchChoiceOptions.length - 1
      : value === "__NOT_STARTED__" && branchChoiceOptions.length > 0;
  };
  useEffect(() => {
    // Each frontier is an independent student-owned fact. Saving the student's
    // last completed lesson must not wait for a teacher or school position.
    const studentDrafted = Object.prototype.hasOwnProperty.call(studentFrontierDrafts, studentFrontierDraftKey);
    const teacherDrafted = Object.prototype.hasOwnProperty.call(teacherFrontierDrafts, studentFrontierDraftKey);
    const schoolDrafted = courseMode === "center"
      && Object.prototype.hasOwnProperty.call(schoolFrontierDrafts, studentFrontierDraftKey);
    if ((!studentDrafted && !teacherDrafted && !schoolDrafted)
      || !subjectId || !currentBranchId || !branchChoices.length
      || saveBranchFrontier.isPending || profile.isLoading) return;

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
    subjectId, currentBranchId, branchChoices.length, lastCompletedLessonId,
    teacherTeachingFrontierId, schoolClassFrontierId, courseMode,
    studentFrontierDrafts, teacherFrontierDrafts, schoolFrontierDrafts, studentFrontierDraftKey,
    saveBranchFrontier.isPending, profile.isLoading,
  ]);
  const subjectName = (getSIESubject(subjectId)?.nameAr || subjectId);
  const visibleSubjects = subjects.filter(id => normalizeStudySearch(getSIESubject(id)?.nameAr || id).includes(normalizeStudySearch(subjectSearch)));

  const currentStudyPercent = lessonStateSummary.total > 0
    ? Math.max(0, Math.min(100, Math.round((lessonStateSummary.studied / lessonStateSummary.total) * 100)))
    : 0;
  const studyProgressCircumference = Math.PI * 100;

  return (
    <DashboardLayout title="المذاكرة والتقدم" description="مساحة واحدة لمتابعة المنهج، وتسجيل التقدم الحقيقي لكل درس.">
      <div className="sf-study-page" data-testid="study-page">
      {profile.isError && <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm">تعذّر تحميل ملفك الدراسي. <button className="font-bold underline" onClick={() => void profile.refetch()}>إعادة المحاولة</button></div>}
      {subjectId && profile.isSuccess && (
        <section className="sf-study-hero" data-testid="study-overview">
          <div className="sf-study-hero-copy">
            <span className="sf-study-eyebrow">مساحة المذاكرة</span>
            <h2>{subjectName}</h2>
            <p>{currentBranch?.branchTitle ? displayBranchTitle(currentBranch.branchTitle) : "خريطة المنهج والوحدات والدروس المسجلة في ملفك."}</p>
            <span className="sf-study-hero-note">بيانات التقدم مأخوذة من سجل مذاكرتك، وليست تقديرًا آليًا.</span>
          </div>
          <div className="sf-study-hero-visual" role="img" aria-label={"ذاكرت وفهمت " + lessonStateSummary.studied.toLocaleString("ar-EG") + " من " + lessonStateSummary.total.toLocaleString("ar-EG") + " درس، بنسبة " + currentStudyPercent.toLocaleString("ar-EG") + " بالمئة"}>
            <div className="sf-study-progress-ring-shell">
              <svg className="sf-study-progress-ring" viewBox="0 0 120 120" aria-hidden="true">
                <circle className="sf-study-progress-ring-track" cx="60" cy="60" r="50" />
                <circle className="sf-study-progress-ring-value" cx="60" cy="60" r="50"
                  strokeDasharray={studyProgressCircumference}
                  style={{ "--sf-ring-offset": String(studyProgressCircumference * (1 - currentStudyPercent / 100)) } as React.CSSProperties} />
              </svg>
              <div className="sf-study-progress-ring-core">
                <strong>{currentStudyPercent.toLocaleString("ar-EG")}٪</strong>
                <span>ذاكرته وفهمته</span>
                <small>{lessonStateSummary.studied.toLocaleString("ar-EG")} / {lessonStateSummary.total.toLocaleString("ar-EG")} درس</small>
              </div>
            </div>
            <span className="sf-study-hero-visual-caption">من دروس الفرع الحالي</span>
          </div>
          <div className="sf-study-hero-metrics">
            <div className="sf-study-hero-metric"><strong>{units.length.toLocaleString("ar-EG")}</strong><span>وحدات / مسارات</span></div>
            <div className="sf-study-hero-metric"><strong>{curriculumLessonCount.toLocaleString("ar-EG")}</strong><span>درسًا في الفهرس</span></div>
            <div className="sf-study-hero-metric"><strong>{lessonStateSummary.studied.toLocaleString("ar-EG")}</strong><span>ذاكرته وفهمته في الفرع الحالي</span></div>
            <div className="sf-study-hero-progress">
              <div><span>إتمام مذاكرة الفرع الحالي</span><b>{currentStudyPercent.toLocaleString("ar-EG")}٪</b></div>
              <div className="sf-study-hero-track"><i style={{ width: currentStudyPercent + "%" }} /></div>
            </div>
          </div>
        </section>
      )}
      <section dir="rtl" className="sf-study-subject-section grid gap-6">
        <article className="sf-study-subject-selector app-card min-w-0 overflow-hidden rounded-2xl">
          <header className="border-b border-border/70 bg-gradient-to-l from-secondary/65 to-card p-5">
            <p className="text-[10px] font-bold tracking-[0.12em] text-primary">المادة</p><h2 className="mt-1 text-xl font-bold">اختر المادة</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">كل مواد ملفك ظاهرة، والبحث يساعدك على الوصول للمادة فقط.</p>
          </header>
          <div className="space-y-3 p-4 sm:p-5">
            <div className="relative"><Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={subjectSearch} onChange={event => setSubjectSearch(event.target.value)} placeholder="ابحث عن مادة..." aria-label="البحث عن مادة" data-testid="study-subject-search" className="h-11 rounded-xl pr-9 text-sm" />
              {subjectSearch && <button type="button" aria-label="مسح البحث" onClick={() => setSubjectSearch("")} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="size-3.5" /></button>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {visibleSubjects.map(id => { const active = id === subjectId; return <motion.button key={id} type="button" data-testid={"study-subject-" + id} aria-pressed={active} onClick={() => { setSubjectId(id); setBranchId(""); setStudyViewMode("units"); setBranchTransition(null); }} whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                className={"sf-study-subject-option min-h-12 rounded-xl border px-3 py-3 text-sm font-semibold transition " + (active ? "is-active border-primary bg-primary/10 text-foreground ring-2 ring-primary/15" : "border-border bg-background text-muted-foreground hover:border-primary/35")}>{getSIESubject(id)?.nameAr || id}</motion.button>; })}
            </div>
            {!visibleSubjects.length && <p className="rounded-xl bg-muted/30 p-4 text-center text-sm text-muted-foreground">لا توجد مادة مطابقة لبحثك.</p>}
          </div>
        </article>
      </section>

      <AnimatePresence>
        {branchTransition && (
          <motion.div
            key={branchTransition.to}
            initial={reduceMotion ? false : { opacity: 0, y: -12, scale: .97, filter: "blur(5px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: .985, filter: "blur(4px)" }}
            transition={reduceMotion ? { duration: 0 } : { duration: .42, ease: [.22, 1, .36, 1] }}
            className="relative mb-4 overflow-hidden rounded-2xl border border-primary/25 bg-primary/[0.045] p-4 text-foreground shadow-sm"
          >
            <div className="relative flex items-center gap-3">
              <motion.span initial={reduceMotion ? false : { rotate: -30, scale: .65 }} animate={{ rotate: 0, scale: 1 }} transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 240, damping: 16 }}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Check className="size-5" /></motion.span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold tracking-[.12em] text-primary">تم حفظ موضعك بنجاح</p>
                <p className="mt-1 text-sm font-bold">الانتقال إلى الفرع التالي</p>
                <p className="mt-1 text-xs text-muted-foreground">{branchTransition.from} <span className="mx-1 text-primary">←</span> {branchTransition.to}</p>
              </div>
              <button type="button" className="rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-muted" onClick={() => setBranchTransition(null)}>إخفاء</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <section className="sf-study-curriculum-card app-card mb-5 overflow-hidden rounded-[1.7rem]">
        <header className="border-b border-border/70 bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-[0.14em] text-primary">اختيار التقدم</p>
              <h2 className="mt-1 text-xl font-bold">تصفّح المنهج حسب الوحدة أو الدرس</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{subjectId === "ENG1_G2_BAC" ? "الوحدات الرسمية العشر، وداخل كل وحدة دروس المفردات (Vocabulary) والقواعد (Grammar) بأرقامها، ثم موضوعات الكتاب." : "الوحدات الرسمية مرتبة حسب الكتاب، والفروع الإضافية تظهر كمسارات مستقلة. افتح تبويب الدروس للوصول إلى تفاصيل كل درس وتحديث حالته."}</p>
            </div>
            <div
              className="sf-study-view-tabs"
              role="tablist"
              aria-label="عرض المنهج"
              onKeyDown={event => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
                event.preventDefault();
                const next = event.key === "Home" ? "units"
                  : event.key === "End" ? "lessons"
                    : event.key === "ArrowLeft"
                      ? (studyViewMode === "units" ? "lessons" : "units")
                      : (studyViewMode === "units" ? "lessons" : "units");
                setBranchTransition(null);
                setStudyViewMode(next);
                window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-testid="study-view-${next}"]`)?.focus());
              }}
            >
              <button
                type="button"
                role="tab"
                data-testid="study-view-units"
                id="sf-study-units-tab"
                tabIndex={studyViewMode === "units" ? 0 : -1}
                aria-selected={studyViewMode === "units"}
                aria-controls="sf-study-units-panel" aria-label={"الوحدات، " + units.length.toLocaleString("ar-EG") + " وحدة"}
                onClick={() => { setBranchTransition(null); setExpandedEnglishUnitId(null); setStudyViewMode("units"); }}
                className={"sf-study-view-tab " + (studyViewMode === "units" ? "is-active" : "")}
              >
                <span>الوحدات</span>
                <span className="sf-study-view-count">{units.length.toLocaleString("ar-EG")}</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="study-view-lessons"
                id="sf-study-lessons-tab"
                tabIndex={studyViewMode === "lessons" ? 0 : -1}
                aria-selected={studyViewMode === "lessons"}
                aria-controls="sf-study-lessons-panel" aria-label={"الدروس، " + curriculumLessonCount.toLocaleString("ar-EG") + " درس"}
                onClick={() => { setBranchTransition(null); setStudyViewMode("lessons"); }}
                className={"sf-study-view-tab " + (studyViewMode === "lessons" ? "is-active" : "")}
              >
                <span>الدروس</span>
                <span className="sf-study-view-count">{curriculumLessonCount.toLocaleString("ar-EG")}</span>
              </button>
            </div>
          </div>
        </header>
        {studyViewMode === "units" ? (
          <div id="sf-study-units-panel" role="tabpanel" aria-labelledby="sf-study-units-tab" aria-label="وحدات المنهج" className="sf-study-units-grid grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {units.map((unit, unitIndex) => {
              const unitChoices = unit.branches.flatMap(unitBranch => unitBranch.choices.map(choice => ({
                ...choice,
                displayBranchId: unitBranch.branchId,
              })));
              const unitSkillLessons = unitChoices
                .filter(choice => choice.lessonType === "vocabulary" || choice.lessonType === "grammar")
                .sort((left, right) => {
                  const unitSequence = Number(left.lessonNumber ?? 0) - Number(right.lessonNumber ?? 0);
                  if (unitSequence) return unitSequence;
                  return left.lessonType === "vocabulary" ? -1 : right.lessonType === "vocabulary" ? 1 : 0;
                });
              const unitTextbookTopics = unitChoices
                .filter(choice => choice.lessonType === "topic")
                .sort((left, right) => String(left.lessonNumber || "").localeCompare(String(right.lessonNumber || ""), "en", { numeric: true }));
              const unitVocabularyLessons = unitSkillLessons.filter(choice => choice.lessonType === "vocabulary");
              const unitGrammarLessons = unitSkillLessons.filter(choice => choice.lessonType === "grammar");
              const unitSupplementalChoices = unitChoices.filter(choice =>
                choice.displayBranchId === "ENG_GRE" || choice.displayBranchId === "ENG_STORY"
              );
              const englishUnitExpanded = expandedEnglishUnitId === unit.unitId;
              const unitBranchState = unit.branches.map(unitBranch => {
                const states = lessonStateByBranch[unitBranch.branchId]?.byNode ?? {};
                const branch = allBranches.find(item => item.branchId === unitBranch.branchId);
                const studentPosition = learningGapByBranch[unitBranch.branchId]?.studentPosition;
                const studied = unitBranch.choices.filter(choice => states[choice.nodeId] === "studied").length;
                const watchedOnly = unitBranch.choices.filter(choice => states[choice.nodeId] === "watched_only").length;
                const needsReview = unitBranch.choices.filter(choice => states[choice.nodeId] === "needs_review").length;
                const notWatched = unitBranch.choices.filter(choice => states[choice.nodeId] === "not_watched").length;
                const notRecorded = unitBranch.choices.filter(choice => !isStudentLessonState(states[choice.nodeId]) || states[choice.nodeId] === "not_recorded").length;
                const reached = unitBranch.choices.filter(choice => {
                  const index = branch?.choices.findIndex(item => item.nodeId === choice.nodeId) ?? -1;
                  return index >= 0 && typeof studentPosition === "number" && index < studentPosition;
                }).length;
                return { branchId: unitBranch.branchId, branchTitle: unitBranch.branchTitle, studied, watchedOnly, needsReview, notWatched, notRecorded, reached, total: unitBranch.choices.length };
              });
              const totalTopics = unitBranchState.reduce((sum, item) => sum + item.total, 0);
              const completedTopics = unitBranchState.reduce((sum, item) => sum + item.studied, 0);
              const reachedTopics = unitBranchState.reduce((sum, item) => sum + item.reached, 0);
              const needsReviewTopics = unitBranchState.reduce((sum, item) => sum + item.needsReview, 0);
              const watchedOnlyTopics = unitBranchState.reduce((sum, item) => sum + item.watchedOnly, 0);
              const notWatchedTopics = unitBranchState.reduce((sum, item) => sum + item.notWatched, 0);
              const notRecordedTopics = unitBranchState.reduce((sum, item) => sum + item.notRecorded, 0);
              const complete = totalTopics > 0 && completedTopics === totalTopics;
              const frontierComplete = totalTopics > 0 && reachedTopics === totalTopics;
              const percent = totalTopics ? Math.round(completedTopics / totalTopics * 100) : 0;
              return (
                <article key={unit.unitId} data-testid={"study-unit-" + unit.unitId} className={"sf-study-unit-card group relative overflow-hidden rounded-2xl border p-4 transition-all duration-300 " + (complete ? "border-primary/30 bg-primary/[0.045]" : "border-border/75 bg-card hover:-translate-y-1 hover:border-primary/35 hover:shadow-xl") + (subjectId === "ENG1_G2_BAC" && englishUnitExpanded ? " is-expanded" : "")}>
                  <div className="pointer-events-none absolute -left-14 -top-14 size-36 rounded-full bg-primary/10 blur-3xl transition-opacity group-hover:opacity-100" />
                  <div className="relative">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[10px] font-bold tracking-[.12em] text-primary">{unit.isOfficialUnit ? "وحدة الكتاب الرسمي" : unit.unitId.startsWith("TOPICS_ARB_") ? "مسار إضافي" : "مسار مهاري"}</p>
                          <span className="sf-study-unit-count">{unit.lessonCount.toLocaleString("ar-EG")} درس</span>
                        </div>
                        <h3 className="mt-1 font-bold leading-7">{unit.title}</h3>
                      </div>
                      <span className={"flex size-9 shrink-0 items-center justify-center rounded-xl " + (complete ? "bg-primary text-primary-foreground" : "bg-secondary text-primary")}>
                        {complete ? <Check className="size-4" /> : <span className="text-xs font-bold">{unitIndex + 1}</span>}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{completedTopics} من {totalTopics} ذاكرته وفهمته</span>
                      <span className="font-bold text-primary">{percent}٪</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                      <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: percent + "%" }} transition={{ duration: .55, ease: "easeOut" }} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                      <span>وصل الشرح إلى {reachedTopics} / {totalTopics}</span>
                      {watchedOnlyTopics > 0 && <span>شاهدها دون مذاكرة: {watchedOnlyTopics}</span>}
                      {needsReviewTopics > 0 && <span className="text-amber-700 dark:text-amber-300">تحتاج مراجعة: {needsReviewTopics}</span>}
                    </div>
                    {subjectId === "ENG1_G2_BAC" && unit.isOfficialUnit ? (
                      <div className="sf-english-unit-section mt-4" data-english-unit={unit.unitNumber}>
                        <button
                          type="button"
                          className="sf-english-unit-toggle"
                          data-testid={"study-toggle-english-unit-" + unit.unitId}
                          aria-expanded={englishUnitExpanded}
                          aria-controls={"study-english-unit-details-" + unit.unitId}
                          onClick={() => setExpandedEnglishUnitId(englishUnitExpanded ? null : unit.unitId)}
                        >
                          <span className="sf-english-unit-toggle-copy">
                            <strong>محتوى الوحدة</strong>
                            <small>افتح المفردات والقواعد وموضوعات الكتاب بشكل منفصل</small>
                          </span>
                          <span className="sf-english-unit-toggle-counts">
                            <span>Vocabulary {unitVocabularyLessons.length}</span>
                            <span>Grammar {unitGrammarLessons.length}</span>
                            <span>Topics {unitTextbookTopics.length}</span>
                          </span>
                          <ChevronDown className={"sf-english-unit-toggle-icon size-4" + (englishUnitExpanded ? " is-open" : "")} />
                        </button>

                        {englishUnitExpanded && (
                          <div id={"study-english-unit-details-" + unit.unitId} className="sf-english-unit-map" data-english-unit={unit.unitNumber}>
                            <div className="sf-english-unit-skill-columns">
                              <section className="sf-english-skill-group" aria-label="Vocabulary">
                                <header>
                                  <strong>Vocabulary</strong>
                                  <span>{unitVocabularyLessons.length} درس</span>
                                </header>
                                <div className="sf-english-unit-lessons">
                                  {unitVocabularyLessons.map(choice => (
                                    <button key={choice.nodeId} type="button" onClick={() => {
                                      openEnglishCatalogLesson(
                                        choice, choice.displayBranchId, unit.unitTitle,
                                        "Lesson " + (choice.courseSequenceNumber ?? choice.unitNumber ?? unit.unitNumber) + " · Vocabulary",
                                      );
                                      setExpandedEnglishUnitId(null);
                                    }} className="sf-english-lesson-row flex w-full min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-3 text-right transition-colors hover:border-primary/40 hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                                      <span className="sf-english-lesson-copy min-w-0 flex-1">
                                        <strong className="sf-english-lesson-sequence">Lesson {choice.courseSequenceNumber ?? choice.lessonNumber ?? choice.unitNumber ?? unit.unitNumber} · Vocabulary</strong>
                                        <span className="sf-english-lesson-name">{displayCurriculumTitle(choice.title)}</span>
                                        <small className="sf-english-lesson-unit">Unit {choice.unitNumber ?? unit.unitNumber} · {choice.unitTitle || unit.unitTitle}</small>
                                      </span>
                                      <span className="sf-english-lesson-type shrink-0">Vocabulary</span>
                                      <span className="sf-english-lesson-open">فتح</span>
                                    </button>
                                  ))}
                                  {!unitVocabularyLessons.length && <p className="sf-english-empty">لا توجد مفردات مفهرسة لهذه الوحدة.</p>}
                                </div>
                              </section>

                              <section className="sf-english-skill-group" aria-label="Grammar">
                                <header>
                                  <strong>Grammar</strong>
                                  <span>{unitGrammarLessons.length} درس</span>
                                </header>
                                <div className="sf-english-unit-lessons">
                                  {unitGrammarLessons.map(choice => (
                                    <button key={choice.nodeId} type="button" onClick={() => {
                                      openEnglishCatalogLesson(
                                        choice, choice.displayBranchId, unit.unitTitle,
                                        "Lesson " + (choice.courseSequenceNumber ?? choice.lessonNumber) + " · Grammar",
                                      );
                                      setExpandedEnglishUnitId(null);
                                    }} className="sf-english-lesson-row flex w-full min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-3 text-right transition-colors hover:border-primary/40 hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                                      <span className="sf-english-lesson-copy min-w-0 flex-1">
                                        <strong className="sf-english-lesson-sequence">Lesson {choice.courseSequenceNumber ?? choice.lessonNumber} · Grammar</strong>
                                        <span className="sf-english-lesson-name">{displayCurriculumTitle(choice.title)}</span>
                                        <small className="sf-english-lesson-unit">Unit {choice.unitNumber ?? unit.unitNumber} · {choice.unitTitle || unit.unitTitle}</small>
                                      </span>
                                      <span className="sf-english-lesson-type shrink-0">Grammar</span>
                                      <span className="sf-english-lesson-open">فتح</span>
                                    </button>
                                  ))}
                                  {!unitGrammarLessons.length && <p className="sf-english-empty">لا توجد قواعد مفهرسة لهذه الوحدة.</p>}
                                </div>
                              </section>
                            </div>

                            {unitTextbookTopics.length > 0 && (
                              <section className="sf-english-topics-group">
                                <header>
                                  <strong>موضوعات الكتاب</strong>
                                  <span>{unitTextbookTopics.length} موضوع</span>
                                </header>
                                <div className="sf-english-unit-lessons">
                                  {unitTextbookTopics.map(choice => {
                                    const sectionLabel = choice.nodeId.includes("_SEC_A_") ? "Section A"
                                      : choice.nodeId.includes("_SEC_B_") ? "Section B" : "";
                                    return (
                                      <button key={choice.nodeId} type="button" onClick={() => {
                                        openEnglishCatalogLesson(
                                          choice, choice.displayBranchId, unit.unitTitle,
                                          "Lesson " + choice.lessonNumber + (sectionLabel ? " · " + sectionLabel : ""),
                                        );
                                        setExpandedEnglishUnitId(null);
                                      }} className="sf-english-lesson-row flex w-full min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-3 text-right transition-colors hover:border-primary/40 hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                                        <span className="sf-english-lesson-copy min-w-0 flex-1">
                                          <strong className="sf-english-lesson-sequence">Lesson {choice.lessonNumber} · {sectionLabel || "Textbook"}</strong>
                                          <span className="sf-english-lesson-name">{displayCurriculumTitle(choice.title)}</span>
                                          <small className="sf-english-lesson-unit">Unit {choice.unitNumber ?? unit.unitNumber} · {choice.unitTitle || unit.unitTitle}</small>
                                        </span>
                                        {sectionLabel && <span className="sf-english-section-tag shrink-0">{sectionLabel}</span>}
                                        <span className="sf-english-lesson-open">فتح</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </section>
                            )}
                          </div>
                        )}
                      </div>
                    ) : subjectId === "ENG1_G2_BAC" && unitSupplementalChoices.length > 0 ? null : (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {unitBranchState.map(item => <span key={item.branchId} className="rounded-lg border border-border/70 bg-background/70 px-2 py-1 text-[10px] text-muted-foreground">{item.branchTitle}</span>)}
                      </div>
                    )}
                    {subjectId === "ENG1_G2_BAC" && !unit.isOfficialUnit && unitSupplementalChoices.length > 0 && (
                      <div className="sf-english-supplemental-lessons mt-4">
                        {unit.branches.filter(unitBranch => unitBranch.branchId === "ENG_GRE" || unitBranch.branchId === "ENG_STORY").map(unitBranch => (
                          <section key={unitBranch.branchId} className="sf-english-skill-group">
                            <header>
                              <strong>{unitBranch.branchTitle}</strong>
                              <span>{unitBranch.choices.length.toLocaleString("ar-EG")} {unitBranch.branchId === "ENG_STORY" ? "فصل" : "نقطة"}</span>
                            </header>
                            <div className="sf-english-unit-lessons">
                              {unitBranch.choices.map((choice, choiceIndex) => {
                                const isGre = unitBranch.branchId === "ENG_GRE";
                                const sequence = choice.courseSequenceNumber ?? choice.lessonNumber ?? choiceIndex + 1;
                                return (
                                  <button key={choice.nodeId} type="button" onClick={() => {
                                    openEnglishCatalogLesson(
                                      choice, unitBranch.branchId, unit.unitTitle,
                                      isGre ? "Checkpoint " + sequence + " · GRE" : "Chapter " + sequence + " · Story",
                                    );
                                  }} className="sf-english-lesson-row flex w-full min-w-0 items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-3 text-right transition-colors hover:border-primary/40 hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                                    <span className="sf-english-lesson-copy min-w-0 flex-1">
                                      <strong className="sf-english-lesson-sequence">
                                        {isGre ? "Checkpoint " + sequence + " · GRE" : "Chapter " + sequence + " · Story"}
                                      </strong>
                                      <span className="sf-english-lesson-name">{displayCurriculumTitle(choice.title)}</span>
                                      <small className="sf-english-lesson-unit">{choice.unitTitle || unit.unitTitle}</small>
                                    </span>
                                    <span className="sf-english-lesson-open">فتح</span>
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}
                    {needsReviewTopics > 0 && (
                      <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-5 text-amber-800 dark:text-amber-200">
                        {needsReviewTopics} درس ذاكرته من قبل لكنه يحتاج مراجعة؛ لا يُحتسب مكتملًا نهائيًا.
                      </div>
                    )}
                    {notRecordedTopics > 0 && (
                      <p className="mt-2 text-[10px] text-muted-foreground">{notRecordedTopics} درس لم تحدد حالة مذاكرته بعد.</p>
                    )}
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Button type="button" data-testid={"study-open-unit-" + unit.unitId} variant="outline" className="rounded-xl text-xs" onClick={() => openUnitLessons(unit)}>عرض الدروس</Button>
                      <Button type="button" className="rounded-xl text-xs" disabled={frontierComplete || saveUnitFrontier.isPending}
                        data-testid={"study-complete-unit-" + unit.unitId} onClick={() => void completeUnit(unit)}>
                        {frontierComplete ? "وصلت لنهاية الشرح" : saveUnitFrontier.isPending ? "جارٍ الحفظ…" : "سجّل وصولك لنهاية الشرح"}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
            {!units.length && <p className="col-span-full rounded-xl bg-muted/30 p-4 text-center text-sm text-muted-foreground">لم يتم ربط وحدات معتمدة لهذه المادة حتى الآن.</p>}
          </div>
        ) : (
          <div id="sf-study-lessons-panel" role="tabpanel" aria-labelledby="sf-study-lessons-tab" aria-label="دروس المنهج" className="sf-english-catalog-panel p-4 sm:p-5">
            {subjectId === "ENG1_G2_BAC" ? (
              <>
                <div className="sf-english-catalog-intro">
                  <div>
                    <span className="sf-study-eyebrow">ENGLISH / COMPLETE CURRICULUM</span>
                    <h3>كتالوج الدروس الكامل</h3>
                    <p>كل درس ظاهر برقم تسلسله ونوعه، ثم عنوانه، ثم اسم الوحدة. اختيار الدرس يفتح فرعه في لوحة التقدم ولا يغيّر حالته تلقائيًا.</p>
                  </div>
                  <span className="sf-english-catalog-total">{curriculumLessonCount.toLocaleString("ar-EG")} عنصرًا</span>
                </div>

                <div className="sf-english-catalog-units">
                  {units.filter(unit => unit.isOfficialUnit).map(unit => {
                    const unitChoices = unit.branches.flatMap(unitBranch => unitBranch.choices.map(choice => ({
                      ...choice,
                      displayBranchId: unitBranch.branchId,
                    })));
                    const vocabulary = unitChoices.filter(choice => choice.lessonType === "vocabulary");
                    const grammar = unitChoices.filter(choice => choice.lessonType === "grammar")
                      .sort((left, right) => (left.courseSequenceNumber ?? 0) - (right.courseSequenceNumber ?? 0));
                    const topics = unitChoices.filter(choice => choice.lessonType === "topic")
                      .sort((left, right) => String(left.lessonNumber || "").localeCompare(String(right.lessonNumber || ""), "en", { numeric: true }));
                    return (
                      <article key={unit.unitId} className="sf-english-catalog-unit" data-testid={"english-catalog-unit-" + unit.unitNumber}>
                        <header className="sf-english-catalog-unit-heading">
                          <div>
                            <span>UNIT {unit.unitNumber}</span>
                            <h4>{displayCurriculumTitle(unit.unitTitle)}</h4>
                          </div>
                          <small>{unit.lessonCount.toLocaleString("ar-EG")} عناصر</small>
                        </header>
                        <div className="sf-english-catalog-groups">
                          {vocabulary.length > 0 && (
                            <section className="sf-english-catalog-group" aria-label={"Vocabulary Unit " + unit.unitNumber}>
                              <header><strong>Vocabulary</strong><span>{vocabulary.length.toLocaleString("ar-EG")}</span></header>
                              {vocabulary.map(choice => {
                                const lessonLabel = "Lesson " + (choice.courseSequenceNumber ?? choice.unitNumber ?? unit.unitNumber) + " · Vocabulary";
                                const active = selectedEnglishLesson?.nodeId === choice.nodeId;
                                return (
                                  <button key={choice.nodeId} type="button"
                                    data-testid={"english-catalog-lesson-" + choice.nodeId}
                                    aria-pressed={active}
                                    className={"sf-english-catalog-row" + (active ? " is-selected" : "")}
                                    onClick={() => openEnglishCatalogLesson(choice, choice.displayBranchId, unit.unitTitle, lessonLabel)}>
                                    <span className="sf-english-catalog-row-main">
                                      <strong>{lessonLabel}</strong>
                                      <span>{displayCurriculumTitle(choice.title)}</span>
                                      <small>Unit {choice.unitNumber ?? unit.unitNumber} · {displayCurriculumTitle(choice.unitTitle || unit.unitTitle)}</small>
                                    </span>
                                    <span className="sf-english-catalog-row-action">{active ? "محدد" : "فتح"}</span>
                                  </button>
                                );
                              })}
                            </section>
                          )}
                          {grammar.length > 0 && (
                            <section className="sf-english-catalog-group" aria-label={"Grammar Unit " + unit.unitNumber}>
                              <header><strong>Grammar</strong><span>{grammar.length.toLocaleString("ar-EG")}</span></header>
                              {grammar.map(choice => {
                                const lessonLabel = "Lesson " + (choice.courseSequenceNumber ?? choice.lessonNumber) + " · Grammar";
                                const active = selectedEnglishLesson?.nodeId === choice.nodeId;
                                return (
                                  <button key={choice.nodeId} type="button"
                                    data-testid={"english-catalog-lesson-" + choice.nodeId}
                                    aria-pressed={active}
                                    className={"sf-english-catalog-row" + (active ? " is-selected" : "")}
                                    onClick={() => openEnglishCatalogLesson(choice, choice.displayBranchId, unit.unitTitle, lessonLabel)}>
                                    <span className="sf-english-catalog-row-main">
                                      <strong>{lessonLabel}</strong>
                                      <span>{displayCurriculumTitle(choice.title)}</span>
                                      <small>Unit {choice.unitNumber ?? unit.unitNumber} · {displayCurriculumTitle(choice.unitTitle || unit.unitTitle)}</small>
                                    </span>
                                    <span className="sf-english-catalog-row-action">{active ? "محدد" : "فتح"}</span>
                                  </button>
                                );
                              })}
                            </section>
                          )}
                          {topics.length > 0 && (
                            <section className="sf-english-catalog-group sf-english-catalog-topics" aria-label={"Textbook topics Unit " + unit.unitNumber}>
                              <header><strong>Textbook Topics</strong><span>{topics.length.toLocaleString("ar-EG")}</span></header>
                              {topics.map(choice => {
                                const section = choice.nodeId.includes("_SEC_A_") ? " · Section A" : choice.nodeId.includes("_SEC_B_") ? " · Section B" : "";
                                const lessonLabel = "Lesson " + choice.lessonNumber + section;
                                const active = selectedEnglishLesson?.nodeId === choice.nodeId;
                                return (
                                  <button key={choice.nodeId} type="button"
                                    data-testid={"english-catalog-lesson-" + choice.nodeId}
                                    aria-pressed={active}
                                    className={"sf-english-catalog-row" + (active ? " is-selected" : "")}
                                    onClick={() => openEnglishCatalogLesson(choice, choice.displayBranchId, unit.unitTitle, lessonLabel)}>
                                    <span className="sf-english-catalog-row-main">
                                      <strong>{lessonLabel}</strong>
                                      <span>{displayCurriculumTitle(choice.title)}</span>
                                      <small>Unit {choice.unitNumber ?? unit.unitNumber} · {displayCurriculumTitle(choice.unitTitle || unit.unitTitle)}</small>
                                    </span>
                                    <span className="sf-english-catalog-row-action">{active ? "محدد" : "فتح"}</span>
                                  </button>
                                );
                              })}
                            </section>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="sf-english-catalog-supplemental">
                  {units.filter(unit => !unit.isOfficialUnit).flatMap(unit =>
                    unit.branches.filter(unitBranch => unitBranch.branchId === "ENG_GRE" || unitBranch.branchId === "ENG_STORY").map(unitBranch => (
                      <section key={unitBranch.branchId} className="sf-english-catalog-unit">
                        <header className="sf-english-catalog-unit-heading">
                          <div>
                            <span>{unitBranch.branchId === "ENG_GRE" ? "SUPPLEMENTAL TRACK" : "STORY BOOK"}</span>
                            <h4>{displayBranchTitle(unitBranch.branchTitle)}</h4>
                          </div>
                          <small>{unitBranch.choices.length.toLocaleString("ar-EG")} عناصر</small>
                        </header>
                        <div className="sf-english-catalog-groups">
                          {unitBranch.choices.map((choice, choiceIndex) => {
                            const isGre = unitBranch.branchId === "ENG_GRE";
                            const sequence = choice.courseSequenceNumber ?? choice.lessonNumber ?? choiceIndex + 1;
                            const lessonLabel = isGre ? "Checkpoint " + sequence + " · GRE" : "Chapter " + sequence + " · Story";
                            const active = selectedEnglishLesson?.nodeId === choice.nodeId;
                            return (
                              <button key={choice.nodeId} type="button"
                                data-testid={"english-catalog-lesson-" + choice.nodeId}
                                aria-pressed={active}
                                className={"sf-english-catalog-row" + (active ? " is-selected" : "")}
                                onClick={() => openEnglishCatalogLesson(choice, unitBranch.branchId, unit.unitTitle, lessonLabel)}>
                                <span className="sf-english-catalog-row-main">
                                  <strong>{lessonLabel}</strong>
                                  <span>{displayCurriculumTitle(choice.title)}</span>
                                  <small>{displayCurriculumTitle(choice.unitTitle || unit.unitTitle)}</small>
                                </span>
                                <span className="sf-english-catalog-row-action">{active ? "محدد" : "فتح"}</span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </div>

                {selectedEnglishLesson && (
                  <div className="sf-english-catalog-selected" role="status" aria-live="polite">
                    <div>
                      <span>الدرس المحدد للمتابعة</span>
                      <strong>{selectedEnglishLesson.lessonLabel}</strong>
                      <small>{selectedEnglishLesson.title} · {selectedEnglishLesson.unitLabel}</small>
                    </div>
                    <span>تم فتح فرعه في لوحة التقدم أدناه</span>
                  </div>
                )}
                <p className="sf-english-catalog-footnote">الكتالوج يعرض عناصر المنهج كما هي مفهرسة؛ اختيار عنصر لا يعلّمه كمكتمل ولا يغيّر تقدمك المحفوظ.</p>
              </>
            ) : (
              <div className="sf-english-catalog-intro">
                <div>
                  <h3>الدروس التفصيلية</h3>
                  <p>اختر فرع المنهج من لوحة التقدم التالية لعرض نقاطه وتسجيل موضعك.</p>
                </div>
                <Button type="button" data-testid="study-back-to-units" variant="outline" size="sm" className="rounded-xl" onClick={() => { setBranchTransition(null); setStudyViewMode("units"); }}>العودة إلى الوحدات</Button>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="sf-study-progress-card app-card mb-5 overflow-hidden rounded-2xl">
        <header className="border-b border-border/70 bg-gradient-to-l from-secondary/55 to-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold tracking-[0.12em] text-primary">تقدم المنهج</p>
              <h2 className="mt-1 text-xl font-bold">اختر فرع المنهج</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                حدّد موضعك وموضع شرح المدرس؛ يتم حفظ الموضعين تلقائيًا، وعند إكمال الفرع ينتقل بك التطبيق للفرع التالي.
              </p>
            </div>
            <div className="flex max-w-full flex-col gap-1 rounded-xl border border-border/70 bg-background/70 px-3 py-2 text-xs">
              <span className="font-bold">{subjectName}</span>
            </div>
          </div>
        </header>
        <div className="space-y-6 p-4 sm:p-6">
          <div className="rounded-2xl border border-border/70 bg-muted/15 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold">طريقة الدراسة</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">حدّد الطريقة المستخدمة في هذه المادة.</p>
              </div>
              <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:min-w-[320px]" role="group" aria-label="طريقة الدراسة">
                <motion.button type="button" whileTap={{ scale: 0.98 }} disabled={updateTeacherSelection.isPending}
                  aria-pressed={courseMode === "online"} onClick={() => changeCourseMode("online")}
                  className={"min-h-11 rounded-xl border px-4 py-3 text-sm font-semibold transition disabled:opacity-50 " + (courseMode === "online" ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/15" : "border-border bg-background text-muted-foreground hover:border-primary/40")}>
                  أونلاين
                </motion.button>
                <motion.button type="button" whileTap={{ scale: 0.98 }} disabled={updateTeacherSelection.isPending}
                  aria-pressed={courseMode === "center"} onClick={() => changeCourseMode("center")}
                  className={"min-h-11 rounded-xl border px-4 py-3 text-sm font-semibold transition disabled:opacity-50 " + (courseMode === "center" ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/15" : "border-border bg-background text-muted-foreground hover:border-primary/40")}>
                  سنتر / مجموعة
                </motion.button>
              </div>
            </div>
          </div>
          {branches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/15 p-5 text-center">
              <BookOpenText className="mx-auto size-7 text-muted-foreground" />
              <h3 className="mt-3 font-bold">فهرس المادة غير متاح بعد</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">لن نعرض نطاقًا زمنيًا تقديريًا أو نخترع دروسًا غير موجودة في الفهرس. سجّل هذه المادة بعد تحميل فهرسها المعتمد.</p>
            </div>
          ) : (
            <>
              {studyViewMode === "lessons" && branches.length > 1 && (
                <div className="rounded-2xl border border-border/70 bg-muted/15 p-3 sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold">فروع {subjectName}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">اختَر الفرع الذي تريد تسجيل التقدم فيه.</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-bold tabular-nums">{visibleBranchPosition} / {branches.length}</span>
                  </div>
                  <div className="sf-study-branch-grid grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {branches.map((branch, index) => {
                      const rawSavedPosition = branchProgressMap[branch.branchId]?.lastCompletedLessonId;
                      const savedPosition = typeof rawSavedPosition === "string"
                        ? normalizeSIECheckpointFrontier(subjectId, branch.branchId, rawSavedPosition)
                        : rawSavedPosition;
                      const hasProgress = typeof savedPosition === "string"
                        && savedPosition !== "__UNKNOWN__"
                        && savedPosition !== "__NOT_STARTED__"
                        && branch.choices.some(choice => choice.nodeId === savedPosition);
                      const isAtEnd = branch.choices.length > 0
                        && savedPosition === branch.choices[branch.choices.length - 1]?.nodeId;
                      const active = branch.branchId === currentBranchId;
                      return (
                        <button key={branch.branchId} type="button" data-testid={"study-branch-" + branch.branchId} aria-pressed={active} aria-current={active ? "step" : undefined}
                          onClick={() => {
                            if (branch.branchId !== currentBranchId) {
                              setBranchTransition({
                                from: branchDisplayTitle,
                                to: displayBranchTitle(branch.branchTitle),
                              });
                              setBranchId(branch.branchId);
                            }
                          }}
                          className={"flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-right text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 " +
                            (active ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/20" : isAtEnd ? "border-primary/25 bg-primary/[0.035] text-foreground" : hasProgress ? "border-primary/25 bg-primary/[0.035] text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/35 hover:text-foreground")}>
                          <span className={"flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] " + (isAtEnd ? "bg-primary/10 text-primary" : active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                            {index + 1}
                          </span>
                          <span className="min-w-0 break-words leading-5">{displayBranchTitle(branch.branchTitle)}
                            {isAtEnd && <small className="mt-0.5 block text-[9px] font-medium text-primary">آخر نقطة في الشرح</small>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {studyViewMode === "lessons" && <AnimatePresence mode="wait" initial={false}>
                <motion.div key={subjectId + "::" + currentBranchId}
                  initial={{ opacity: 0, x: 24, y: 10, scale: 0.975, filter: "blur(6px)" }} animate={{ opacity: 1, x: 0, y: 0, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, x: -18, y: -5, scale: 0.985, filter: "blur(5px)" }}
                  transition={{ duration: 0.42, ease: [.22, 1, .36, 1] }} className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.12em] text-primary">الفرع الحالي · {visibleBranchPosition}</p>
                      <h3 className="mt-1 text-lg font-bold">{branchDisplayTitle}</h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{branchChoiceOptions.length} {currentBranchPointLabel} في فهرس هذا الفرع.</p>
                    </div>
                    <span className="rounded-lg border border-border bg-background px-3 py-2 text-[11px] font-semibold text-muted-foreground">
                      {isEnglishSkillBranch ? "متابعة داخل فرع الوحدات" : nextVisibleBranch ? "التالي: " + nextVisibleBranch.branchTitle : currentBranchId === "ARB_READING" ? "نصوص الوحدة داخل وحداتها" : "آخر فرع في المادة"}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <motion.div className="h-full rounded-full bg-primary" initial={false}
                      animate={{ width: (visibleBranchPosition / Math.max(branches.length, 1) * 100) + "%" }}
                      transition={{ type: "spring", stiffness: 110, damping: 22 }} />
                  </div>
                  {branchChoices.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/10 p-4">
                      <div className="flex items-start gap-3">
                        <BookOpenText className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-foreground">فهرس الدروس لم يكتمل بعد</h4>
                          <p className="mt-1 text-xs leading-6 text-muted-foreground">
                            المادة موجودة في ملفك، لكن عناوين دروسها المعتمدة لم تُربط بالتطبيق بعد. لن نخترع أسماء دروس أو نسجّل تقدمًا غير مؤكد.
                          </p>
                          <Button type="button" variant="outline" size="sm" className="mt-3 rounded-lg"
                            onClick={() => {
                              const nextSubjectId = subjects[subjectIndex + 1];
                              if (nextSubjectId) {
                                setSubjectId(nextSubjectId);
                                setBranchId("");
                                toast.success("تم تجاوز " + subjectName + " مؤقتًا؛ انتقلنا إلى " + (getSIESubject(nextSubjectId)?.nameAr || "المادة التالية") + ".");
                              } else {
                                toast.info("وصلت إلى آخر مادة في ملفك. هذه المادة ما زالت تحتاج إلى فهرس معتمد.");
                              }
                            }}>
                            {subjects[subjectIndex + 1] ? "تجاوز المادة مؤقتًا واستمر" : "وصلت لآخر مادة"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0 rounded-2xl border border-primary/20 bg-primary/[0.035] p-3 sm:p-4">
                      <div className="border-b border-border/70 pb-3">
                        <p className="text-[10px] font-bold tracking-[0.12em] text-primary">تقدمك</p>
                        <h4 className="mt-1 break-words text-sm font-bold sm:text-base">حدّد آخر درس وصلت له</h4>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">اختيار نقطة واحدة يعلّم الدروس السابقة تلقائيًا كمشاهدة فقط. موضع المدرس منفصل، والمذاكرة والفهم لكل درس تقدر تحددها أو تعدّلها بنفسك.</p>
                      </div>
                                          <div className="mt-4 grid gap-6 md:grid-cols-2 sf-progress-position-pickers">
                        <div className="min-w-0 rounded-xl border border-border/70 bg-background/70 p-3">
                          <SearchableFrontierPicker testId="student-frontier" label="آخر درس وصلت له في الشرح" hint="اختَر آخر محاضرة حضرتها أو درس وصل له شرح المدرس. هنعرض الدروس السابقة بعلامة مشاهدة، لكن المذاكرة والفهم حالة منفصلة."
                            value={hasStudentFrontierSelection ? lastCompletedLessonId : ""} onChange={setLastCompletedLessonId} disabled={saveBranchFrontier.isPending}
                            onPrevious={() => setLastCompletedLessonId(stepFrontier(lastCompletedLessonId, "previous"))}
                            onNext={() => setLastCompletedLessonId(stepFrontier(lastCompletedLessonId || "__UNKNOWN__", "next"))}
                            previousDisabled={!canMovePrevious(lastCompletedLessonId)} nextDisabled={!canMoveNext(lastCompletedLessonId)}
                            options={[{ value: "__NOT_STARTED__", label: "لم أبدأ هذا الفرع" },{ value: "__UNKNOWN__", label: "موضعي غير معروف" },...branchChoiceOptions]} visibleOptionLimit={subjectId === "ARB_G2_BAC" && currentBranchId === "ARB_SPELLING" ? 8 : 6} />
                          {hasStudentFrontierSelection && currentGap.studentPosition !== null && <div className="mt-3 rounded-xl border border-primary/15 bg-primary/[0.045] px-3 py-2.5">
                            <p className="text-[10px] font-semibold text-muted-foreground">الخطوة التالية عليك</p>
                            <p className="mt-1 text-sm font-bold text-foreground">{nextStudentLesson?.title || (hasReachedEndOfBranch ? "وصلت إلى آخر نقطة في شرح هذا الفرع" : "لم يتم تحديد الموضوع التالي")}</p>
                          </div>}
                        </div>
                        <div className="min-w-0 rounded-xl border border-border/70 bg-background/70 p-3">
                          <SearchableFrontierPicker testId="teacher-frontier" label="موضع المدرس في هذا الفرع"
                            hint="آخر نقطة وصل إليها المدرس في شرحه لهذا الفرع."
                            value={teacherTeachingFrontierId} onChange={setTeacherFrontier}
                            disabled={saveBranchFrontier.isPending}
                            onPrevious={() => setTeacherFrontier(stepFrontier(teacherTeachingFrontierId, "previous"))}
                            onNext={() => setTeacherFrontier(stepFrontier(teacherTeachingFrontierId, "next"))}
                            previousDisabled={!canMovePrevious(teacherTeachingFrontierId)}
                            nextDisabled={!canMoveNext(teacherTeachingFrontierId)}
                            options={[{ value: "__UNKNOWN__", label: "لا أعرف / غير متاح" },{ value: "__NOT_STARTED__", label: "لم يبدأ التدريس بعد" },...branchChoiceOptions]} visibleOptionLimit={subjectId === "ARB_G2_BAC" && currentBranchId === "ARB_SPELLING" ? 8 : 6} />
                        </div>
                        {courseMode === "center" ? (
                          <details className="sf-school-frontier-details md:col-span-2">
                            <summary>موضع السنتر / المجموعة (اختياري)</summary>
                            <div className="sf-school-frontier-content">
                            <SearchableFrontierPicker testId="school-frontier" label="موضع السنتر / المجموعة (اختياري)" hint="يمكنك تسجيل موضع المجموعة عند الحاجة."
                              value={schoolClassFrontierId} onChange={setSchoolFrontier} disabled={saveBranchFrontier.isPending}
                              onPrevious={() => setSchoolFrontier(stepFrontier(schoolClassFrontierId, "previous"))}
                              onNext={() => setSchoolFrontier(stepFrontier(schoolClassFrontierId, "next"))}
                              previousDisabled={!canMovePrevious(schoolClassFrontierId)} nextDisabled={!canMoveNext(schoolClassFrontierId)}
                              options={[{ value: "__UNKNOWN__", label: "لا أعرف حتى الآن" },{ value: "__NOT_STARTED__", label: "لم يبدأ السنتر / المجموعة" },...branchChoiceOptions]} visibleOptionLimit={subjectId === "ARB_G2_BAC" && currentBranchId === "ARB_SPELLING" ? 8 : 6} />
                          </div>
                          </details>
                        ) : null}
                      </div>
                    </div>
                  )}
                  {branchChoices.length > 0 && (
                    <section className="sf-lesson-state-panel mt-4 overflow-hidden rounded-2xl border border-border/80 bg-background">
                      <header className="border-b border-border/70 bg-muted/15 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-bold tracking-[.12em] text-primary">مشاهدة ≠ مذاكرة</p>
                            <h4 className="mt-1 text-sm font-bold">حالة كل درس في الفرع</h4>
                          </div>
                          <span className="rounded-full border border-border bg-card px-3 py-1.5 text-[10px] font-semibold text-muted-foreground">{lessonStateSummary.studied} من {lessonStateSummary.total} تمت مذاكرتها</span>
                        </div>
                        <p className="mt-2 text-xs leading-6 text-muted-foreground">اختَر آخر درس وصلت له في الشرح، وسنضع علامة مشاهدة تلقائيًا على الدروس السابقة. تقدر تلغي العلامة عن أي درس يدويًا، حتى لو كان في منتصف التسلسل، وتحدد حالة مذاكرته بشكل مستقل.</p>

                      </header>
                      <div className="divide-y divide-border/60">
                        {branchChoices.map((choice, index) => {
                          const state = getLessonState(choice.nodeId);
                          const isFrontier = choice.nodeId === lastCompletedLessonId;
                          const isAtOrBeforeFrontier = index <= studentFrontierIndex && studentFrontierIndex >= 0;
                          const reachedInLecture = isAtOrBeforeFrontier && state !== "not_watched" && state !== "not_recorded";
                          const pending = updateLessonLearningState.isPending
                            && updateLessonLearningState.variables?.nodeId === choice.nodeId;
                          return (
                            <article key={choice.nodeId} data-testid={"study-lesson-" + choice.nodeId} className={"sf-lesson-state-row flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4 " + (isFrontier ? "is-frontier" : "") + (state === "not_watched" ? " is-missed" : "")}>
                              <div className="flex min-w-0 items-center gap-3 sm:flex-1">
                                <button type="button"
                                  className={"sf-lesson-state-marker flex size-8 shrink-0 items-center justify-center rounded-xl border text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default " + (state === "not_recorded" || state === "not_watched" ? "border-border bg-muted text-muted-foreground" : isFrontier ? "border-primary/40 bg-primary/15 text-primary" : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300")}
                                  aria-label={state === "not_watched" || state === "not_recorded" ? "تسجيل مشاهدة " + choice.title : "إزالة علامة مشاهدة " + choice.title}
                                  aria-pressed={state === "watched_only" || state === "studied" || state === "needs_review"}
                                  disabled={pending}
                                  onClick={() => updateLessonLearningState.mutate({
                                    subjectId,
                                    branchId: currentBranchId,
                                    nodeId: choice.nodeId,
                                    state: state === "not_watched" || state === "not_recorded" ? "watched_only" : "not_watched",
                                  })}>
                                  {state === "not_recorded" ? "؟" : state === "not_watched" ? <X className="size-3.5" /> : <Check className="size-4" />}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-xs font-bold leading-6">{subjectId === "ENG1_G2_BAC" ? choice.title : displayCurriculumTitle(choice.title)}</p>
                                  {subjectId === "ENG1_G2_BAC" && <p className="mt-0.5 break-words text-[11px] leading-5 text-muted-foreground">
                                    {choice.branchId === "ENG_VOCABULARY" ? "Unit " + choice.unitNumber + " · Vocabulary"
                                      : choice.branchId === "ENG_GRAMMAR" ? "Grammar · Lesson " + (choice.courseSequenceNumber || choice.lessonNumber)
                                        : choice.branchId === "ENG_GRE" ? "GRE · Checkpoint " + choice.lessonNumber
                                          : choice.branchId === "ENG_STORY" ? "Story · Chapter " + choice.lessonNumber
                                            : choice.unitNumber ? "Unit " + choice.unitNumber : ""}
                                  </p>}
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <span className={"rounded-md px-2 py-1 text-[10px] font-semibold " + (state === "studied" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" : state === "watched_only" ? "bg-primary/10 text-primary" : state === "needs_review" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>{getStudentLessonStateLabel(state)}</span>
                                    {isFrontier && <span className="sf-lesson-frontier-badge rounded-md border border-primary/25 bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">آخر نقطة وصلت لها</span>}
                                    {!reachedInLecture && state === "not_watched" && <span className="text-[10px] text-muted-foreground">لم يصل إليه الشرح بعد أو فاتتك محاضرته</span>}
                                  </div>
                                </div>
                              </div>
                              <label className="block w-full sm:w-[178px]">
                                <span className="sr-only">حالة مذاكرتك: {choice.title}</span>
                                <select
                                  data-testid={"study-lesson-state-" + choice.nodeId}
                                  value={state}
                                  disabled={pending}
                                  onChange={event => updateLessonLearningState.mutate({
                                    subjectId,
                                    branchId: currentBranchId,
                                    nodeId: choice.nodeId,
                                    state: event.target.value as StudentLessonState,
                                  })}
                                  className="h-10 w-full rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
                                >
                                  <option value="not_recorded">لم أحدد الحالة بعد</option>
                                  <option value="not_watched">لم أشاهد الشرح / فاتتني الحصة</option>
                                  <option value="watched_only">شاهدت المحاضرة فقط — لم أذاكرها</option>
                                  <option value="studied">ذاكرت الدرس وفهمته</option>
                                  <option value="needs_review">ذاكرت، لكن أحتاج مراجعة</option>
                                </select>
                              </label>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  )}
                  <div className="border-t border-border/70 pt-4">
                    <AnimatePresence mode="wait" initial={false}>
                      {saveBranchFrontier.isPending ? (
                        <motion.div key="saving" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                          className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/[0.045] p-3 text-sm font-semibold">
                          <motion.span className="size-2.5 rounded-full bg-primary" animate={{ scale: [1, 1.45, 1], opacity: [0.6, 1, 0.6] }} transition={{ duration: 1, repeat: Infinity }} />
                          جارٍ مزامنة موضعك مع موضع المدرس وحفظ التقدم...
                        </motion.div>
                      ) : saveBranchFrontier.isError ? (
                        <motion.div key="error" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                          className="rounded-xl border border-destructive/20 bg-destructive/[0.04] p-3 text-sm font-semibold">
                          تعذّر حفظ التقدم. غيّر أحد الموضعين لإعادة المحاولة.
                        </motion.div>
                      ) : hasStudentFrontierSelection && hasTeacherFrontierSelection ? (
                        <motion.div key="saved" initial={{ opacity: 0, y: 10, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
                          className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.045] p-3">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            <motion.span initial={{ scale: 0.6, rotate: -18 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 240, damping: 14 }}
                              className="flex size-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"><Check className="size-3.5" /></motion.span>
                            تم حفظ موضعك وموضع المدرس تلقائيًا.
                          </div>
                          <p className="mt-1 pr-8 text-xs leading-5 text-muted-foreground">
                            {hasReachedEndOfCurrentBranch
                              ? isEnglishSkillBranch ? "وصلت إلى آخر نقطة في هذا المسار. يمكنك متابعة نوع الدرس الآخر أو العودة إلى الوحدات."
                                : nextVisibleBranch ? "وصلت إلى آخر نقطة في هذا الفرع؛ انتقلنا للفرع التالي. هذا لا يؤكد مذاكرة دروسه."
                                  : "وصلت إلى آخر نقطة في هذا الفرع. راجع حالة مذاكرة كل درس بشكل مستقل."
                              : "يمكنك تعديل أي موضع في أي وقت، وسيُحفظ التحديث تلقائيًا."}
                          </p>
                        </motion.div>
                      ) : (
                        <motion.p key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                          className="text-xs leading-6 text-muted-foreground">اختر موضعك وموضع المدرس، وسيتم الحفظ تلقائيًا دون زر حفظ منفصل.</motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              </AnimatePresence>}
            </>
          )}
        </div>
      </section>



      </div>
    </DashboardLayout>
  );
}


type ChoiceButtonOption = { value: string; label: string; description?: string };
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

function SearchableFrontierPicker({
  testId, label, hint, value, onChange, options, disabled = false, visibleOptionLimit = 6,
  onPrevious, onNext, previousDisabled = false, nextDisabled = false,
}: {
  testId?: string; label: string; hint?: string; value: string; onChange: (value: string) => void;
  options: ChoiceButtonOption[]; disabled?: boolean; visibleOptionLimit?: number;
  onPrevious?: () => void; onNext?: () => void;
  previousDisabled?: boolean; nextDisabled?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [showAllOptions, setShowAllOptions] = useState(false);
  const optionsIdentity = options.length + "::" + (options[0]?.value ?? "") + "::" + (options[options.length - 1]?.value ?? "");
  useEffect(() => {
    setShowAllOptions(false);
    setQuery("");
  }, [optionsIdentity]);
  const normalizedQuery = normalizeFrontierSearch(query);
  const isStatusOption = (option: ChoiceButtonOption) =>
    option.value === "__UNKNOWN__" || option.value === "__NOT_STARTED__";
  const statusOptions = options.filter(isStatusOption);
  const curriculumOptions = options.filter(option => !isStatusOption(option));
  const visibleOptions = normalizedQuery
    ? options.filter(option => normalizeFrontierSearch(option.label + " " + (option.description ?? "")).includes(normalizedQuery))
    : [
        ...statusOptions,
        ...(showAllOptions ? curriculumOptions : curriculumOptions.slice(0, visibleOptionLimit)),
      ];
  const hiddenOptionCount = Math.max(0, curriculumOptions.length - visibleOptionLimit);
  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><p className="text-sm font-bold">{label}</p>{hint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}</div>
        {(onPrevious || onNext) && <div className="flex shrink-0 gap-1">
          {onPrevious && <Button type="button" data-testid={testId ? testId + "-previous" : undefined} size="sm" variant="outline" disabled={disabled || previousDisabled} onClick={onPrevious} className="h-8 rounded-lg px-2 text-[11px]"><ChevronRight className="ml-1 size-3.5" />السابق</Button>}
          {onNext && <Button type="button" data-testid={testId ? testId + "-next" : undefined} size="sm" variant="outline" disabled={disabled || nextDisabled} onClick={onNext} className="h-8 rounded-lg px-2 text-[11px]">التالي<ChevronLeft className="mr-1 size-3.5" /></Button>}
        </div>}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input data-testid={testId ? testId + "-search" : undefined} value={query} onChange={event => setQuery(event.target.value)} disabled={disabled}
          placeholder="ابحث باسم الدرس أو رقمه..." aria-label={"البحث في " + label} className="h-11 rounded-xl pr-9 pl-9 text-xs" />
        {query && <button type="button" aria-label="مسح البحث" onClick={() => setQuery("")}
          className="absolute left-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="size-3.5" /></button>}
      </div>
      <div className="grid max-h-[430px] gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2">
        {visibleOptions.map(option => {
          const selected = value === option.value;
          return <motion.button key={option.value} type="button" data-testid={testId ? testId + "-option-" + option.value : undefined} data-selected={selected ? "true" : "false"} aria-pressed={selected} disabled={disabled}
            layout={!reduceMotion}
            whileTap={reduceMotion ? undefined : { scale: 0.975 }}
            animate={reduceMotion ? undefined : { scale: selected ? 1.012 : 1 }}
            transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 25 }}
            onClick={() => onChange(option.value)}
            className={"flex min-h-14 min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-3 text-right transition disabled:cursor-not-allowed disabled:opacity-50 " + (selected ? "is-selected border-primary bg-primary/10 text-foreground ring-2 ring-primary/10" : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground")}>
            <span className="min-w-0"><span className="block break-words text-sm font-semibold leading-5">{option.label}</span>
              {option.description && <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">{option.description}</span>}</span>
            <span className={"flex size-6 shrink-0 items-center justify-center rounded-full border " + (selected ? "border-primary bg-primary text-primary-foreground" : "border-border text-transparent")}>{selected && <Check className="size-3.5" />}</span>
          </motion.button>;
        })}
      </div>
      {!normalizedQuery && hiddenOptionCount > 0 && !showAllOptions && <Button type="button" data-testid={testId ? testId + "-show-all" : undefined} variant="outline" size="sm" className="w-full rounded-xl text-xs" onClick={() => setShowAllOptions(true)}>إظهار باقي الدروس ({hiddenOptionCount})</Button>}
      {!normalizedQuery && showAllOptions && hiddenOptionCount > 0 && <Button type="button" data-testid={testId ? testId + "-show-less" : undefined} variant="ghost" size="sm" className="w-full rounded-xl text-xs" onClick={() => setShowAllOptions(false)}>عرض خيارات أقل</Button>}
      {!visibleOptions.length && <p className="rounded-xl bg-muted/30 p-3 text-center text-xs text-muted-foreground">لا توجد نتيجة مطابقة في فهرس هذا الفرع.</p>}
      {value && <button type="button" data-testid={testId ? testId + "-clear" : undefined} disabled={disabled} onClick={() => onChange(options.some(option => option.value === "__UNKNOWN__") ? "__UNKNOWN__" : "")}
        className="text-xs font-semibold text-muted-foreground underline underline-offset-4 disabled:opacity-50">إلغاء الاختيار</button>}
    </div>
  );
}
