import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import MonthlyExamScopeManager from "@/components/MonthlyExamScopeManager";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  ConfirmationBadge,
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { getNextOpenPlanStep } from "@/lib/plan-actions";
import { getPlannerStepCurriculum } from "@/lib/planner-curriculum";
import { useServerClock } from "@/lib/server-clock";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  CAIRO_BAC_EXAM_CALENDAR_NOTICE,
  getUpcomingCairoSecondYearBaccalaureateExams,
} from "@shared/cairo-baccalaureate-exam-calendar";
import { formatTime12Hour, getCalendarDaysBetween, getDateKeyInTimeZone } from "@shared/date-time";
import { buildMonthlyExamCoveredScope } from "@shared/monthly-exam-scope";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointProgressBranches,
  getSIESubject,
  matchSIECheckpointTask,
  normalizeSIECheckpointFrontier,
} from "@shared/sie-catalog";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpenText,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Compass,
  GraduationCap,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Timer,
  X,
} from "lucide-react";
import { toast } from "sonner";

type Priority = {
  subjectId: string;
  subjectName: string;
  branchId: string;
  branchTitle: string;
  gapCount: number;
  pointLabel: string;
  nextLesson: { nodeId: string; title: string } | null;
  source?: "daily_plan" | "progress" | "task";
  priority?: string;
  priorityScore?: number;
  priorityReason?: string;
  taskId?: number;
  taskTitle?: string;
  planStepTitle?: string;
  planStepDetail?: string;
  planStepCategory?: string;
};

type ExternalSession = {
  sessionId: string;
  subjectId: string;
  branchId: string;
  lessonId: string;
  startedAt: string;
  status: "active" | "completed";
};

function formatCairoFullDate(value: Date | null) {
  const target = value ?? new Date();
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo",
  }).format(target);
}

function durationLabel(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  const parts = [Math.floor(value / 3600), Math.floor((value % 3600) / 60), value % 60];
  return parts.map(part => String(part).padStart(2, "0")).join(":");
}

function dueLabel(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Cairo",
  }).format(date);
}

function cairoDateTimeLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "موعد قادم";
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(date);
}

function sessionLesson(session: ExternalSession | null) {
  if (!session) return null;
  const branch = getSIECheckpointProgressBranches(session.subjectId).find(
    item => item.branchId === session.branchId,
  );
  const normalizedLessonId = normalizeSIECheckpointFrontier(
    session.subjectId,
    session.branchId,
    session.lessonId,
  );
  const lesson = branch?.choices.find(item => item.nodeId === normalizedLessonId);
  return {
    subject: getSIESubject(session.subjectId)?.nameAr ?? session.subjectId,
    branch: branch?.branchTitle ?? "مسار دراسي",
    lesson: lesson?.title ?? "جلسة مذاكرة",
  };
}

const SQ3R_STEP_LABELS: Record<string, string> = {
  survey: "استطلع",
  question: "اسأل",
  read: "اقرأ",
  recite: "استرجع",
  review: "راجع",
};

const PROPOSAL_TYPE_LABELS: Record<string, string> = {
  reschedule_task: "إعادة جدولة مهمة",
  reprioritize_task: "تعديل أولوية",
  create_task: "إضافة مهمة",
  update_task: "تحديث مهمة",
  rebalance_day: "إعادة توازن اليوم",
  apply_plan_patch: "تعديل خطة اليوم",
};

