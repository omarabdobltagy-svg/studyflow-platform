import DashboardLayout from "@/components/DashboardLayout";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { trpc } from "@/lib/trpc";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
  type SIECheckpointChoice,
} from "@shared/sie-catalog";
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
  ArrowLeft,
  BookOpenCheck,
  BookOpenText,
  CircleHelp,
  ExternalLink,
  Gauge,
  Network,
  ShieldAlert,
  Target,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type LearningGap = {
  referenceSource: "teacher" | "school" | "unavailable";
  referenceFrontierId: string | null;
  referenceFrontierTitle: string | null;
  studentFrontierId: string | null;
  studentFrontierTitle: string | null;
  referencePosition: number | null;
  studentPosition: number | null;
  gapCount: number | null;
  aheadCount: number | null;
  status: "calculated" | "student_position_missing" | "reference_missing";
};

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

type LessonNodeView = {
  choice: SIECheckpointChoice;
  index: number;
  canonicalState: CanonicalLessonProgressState;
  blockerReason: string | null;
  homeworkCompleted: boolean;
  examPassed: boolean;
  masteryConfirmed: boolean;
  englishCategoryLabel: string | null;
  isNext: boolean;
};

type BranchView = {
  branchId: string;
  branchTitle: string;
  branchType: string;
  pointLabel: string;
  choices: SIECheckpointChoice[];
  nodes: LessonNodeView[];
  summary: ReturnType<typeof summarizeCanonicalLessonStates>;
  gap: LearningGap | null;
  nextLesson: SIECheckpointChoice | null;
  minutesPerLesson: number | null;
};

function gapLabel(gap: LearningGap | null, pointLabel: string) {
  if (!gap || gap.status !== "calculated" || gap.gapCount === null) {
    return "فجوة غير محسوبة بعد";
  }
  if (gap.gapCount > 0) return `فجوة مرجعية: ${gap.gapCount} ${pointLabel}`;
  if ((gap.aheadCount ?? 0) > 0) return `متقدم بـ ${gap.aheadCount} ${pointLabel}`;
  return "متوافق مع المرجع";
}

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

