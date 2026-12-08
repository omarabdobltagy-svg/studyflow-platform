import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import MonthlyExamScopeManager from "@/components/MonthlyExamScopeManager";
import QueryErrorNotice from "@/components/QueryErrorNotice";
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
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { useServerClock } from "@/lib/server-clock";
import {
  getPlannerTeacherSessions,
  groupPlannerTeacherSessions,
} from "@/lib/teacher-sessions";
import { trpc } from "@/lib/trpc";
import {
  CAIRO_BAC_EXAM_CALENDAR_NOTICE,
  getCairoMonthlyExamCompletionKey,
  getCairoSecondYearBaccalaureateExams,
} from "@shared/cairo-baccalaureate-exam-calendar";
import {
  formatTime12Hour,
  getCalendarDaysBetween,
  getDateKeyInTimeZone,
} from "@shared/date-time";
import { getMonthlyExamScopeRecord } from "@shared/monthly-exam-scope";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
  SIE_CATALOG_META,
} from "@shared/sie-catalog";
import {
  getEffectiveStudentLessonState,
  isCanonicalLessonComplete,
  isCanonicalLessonProgressState,
  isStudentLessonState,
  toCanonicalLessonProgressState,
  toLegacyStudentLessonState,
  type CanonicalLessonProgressState,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Flag,
  GraduationCap,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";

type ExamEntry = {
  key: string;
  subjectId: string | null;
  title: string;
  date: string;
  dayName?: string;
  status: "confirmed" | "estimated";
  sourceLabel: string;
  daysUntil: number;
};

type ScopedLessonStatus = {
  subjectId: string;
  subjectName: string;
  branchId: string;
  branchTitle: string;
  nodeId: string;
  title: string;
  englishCategoryLabel?: string;
  state: CanonicalLessonProgressState;
  blockerReason: string | null;
  homeworkCompleted: boolean;
  examPassed: boolean;
  masteryConfirmed: boolean;
};

export default function ExamsAndTeachers() {
  const { now: serverNow } = useServerClock();
  const { openLessonDetail } = useShell();
  const utils = trpc.useUtils();

  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: true,
  });
  const subjectIds = useMemo(() => profile.data?.subjectIds ?? [], [profile.data?.subjectIds]);

  const learning = trpc.learning.get.useQuery(undefined, {
    staleTime: 15_000,
    enabled: subjectIds.length > 0,
  });
  const progressQuery = trpc.progress.list.useQuery(undefined, {
    staleTime: 15_000,
    enabled: subjectIds.length > 0,
  });
  const calendarQuery = trpc.calendar.list.useQuery(
    { timeZone: "Africa/Cairo" },
    { staleTime: 30_000 },
  );
  const dueFollowupsQuery = trpc.teacherClassFollowups.due.useQuery(undefined, {
    staleTime: 10_000,
    refetchOnWindowFocus: true,
  });

  const todayDateObj = serverNow ?? new Date();
  const todayCairo = getDateKeyInTimeZone(todayDateObj, "Africa/Cairo");

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [customExamDate, setCustomExamDate] = useState<string>(todayCairo);

  // Followup inline state
  const [followupBranchesByKey, setFollowupBranchesByKey] = useState<Record<string, string[]>>({});
  const [followupFrontiersByKey, setFollowupFrontiersByKey] = useState<
    Record<string, Record<string, string>>
  >({});
  const [busyFollowupKey, setBusyFollowupKey] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectIds.length) {
      setSelectedSubjectId("");
      return;
    }
    if (!subjectIds.includes(selectedSubjectId)) {
      setSelectedSubjectId(subjectIds[0]);
    }
  }, [subjectIds, selectedSubjectId]);

  const activeSubjectId = selectedSubjectId || subjectIds[0] || "";
  const systemId =
    profile.data?.educationSystem === "general_secondary"
      ? "EG_GENERAL_SECONDARY"
      : "EG_BACCALAUREATE";
  const gradeYear = profile.data?.gradeYear?.trim() || SIE_CATALOG_META.gradeYear;

  const teacherDirectoryQuery = trpc.teacherDirectory.list.useQuery(
    {
      subjectId: activeSubjectId,
      systemId,
      gradeYear,
    },
    {
      enabled: Boolean(activeSubjectId && getSIESubject(activeSubjectId)),
      staleTime: 30_000,
    },
  );

  const completeFollowup = trpc.teacherClassFollowups.complete.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.teacherClassFollowups.due.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.calendar.list.invalidate(),
        utils.studentProfile.get.invalidate(),
      ]);
      setBusyFollowupKey(null);
      toast.success("تم تسجيل متابعة الحصة وتحديث مرجع المدرس.");
    },
    onError: error => {
      setBusyFollowupKey(null);
      toast.error(error.message || "تعذّر تسجيل متابعة الحصة.");
    },
  });

  const snoozeFollowup = trpc.teacherClassFollowups.snooze.useMutation({
    onSuccess: async () => {
      await utils.teacherClassFollowups.due.invalidate();
      setBusyFollowupKey(null);
      toast.success("تم تأجيل المتابعة 4 ساعات.");
    },
    onError: error => {
      setBusyFollowupKey(null);
      toast.error(error.message || "تعذّر تأجيل المتابعة.");
    },
  });

  const selection = (profile.data?.selection ?? {}) as Record<string, any>;
  const teacherChoices = (selection.teacherChoices ?? profile.data?.teacherSelections ?? {}) as Record<
    string,
    string
  >;
  const customTeacherNames = (selection.customTeacherNames ?? {}) as Record<string, string>;
  const unfixedScheduleSet = useMemo(
    () =>
      new Set<string>([
        ...(Array.isArray(selection.teacherScheduleUnfixedSubjectIds)
          ? selection.teacherScheduleUnfixedSubjectIds
          : []),
        ...Object.entries((selection.teacherScheduleUnfixed ?? {}) as Record<string, boolean>)
          .filter(([, value]) => Boolean(value))
          .map(([id]) => id),
      ]),
    [selection],
  );

  // Combine Cairo proposed exams + explicit calendar exam events
  const allExams = useMemo<ExamEntry[]>(() => {
    const completions = (selection.monthlyExamCompletions ?? {}) as Record<string, unknown>;
    const cairoExams: ExamEntry[] = getCairoSecondYearBaccalaureateExams(profile.data)
      .filter(
        exam =>
          exam.date >= todayCairo &&
          !completions[getCairoMonthlyExamCompletionKey(exam.subjectId, exam.date)],
      )
      .map(exam => ({
        key: `cairo::${exam.subjectId}::${exam.date}`,
        subjectId: exam.subjectId,
        title: exam.subjectName,
        date: exam.date,
        dayName: exam.dayName,
        status: exam.schoolConfirmed ? "confirmed" : "estimated",
        sourceLabel: exam.schoolConfirmed
          ? "تأكيد المدرسة"
          : CAIRO_BAC_EXAM_CALENDAR_NOTICE.sourceLabel,
        daysUntil: Math.max(0, getCalendarDaysBetween(todayCairo, exam.date)),
      }));

    const calendarExams: ExamEntry[] = (calendarQuery.data ?? []).flatMap(event => {
      if (event.source && event.source !== "event") return [];
      const title = String(event.title ?? "").trim();
      if (!title || !/امتحان|اختبار|\bexam\b/i.test(title)) return [];
      const startAt = event.startAt instanceof Date ? event.startAt : new Date(String(event.startAt));
      if (!Number.isFinite(startAt.getTime())) return [];
      const dateKey = getDateKeyInTimeZone(startAt, "Africa/Cairo");
      if (dateKey < todayCairo) return [];
      return [
        {
          key: `cal::${event.id}`,
          subjectId: null,
          title,
          date: dateKey,
          status: "confirmed" as const,
          sourceLabel: "موعد مضاف في التقويم",
          daysUntil: Math.max(0, getCalendarDaysBetween(todayCairo, dateKey)),
        },
      ];
    });

    return [...calendarExams, ...cairoExams].sort((a, b) => a.date.localeCompare(b.date));
  }, [profile.data, selection.monthlyExamCompletions, todayCairo, calendarQuery.data]);

  const activeSubjectExam = useMemo(
    () => allExams.find(exam => exam.subjectId === activeSubjectId) ?? null,
    [allExams, activeSubjectId],
  );
  const scopeExamDate = activeSubjectExam?.date ?? customExamDate;

  const dbProgressMap = useMemo(() => {
    const map = new Map<string, Record<string, any>>();
    for (const record of progressQuery.data?.records ?? []) {
      map.set(`${record.subjectId}::${record.nodeId}`, record);
    }
    return map;
  }, [progressQuery.data?.records]);

  // Compute real canonical lesson states and exam-scope gaps for the active subject
  const activeSubjectLessons = useMemo<ScopedLessonStatus[]>(() => {
    if (!activeSubjectId) return [];
    const subjectName = getSIESubject(activeSubjectId)?.nameAr ?? activeSubjectId;
    const visibleBranches = getSIEStudentVisibleBranches(activeSubjectId);
    const courseProgress = (selection.learningCourseProgress ?? {}) as Record<string, any>;
    const subjectProgress = (courseProgress[activeSubjectId] ?? {}) as Record<string, any>;
    const branchRecords = (subjectProgress.branches ?? {}) as Record<string, Record<string, any>>;
    const subjectLessonProgress = (selection.subjectLessonProgress ?? {}) as Record<string, any>;
    const sq3rProgress = (selection.sq3rProgress ?? {}) as Record<string, any>;
    const sq3rSubject = {
      ...(subjectLessonProgress[activeSubjectId] ?? {}),
      ...(sq3rProgress[activeSubjectId] ?? {}),
    } as Record<string, any>;
    const gaps = ((learning.data as any)?.gapByBranch?.[activeSubjectId] ?? {}) as Record<
      string,
      any
    >;
    const isEnglish = activeSubjectId === "ENG1_G2_BAC" || activeSubjectId === "ENG1_G2_GENERAL";

    const list: ScopedLessonStatus[] = [];
    for (const branch of visibleBranches) {
      const savedBranch = branchRecords[branch.branchId] ?? {};
      const savedLessonStates = (savedBranch.lessonStates ?? {}) as Record<string, Record<string, any>>;
      const gap = gaps[branch.branchId];
      const studentFrontierId =
        typeof gap?.studentFrontierId === "string"
          ? gap.studentFrontierId
          : typeof savedBranch.lastCompletedLessonId === "string"
            ? savedBranch.lastCompletedLessonId
            : "__UNKNOWN__";
      const modelVersion = Number(savedBranch.lessonStateModelVersion ?? 0);

      for (const choice of branch.choices) {
        const dbRecord = dbProgressMap.get(`${activeSubjectId}::${choice.nodeId}`);
        const savedNode = savedLessonStates[choice.nodeId] ?? {};
        const sq3rNode = sq3rSubject[choice.nodeId] ?? {};
        const sq3rCompleted =
          Array.isArray(sq3rNode.completedSteps) && new Set(sq3rNode.completedSteps).size === 5;

        const legacyState: StudentLessonState =
          dbRecord?.legacyState && isStudentLessonState(dbRecord.legacyState)
            ? dbRecord.legacyState
            : dbRecord && isCanonicalLessonProgressState(dbRecord.state)
              ? toLegacyStudentLessonState(dbRecord.state)
              : isStudentLessonState(savedNode.state)
                ? savedNode.state
                : sq3rCompleted
                  ? "studied"
                  : getEffectiveStudentLessonState({
                      choices: branch.choices,
                      nodeId: choice.nodeId,
                      studentFrontierId,
                      lessonStateModelVersion: modelVersion,
                      saved: savedNode,
                    });

        const blockerReason =
          (typeof dbRecord?.blockerReason === "string" && dbRecord.blockerReason.trim()
            ? dbRecord.blockerReason.trim()
            : null) ??
          (typeof savedNode.blockerReason === "string" && savedNode.blockerReason.trim()
            ? savedNode.blockerReason.trim()
            : null);

        const homeworkCompleted = Boolean(dbRecord?.homeworkCompleted ?? savedNode.homeworkCompleted);
        const examPassed = Boolean(dbRecord?.examPassed ?? savedNode.examPassed);
        const masteryConfirmed = Boolean(dbRecord?.masteryConfirmed ?? savedNode.masteryConfirmed);

        const canonicalState: CanonicalLessonProgressState =
          dbRecord && isCanonicalLessonProgressState(dbRecord.state)
            ? dbRecord.state
            : isCanonicalLessonProgressState(savedNode.canonicalState)
              ? savedNode.canonicalState
              : toCanonicalLessonProgressState({
                  legacyState,
                  homeworkCompleted,
                  examPassed,
                  masteryConfirmed,
                  blocked: dbRecord?.state === "blocked" || Boolean(blockerReason) || savedNode.blocked === true,
                  blockerReason,
                  awaitingHomework:
                    dbRecord?.state === "awaiting_homework" || savedNode.awaitingHomework === true,
                  awaitingExam: dbRecord?.state === "awaiting_exam" || savedNode.awaitingExam === true,
                });

        list.push({
          subjectId: activeSubjectId,
          subjectName,
          branchId: branch.branchId,
          branchTitle: displayBranchTitle(branch.branchTitle),
          nodeId: choice.nodeId,
          title: isEnglish ? choice.title : displayCurriculumTitle(choice.title),
          englishCategoryLabel: isEnglish
            ? getEnglishCategoryBadgeLabel(getEnglishLessonCategory(choice))
            : undefined,
          state: canonicalState,
          blockerReason,
          homeworkCompleted,
          examPassed,
          masteryConfirmed,
        });
      }
    }
    return list;
  }, [activeSubjectId, selection, learning.data, dbProgressMap]);

  const activeSavedScope = useMemo(
    () =>
      activeSubjectId
        ? getMonthlyExamScopeRecord(
            (selection.monthlyExamScopes ?? {}) as Record<string, unknown>,
            activeSubjectId,
            scopeExamDate,
          )
        : null,
    [selection.monthlyExamScopes, activeSubjectId, scopeExamDate],
  );

  const scopeGapAnalysis = useMemo(() => {
    if (!activeSavedScope) {
      const incompleteAll = activeSubjectLessons.filter(l => !isCanonicalLessonComplete(l.state));
      return {
        hasExplicitScope: false as const,
        includedCount: 0,
        completedCount: 0,
        remainingLessons: incompleteAll,
      };
    }
    const includedSet = new Set(activeSavedScope.includedNodeIds);
    const scopedLessons = activeSubjectLessons.filter(l => includedSet.has(l.nodeId));
    const completedCount = scopedLessons.filter(l => isCanonicalLessonComplete(l.state)).length;
    const remainingLessons = scopedLessons.filter(l => !isCanonicalLessonComplete(l.state));
    return {
      hasExplicitScope: true as const,
      includedCount: scopedLessons.length,
      completedCount,
      remainingLessons,
    };
  }, [activeSavedScope, activeSubjectLessons]);

  const teacherSessionGroups = useMemo(() => {
    const sessions = getPlannerTeacherSessions(profile.data, todayDateObj);
    return groupPlannerTeacherSessions(sessions);
  }, [profile.data, todayDateObj]);

  const dueFollowups = dueFollowupsQuery.data ?? [];
  const selectedTeacherId = teacherChoices[activeSubjectId] ?? null;
  const selectedTeacherMeta = selectedTeacherId ? getSIETeacher(selectedTeacherId) : undefined;
  const selectedTeacherName =
    selectedTeacherMeta?.nameAr ?? customTeacherNames[activeSubjectId] ?? null;

  const toggleFollowupBranch = (key: string, branchId: string, checked: boolean) => {
    setFollowupBranchesByKey(prev => {
      const current = prev[key] ?? [];
      const next = checked
        ? [...new Set([...current, branchId])]
        : current.filter(id => id !== branchId);
      return { ...prev, [key]: next };
    });
  };

  return (
    <DashboardLayout
      title="الامتحانات وجداول المدرسين"
      description="مركز موحّد لإدارة نطاقات الامتحانات، والمواعيد المؤكدة مقابل التقديرية، ومتابعات حصص المدرسين."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/planner"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] px-3 text-xs font-bold text-foreground hover:border-[var(--sf-gold)]"
          >
            العودة للخطة اليومية
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      }
    >
      <div className="space-y-6 pb-8" data-testid="exams-teachers-page">
        {profile.isError && (
          <QueryErrorNotice onRetry={() => void profile.refetch()} label="تعذّر تحميل ملفك الدراسي." />
        )}

        {/* Top Summary Strip */}
        <GlassPanel accent="wine" intensity="strong" padding="lg" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1.5">
              <span className="eyebrow block">الاستعداد والالتزامات الزمنية</span>
              <h1 className="text-lg font-extrabold text-foreground sm:text-2xl">
                الامتحانات وجداول المدرسين
              </h1>
              <p className="max-w-3xl text-xs leading-6 text-muted-foreground sm:text-sm">
                نميّز بوضوح بين المواعيد المؤكدة والمقترحة، ونقارن نطاق الامتحان المحدد بالدروس المتبقية دون افتراض جاهزية أو موضوعات غير مسجلة.
              </p>
            </div>
            <ConfirmationBadge
              status="estimated"
              sourceNote={`${CAIRO_BAC_EXAM_CALENDAR_NOTICE.sourceLabel} · ${CAIRO_BAC_EXAM_CALENDAR_NOTICE.schoolName}`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricTile
              label="امتحانات قادمة"
              value={allExams.length}
              hint={
                allExams[0]
                  ? `الأقرب: ${allExams[0].title} (${allExams[0].daysUntil} يوم)`
                  : "لا توجد مواعيد مسجلة"
              }
              tone="wine"
              icon={<Flag className="size-4" />}
              loading={profile.isLoading || calendarQuery.isLoading}
            />
            <MetricTile
              label="دروس متبقية للنطاق"
              value={
                scopeGapAnalysis.hasExplicitScope
                  ? scopeGapAnalysis.remainingLessons.length
                  : "—"
              }
              hint={
                scopeGapAnalysis.hasExplicitScope
                  ? `من أصل ${scopeGapAnalysis.includedCount.toLocaleString("ar-EG")} درس داخل النطاق`
                  : "حدّد نطاق المادة أولًا"
              }
              tone="warning"
              icon={<BookOpenCheck className="size-4" />}
              loading={learning.isLoading || progressQuery.isLoading}
            />
            <MetricTile
              label="متابعات حصص مستحقة"
              value={dueFollowups.length}
              hint="بانتظار تسجيل ما تم شرحه"
              tone="gold"
              icon={<Clock3 className="size-4" />}
              loading={dueFollowupsQuery.isLoading}
            />
            <MetricTile
              label="جداول المدرسين"
              value={teacherSessionGroups.length}
              hint="مواد لها مواعيد أسبوعية"
              tone="completed"
              icon={<CalendarClock className="size-4" />}
              loading={profile.isLoading}
            />
          </div>
        </GlassPanel>

        {/* Section 1: Confirmed vs Estimated Exam Calendar */}
        <SurfaceCard variant="elevated" padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="جدول الامتحانات"
            title="المواعيد المؤكدة مقابل المواعيد التقديرية"
            description="الجدول المقترح من مديرية القاهرة يظهر كموعد تقديري حتى يؤكده جدول مدرستك أو تضيفه بنفسك إلى التقويم."
          />

          {profile.isLoading ? (
            <RouteSkeleton />
          ) : allExams.length === 0 ? (
            <EmptyStateCard
              compact
              title="لا توجد مواعيد امتحانات قادمة حاليًا"
              description="أضف موعد الامتحان من صفحة التقويم ليظهر هنا ويُربط بنطاق المراجعة."
              action={
                <a href="/calendar" className="sf-btn-gold inline-flex items-center gap-2 text-xs">
                  فتح التقويم
                </a>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allExams.map(exam => {
                const isSelected = exam.subjectId && exam.subjectId === activeSubjectId;
                return (
                  <article
                    key={exam.key}
                    className={
                      "flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition-colors " +
                      (isSelected
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]/25"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]")
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="block truncate text-sm font-bold text-foreground">
                          {exam.title}
                        </strong>
                        <small className="block text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat("ar-EG", {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            timeZone: "Africa/Cairo",
                          }).format(new Date(exam.date + "T12:00:00"))}
                        </small>
                      </div>
                      <ConfirmationBadge
                        status={exam.status}
                        sourceNote={exam.sourceLabel}
                        size="sm"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-2">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {exam.daysUntil === 0
                          ? "اليوم"
                          : exam.daysUntil === 1
                            ? "غدًا"
                            : `بعد ${exam.daysUntil.toLocaleString("ar-EG")} يوم`}
                        {" · "}
                        {exam.sourceLabel}
                      </span>
                      {exam.subjectId && (
                        <button
                          type="button"
                          onClick={() => setSelectedSubjectId(exam.subjectId!)}
                          className="text-[11px] font-bold text-[var(--sf-gold)] hover:underline"
                        >
                          إدارة النطاق
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Section 2: Monthly Exam Scope Manager + Scope vs Progress Gap */}
        <SurfaceCard variant="gold" padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="نطاق الامتحان والفجوات الفعلية"
            title="تحديد نطاق الامتحان ومقارنته بتقدمك"
            description="حدّد الدروس الداخلة في امتحان المادة؛ لا نخمّن موضوعات الامتحان من موضع المدرس ولا نحسب نسب جاهزية وهمية."
          />

          {subjectIds.length > 0 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="اختر المادة">
                {subjectIds.map(id => {
                  const isSelected = id === activeSubjectId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedSubjectId(id)}
                      aria-pressed={isSelected}
                      className={
                        "min-h-9 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors " +
                        (isSelected
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground hover:text-foreground")
                      }
                    >
                      {getSIESubject(id)?.nameAr ?? id}
                    </button>
                  );
                })}
              </div>

              {!activeSubjectExam && (
                <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <span>تاريخ الامتحان المستهدف:</span>
                  <input
                    type="date"
                    value={customExamDate}
                    min={todayCairo}
                    onChange={e => e.target.value && setCustomExamDate(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-background px-2.5 text-xs text-foreground"
                  />
                </label>
              )}
            </div>
          )}

          {activeSubjectId ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
                <MonthlyExamScopeManager
                  subjectId={activeSubjectId}
                  examDate={scopeExamDate}
                  selection={selection}
                />
              </div>

              <div className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="eyebrow block">تحليل الفجوة قبل الامتحان</span>
                    <h3 className="text-sm font-bold text-foreground">
                      {scopeGapAnalysis.hasExplicitScope
                        ? `${scopeGapAnalysis.remainingLessons.length.toLocaleString("ar-EG")} من ${scopeGapAnalysis.includedCount.toLocaleString("ar-EG")} درس في النطاق لم تكتمل`
                        : "نطاق الامتحان غير محدد بعد"}
                    </h3>
                  </div>
                  <ConfirmationBadge
                    status={activeSubjectExam?.status ?? "estimated"}
                    label={
                      activeSubjectExam
                        ? activeSubjectExam.status === "confirmed"
                          ? "موعد مؤكد"
                          : "موعد تقديري"
                        : "تاريخ مخصص"
                    }
                    size="sm"
                  />
                </div>

                {!scopeGapAnalysis.hasExplicitScope ? (
                  <div className="rounded-xl border border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)]/40 p-3 text-xs leading-6 text-foreground">
                    <AlertTriangle className="ml-1.5 inline size-4 text-[var(--sf-state-warning)]" />
                    لم تحدد الدروس الداخلة في الامتحان بعد؛ لذلك نعرض أدناه الدروس غير المكتملة في المادة دون افتراض أنها كلّها مطلوبة في هذا الامتحان.
                  </div>
                ) : scopeGapAnalysis.remainingLessons.length === 0 ? (
                  <div className="rounded-xl border border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)]/40 p-3 text-xs leading-6 text-foreground">
                    <CheckCircle2 className="ml-1.5 inline size-4 text-[var(--sf-state-completed)]" />
                    جميع الدروس المحددة داخل نطاق هذا الامتحان مكتملة أو مؤكدة الإتقان.
                  </div>
                ) : null}

                {scopeGapAnalysis.remainingLessons.length > 0 && (
                  <ul className="max-h-72 space-y-2 overflow-y-auto pl-1">
                    {scopeGapAnalysis.remainingLessons.slice(0, 12).map(lesson => (
                      <li
                        key={`${lesson.branchId}::${lesson.nodeId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            openLessonDetail({
                              subjectId: lesson.subjectId,
                              subjectName: lesson.subjectName,
                              branchId: lesson.branchId,
                              branchName: lesson.branchTitle,
                              nodeId: lesson.nodeId,
                              lessonTitle: lesson.title,
                              teacherId: selectedTeacherId,
                              teacherName: selectedTeacherName,
                              state: lesson.state,
                              blockerReason: lesson.blockerReason,
                              homeworkCompleted: lesson.homeworkCompleted,
                              examPassed: lesson.examPassed,
                              masteryConfirmed: lesson.masteryConfirmed,
                              confirmationStatus: activeSubjectExam?.status ?? "estimated",
                            })
                          }
                          className="min-w-0 flex-1 text-right hover:text-[var(--sf-gold-bright)]"
                        >
                          <strong className="block truncate text-xs font-bold text-foreground">
                            {lesson.title}
                          </strong>
                          <small className="block truncate text-[11px] text-muted-foreground">
                            {lesson.branchTitle}
                            {lesson.englishCategoryLabel ? ` · ${lesson.englishCategoryLabel}` : ""}
                          </small>
                        </button>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={lesson.state} size="sm" />
                          <a
                            href={`/reviews?subjectId=${encodeURIComponent(lesson.subjectId)}&branchId=${encodeURIComponent(lesson.branchId)}&nodeId=${encodeURIComponent(lesson.nodeId)}`}
                            className="inline-flex min-h-7 items-center rounded-lg border border-[var(--sf-border-default)] px-2 text-[10px] font-bold text-muted-foreground hover:border-[var(--sf-gold-border)] hover:text-foreground"
                          >
                            مراجعة
                          </a>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <EmptyStateCard
              compact
              title="اختر موادك أولًا"
              description="بعد تحديد المواد في الملف الدراسي يمكنك ضبط نطاق الامتحان لكل مادة."
            />
          )}
        </SurfaceCard>

        {/* Section 3: Teacher Class Schedule Followups + Weekly Schedules */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SurfaceCard variant="elevated" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="متابعة الحصص المستحقة"
              title="تسجيل ما تم شرحه في حصص المدرسين"
              description="بعد انتهاء موعد الحصة، سجّل الفروع وآخر درس وصل إليه المدرس ليُحدّث المرجع تلقائيًا."
              badge={
                <span className="sf-gold-pill num">
                  {dueFollowups.length.toLocaleString("ar-EG")} مستحقة
                </span>
              }
            />

            {dueFollowupsQuery.isLoading ? (
              <RouteSkeleton />
            ) : dueFollowups.length === 0 ? (
              <EmptyStateCard
                compact
                title="لا توجد حصص تنتظر متابعتك الآن"
                description="عندما ينتهي موعد إحدى حصصك المسجلة ستظهر هنا لتسجيل موضع الشرح."
              />
            ) : (
              <div className="space-y-3">
                {dueFollowups.map(item => {
                  const selectedBranches = followupBranchesByKey[item.key] ?? [];
                  const branchFrontiers = followupFrontiersByKey[item.key] ?? {};
                  const isBusy = busyFollowupKey === item.key;

                  return (
                    <article
                      key={item.key}
                      className="space-y-3 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <strong className="block text-sm font-bold text-foreground">
                            {item.subjectName} — {item.teacherName}
                          </strong>
                          <small className="text-xs text-muted-foreground">
                            موعد الحصة:{" "}
                            {new Intl.DateTimeFormat("ar-EG", {
                              weekday: "long",
                              day: "numeric",
                              month: "short",
                              hour: "numeric",
                              minute: "2-digit",
                              timeZone: "Africa/Cairo",
                            }).format(new Date(item.classStartAt))}
                          </small>
                        </div>
                        <StatusBadge status="awaiting_approval" label="بانتظار تسجيلك" size="sm" />
                      </div>

                      {item.requiresTopicSelection ? (
                        <div className="space-y-2">
                          {item.branches.map(branch => {
                            const checked = selectedBranches.includes(branch.branchId);
                            return (
                              <div
                                key={branch.branchId}
                                className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-2.5"
                              >
                                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={e =>
                                      toggleFollowupBranch(
                                        item.key,
                                        branch.branchId,
                                        e.target.checked,
                                      )
                                    }
                                    className="size-4 accent-[var(--sf-gold)]"
                                  />
                                  <span>{displayBranchTitle(branch.branchTitle)}</span>
                                </label>
                                {checked && (
                                  <select
                                    value={branchFrontiers[branch.branchId] ?? ""}
                                    onChange={e =>
                                      setFollowupFrontiersByKey(prev => ({
                                        ...prev,
                                        [item.key]: {
                                          ...(prev[item.key] ?? {}),
                                          [branch.branchId]: e.target.value,
                                        },
                                      }))
                                    }
                                    className="mt-2 h-9 w-full rounded-lg border border-border bg-background px-2.5 text-xs"
                                  >
                                    <option value="">مش متأكد — سجّل الفرع فقط</option>
                                    {branch.choices.map(choice => (
                                      <option key={choice.nodeId} value={choice.nodeId}>
                                        {choice.title}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })}

                          <div className="flex flex-wrap gap-2 pt-1">
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy || selectedBranches.length === 0}
                              onClick={() => {
                                setBusyFollowupKey(item.key);
                                completeFollowup.mutate({
                                  key: item.key,
                                  outcome: "covered",
                                  coveredBranches: selectedBranches,
                                  branchFrontiers,
                                });
                              }}
                              className="sf-btn-gold text-xs"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                              تحديث موضع المدرس
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyFollowupKey(item.key);
                                completeFollowup.mutate({
                                  key: item.key,
                                  outcome: "no_new_topics",
                                  coveredBranches: [],
                                  branchFrontiers: {},
                                });
                              }}
                              className="rounded-xl text-xs"
                            >
                              ما شرحش جديد
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyFollowupKey(item.key);
                                snoozeFollowup.mutate({ key: item.key, hours: 4 });
                              }}
                              className="rounded-xl text-xs text-muted-foreground"
                            >
                              تأجيل 4 ساعات
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyFollowupKey(item.key);
                              completeFollowup.mutate({
                                key: item.key,
                                outcome: "scheduled_only",
                                coveredBranches: [],
                                branchFrontiers: {},
                              });
                            }}
                            className="sf-btn-gold text-xs"
                          >
                            تأكيد مرور الحصة
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyFollowupKey(item.key);
                              snoozeFollowup.mutate({ key: item.key, hours: 4 });
                            }}
                            className="rounded-xl text-xs text-muted-foreground"
                          >
                            تأجيل 4 ساعات
                          </Button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* Weekly Teacher Schedules + Teacher Directory */}
          <SurfaceCard variant="default" padding="md" className="space-y-4">
            <SectionHeader
              eyebrow="الجدول الأسبوعي ودليل المدرسين"
              title="مواعيد الحصص وبيانات المدرسين"
              action={
                <a
                  href="/settings/academic"
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-border px-3 text-xs font-bold hover:border-[var(--sf-gold-border)]"
                >
                  تعديل الجداول
                </a>
              }
            />

            {teacherSessionGroups.length === 0 ? (
              <EmptyStateCard
                compact
                title="لا توجد مواعيد حصص أسبوعية مسجلة"
                description="أضف أيام وساعات حصص المدرسين من إعدادات الملف الدراسي."
              />
            ) : (
              <ul className="space-y-2">
                {teacherSessionGroups.map(group => {
                  const isEstimated = unfixedScheduleSet.has(group.subjectId);
                  return (
                    <li
                      key={group.key}
                      className="rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-xs font-bold text-foreground sm:text-sm">
                          {group.subjectName} — {group.teacherName}
                        </strong>
                        <ConfirmationBadge
                          status={isEstimated ? "estimated" : "confirmed"}
                          sourceNote={isEstimated ? "جدول غير ثابت" : "جدول أسبوعي ثابت"}
                          size="sm"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {group.sessions.map(session => (
                          <span
                            key={session.key}
                            className="rounded-lg border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-2 py-1 text-[11px] text-muted-foreground"
                          >
                            {session.dateLabel} · {formatTime12Hour(session.time, "ar-EG", "UTC")}
                          </span>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Teacher Directory Entries for Active Subject */}
            {activeSubjectId && (
              <div className="space-y-2.5 border-t border-[var(--sf-border-subtle)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--sf-gold)]">
                    <Users className="size-3.5" aria-hidden="true" />
                    دليل مدرسي {getSIESubject(activeSubjectId)?.nameAr ?? activeSubjectId}
                  </span>
                  {selectedTeacherName && (
                    <span className="sf-wine-badge text-[11px]">
                      مدرسك: {selectedTeacherName}
                    </span>
                  )}
                </div>

                {selectedTeacherMeta?.profileUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]/25 p-2.5 text-xs">
                    <div className="min-w-0">
                      <strong className="block truncate text-foreground">
                        {selectedTeacherMeta.nameAr} ({selectedTeacherMeta.brandName})
                      </strong>
                      <small className="text-[11px] text-muted-foreground">
                        {selectedTeacherMeta.evidenceLabel}
                      </small>
                    </div>
                    <a
                      href={selectedTeacherMeta.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[var(--sf-gold)] hover:underline"
                    >
                      القناة <ExternalLink className="size-3" />
                    </a>
                  </div>
                )}

                {teacherDirectoryQuery.isLoading ? (
                  <div className="sf-skeleton-shimmer h-14 w-full" />
                ) : (teacherDirectoryQuery.data ?? []).length > 0 ? (
                  <ul className="space-y-1.5">
                    {(teacherDirectoryQuery.data ?? []).slice(0, 5).map(entry => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <strong className="block truncate text-foreground">
                            <GraduationCap className="ml-1 inline size-3.5 text-[var(--sf-gold)]" />
                            {entry.nameAr}
                          </strong>
                          <small className="text-[11px] text-muted-foreground">
                            {entry.brandName} · {entry.confirmationCount.toLocaleString("ar-EG")} تأكيد
                          </small>
                        </div>
                        {entry.sourceUrl && (
                          <a
                            href={entry.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sf-gold)] hover:underline"
                          >
                            المصدر <ExternalLink className="size-3" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    <ShieldCheck className="ml-1 inline size-3.5 text-[var(--sf-gold)]" />
                    يعتمد الدليل على المصادر الموثقة والمؤكدة للمادة والصف.
                  </p>
                )}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>
    </DashboardLayout>
  );
}