export default function Home() {
  const { user, loading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { openTaskDetail } = useShell();
  const { now: serverNow, status: serverClockStatus, refresh: refreshServerClock } = useServerClock();

  const queriesEnabled = Boolean(user) && !authLoading;
  const summary = trpc.dashboard.summary.useQuery({ timeZone: "Africa/Cairo" }, { enabled: queriesEnabled });
  const tasksQuery = trpc.tasks.list.useQuery(undefined, { enabled: queriesEnabled });
  const learning = trpc.learning.get.useQuery(undefined, { enabled: queriesEnabled });
  const profile = trpc.studentProfile.get.useQuery(undefined, { enabled: queriesEnabled });
  const progressSummary = trpc.progress.summary.useQuery(undefined, { enabled: queriesEnabled });
  const pendingApprovals = trpc.approvals.list.useQuery({ status: "pending" }, { enabled: queriesEnabled });
  const followupsDue = trpc.teacherClassFollowups.due.useQuery(undefined, { enabled: queriesEnabled });
  const studyActiveSession = trpc.study.activeSession.useQuery(undefined, {
    enabled: queriesEnabled,
    refetchInterval: query => (query.state.data ? 10_000 : false),
  });

  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);
  const [welcomeGuideStep, setWelcomeGuideStep] = useState(0);
  const [busyProposalId, setBusyProposalId] = useState<number | null>(null);

  const completeWelcomeGuide = trpc.studentProfile.completeWelcomeGuide.useMutation({
    onSuccess: async () => {
      await utils.studentProfile.get.invalidate();
      setShowWelcomeGuide(false);
    },
    onError: error => toast.error(error.message || "تعذّر حفظ إكمال دليل البداية."),
  });

  const dailyPlan = trpc.plans.currentDaily.useQuery(undefined, {
    enabled: queriesEnabled,
    staleTime: 10_000,
    refetchInterval: query =>
      query.state.data?.needsRefresh ? 1_500 : !query.state.data?.plan ? 15_000 : 180_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const activeSessionQuery = trpc.learning.activeExternalSession.useQuery(undefined, {
    enabled: queriesEnabled,
    refetchInterval: query => (query.state.data ? 5_000 : false),
    refetchOnWindowFocus: true,
  });

  const approveProposal = trpc.approvals.approve.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.progress.summary.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
      ]);
      setBusyProposalId(null);
      toast.success("تم اعتماد المقترح وتنفيذه.");
    },
    onError: error => {
      setBusyProposalId(null);
      toast.error(error.message || "تعذّر اعتماد المقترح.");
    },
  });

  const rejectProposal = trpc.approvals.reject.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
      ]);
      setBusyProposalId(null);
      toast.success("تم رفض المقترح دون تعديل بياناتك.");
    },
    onError: error => {
      setBusyProposalId(null);
      toast.error(error.message || "تعذّر رفض المقترح.");
    },
  });

  const toggleTask = trpc.tasks.toggle.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.calendar.list.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message || "تعذّر تحديث حالة المهمة."),
  });

  const finishBookSession = trpc.study.finishSession.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.study.activeSession.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      toast.success("تم إنهاء جلسة SQ3R وحفظ مدتها.");
    },
    onError: error => toast.error(error.message || "تعذّر إنهاء جلسة القراءة."),
  });

  useEffect(() => {
    const selection = (profile.data?.selection ?? {}) as Record<string, any>;
    if (
      profile.isSuccess &&
      profile.data &&
      !selection.welcomeGuideCompletedAt &&
      Number(selection.setupCoachmarkVersion ?? 0) < 1
    ) {
      setShowWelcomeGuide(true);
    }
  }, [
    profile.isSuccess,
    (profile.data?.selection as Record<string, any> | undefined)?.welcomeGuideCompletedAt,
  ]);

  useEffect(() => {
    if (dailyPlan.data?.generatedAt) void profile.refetch();
  }, [dailyPlan.data?.generatedAt]);

  const autoPlanStarted = useRef(false);
  const ensurePlan = trpc.plans.ensureDaily.useMutation({
    onSuccess: () => {
      void Promise.all([
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.tasks.list.invalidate(),
      ]);
    },
    onError: error =>
      toast.error("تعذّر تجهيز خريطة المذاكرة تلقائيًا: " + error.message, { duration: 7_000 }),
  });

  useEffect(() => {
    if (
      autoPlanStarted.current ||
      ensurePlan.isPending ||
      profile.isLoading ||
      profile.isError ||
      !profile.data?.subjectIds?.length ||
      dailyPlan.isLoading ||
      dailyPlan.isError ||
      !dailyPlan.data
    ) {
      return;
    }
    if (dailyPlan.data.plan || dailyPlan.data.generatedAt || dailyPlan.data.needsRefresh) return;
    autoPlanStarted.current = true;
    ensurePlan.mutate({ forceRebuild: false });
  }, [
    profile.data?.subjectIds,
    profile.isLoading,
    profile.isError,
    dailyPlan.data,
    dailyPlan.isLoading,
    dailyPlan.isError,
    ensurePlan.isPending,
  ]);

  const startSession = trpc.learning.startExternalSession.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.learning.activeExternalSession.invalidate(),
        utils.learning.get.invalidate(),
      ]);
      toast.success("بدأت جلسة المذاكرة وتم تسجيل وقت البداية.");
    },
    onError: error => toast.error(error.message || "تعذّر بدء الجلسة."),
  });

  const [markComplete, setMarkComplete] = useState(false);
  const [showFinishSessionDialog, setShowFinishSessionDialog] = useState(false);
  const finishSession = trpc.learning.finishExternalSession.useMutation({
    onSuccess: async result => {
      await Promise.all([
        utils.learning.activeExternalSession.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.progress.summary.invalidate(),
      ]);
      toast.success(
        result.lessonMarkedCompleted
          ? "انتهت الجلسة وتم تحديث تقدم الدرس."
          : "انتهت الجلسة وتم حفظ مدتها.",
      );
      setMarkComplete(false);
      setShowFinishSessionDialog(false);
    },
    onError: error => toast.error(error.message || "تعذّر إنهاء الجلسة."),
  });

  const session = (activeSessionQuery.data ?? null) as ExternalSession | null;
  const sessionInfo = useMemo(() => sessionLesson(session), [session]);
  const bookSession = studyActiveSession.data ?? null;

  const priority = useMemo<Priority | null>(() => {
    const gaps = ((learning.data as any)?.gapByBranch ?? {}) as Record<string, Record<string, any>>;
    const lessonStateByBranch = ((learning.data as any)?.lessonStateByBranch ?? {}) as Record<
      string,
      Record<string, any>
    >;
    const candidates = Object.entries(gaps).flatMap(([subjectId, subjectGaps]) =>
      getSIECheckpointProgressBranches(subjectId).flatMap(branch => {
        const gap = subjectGaps[branch.branchId];
        if (gap?.referencePosition === null || gap?.referencePosition === undefined) return [];
        const lessonState = lessonStateByBranch[subjectId]?.[branch.branchId];
        const stateBacklog =
          lessonState && Number(lessonState.lessonStateModelVersion ?? 0) >= 1
            ? Number(lessonState.teacherCoveredNotStudiedCount || 0) +
              Number(lessonState.teacherCoveredNeedsReviewCount || 0)
            : null;
        const backlogCount =
          stateBacklog !== null
            ? stateBacklog
            : gap?.status === "calculated" && typeof gap.gapCount === "number"
              ? gap.gapCount
              : 0;
        if (backlogCount <= 0) return [];
        const byNode = (lessonState?.byNode ?? {}) as Record<string, string>;
        const teacherCovered = branch.choices.slice(0, gap.referencePosition);
        const next =
          teacherCovered.find(
            choice =>
              byNode[choice.nodeId] === "not_watched" ||
              byNode[choice.nodeId] === "watched_only" ||
              byNode[choice.nodeId] === "needs_review",
          ) ??
          (typeof gap.studentPosition === "number"
            ? branch.choices[gap.studentPosition]
            : undefined);
        return [
          {
            subjectId,
            subjectName: getSIESubject(subjectId)?.nameAr ?? subjectId,
            branchId: branch.branchId,
            branchTitle:
              branch.branchId === "ARB_READING" ? "نصوص الوحدة" : branch.branchTitle,
            gapCount: backlogCount,
            pointLabel: branch.branchType === "official_section" ? "موضوع" : "درس",
            nextLesson: next ? { nodeId: next.nodeId, title: next.title } : null,
            ratio: gap.referencePosition > 0 ? backlogCount / gap.referencePosition : 0,
          },
        ];
      }),
    );
    const first = candidates.sort((a, b) => b.ratio - a.ratio)[0];
    return first
      ? {
          subjectId: first.subjectId,
          subjectName: first.subjectName,
          branchId: first.branchId,
          branchTitle: first.branchTitle,
          gapCount: first.gapCount,
          pointLabel: first.pointLabel,
          nextLesson: first.nextLesson,
          source: "progress" as const,
        }
      : null;
  }, [learning.data]);

  const mappedOpenTasks = useMemo(() => {
    const subjectIds = profile.data?.subjectIds ?? [];
    return (tasksQuery.data ?? [])
      .filter((task: any) => task.status === "todo")
      .flatMap((task: any) => {
        const match = matchSIECheckpointTask(
          subjectIds,
          [task.title, task.notes || ""].join(" "),
        );
        if (!match) return [];
        const branch = getSIECheckpointProgressBranches(match.subjectId).find(
          item => item.branchId === match.branchId,
        );
        const gap = (learning.data as any)?.gapByBranch?.[match.subjectId]?.[match.branchId];
        if (!branch || typeof gap?.studentPosition !== "number") return [];
        const topicIndex = branch.choices.findIndex(item => item.nodeId === match.nodeId);
        if (topicIndex < 0) return [];
        return [
          {
            task,
            match,
            branch,
            gap,
            topicIndex,
            isNext: topicIndex === gap.studentPosition,
            isAlreadyCompleted: topicIndex < gap.studentPosition,
          },
        ];
      });
  }, [tasksQuery.data, profile.data?.subjectIds, learning.data]);

  const taskPriority = useMemo<Priority | null>(() => {
    const candidates = mappedOpenTasks.filter(item => item.isNext);
    candidates.sort((left, right) => {
      const urgency = (value: string) => (value === "high" ? 3 : value === "medium" ? 2 : 1);
      const byPriority =
        urgency(right.task.priority || "medium") - urgency(left.task.priority || "medium");
      if (byPriority) return byPriority;
      const leftDue = left.task.dueAt
        ? new Date(left.task.dueAt).getTime()
        : Number.POSITIVE_INFINITY;
      const rightDue = right.task.dueAt
        ? new Date(right.task.dueAt).getTime()
        : Number.POSITIVE_INFINITY;
      return leftDue - rightDue;
    });
    const item = candidates[0];
    if (!item) return null;
    return {
      subjectId: item.match.subjectId,
      subjectName: getSIESubject(item.match.subjectId)?.nameAr ?? item.match.subjectId,
      branchId: item.match.branchId,
      branchTitle: item.match.branchTitle,
      gapCount: item.gap.gapCount ?? 0,
      pointLabel: item.branch.branchType === "official_section" ? "موضوع" : "درس",
      nextLesson: { nodeId: item.match.nodeId, title: item.match.title },
      source: "task",
      priority: item.task.priority ?? "medium",
      taskId: item.task.id,
      taskTitle: item.task.title,
      priorityReason: "مهمة موجودة بالفعل في قائمة مهامك ومرتبطة بالموضوع التالي في هذا الفرع.",
    };
  }, [mappedOpenTasks]);

  const nextTopicInTaskBranch = useMemo<Priority | null>(() => {
    const candidates = mappedOpenTasks.flatMap(item => {
      if (!item.isAlreadyCompleted) return [];
      const nextChoice = item.branch.choices[item.gap.studentPosition];
      if (!nextChoice) return [];
      return [
        {
          subjectId: item.match.subjectId,
          subjectName: getSIESubject(item.match.subjectId)?.nameAr ?? item.match.subjectId,
          branchId: item.match.branchId,
          branchTitle: item.match.branchTitle,
          gapCount: item.gap.gapCount ?? 0,
          pointLabel: item.branch.branchType === "official_section" ? "موضوع" : "درس",
          nextLesson: { nodeId: nextChoice.nodeId, title: nextChoice.title },
          source: "progress" as const,
          priority: item.task.priority ?? "medium",
          priorityReason:
            "وجدنا مهمة مفتوحة لموضوع مسجل بالفعل كمكتمل؛ الأولوية تنتقل للموضوع التالي في نفس الفرع.",
        },
      ];
    });
    candidates.sort((left, right) => {
      const urgency = (value?: string) => (value === "high" ? 3 : value === "medium" ? 2 : 1);
      return urgency(right.priority) - urgency(left.priority);
    });
    return candidates[0] ?? null;
  }, [mappedOpenTasks]);

  const dailyPlanPriority = useMemo<Priority | null>(() => {
    const step = getNextOpenPlanStep(dailyPlan.data?.plan?.steps as any[] | undefined);
    if (!step) return null;
    const curriculumNodeIds = Array.isArray(step.curriculumNodeIds)
      ? step.curriculumNodeIds
      : [];
    const subjectIds = profile.data?.subjectIds ?? [];
    const inferredTaskMatch =
      curriculumNodeIds.length === 0
        ? matchSIECheckpointTask(
            subjectIds,
            [step.title, step.detail || "", step.category || ""].join(" "),
          )
        : null;
    const orderedSubjectIds = inferredTaskMatch ? [inferredTaskMatch.subjectId] : subjectIds;
    const targetNodeIds = curriculumNodeIds.length
      ? curriculumNodeIds
      : inferredTaskMatch
        ? [inferredTaskMatch.nodeId]
        : [];
    for (const subjectId of orderedSubjectIds) {
      for (const branch of getSIECheckpointProgressBranches(subjectId)) {
        const nextChoice = branch.choices.find(choice =>
          targetNodeIds.includes(choice.nodeId),
        );
        if (!nextChoice) continue;
        const gap = (learning.data as any)?.gapByBranch?.[subjectId]?.[branch.branchId];
        return {
          subjectId,
          subjectName: getSIESubject(subjectId)?.nameAr ?? subjectId,
          branchId: branch.branchId,
          branchTitle:
            branch.branchId === "ARB_READING" ? "نصوص الوحدة" : branch.branchTitle,
          gapCount: typeof gap?.gapCount === "number" ? gap.gapCount : 0,
          pointLabel: branch.branchType === "official_section" ? "موضوع" : "درس",
          nextLesson: { nodeId: nextChoice.nodeId, title: nextChoice.title },
          source: "daily_plan",
          priority: step.priority ?? "medium",
          priorityScore:
            typeof step.priorityScore === "number" ? step.priorityScore : undefined,
          priorityReason: step.priorityReason ?? step.detail,
        };
      }
    }

    return {
      subjectId: "__PLAN_STEP__",
      subjectName: "خطة المذاكرة",
      branchId: "__PLAN_STEP__",
      branchTitle: step.category || "خطوة تنفيذ",
      gapCount: 0,
      pointLabel: "خطوة",
      nextLesson: null,
      source: "daily_plan",
      priority: step.priority ?? "medium",
      priorityScore:
        typeof step.priorityScore === "number" ? step.priorityScore : undefined,
      priorityReason: step.detail,
      planStepTitle: step.title,
      planStepDetail: step.detail,
      planStepCategory: step.category,
    };
  }, [dailyPlan.data?.plan?.steps, profile.data?.subjectIds, learning.data]);

  const activePriority = dailyPlan.data?.needsRefresh
    ? null
    : dailyPlan.data?.plan
      ? dailyPlanPriority
      : taskPriority ?? nextTopicInTaskBranch ?? priority;

  const plan = dailyPlan.data?.plan;
  const homeStudySteps = (plan?.steps ?? []) as any[];
  const homeDoneSteps = homeStudySteps.filter(
    step => step.plannerTaskStatus === "done" || step.existingTask?.status === "done",
  ).length;
  const homeStudyProgress = homeStudySteps.length
    ? Math.round((homeDoneSteps / homeStudySteps.length) * 100)
    : 0;
  const homeNextStep = getNextOpenPlanStep(homeStudySteps);
  const homeNextStepIndex = homeNextStep ? homeStudySteps.indexOf(homeNextStep) : -1;

  const cairoTodayKey = getDateKeyInTimeZone(serverNow ?? new Date(), "Africa/Cairo");
  const todayTasks = useMemo(() => {
    const list = (tasksQuery.data ?? []) as any[];
    return list
      .filter(task => {
        if (task.status === "todo") {
          if (!task.dueAt) return true;
          const key = getDateKeyInTimeZone(new Date(task.dueAt), "Africa/Cairo");
          return key <= cairoTodayKey;
        }
        if (task.dueAt) {
          return getDateKeyInTimeZone(new Date(task.dueAt), "Africa/Cairo") === cairoTodayKey;
        }
        return false;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "todo" ? -1 : 1;
        const rank = (p: string) => (p === "high" ? 3 : p === "medium" ? 2 : 1);
        return rank(b.priority || "medium") - rank(a.priority || "medium");
      });
  }, [tasksQuery.data, cairoTodayKey]);

  const completedMonthlyExamKeys = useMemo(() => {
    const values = ((profile.data?.selection as Record<string, any> | undefined)
      ?.monthlyExamCompletions ?? {}) as Record<string, unknown>;
    return Object.entries(values)
      .filter(([, completedAt]) => Boolean(completedAt))
      .map(([key]) => key);
  }, [profile.data?.selection]);

  const markMonthlyExamCompleted = trpc.studentProfile.markMonthlyExamCompleted.useMutation({
    onSuccess: async () => {
      await utils.studentProfile.get.invalidate();
      toast.success("اتسجل انتهاء الامتحان، وشلنا بطاقته من الاختبارات القادمة.");
    },
    onError: error => toast.error(error.message || "تعذّر تسجيل انتهاء الامتحان."),
  });

  const cairoExamDate = serverNow ? getDateKeyInTimeZone(serverNow, "Africa/Cairo") : null;
  const upcomingExams = useMemo(
    () =>
      serverNow
        ? getUpcomingCairoSecondYearBaccalaureateExams(
            profile.data,
            serverNow,
            completedMonthlyExamKeys,
          )
        : [],
    [
      profile.data?.educationSystem,
      profile.data?.gradeYear,
      profile.data?.subjectIds,
      cairoExamDate,
      serverNow,
      completedMonthlyExamKeys,
    ],
  );

  const monthlyExamScopeRecords = ((profile.data?.selection as Record<string, any> | undefined)
    ?.monthlyExamScopes ?? {}) as Record<string, unknown>;
  const daysUntilExam = (date: string) =>
    cairoExamDate ? Math.max(0, getCalendarDaysBetween(cairoExamDate, date)) : 0;

  const taskCount = summary.data?.taskStats.total ?? 0;
  const completed = summary.data?.taskStats.completed ?? 0;
  const remaining = summary.data?.taskStats.remaining ?? 0;
  const startedAt = session?.startedAt ? Date.parse(session.startedAt) : NaN;
  const elapsed =
    serverNow && Number.isFinite(startedAt)
      ? Math.max(0, Math.floor((serverNow.getTime() - startedAt) / 1000))
      : 0;
  const bookElapsed =
    serverNow && bookSession?.createdAt
      ? Math.max(0, Math.floor((serverNow.getTime() - new Date(bookSession.createdAt).getTime()) / 1000))
      : 0;

  const firstName =
    profile.data?.studentName?.trim().split(/\s+/)[0] ||
    user?.name?.trim().split(/\s+/)[0] ||
    "بك";

  const openStudySteps = (subjectId: string, branchId: string, lessonId: string) => {
    const params = new URLSearchParams({ subject: subjectId, branch: branchId, lesson: lessonId });
    setLocation("/sq3r?" + params.toString());
  };

  const finishCurrentSession = () => {
    if (session) setShowFinishSessionDialog(true);
  };
  const confirmFinishCurrentSession = () => {
    if (session) {
      finishSession.mutate({
        sessionId: session.sessionId,
        markLessonCompleted: markComplete,
      });
    }
  };
  const finishTimeLabel = serverNow ? formatTime12Hour(serverNow, "ar-EG", "Africa/Cairo") : "—";

  const welcomeGuide = [
    {
      title: "سجّل بياناتك الدراسية",
      body: "اختار الصف والمسار والمواد، ثم حدّد مدرس كل مادة ومواعيد حصصه. تقدر تعدّل البيانات دي لاحقًا.",
      action: "فتح الملف الدراسي",
      path: "/settings",
      icon: GraduationCap,
    },
    {
      title: "حدّد موضعك وموضع المدرس",
      body: "اختار آخر درس ذاكرته، وسجّل آخر درس شرحه المدرس لو تعرفه. هنفصل بين تقدمك الشخصي وبين مرجع المدرس.",
      action: "فتح المذاكرة والتقدم",
      path: "/study",
      icon: BookOpenText,
    },
    {
      title: "راجع أولويات خطتك",
      body: "الخطة ترتّب المتراكم والدروس الجديدة حسب الأولوية والاختبارات ومواعيد المدرسين. راجع التوزيع قبل اعتماده.",
      action: "فتح خطة المذاكرة",
      path: "/planner",
      icon: Sparkles,
    },
    {
      title: "ابدأ من مهام اليوم",
      body: "افتح أي مهمة لمعاينة تفاصيلها، ذاكر من مصدرها، ثم سجّل تقدمك الحقيقي بالحالات السبع.",
      action: "ابدأ من مساحة اليوم",
      path: "/",
      icon: Play,
    },
  ];

  const finishWelcomeGuide = (path?: string) => {
    completeWelcomeGuide.mutate(undefined, {
      onSuccess: () => {
        if (path && path !== "/") setLocation(path);
      },
    });
  };

  const approvalsList = pendingApprovals.data ?? [];
  const overallProgress = progressSummary.data?.overall;
  const dueFollowupList = followupsDue.data ?? [];

  const todayFormattedHeading = `مهام اليوم — ${formatCairoFullDate(serverNow)}`;

  return (
    <DashboardLayout
      title="مركز القيادة اليومي"
      description="أولوياتك اليوم، حالة المنهج الحقيقية، الموافقات المعلّقة، وجداول الحصص والاختبارات."
      action={
        <Button
          onClick={() => setLocation("/planner")}
          className="sf-btn-gold min-h-[44px] rounded-xl"
        >
          <Sparkles className="size-4" />
          خطة المذاكرة
        </Button>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-6">
        {/* Top Greeting Bar */}
        <GlassPanel intensity="strong" accent="gold" padding="lg" className="min-w-0">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="eyebrow">مركز التنفيذ اليومي · بتوقيت القاهرة</p>
              <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                أهلًا {firstName}، نبدأ بإيه النهارده؟
              </h2>
              <p className="mt-1.5 max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                كل خطوة مرتبطة ببياناتك الحقيقية في المنهج والمهام، من غير أرقام مصطنعة أو تعديل تلقائي دون إذنك.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setWelcomeGuideStep(0);
                  setShowWelcomeGuide(true);
                }}
                className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] text-xs font-bold hover:bg-[var(--sf-gold-subtle)]"
              >
                <Compass className="size-4 text-[var(--sf-gold)]" />
                دليل البداية
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLocation("/study")}
                className="min-h-[44px] rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-xs font-bold"
              >
                <BookOpenText className="size-4 text-[var(--sf-gold)]" />
                تقدم المنهج
              </Button>
            </div>
          </div>
        </GlassPanel>

        {summary.isError && (
          <QueryErrorNotice
            onRetry={() => void summary.refetch()}
            label="تعذّر تحميل ملخص مهامك. أعد المحاولة؛ بياناتك لم تُحذف."
          />
        )}
        {learning.isError && (
          <QueryErrorNotice
            onRetry={() => void learning.refetch()}
            label="تعذّر تحميل تقدم المنهج. يمكنك متابعة مهامك أثناء إعادة المحاولة."
          />
        )}
        {dailyPlan.isError && (
          <QueryErrorNotice
            onRetry={() => void dailyPlan.refetch()}
            label="تعذّر تحميل خطة اليوم."
          />
        )}

        {/* Pending AI Approval Proposals Banner */}
        {approvalsList.length > 0 && (
          <SurfaceCard
            variant="wine"
            padding="md"
            data-testid="home-pending-approvals-banner"
            aria-label="مقترحات بانتظار موافقتك"
          >
            <SectionHeader
              eyebrow="بانتظار موافقتك الصريحة"
              title={`لديك ${approvalsList.length.toLocaleString("ar-EG")} مقترح تشغيلي للمراجعة`}
              description="المساعد لا يعدّل مهامك أو خطتك إلا بعد ضغطك على «موافقة وتنفيذ»."
              badge={<StatusBadge status="pending" />}
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLocation("/assistant")}
                  className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] text-xs font-bold"
                >
                  فتح المساعد <ArrowLeft className="size-4" />
                </Button>
              }
            />
            <div className="mt-4 grid gap-3">
              {approvalsList.slice(0, 3).map(proposal => {
                const isBusy =
                  busyProposalId === proposal.id &&
                  (approveProposal.isPending || rejectProposal.isPending);
                return (
                  <article
                    key={proposal.id}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="sf-gold-pill">
                          {PROPOSAL_TYPE_LABELS[proposal.proposalType] ?? "مقترح تعديل"}
                        </span>
                        <StatusBadge status={proposal.status} size="sm" />
                      </div>
                      <h3 className="text-sm font-bold text-foreground">{proposal.title}</h3>
                      <p className="text-xs leading-6 text-muted-foreground">
                        {proposal.impactSummary || proposal.rationale}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setBusyProposalId(proposal.id);
                          approveProposal.mutate({ proposalId: proposal.id });
                        }}
                        className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs"
                      >
                        {isBusy && approveProposal.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Check className="size-4" />
                        )}
                        موافقة وتنفيذ
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => {
                          setBusyProposalId(proposal.id);
                          rejectProposal.mutate({ proposalId: proposal.id });
                        }}
                        className="min-h-[44px] rounded-xl border-[var(--sf-wine-border)] bg-transparent px-4 text-xs font-bold text-foreground hover:bg-[var(--sf-wine-subtle)]"
                      >
                        {isBusy && rejectProposal.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <X className="size-4" />
                        )}
                        رفض
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </SurfaceCard>
        )}

        {/* Active Study / External Sessions Bar */}
        {session && (
          <SurfaceCard variant="gold" padding="md" className="overflow-hidden">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="running" label="جلسة درس نشطة الآن" />
                  <span className="text-xs font-semibold text-muted-foreground">
                    {sessionInfo?.subject} · {sessionInfo?.branch}
                  </span>
                </div>
                <h3 className="text-base font-bold text-foreground sm:text-lg">
                  {sessionInfo?.lesson}
                </h3>
                <p className="text-xs leading-6 text-muted-foreground">
                  الوقت محسوب من الخادم؛ عند الإنهاء تختار بنفسك هل اكتمل الدرس أم تحفظ الوقت فقط.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      openStudySteps(session.subjectId, session.branchId, session.lessonId)
                    }
                    className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
                  >
                    خطوات SQ3R <ArrowLeft className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-2 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-4 sm:min-w-[190px]">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  الوقت المنقضي
                </span>
                <strong
                  dir="ltr"
                  className="num text-2xl font-bold text-[var(--sf-gold-bright)] sm:text-3xl"
                >
                  {durationLabel(elapsed)}
                </strong>
                <Button
                  type="button"
                  onClick={finishCurrentSession}
                  disabled={finishSession.isPending}
                  className="sf-btn-gold min-h-[44px] w-full rounded-xl text-xs"
                >
                  {finishSession.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  إنهاء الجلسة
                </Button>
              </div>
            </div>
          </SurfaceCard>
        )}

        {bookSession && (
          <SurfaceCard variant="elevated" padding="md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="in_progress" label="جلسة SQ3R جارية" />
                  <span className="sf-gold-pill">
                    المرحلة: {SQ3R_STEP_LABELS[bookSession.step] ?? bookSession.step}
                  </span>
                </div>
                <p className="text-sm font-bold text-foreground">
                  جلسة قراءة واستيعاب مفتوحة في المكتبة (#{bookSession.bookId})
                </p>
                <p className="text-xs text-muted-foreground">
                  المدة المسجلة:{" "}
                  <span className="num font-bold text-foreground">
                    {durationLabel(bookElapsed)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLocation("/sq3r")}
                  className="min-h-[44px] rounded-xl text-xs font-bold"
                >
                  متابعة الجلسة <ArrowLeft className="size-4" />
                </Button>
                <Button
                  type="button"
                  disabled={finishBookSession.isPending}
                  onClick={() => finishBookSession.mutate({ sessionId: bookSession.id })}
                  className="sf-btn-wine min-h-[44px] rounded-xl text-xs"
                >
                  {finishBookSession.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Timer className="size-4" />
                  )}
                  إنهاء جلسة SQ3R
                </Button>
              </div>
            </div>
          </SurfaceCard>
        )}

        {/* Finish External Session Modal */}
        <AnimatePresence>
          {showFinishSessionDialog && session && (
            <motion.div
              className="sf-session-finish-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              role="presentation"
              onClick={event => {
                if (event.target === event.currentTarget && !finishSession.isPending) {
                  setShowFinishSessionDialog(false);
                }
              }}
            >
              <motion.section
                className="sf-session-finish-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="sf-session-finish-title"
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.98 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
              >
                <header className="flex items-start justify-between gap-3 border-b border-[var(--sf-border-subtle)] pb-4">
                  <div className="min-w-0">
                    <p className="eyebrow">مراجعة الجلسة</p>
                    <h2 id="sf-session-finish-title" className="mt-1 text-lg font-bold">
                      خلصت مذاكرتك؟
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {sessionInfo?.subject} · {sessionInfo?.lesson}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="min-h-[44px] min-w-[44px] rounded-xl"
                    aria-label="إغلاق"
                    disabled={finishSession.isPending}
                    onClick={() => setShowFinishSessionDialog(false)}
                  >
                    <X className="size-4" />
                  </Button>
                </header>
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">الوقت المسجل</span>
                    <strong dir="ltr" className="num mt-1 block text-base">
                      {durationLabel(elapsed)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">وقت الإنهاء</span>
                    <strong className="mt-1 block text-base">{finishTimeLabel}</strong>
                  </div>
                </div>
                <div className="mt-4 grid gap-2" role="group" aria-label="حالة الدرس بعد الجلسة">
                  <button
                    type="button"
                    aria-pressed={markComplete}
                    onClick={() => setMarkComplete(true)}
                    className={cn(
                      "flex min-h-[56px] items-center justify-between gap-3 rounded-xl border p-3.5 text-right transition",
                      markComplete
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                    )}
                  >
                    <div>
                      <b className="block text-sm">أنهيت الدرس</b>
                      <small className="text-xs text-muted-foreground">
                        احفظ الوقت وسجّل الدرس كمكتمل في تقدمك.
                      </small>
                    </div>
                    {markComplete && <Check className="size-5 shrink-0 text-[var(--sf-gold)]" />}
                  </button>
                  <button
                    type="button"
                    aria-pressed={!markComplete}
                    onClick={() => setMarkComplete(false)}
                    className={cn(
                      "flex min-h-[56px] items-center justify-between gap-3 rounded-xl border p-3.5 text-right transition",
                      !markComplete
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                    )}
                  >
                    <div>
                      <b className="block text-sm">احفظ الوقت فقط</b>
                      <small className="text-xs text-muted-foreground">
                        احتفظ بمدة الجلسة، واترك حالة الدرس كما هي.
                      </small>
                    </div>
                    {!markComplete && <Check className="size-5 shrink-0 text-[var(--sf-gold)]" />}
                  </button>
                </div>
                <footer className="mt-5 flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px] rounded-xl"
                    disabled={finishSession.isPending}
                    onClick={() => setShowFinishSessionDialog(false)}
                  >
                    العودة للجلسة
                  </Button>
                  <Button
                    type="button"
                    className="sf-btn-gold min-h-[44px] rounded-xl"
                    disabled={finishSession.isPending}
                    onClick={confirmFinishCurrentSession}
                  >
                    {finishSession.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}
                    حفظ وإنهاء الجلسة
                  </Button>
                </footer>
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Primary Today Execution Card + Next Priority */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(290px,0.75fr)]">
          {/* Today's Tasks Execution Card */}
          <SurfaceCard variant="elevated" padding="lg" className="min-w-0">
            <header className="sf-section-header">
              <div className="sf-section-header-copy">
                <span className="eyebrow">خريطة التنفيذ اليومية</span>
                <div className="sf-section-header-title-row">
                  <h2
                    data-testid="home-today-tasks-heading"
                    className="text-base font-bold text-foreground sm:text-lg"
                  >
                    {todayFormattedHeading}
                  </h2>
                  <span className="sf-gold-pill num">
                    {homeStudySteps.length
                      ? `${homeDoneSteps}/${homeStudySteps.length}`
                      : `${completed}/${taskCount}`}
                  </span>
                </div>
                <p className="max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                  اضغط على أي مهمة أو خطوة لفتح بطاقة التفاصيل الكاملة وتنفيذها أو ربطها بالمنهج.
                </p>
              </div>
              <div className="sf-section-header-actions">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLocation("/tasks")}
                  className="min-h-[44px] rounded-xl text-xs font-bold"
                >
                  كل المهام <ArrowLeft className="size-4" />
                </Button>
              </div>
            </header>

            {dailyPlan.isLoading ? (
              <div className="mt-4 space-y-2.5" aria-busy="true">
                <div className="sf-skeleton-shimmer h-16 w-full" />
                <div className="sf-skeleton-shimmer h-16 w-full" />
                <div className="sf-skeleton-shimmer h-16 w-full" />
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {plan && homeStudySteps.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>خطوات خطة اليوم المجدولة</span>
                      <span className="num font-bold text-[var(--sf-gold-bright)]">
                        {homeStudyProgress}%
                      </span>
                    </div>
                    <Progress value={homeStudyProgress} className="h-2 bg-[var(--sf-bg-base)]" />
                    <div className="space-y-2 pt-1">
                      {homeStudySteps.slice(0, 6).map((step: any, index: number) => {
                        const isDone =
                          step.plannerTaskStatus === "done" ||
                          step.existingTask?.status === "done";
                        const isNext = index === homeNextStepIndex;
                        const curriculum = getPlannerStepCurriculum(
                          step,
                          profile.data?.subjectIds ?? [],
                        );
                        const nodeId = step.curriculumNodeIds?.[0];
                        const branch =
                          curriculum && nodeId
                            ? getSIECheckpointProgressBranches(curriculum.subjectId).find(item =>
                                item.choices.some(choice => choice.nodeId === nodeId),
                              )
                            : null;
                        const englishBadge =
                          curriculum?.subjectId === "ENG1_G2_BAC" && nodeId
                            ? getEnglishCategoryBadgeLabel(
                                getEnglishLessonCategory({
                                  nodeId,
                                  title: curriculum.lesson,
                                  branchId: branch?.branchId,
                                }),
                              )
                            : null;
                        const displayStepTitle =
                          curriculum?.subjectId === "ENG1_G2_BAC"
                            ? curriculum.lesson
                            : step.title;

                        return (
                          <button
                            key={
                              step.plannerTaskId ??
                              step.existingTask?.id ??
                              step.sourceStepIndex ??
                              index
                            }
                            type="button"
                            data-testid={`home-study-step-${index}`}
                            onClick={() =>
                              openTaskDetail({
                                taskId: step.existingTask?.id,
                                planTaskId: step.plannerTaskId,
                                title: displayStepTitle,
                                description: step.detail ?? null,
                                subjectId: curriculum?.subjectId ?? null,
                                subjectName: curriculum?.subject ?? null,
                                branchId: branch?.branchId ?? curriculum?.branchId ?? null,
                                branchName: curriculum?.branch ?? null,
                                nodeId: nodeId ?? null,
                                lessonTitle: curriculum?.lesson ?? null,
                                status: isDone ? "done" : "todo",
                                priority: step.priority ?? "medium",
                                estimatedMinutes:
                                  typeof step.minutes === "number" ? step.minutes : null,
                                source: "daily_plan",
                              })
                            }
                            className={cn(
                              "flex min-h-[56px] w-full items-start gap-3 rounded-xl border p-3.5 text-right transition hover:border-[var(--sf-gold-border)]",
                              isDone
                                ? "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] opacity-75"
                                : isNext
                                  ? "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]"
                                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold num",
                                isDone
                                  ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]"
                                  : isNext
                                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]"
                                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-muted-foreground",
                              )}
                            >
                              {isDone ? <Check className="size-4" /> : index + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[var(--sf-gold)]">
                                  {step.category || "خطوة دراسية"}
                                </span>
                                {englishBadge && (
                                  <span className="sf-wine-badge text-[10px]">{englishBadge}</span>
                                )}
                                {typeof step.minutes === "number" && step.minutes > 0 && (
                                  <span className="text-[11px] text-muted-foreground num">
                                    · {step.minutes} د
                                  </span>
                                )}
                                {isNext && <StatusBadge status="in_progress" label="ابدأ الآن" size="sm" />}
                                {isDone && <StatusBadge status="done" size="sm" />}
                              </div>
                              <p
                                className={cn(
                                  "mt-1 text-sm font-bold text-foreground",
                                  isDone && "line-through text-muted-foreground",
                                )}
                              >
                                {displayStepTitle}
                              </p>
                              {step.detail && (
                                <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                                  {step.detail}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Pending / Today Standalone Tasks */}
                <div className="border-t border-[var(--sf-border-subtle)] pt-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-muted-foreground">
                      المهام المستحقة والمفتوحة ({todayTasks.length.toLocaleString("ar-EG")})
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setLocation("/tasks")}
                      className="min-h-[44px] rounded-xl text-xs font-bold text-[var(--sf-gold)]"
                    >
                      إدارة المهام
                    </Button>
                  </div>
                  {tasksQuery.isLoading ? (
                    <div className="sf-skeleton-shimmer h-16 w-full" />
                  ) : todayTasks.length > 0 ? (
                    <div className="space-y-2">
                      {todayTasks.slice(0, 6).map((task: any) => {
                        const match = matchSIECheckpointTask(
                          profile.data?.subjectIds ?? [],
                          [task.title, task.notes || ""].join(" "),
                        );
                        const subjectName = match
                          ? getSIESubject(match.subjectId)?.nameAr ?? null
                          : null;
                        const dueText = dueLabel(task.dueAt);
                        return (
                          <div
                            key={task.id}
                            className="flex items-center gap-2.5 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-2.5 transition hover:border-[var(--sf-gold-border)]"
                          >
                            <button
                              type="button"
                              disabled={toggleTask.isPending}
                              onClick={() =>
                                toggleTask.mutate({ id: task.id, done: task.status !== "done" })
                              }
                              aria-label={
                                task.status === "done"
                                  ? `إعادة فتح ${task.title}`
                                  : `إكمال ${task.title}`
                              }
                              className={cn(
                                "flex size-11 shrink-0 items-center justify-center rounded-xl border transition",
                                task.status === "done"
                                  ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]"
                                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-muted-foreground hover:border-[var(--sf-gold)]",
                              )}
                            >
                              {task.status === "done" ? (
                                <Check className="size-4" />
                              ) : (
                                <span className="size-2 rounded-full bg-[var(--sf-gold)]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openTaskDetail({
                                  taskId: task.id,
                                  title: match ? displayCurriculumTitle(task.title) : task.title,
                                  description: task.notes ?? null,
                                  subjectId: match?.subjectId ?? null,
                                  subjectName,
                                  branchId: match?.branchId ?? null,
                                  branchName: match ? displayBranchTitle(match.branchTitle) : null,
                                  nodeId: match?.nodeId ?? null,
                                  lessonTitle: match ? displayCurriculumTitle(match.title) : null,
                                  status: task.status,
                                  priority: task.priority,
                                  dueDate: task.dueAt ?? null,
                                  source: "home",
                                })
                              }
                              className="min-h-[44px] min-w-0 flex-1 text-right"
                            >
                              <p
                                className={cn(
                                  "truncate text-sm font-semibold text-foreground",
                                  task.status === "done" && "line-through text-muted-foreground",
                                )}
                              >
                                {task.title}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                <span>{subjectName ?? task.category ?? "مهمة"}</span>
                                {dueText && <span>· {dueText}</span>}
                              </div>
                            </button>
                            <StatusBadge
                              status={task.status === "done" ? "done" : "todo"}
                              size="sm"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    !plan?.steps?.length && (
                      <EmptyStateCard
                        compact
                        title="لا توجد مهام مسجلة لليوم"
                        description="أضف مهمة من صفحة المهام أو جهّز خطة اليوم."
                        icon={<ListChecks className="size-5" />}
                        action={
                          <Button
                            type="button"
                            onClick={() => setLocation("/tasks")}
                            className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
                          >
                            إضافة مهمة
                          </Button>
                        }
                      />
                    )
                  )}
                </div>
              </div>
            )}
          </SurfaceCard>

          {/* Right Rail: Next Action Priority & Quick Stats */}
          <div className="min-w-0 space-y-5">
            <SurfaceCard variant="gold" padding="lg" className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--sf-gold)]">
                  <Target className="size-4" />
                  أولويتك الدراسية التالية
                </span>
                {activePriority && (
                  <Badge variant="secondary" className="rounded-full text-[11px]">
                    {activePriority.source === "task"
                      ? "مهمة مفتوحة"
                      : activePriority.source === "daily_plan"
                        ? "من خطة اليوم"
                        : `${activePriority.gapCount} ${activePriority.pointLabel} في الفجوة`}
                  </Badge>
                )}
              </div>

              {learning.isLoading || dailyPlan.isLoading ? (
                <div className="mt-4 space-y-2.5">
                  <div className="sf-skeleton-shimmer h-5 w-1/3" />
                  <div className="sf-skeleton-shimmer h-7 w-4/5" />
                  <div className="sf-skeleton-shimmer h-12 w-full" />
                </div>
              ) : dailyPlan.data?.needsRefresh ? (
                <div className="mt-4 space-y-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
                  <RefreshCw className="size-5 animate-spin text-[var(--sf-gold)]" />
                  <h3 className="text-base font-bold">بنحدّث أولوياتك من بياناتك الأخيرة</h3>
                  <p className="text-xs leading-6 text-muted-foreground">
                    لن نعرض درسًا قديمًا كخطوة قادمة أثناء إعادة بناء الخطة.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setLocation("/planner")}
                    className="min-h-[44px] rounded-xl text-xs font-bold"
                  >
                    فتح خطة المذاكرة <ArrowLeft className="size-4" />
                  </Button>
                </div>
              ) : activePriority?.nextLesson || activePriority?.planStepTitle ? (
                <div className="mt-4 space-y-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {activePriority.subjectName} · {activePriority.branchTitle}
                  </p>
                  <h3 className="text-lg font-extrabold leading-snug text-foreground sm:text-xl">
                    {activePriority.nextLesson?.title ?? activePriority.planStepTitle}
                  </h3>
                  {activePriority.priorityReason && (
                    <p className="rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-3 text-xs leading-6 text-muted-foreground">
                      {activePriority.priorityReason}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {activePriority.nextLesson && (
                      <>
                        <Button
                          type="button"
                          onClick={() =>
                            startSession.mutate({
                              subjectId: activePriority.subjectId,
                              branchId: activePriority.branchId,
                              lessonId: activePriority.nextLesson!.nodeId,
                            })
                          }
                          disabled={Boolean(session) || startSession.isPending}
                          className="sf-btn-gold min-h-[44px] flex-1 rounded-xl text-xs"
                        >
                          {startSession.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Play className="size-4" />
                          )}
                          {session ? "جلسة مفتوحة" : "ابدأ جلسة مذاكرة"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() =>
                            openStudySteps(
                              activePriority.subjectId,
                              activePriority.branchId,
                              activePriority.nextLesson!.nodeId,
                            )
                          }
                          className="min-h-[44px] rounded-xl text-xs font-bold"
                        >
                          SQ3R
                        </Button>
                      </>
                    )}
                    {!activePriority.nextLesson && (
                      <Button
                        type="button"
                        onClick={() => setLocation("/planner")}
                        className="sf-btn-gold min-h-[44px] w-full rounded-xl text-xs"
                      >
                        فتح الخطوة في الخطة <ArrowLeft className="size-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-4">
                  <GraduationCap className="size-5 text-[var(--sf-gold)]" />
                  <h3 className="text-sm font-bold">حدّد موضعك في المنهج</h3>
                  <p className="text-xs leading-6 text-muted-foreground">
                    سجّل آخر درس وصلت إليه وموضع المدرس لنحسب الفجوة بدقة.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setLocation("/study")}
                    className="min-h-[44px] w-full rounded-xl text-xs font-bold"
                  >
                    تحديث تقدمك الدراسي <ArrowLeft className="size-4" />
                  </Button>
                </div>
              )}
            </SurfaceCard>

            <div className="grid grid-cols-2 gap-3">
              <MetricTile
                label="مهام مكتملة"
                value={completed}
                hint={`من أصل ${taskCount.toLocaleString("ar-EG")} مهمة`}
                tone="completed"
                icon={<CheckCircle2 className="size-4" />}
                loading={summary.isLoading}
                onClick={() => setLocation("/tasks")}
              />
              <MetricTile
                label="مهام متبقية"
                value={remaining}
                hint={`${summary.data?.goalStats.active ?? 0} أهداف نشطة`}
                tone="gold"
                icon={<ListChecks className="size-4" />}
                loading={summary.isLoading}
                onClick={() => setLocation("/goals")}
              />
            </div>
          </div>
        </div>

        {/* Real 7-State Curriculum Readiness KPIs */}
        <SurfaceCard padding="lg" data-testid="home-curriculum-readiness">
          <SectionHeader
            eyebrow="الجاهزية الفعلية للمنهج · 7 حالات"
            title="توزيع دروس المنهج المسجّلة"
            description="أرقام حقيقية مستخلصة من سجل تقدمك في المنهج، من غير أي نقاط أو نسب مبالغ فيها."
            badge={
              overallProgress ? (
                <span className="sf-gold-pill num">
                  {overallProgress.total.toLocaleString("ar-EG")} درس
                </span>
              ) : null
            }
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => setLocation("/learning-map")}
                className="min-h-[44px] rounded-xl text-xs font-bold"
              >
                خريطة المنهج <ArrowLeft className="size-4" />
              </Button>
            }
          />
          {progressSummary.isLoading ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="sf-skeleton-shimmer h-24 w-full" />
              ))}
            </div>
          ) : overallProgress ? (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                <MetricTile
                  label="إتقان مؤكد"
                  value={overallProgress.confirmedMastery}
                  tone="gold"
                  badge={<StatusBadge status="confirmed_mastery" size="sm" />}
                />
                <MetricTile
                  label="مكتمل"
                  value={overallProgress.completed}
                  tone="completed"
                  badge={<StatusBadge status="completed" size="sm" />}
                />
                <MetricTile
                  label="قيد الدراسة"
                  value={overallProgress.inProgress}
                  tone="gold"
                  badge={<StatusBadge status="in_progress" size="sm" />}
                />
                <MetricTile
                  label="بانتظار الواجب"
                  value={overallProgress.awaitingHomework}
                  tone="warning"
                  badge={<StatusBadge status="awaiting_homework" size="sm" />}
                />
                <MetricTile
                  label="بانتظار الاختبار"
                  value={overallProgress.awaitingExam}
                  tone="wine"
                  badge={<StatusBadge status="awaiting_exam" size="sm" />}
                />
                <MetricTile
                  label="متوقف"
                  value={overallProgress.blocked}
                  tone="danger"
                  badge={<StatusBadge status="blocked" size="sm" />}
                />
                <MetricTile
                  label="لم يبدأ"
                  value={overallProgress.notStarted}
                  tone="default"
                  badge={<StatusBadge status="not_started" size="sm" />}
                />
              </div>

              {progressSummary.data?.bySubject?.length ? (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {progressSummary.data.bySubject.map(subject => (
                    <button
                      key={subject.subjectId}
                      type="button"
                      onClick={() =>
                        setLocation(`/study?subject=${encodeURIComponent(subject.subjectId)}`)
                      }
                      className="flex min-h-[56px] flex-col gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3.5 text-right transition hover:border-[var(--sf-gold-border)]"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <strong className="truncate text-sm text-foreground">
                          {subject.nameAr}
                        </strong>
                        <span className="num text-xs text-muted-foreground">
                          {subject.completed + subject.confirmedMastery}/{subject.total}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        <span>قيد الدراسة: {subject.inProgress}</span>
                        {subject.blocked > 0 && (
                          <span className="text-[var(--sf-state-danger)]">
                            · متوقف: {subject.blocked}
                          </span>
                        )}
                        {subject.awaitingHomework + subject.awaitingExam > 0 && (
                          <span className="text-[var(--sf-state-warning)]">
                            · بانتظار واجب/اختبار:{" "}
                            {subject.awaitingHomework + subject.awaitingExam}
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-4">
              <EmptyStateCard
                compact
                title="لم تُسجّل بيانات منهج بعد"
                description="أكمل إعداد ملفك الدراسي وسجّل دروسك في صفحة المذاكرة."
                action={
                  <Button
                    type="button"
                    onClick={() => setLocation("/study")}
                    className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
                  >
                    فتح المذاكرة والتقدم
                  </Button>
                }
              />
            </div>
          )}
        </SurfaceCard>

        {/* Teacher Class Followups + Upcoming Exams */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Teacher Followups */}
          <SurfaceCard padding="lg" data-testid="home-teacher-followups">
            <SectionHeader
              eyebrow="متابعة الحصص والمواعيد"
              title="حصص تنتظر تأكيد ما شُرح"
              description="تعتمد على جدول حصصك المسجّل في ملفك الدراسي."
              badge={
                dueFollowupList.length > 0 ? (
                  <ConfirmationBadge status="confirmed" label="من جدول حصصك" size="sm" />
                ) : null
              }
            />
            <div className="mt-4 space-y-3">
              {followupsDue.isLoading ? (
                <div className="sf-skeleton-shimmer h-20 w-full" />
              ) : dueFollowupList.length > 0 ? (
                dueFollowupList.map(item => (
                  <article
                    key={item.key}
                    className="flex flex-col gap-2.5 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-foreground">
                        {item.subjectName} · {item.teacherName}
                      </strong>
                      <ConfirmationBadge status="confirmed" label="موعد مؤكد" size="sm" />
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5 text-[var(--sf-gold)]" />
                        الحصة: {cairoDateTimeLabel(item.classStartAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3.5 text-[var(--sf-gold)]" />
                        القادمة: {cairoDateTimeLabel(item.nextSessionAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setLocation(`/study?subject=${encodeURIComponent(item.subjectId)}`)
                        }
                        className="min-h-[44px] rounded-xl text-xs font-bold"
                      >
                        تحديث موضع المادة <ArrowLeft className="size-4" />
                      </Button>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyStateCard
                  compact
                  title="لا توجد متابعات حصص معلّقة الآن"
                  description="عند انتهاء أي حصة من جدولك الأسبوعي ستظهر هنا لتحديث موضع المدرس."
                  icon={<CalendarClock className="size-5" />}
                />
              )}
            </div>
          </SurfaceCard>

          {/* Upcoming Exams */}
          <SurfaceCard padding="lg" data-testid="home-upcoming-exams">
            <SectionHeader
              eyebrow="الاختبارات القادمة"
              title="جدول الامتحانات ونطاقها"
              description={`${CAIRO_BAC_EXAM_CALENDAR_NOTICE.sourceLabel} — راجع إعلان مدرستك للتأكيد النهائي.`}
              badge={
                <ConfirmationBadge status="estimated" label="مواعيد مقترحة" size="sm" />
              }
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLocation("/calendar")}
                  className="min-h-[44px] rounded-xl text-xs font-bold"
                >
                  التقويم <ArrowLeft className="size-4" />
                </Button>
              }
            />
            <div className="mt-4 space-y-3">
              {upcomingExams.length > 0 ? (
                upcomingExams.map(exam => {
                  const days = daysUntilExam(exam.date);
                  const dateLabelText = new Intl.DateTimeFormat("ar-EG", {
                    day: "numeric",
                    month: "long",
                    timeZone: "Africa/Cairo",
                  }).format(new Date(exam.date + "T12:00:00Z"));
                  const examScope = buildMonthlyExamCoveredScope(
                    [exam.subjectId],
                    monthlyExamScopeRecords,
                    exam.date,
                  );
                  const hasConfirmedScope = examScope.length > 0;
                  return (
                    <article
                      key={exam.subjectId}
                      data-exam-date={exam.date}
                      className={cn(
                        "space-y-3 rounded-xl border p-3.5",
                        days === 0
                          ? "border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm font-bold text-foreground">
                              {exam.subjectName}
                            </strong>
                            <ConfirmationBadge
                              status={hasConfirmedScope ? "confirmed" : "estimated"}
                              label={hasConfirmedScope ? "نطاق محدد" : "تقديري"}
                              size="sm"
                            />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {exam.dayName} {dateLabelText} ·{" "}
                            {days === 0
                              ? "اليوم"
                              : days === 1
                                ? "غدًا"
                                : `بعد ${days.toLocaleString("ar-EG")} يوم`}
                          </p>
                        </div>
                        {days === 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            className="min-h-[44px] rounded-xl text-xs font-bold"
                            disabled={markMonthlyExamCompleted.isPending}
                            onClick={() =>
                              markMonthlyExamCompleted.mutate({
                                subjectId: exam.subjectId,
                                date: exam.date,
                              })
                            }
                          >
                            {markMonthlyExamCompleted.isPending ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <CheckCircle2 className="size-4" />
                            )}
                            خلصت الامتحان
                          </Button>
                        )}
                      </div>
                      <MonthlyExamScopeManager
                        subjectId={exam.subjectId}
                        examDate={exam.date}
                        selection={profile.data?.selection as Record<string, any> | undefined}
                      />
                    </article>
                  );
                })
              ) : (
                <EmptyStateCard
                  compact
                  title="لا توجد اختبارات شهرية قادمة في الجدول"
                  description="يمكنك إضافة مواعيد اختباراتك الخاصة يدويًا من صفحة التقويم."
                  icon={<ShieldAlert className="size-5" />}
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setLocation("/calendar")}
                      className="min-h-[44px] rounded-xl text-xs font-bold"
                    >
                      فتح التقويم
                    </Button>
                  }
                />
              )}
            </div>
          </SurfaceCard>
        </div>

        {!serverNow && (
          <SurfaceCard padding="sm" role="status" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground sm:text-sm">
                {serverClockStatus === "unavailable"
                  ? "تعذرت مزامنة التاريخ والوقت من الخادم؛ لم نستخدم ساعة جهازك."
                  : "جارٍ مزامنة التاريخ والوقت من خادم StudyFlow."}
              </p>
              {serverClockStatus === "unavailable" && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] rounded-xl text-xs"
                  onClick={() => void refreshServerClock()}
                >
                  إعادة المحاولة
                </Button>
              )}
            </div>
          </SurfaceCard>
        )}
      </div>

      {/* Welcome Guide Modal */}
      <AnimatePresence>
        {showWelcomeGuide && (
          <motion.div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-guide-title"
            onClick={event => {
              if (event.target === event.currentTarget) setShowWelcomeGuide(false);
            }}
          >
            <motion.section
              className="relative w-full max-w-xl overflow-hidden rounded-[1.8rem] border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-foreground shadow-2xl"
              initial={{ opacity: 0, y: 28, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              dir="rtl"
            >
              <header className="flex items-start justify-between gap-3 border-b border-[var(--sf-border-subtle)] px-5 py-5 sm:px-7">
                <div>
                  <p className="eyebrow">ابدأ هنا</p>
                  <h2 id="welcome-guide-title" className="mt-1.5 text-xl font-bold sm:text-2xl">
                    أهلاً بك في StudyFlow
                  </h2>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">
                    ٤ خطوات تضبط بها مساحتك وتبدأ مذاكرتك بوضوح.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => finishWelcomeGuide()}
                  className="min-h-[44px] rounded-xl text-xs text-muted-foreground"
                >
                  تخطي
                </Button>
              </header>
              <div className="px-5 py-6 sm:px-7">
                <div className="mb-5 flex items-center gap-2">
                  {welcomeGuide.map((item, index) => (
                    <button
                      type="button"
                      key={item.title}
                      onClick={() => setWelcomeGuideStep(index)}
                      aria-label={`الخطوة ${index + 1}`}
                      className={cn(
                        "h-2 flex-1 rounded-full transition-all",
                        index <= welcomeGuideStep ? "bg-[var(--sf-gold)]" : "bg-white/15",
                      )}
                    />
                  ))}
                  <span className="num mr-1 text-xs text-muted-foreground">
                    {welcomeGuideStep + 1}/4
                  </span>
                </div>
                {(() => {
                  const step = welcomeGuide[welcomeGuideStep];
                  const StepIcon = step.icon;
                  return (
                    <div>
                      <div className="flex size-14 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                        <StepIcon className="size-7" />
                      </div>
                      <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                      <p className="mt-2 text-sm leading-7 text-muted-foreground">{step.body}</p>
                      <Button
                        type="button"
                        variant="outline"
                        className="mt-5 min-h-[44px] rounded-xl text-xs font-bold"
                        onClick={() => {
                          setShowWelcomeGuide(false);
                          completeWelcomeGuide.mutate(undefined, {
                            onSuccess: () => setLocation(step.path),
                          });
                        }}
                      >
                        {step.action} <ArrowLeft className="size-4" />
                      </Button>
                    </div>
                  );
                })()}
              </div>
              <footer className="flex items-center justify-between border-t border-[var(--sf-border-subtle)] px-5 py-4 sm:px-7">
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-[44px] rounded-xl"
                  disabled={welcomeGuideStep === 0}
                  onClick={() => setWelcomeGuideStep(value => Math.max(0, value - 1))}
                >
                  السابق
                </Button>
                {welcomeGuideStep < welcomeGuide.length - 1 ? (
                  <Button
                    type="button"
                    className="sf-btn-gold min-h-[44px] rounded-xl"
                    onClick={() =>
                      setWelcomeGuideStep(value => Math.min(welcomeGuide.length - 1, value + 1))
                    }
                  >
                    التالي <ArrowLeft className="size-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="sf-btn-gold min-h-[44px] rounded-xl"
                    disabled={completeWelcomeGuide.isPending}
                    onClick={() => finishWelcomeGuide()}
                  >
                    {completeWelcomeGuide.isPending ? "جارٍ الحفظ..." : "إنهاء الدليل"}
                    <CheckCircle2 className="size-4" />
                  </Button>
                )}
              </footer>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}