export default function CurriculumMap() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { openLessonDetail } = useShell();

  const profile = trpc.studentProfile.get.useQuery();
  const learning = trpc.learning.get.useQuery();
  const progressSummary = trpc.progress.summary.useQuery();

  const [subjectId, setSubjectId] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [stateFilter, setStateFilter] = useState<"all" | CanonicalLessonProgressState>("all");

  const subjects = useMemo(
    () =>
      (profile.data?.subjectIds ?? []).filter(
        id => id !== "SECOND_LANGUAGE_G2_BAC_PENDING",
      ),
    [profile.data?.subjectIds],
  );

  useEffect(() => {
    if (!subjectId && subjects.length) setSubjectId(subjects[0]);
  }, [subjectId, subjects]);

  const progressList = trpc.progress.list.useQuery(
    subjectId ? { subjectId } : undefined,
    { enabled: Boolean(subjectId) },
  );

  // Enforce Arabic 4-branch boundaries & English branch ordering via catalog helper
  const branches = useMemo(
    () => (subjectId ? getSIEStudentVisibleBranches(subjectId) : []),
    [subjectId],
  );

  useEffect(() => {
    if (!branches.length) {
      setSelectedBranchId("");
      return;
    }
    if (!branches.some(branch => branch.branchId === selectedBranchId)) {
      setSelectedBranchId(branches[0].branchId);
    }
  }, [branches, selectedBranchId]);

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
          `تم تحديث حالة الدرس إلى «${getCanonicalLessonProgressLabel(updated.state as CanonicalLessonProgressState)}»`,
        );
      }
    },
    onError: error => {
      toast.error(error.message || "تعذّر تحديث حالة الدرس.");
    },
  });

  const selection = (profile.data?.selection ?? {}) as Record<string, any>;
  const subjectProgress = (learning.data?.courseProgress?.[subjectId] ?? {}) as Record<string, any>;
  const branchProgress = (subjectProgress.branches ?? {}) as Record<string, Record<string, any>>;
  const subjectGaps = ((learning.data as any)?.gapByBranch?.[subjectId] ?? {}) as Record<string, LearningGap>;
  const lessonStateRecords = ((learning.data as any)?.lessonStateByBranch?.[subjectId] ?? {}) as Record<
    string,
    { byNode?: Record<string, unknown> }
  >;

  const progressByNode = useMemo(() => {
    const map = new Map<string, ProgressRecordItem>();
    for (const rec of (progressList.data?.records ?? []) as ProgressRecordItem[]) {
      if (!subjectId || rec.subjectId === subjectId) {
        map.set(rec.nodeId, rec);
      }
    }
    return map;
  }, [progressList.data?.records, subjectId]);

  const teacherId =
    (selection.teacherChoices as Record<string, string> | undefined)?.[subjectId] ??
    profile.data?.teacherSelections?.[subjectId];
  const teacher = teacherId && teacherId !== "__SKIP__" ? getSIETeacher(teacherId) : undefined;
  const subject = getSIESubject(subjectId);
  const subjectName = subject?.nameAr || subjectId;

  const branchViews: BranchView[] = useMemo(() => {
    return branches.map(branch => {
      const gap = subjectGaps[branch.branchId] ?? null;
      const saved = branchProgress[branch.branchId] ?? {};
      const rawStates = lessonStateRecords[branch.branchId]?.byNode ?? {};
      const studentFrontierId =
        typeof saved.lastCompletedLessonId === "string"
          ? saved.lastCompletedLessonId
          : "__UNKNOWN__";
      const modelVersion = Number(saved.lessonStateModelVersion ?? 0);

      const nodes: LessonNodeView[] = branch.choices.map((choice, index) => {
        const record = progressByNode.get(choice.nodeId);
        const effectiveLegacy = getEffectiveStudentLessonState({
          choices: branch.choices,
          nodeId: choice.nodeId,
          studentFrontierId,
          lessonStateModelVersion: modelVersion,
          saved: (saved.lessonStates ?? {})[choice.nodeId],
        });
        const canonicalState = resolveCanonicalState({
          record,
          learningLegacyState: rawStates[choice.nodeId],
          effectiveLegacyState: effectiveLegacy,
        });
        const englishCategoryLabel =
          subjectId === "ENG1_G2_BAC"
            ? getEnglishCategoryBadgeLabel(getEnglishLessonCategory(choice))
            : null;
        const isNext =
          !isCanonicalLessonComplete(canonicalState) &&
          typeof gap?.studentPosition === "number" &&
          index === gap.studentPosition;

        return {
          choice,
          index,
          canonicalState,
          blockerReason: record?.blockerReason ?? null,
          homeworkCompleted: Boolean(record?.homeworkCompleted),
          examPassed: Boolean(record?.examPassed),
          masteryConfirmed:
            Boolean(record?.masteryConfirmed) || canonicalState === "confirmed_mastery",
          englishCategoryLabel,
          isNext,
        };
      });

      const summary = summarizeCanonicalLessonStates(
        nodes.map(node => node.canonicalState),
      );
      const nextIndex = gap?.studentPosition;
      const nextLesson =
        typeof nextIndex === "number" &&
        nextIndex >= 0 &&
        nextIndex < branch.choices.length
          ? branch.choices[nextIndex]
          : null;

      return {
        branchId: branch.branchId,
        branchTitle: branch.branchTitle,
        branchType: branch.branchType,
        pointLabel: branch.branchType === "official_section" ? "موضوع" : "درس",
        choices: branch.choices,
        nodes,
        summary,
        gap,
        nextLesson,
        minutesPerLesson: Number.isFinite(Number(saved.estimatedMinutesPerLesson))
          ? Number(saved.estimatedMinutesPerLesson)
          : Number.isFinite(Number(subjectProgress.estimatedMinutesPerLesson))
            ? Number(subjectProgress.estimatedMinutesPerLesson)
            : null,
      };
    });
  }, [
    branches,
    subjectId,
    subjectGaps,
    branchProgress,
    lessonStateRecords,
    progressByNode,
    subjectProgress.estimatedMinutesPerLesson,
  ]);

  const activeBranchView =
    branchViews.find(b => b.branchId === selectedBranchId) ?? branchViews[0] ?? null;

  const subjectOverallSummary = useMemo(() => {
    const allStates = branchViews.flatMap(b =>
      b.nodes.map(n => n.canonicalState),
    );
    return summarizeCanonicalLessonStates(allStates);
  }, [branchViews]);

  const knownGaps = branchViews.filter(
    branch => branch.gap?.status === "calculated" && branch.gap.gapCount !== null,
  );
  const branchesWithGap = knownGaps.filter(
    branch => (branch.gap?.gapCount ?? 0) > 0,
  ).length;
  const priorityBranch =
    knownGaps
      .filter(branch => (branch.gap?.gapCount ?? 0) > 0)
      .sort((a, b) => {
        const ratioA =
          (a.gap?.referencePosition ?? 0) > 0
            ? (a.gap?.gapCount ?? 0) / (a.gap?.referencePosition ?? 1)
            : 0;
        const ratioB =
          (b.gap?.referencePosition ?? 0) > 0
            ? (b.gap?.gapCount ?? 0) / (b.gap?.referencePosition ?? 1)
            : 0;
        return ratioB - ratioA;
      })[0] ?? null;

  const handleOpenLesson = (branch: BranchView, node: LessonNodeView) => {
    openLessonDetail({
      subjectId,
      subjectName,
      branchId: branch.branchId,
      branchName: displayBranchTitle(branch.branchTitle),
      nodeId: node.choice.nodeId,
      lessonTitle: displayCurriculumTitle(node.choice.title),
      teacherId: teacherId && teacherId !== "__SKIP__" ? teacherId : null,
      teacherName: teacher?.nameAr ?? null,
      state: node.canonicalState,
      blockerReason: node.blockerReason,
      homeworkCompleted: node.homeworkCompleted,
      examPassed: node.examPassed,
      masteryConfirmed: node.masteryConfirmed,
      confirmationStatus:
        branch.gap?.referenceSource === "teacher" ? "confirmed" : "estimated",
    });
  };

  const handleInlineStateChange = (
    branchId: string,
    nodeId: string,
    nextState: CanonicalLessonProgressState,
  ) => {
    updateLessonState.mutate({
      subjectId,
      branchId,
      nodeId,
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

  const goToStudy = (branchId = selectedBranchId, lessonId?: string) => {
    const query = new URLSearchParams();
    if (subjectId) query.set("subject", subjectId);
    if (branchId) query.set("branch", branchId);
    if (lessonId) query.set("lesson", lessonId);
    setLocation("/study?" + query.toString());
  };

  return (
    <DashboardLayout
      title="خريطة المنهج التفاعلية"
      description="عرض فوري لحالة كل درس بنظام الحالات السبع القياسي، متزامن مع موضع المدرس وفجوات التراكم."
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => goToStudy(selectedBranchId)}
          className="min-h-[40px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <ExternalLink className="size-3.5 text-[var(--sf-gold)]" />
          فتح صفحة المذاكرة
        </Button>
      }
    >
      <div className="min-w-0 space-y-5" dir="rtl">
        {(profile.isError || learning.isError) && (
          <EmptyStateCard
            tone="danger"
            compact
            title="تعذّر تحميل بعض بيانات المنهج"
            description="لم يتم استبدال البيانات المفقودة بأرقام صفرية. أعد المحاولة بعد التحقق من الاتصال."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void profile.refetch();
                  void learning.refetch();
                }}
              >
                إعادة المحاولة
              </Button>
            }
          />
        )}

        {/* Filter & Subject Bar */}
        <GlassPanel accent="gold" padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                <Network className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--sf-ink-primary)] sm:text-lg">
                  {subjectName || "اختر المادة"}
                </h2>
                <p className="text-xs text-[var(--sf-ink-secondary)]">
                  {teacher?.nameAr
                    ? `المرجع: أ. ${teacher.nameAr}`
                    : "لم يُحدد مدرس لهذه المادة بعد"}
                  {subjectId === "ARB_G2_BAC" &&
                    " · الفروع المعتمدة: النحو، البلاغة، النصوص، التعبير"}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <label className="sr-only" htmlFor="map-subject-select">
                المادة الدراسية
              </label>
              <select
                id="map-subject-select"
                value={subjectId}
                onChange={e => setSubjectId(e.target.value)}
                disabled={profile.isLoading || subjects.length === 0}
                className="min-h-[42px] min-w-[180px] flex-1 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-surface)] px-3 text-xs font-semibold text-[var(--sf-ink-primary)] sm:flex-initial"
              >
                {subjects.map(id => (
                  <option key={id} value={id}>
                    {getSIESubject(id)?.nameAr || id}
                  </option>
                ))}
              </select>

              <div
                className="flex rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1"
                role="group"
                aria-label="طريقة عرض الخريطة"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === "map"}
                  onClick={() => setViewMode("map")}
                  className={
                    "min-h-[34px] rounded-lg px-3 text-xs font-semibold transition " +
                    (viewMode === "map"
                      ? "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                      : "text-[var(--sf-ink-secondary)]")
                  }
                >
                  خريطة المسار
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={
                    "min-h-[34px] rounded-lg px-3 text-xs font-semibold transition " +
                    (viewMode === "list"
                      ? "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                      : "text-[var(--sf-ink-secondary)]")
                  }
                >
                  كل الفروع
                </button>
              </div>
            </div>
          </div>

          {/* 7-State Legend */}
          <div
            className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sf-border-subtle)] pt-3"
            aria-label="دليل الحالات السبع القياسية"
          >
            <button
              type="button"
              onClick={() => setStateFilter("all")}
              className={
                "min-h-[28px] rounded-full border px-2.5 text-[11px] font-bold transition " +
                (stateFilter === "all"
                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]")
              }
            >
              الكل ({subjectOverallSummary.total})
            </button>
            {CANONICAL_LESSON_PROGRESS_STATES.map(state => {
              const active = stateFilter === state;
              return (
                <button
                  key={state}
                  type="button"
                  onClick={() => setStateFilter(active ? "all" : state)}
                  className={
                    "rounded-full transition " +
                    (active ? "ring-2 ring-[var(--sf-gold)]" : "opacity-90 hover:opacity-100")
                  }
                >
                  <StatusBadge size="sm" status={state} />
                </button>
              );
            })}
          </div>
        </GlassPanel>

        {/* Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="إجمالي دروس المادة"
            value={subjectOverallSummary.total}
            hint={`${branches.length} مسارات معتمدة`}
            icon={<BookOpenText className="size-4" />}
            tone="gold"
          />
          <MetricTile
            label="مكتمل وإتقان مؤكد"
            value={
              subjectOverallSummary.completed +
              subjectOverallSummary.confirmedMastery
            }
            hint={`إتقان مؤكد: ${subjectOverallSummary.confirmedMastery}`}
            icon={<BookOpenCheck className="size-4" />}
            tone="completed"
          />
          <MetricTile
            label="متوقف أو بانتظار بوابة"
            value={
              subjectOverallSummary.blocked +
              subjectOverallSummary.awaitingHomework +
              subjectOverallSummary.awaitingExam
            }
            hint={`متوقف: ${subjectOverallSummary.blocked} · واجب/امتحان: ${
              subjectOverallSummary.awaitingHomework +
              subjectOverallSummary.awaitingExam
            }`}
            icon={<ShieldAlert className="size-4" />}
            tone={
              subjectOverallSummary.blocked > 0 ? "danger" : "warning"
            }
          />
          <MetricTile
            label="فروع بها فجوة مرجعية"
            value={branchesWithGap}
            hint={`من أصل ${knownGaps.length} مسار محسوب${
              progressSummary.data ? ` · مسجل كليًا: ${progressSummary.data.persistedRecordCount}` : ""
            }`}
            icon={<Gauge className="size-4" />}
            tone="wine"
          />
        </section>

        {/* Priority Callout */}
        {priorityBranch && (
          <SurfaceCard variant="wine" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="eyebrow">أولوية المذاكرة</p>
                <h3 className="text-sm font-bold text-[var(--sf-ink-primary)] sm:text-base">
                  {displayBranchTitle(priorityBranch.branchTitle)} ·{" "}
                  {gapLabel(priorityBranch.gap, priorityBranch.pointLabel)}
                </h3>
                {priorityBranch.nextLesson && (
                  <p className="text-xs text-[var(--sf-ink-secondary)]">
                    الخطوة التالية: {displayCurriculumTitle(priorityBranch.nextLesson.title)}
                  </p>
                )}
              </div>
              <Button
                type="button"
                onClick={() =>
                  goToStudy(priorityBranch.branchId, priorityBranch.nextLesson?.nodeId)
                }
                className="sf-btn-gold min-h-[40px] gap-2 rounded-xl text-xs"
              >
                فتح نقطة البداية
                <ArrowLeft className="size-4" />
              </Button>
            </div>
          </SurfaceCard>
        )}

        {profile.isLoading || learning.isLoading ? (
          <RouteSkeleton variant="cards" cards={3} />
        ) : !profile.isLoading && subject && !subject.curriculumAvailable && branches.length === 0 ? (
          <EmptyStateCard
            icon={<CircleHelp className="size-6" />}
            title="فهرس هذه المادة غير محمّل بعد"
            description={
              subject.note ||
              "لا تتوفر نقاط منهج موثقة لهذه المادة في نسخة الفهرس الحالية، ولن يتم اختراع دروس."
            }
          />
        ) : branches.length === 0 ? (
          <EmptyStateCard
            title="لا توجد فروع موثقة لهذه المادة"
            description="اختر مادة أخرى أو أكمل إعداد ملفك الدراسي."
          />
        ) : viewMode === "map" && activeBranchView ? (
          /* Pure-DOM/SVG Interactive Map Canvas */
          <section className="sf-map-canvas space-y-4 p-4 sm:p-6">
            <SectionHeader
              eyebrow="خريطة المسار التفاعلية (بدون WebGL)"
              title={displayBranchTitle(activeBranchView.branchTitle)}
              description="انقر على أي عقدة درس لفتح لوحة التفاصيل الكاملة، أو حدّث الحالة السبعية مباشرة."
              badge={
                <span className="sf-gold-pill">
                  {activeBranchView.choices.length} {activeBranchView.pointLabel}
                </span>
              }
            />

            {/* Branch Switcher */}
            {branchViews.length > 1 && (
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="فروع المادة">
                {branchViews.map(branch => {
                  const active = branch.branchId === activeBranchView.branchId;
                  return (
                    <button
                      key={branch.branchId}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedBranchId(branch.branchId)}
                      className={
                        "min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-bold transition " +
                        (active
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                      }
                    >
                      {displayBranchTitle(branch.branchTitle)} (
                      {branch.summary.completed + branch.summary.confirmedMastery}/
                      {branch.summary.total})
                    </button>
                  );
                })}
              </div>
            )}

            {/* SVG-Connected Pure DOM Node Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activeBranchView.nodes
                .filter(
                  node =>
                    stateFilter === "all" || node.canonicalState === stateFilter,
                )
                .map((node, idx, arr) => {
                  const isMastered = node.canonicalState === "confirmed_mastery";
                  const isCompleted = node.canonicalState === "completed";
                  const isBlocked = node.canonicalState === "blocked";
                  const isPending =
                    updateLessonState.isPending &&
                    updateLessonState.variables?.nodeId === node.choice.nodeId;

                  return (
                    <article
                      key={node.choice.nodeId}
                      className={
                        "relative flex min-w-0 flex-col justify-between gap-3 rounded-2xl border p-3.5 transition " +
                        (isMastered
                          ? "border-[var(--sf-state-mastery-border)] bg-[var(--sf-state-mastery-subtle)]"
                          : isCompleted
                            ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-bg-elevated)]"
                            : isBlocked
                              ? "border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)]"
                              : node.isNext
                                ? "border-[var(--sf-gold)] bg-[var(--sf-bg-surface)] ring-1 ring-[var(--sf-gold-border)]"
                                : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]")
                      }
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenLesson(activeBranchView, node)}
                        className="w-full min-w-0 text-right focus-visible:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="num flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] text-xs font-bold text-[var(--sf-gold-bright)]">
                              {node.index + 1}
                            </span>
                            <div className="min-w-0">
                              {node.choice.unitTitle && (
                                <p className="truncate text-[10px] text-[var(--sf-ink-muted)]">
                                  {displayCurriculumTitle(node.choice.unitTitle)}
                                </p>
                              )}
                              <h4 className="break-words text-sm font-bold text-[var(--sf-ink-primary)]">
                                {displayCurriculumTitle(node.choice.title)}
                              </h4>
                            </div>
                          </div>
                          <StatusBadge size="sm" status={node.canonicalState} />
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {node.englishCategoryLabel && (
                            <span className="sf-gold-pill text-[10px]">
                              {node.englishCategoryLabel}
                            </span>
                          )}
                          {node.isNext && (
                            <span className="sf-wine-badge text-[10px]">
                              <Target className="size-3" />
                              الخطوة التالية
                            </span>
                          )}
                          {node.blockerReason && (
                            <span className="text-[11px] text-[var(--sf-state-danger)]">
                              سبب التوقف: {node.blockerReason}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Inline Quick 7-State Selector */}
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-2.5">
                        <label className="min-w-0 flex-1">
                          <span className="sr-only">
                            تحديث حالة {node.choice.title}
                          </span>
                          <select
                            value={node.canonicalState}
                            disabled={isPending}
                            onChange={e =>
                              handleInlineStateChange(
                                activeBranchView.branchId,
                                node.choice.nodeId,
                                e.target.value as CanonicalLessonProgressState,
                              )
                            }
                            className="min-h-[36px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 text-[11px] font-semibold text-[var(--sf-ink-primary)]"
                          >
                            {CANONICAL_LESSON_PROGRESS_STATES.map(state => (
                              <option key={state} value={state}>
                                {getCanonicalLessonProgressLabel(state)}
                              </option>
                            ))}
                          </select>
                        </label>
                        {idx < arr.length - 1 && (
                          <svg
                            width="20"
                            height="12"
                            viewBox="0 0 20 12"
                            aria-hidden="true"
                            className="shrink-0 text-[var(--sf-gold-muted)]"
                          >
                            <path
                              d="M19 6H3M7 2L3 6l4 4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>
        ) : (
          /* All Branches List View */
          <section className="grid gap-4 xl:grid-cols-2">
            {branchViews.map(branch => {
              const completedCount =
                branch.summary.completed + branch.summary.confirmedMastery;
              const pct = branch.choices.length
                ? Math.round((completedCount / branch.choices.length) * 100)
                : 0;
              const visibleNodes = branch.nodes.filter(
                n => stateFilter === "all" || n.canonicalState === stateFilter,
              );

              return (
                <SurfaceCard key={branch.branchId} padding="md" className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                        {displayBranchTitle(branch.branchTitle)}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--sf-ink-secondary)]">
                        {completedCount} من {branch.choices.length} مكتمل ({pct}%) ·{" "}
                        {gapLabel(branch.gap, branch.pointLabel)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => goToStudy(branch.branchId)}
                      className="min-h-[36px] rounded-xl text-xs"
                    >
                      تحديث في صفحة المذاكرة
                    </Button>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-[var(--sf-bg-base)]">
                    <div
                      className="h-full rounded-full bg-[var(--sf-gold)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="space-y-2">
                    {visibleNodes.map(node => {
                      const isPending =
                        updateLessonState.isPending &&
                        updateLessonState.variables?.nodeId === node.choice.nodeId;
                      return (
                        <div
                          key={node.choice.nodeId}
                          className="flex flex-col gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenLesson(branch, node)}
                            className="min-w-0 flex-1 text-right"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num text-[11px] font-bold text-[var(--sf-gold)]">
                                #{node.index + 1}
                              </span>
                              <span className="break-words text-xs font-bold text-[var(--sf-ink-primary)]">
                                {displayCurriculumTitle(node.choice.title)}
                              </span>
                              <StatusBadge size="sm" status={node.canonicalState} />
                              {node.englishCategoryLabel && (
                                <span className="sf-gold-pill text-[10px]">
                                  {node.englishCategoryLabel}
                                </span>
                              )}
                            </div>
                          </button>

                          <select
                            aria-label={`حالة ${node.choice.title}`}
                            value={node.canonicalState}
                            disabled={isPending}
                            onChange={e =>
                              handleInlineStateChange(
                                branch.branchId,
                                node.choice.nodeId,
                                e.target.value as CanonicalLessonProgressState,
                              )
                            }
                            className="min-h-[36px] w-full shrink-0 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 text-[11px] font-semibold text-[var(--sf-ink-primary)] sm:w-44"
                          >
                            {CANONICAL_LESSON_PROGRESS_STATES.map(state => (
                              <option key={state} value={state}>
                                {getCanonicalLessonProgressLabel(state)}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </SurfaceCard>
              );
            })}
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}
