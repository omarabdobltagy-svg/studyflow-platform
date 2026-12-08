import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import FiniteStudyMap from "@/components/FiniteStudyMap";
import PlanExportActions from "@/components/PlanExportActions";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import TaskReviewResourcePanel from "@/components/TaskReviewResourcePanel";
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
import { displayCurriculumTitle } from "@/lib/curriculum-display";
import { getNextOpenPlanStep } from "@/lib/plan-actions";
import {
  buildPlannerCurriculumLanes,
  getPlannerStepCurriculum as getPlanStepCurriculum,
} from "@/lib/planner-curriculum";
import { useServerClock } from "@/lib/server-clock";
import {
  getPlannerTeacherSessions,
  groupPlannerTeacherSessions,
} from "@/lib/teacher-sessions";
import { trpc } from "@/lib/trpc";
import {
  getCairoMonthlyExamCompletionKey,
  getCairoSecondYearBaccalaureateExams,
} from "@shared/cairo-baccalaureate-exam-calendar";
import {
  formatTime12Hour,
  getCalendarDaysBetween,
  getDateKeyInTimeZone,
} from "@shared/date-time";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointProgressBranches,
  getSIESubject,
  getSIETeacher,
  matchSIECheckpointTask,
  SIE_CATALOG_META,
} from "@shared/sie-catalog";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Cpu,
  ExternalLink,
  Flag,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

type PlanningMode = "smart" | "backlog" | "teacher_sync";
type StudyPace = "relaxed" | "balanced" | "intensive";
type EnergyLevel = "low" | "normal" | "high";
type MoraleLevel = "low" | "neutral" | "good";

const PACE_DAILY_CAPACITY: Record<StudyPace, number> = {
  relaxed: 60,
  balanced: 120,
  intensive: 180,
};

type PlanStep = {
  day: string;
  title: string;
  detail: string;
  examFocus?: boolean;
  examFocusDate?: string;
  studyMethod?: {
    stages: Array<{ title: string; instruction: string; reason: string; optional?: boolean }>;
    completionCriteria: string;
    teacherPolicyNote?: string;
  };
  minutes: number;
  category: string;
  phaseId?: "exam_focus" | "backlog" | "teacher_sync" | "steady" | "review_later";
  priority?: "critical" | "high" | "medium" | "low";
  priorityScore?: number;
  priorityReason?: string;
  curriculumNodeIds?: string[];
  existingTask?: {
    id: number;
    title: string;
    status: "todo" | "done";
    confidence: "exact" | "strong";
    dueAt?: string | null;
  };
  resourceRecommendation?: {
    title: string;
    url: string;
    teacherName?: string;
    reason: string;
  };
  aiReviewBrief?: { summaryAr: string; topicsNotCovered: string[] };
  subtasks?: Array<{
    id: string;
    title: string;
    detail: string;
    curriculumNodeIds?: string[];
    startSeconds: number;
  }>;
  scheduleState?: "scheduled" | "deferred";
  dayIndex?: number | null;
  dateOffsetDays?: number | null;
  scheduleNote?: string;
  segmentIndex?: number;
  segmentCount?: number;
  plannerTaskId?: number;
  plannerTaskStatus?: "todo" | "done";
};

type PlanView = {
  title: string;
  summary: string;
  durationLabel: string;
  steps: PlanStep[];
  habits: { title: string; cue: string }[];
  quality?: {
    score: number;
    status: "ready" | "partial" | "blocked";
    blockers: string[];
    warnings: string[];
    stats: {
      availableStudyDays: number;
      studyDaysUsed: number;
      scheduledMinutes: number;
      deferredMinutes: number;
      deferredSteps: number;
      maxDailyLoadMinutes: number;
      maxSessionMinutes: number;
    };
  };
  memorySnapshot?: Record<string, any>;
  strategy?: {
    baseline: {
      createdAt: string;
      title: string;
      summary: string;
      steps: Array<{ key: string; title: string }>;
    };
    revision: {
      number: number;
      createdAt: string;
      status: "baseline" | "adapted" | "stable";
      headline: string;
      rationale: string;
      hasPreviousVersion: boolean;
      triggers: Array<{ code: string; label: string; detail: string }>;
      diff: {
        added: Array<{ key: string; title: string }>;
        removed: Array<{ key: string; title: string }>;
        rescheduled: Array<{ key: string; title: string }>;
        reprioritized: Array<{ key: string; title: string }>;
        deferred: Array<{ key: string; title: string }>;
        preservedCount: number;
      };
    };
  };
  reviewQuestion: string;
  taskSync?: {
    parentGoalId?: number;
    stageCount: number;
    taskCount: number;
    routineId?: number | null;
  };
};

type TodayExecutableTask = {
  key: string;
  taskId?: number;
  planTaskId?: string;
  title: string;
  description: string;
  subjectId?: string | null;
  subjectName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  nodeId?: string | null;
  lessonTitle?: string | null;
  englishCategoryBadge?: string | null;
  teacherName?: string | null;
  isDone: boolean;
  priority: "critical" | "high" | "medium" | "low";
  estimatedMinutes: number | null;
  dayLabel: string;
  priorityReason?: string;
  source: "daily_plan" | "tasks";
  confirmationStatus: "confirmed" | "estimated";
  reviewUrl?: string | null;
  stepIndex?: number;
};

const DAILY_SNAPSHOT_PREFIX = "SIE_DAILY_PLAN_V4:";
const DAILY_PLAN_PREFIX = "SIE_DAILY_PLAN_V5:";
const DAILY_PLAN_DRAFT_PREFIX = "SIE_DAILY_PLAN_DRAFT_V1:";
const ANNUAL_PLAN_PREFIX = "SIE_ANNUAL_PLAN_V1:";
const STUDY_PLAN_PREFIX = "SIE_STUDY_PLAN_V2:";

const DEFAULT_CUSTOM_PROMPT =
  "كوّن لي خطة مذاكرة عملية موزعة على جميع المواد المحددة في ملفي الدراسي، وليس مادة واحدة فقط. استخدم المهام الحالية وآخر موضع مكتمل وجدول حصص المدرسين، ووازن بين إنهاء المتراكم والاستعداد للمحاضرات الجديدة. اجعل عناوين المهام وشرحها بالعربية الواضحة. لا تنشئ اختبارات أو أسئلة أو واجبات من عندك.";

function isEnglishOnlyText(value: string | null | undefined): boolean {
  const text = String(value ?? "").trim();
  return /[A-Za-z]{3,}/.test(text) && !/[\u0600-\u06FF]/.test(text);
}

function displayArabicText(value: string | null | undefined, fallback: string): string {
  const text = String(value ?? "").trim();
  if (!text) return fallback;
  if (isEnglishOnlyText(text)) return fallback;
  return text
    .replace(/\bUnit\s+(\d+)\s*:/gi, "الوحدة $1:")
    .replace(/\bLesson\s+(\d+)\b/gi, "الدرس $1");
}

function displayPlanStepTitle(step: PlanStep, subjectIds: string[]): string {
  const curriculum = getPlanStepCurriculum(step, subjectIds);
  if (curriculum) {
    const isEnglish = curriculum.subjectId === "ENG1_G2_BAC";
    const unitTitle = isEnglish ? curriculum.unitTitle : displayCurriculumTitle(curriculum.unitTitle);
    const unitLabel = curriculum.unitNumber
      ? (isEnglish ? "Unit " : "الوحدة ") +
        curriculum.unitNumber.toLocaleString(isEnglish ? "en" : "ar-EG") +
        (unitTitle ? " — " + unitTitle : "")
      : unitTitle
        ? (!isEnglish && curriculum.lessonType === "story" ? "القصة المقررة · " : "") + unitTitle
        : "";
    const lessonSequence = isEnglish
      ? curriculum.branchId === "ENG_VOCABULARY"
        ? "Lesson 1 — Vocabulary"
        : curriculum.branchId === "ENG_GRAMMAR"
          ? "Lesson " + (curriculum.lessonNumber || "2") + " — Grammar"
          : curriculum.lessonNumber
            ? "Lesson " + curriculum.lessonNumber
            : ""
      : curriculum.lessonNumber
        ? (curriculum.lessonType === "story" ? "الفصل " : "الدرس ") + curriculum.lessonNumber
        : curriculum.courseSequenceNumber
          ? "الدرس " + curriculum.courseSequenceNumber.toLocaleString("ar-EG")
          : "";
    const segment =
      step.segmentIndex && step.segmentCount && step.segmentCount > 1
        ? " — الجزء " +
          step.segmentIndex.toLocaleString("ar-EG") +
          " من " +
          step.segmentCount.toLocaleString("ar-EG")
        : "";
    return [unitLabel, lessonSequence, curriculum.lesson].filter(Boolean).join(" · ") + segment;
  }
  return displayArabicText(displayCurriculumTitle(step.title), "مهمة دراسية");
}

function displayPlanStepCategory(step: PlanStep, subjectIds: string[]): string {
  const curriculum = getPlanStepCurriculum(step, subjectIds);
  if (curriculum) return curriculum.subject;
  return displayArabicText(step.category, step.existingTask ? "التزامات مسجلة" : "دراسة");
}

function displayPlanStepDetail(step: PlanStep, subjectIds: string[]): string {
  const fallback = step.existingTask
    ? "نفّذ التكليف المسجل كما هو، ثم حدّث حالة المهمة في قائمتك."
    : getPlanStepCurriculum(step, subjectIds)
      ? "ابدأ من مصدر المادة للدرس المحدد، وتابع شرح المدرس عند توفره، ثم سجّل تقدمك بعد المذاكرة."
      : "راجع المطلوب في المهمة، ونفّذه من المصدر المسجل، ثم حدّث حالتها.";
  return displayArabicText(step.detail, fallback);
}

function parseSavedPlan(record: { planJson: string }): PlanView | null {
  try {
    const saved = JSON.parse(record.planJson) as Partial<PlanView>;
    if (!saved || typeof saved.title !== "string" || !Array.isArray(saved.steps) || saved.steps.length === 0) {
      return null;
    }
    return {
      title: saved.title,
      summary: typeof saved.summary === "string" ? saved.summary : "خطة دراسية مبنية على ملفك وتقدمك.",
      durationLabel: "مهام مرنة",
      steps: saved.steps.map((raw: any) => ({
        day: "",
        title: typeof raw.title === "string" ? raw.title : "مهمة دراسية",
        detail: typeof raw.detail === "string" ? raw.detail : "نفّذ المهمة ثم سجّل تقدمك.",
        minutes: 0,
        category: typeof raw.category === "string" ? raw.category : "دراسة",
        ...raw,
      })),
      habits: Array.isArray(saved.habits) ? saved.habits : [],
      quality: saved.quality,
      memorySnapshot: saved.memorySnapshot,
      strategy:
        saved.strategy && typeof saved.strategy === "object"
          ? (saved.strategy as PlanView["strategy"])
          : undefined,
      reviewQuestion: "",
    };
  } catch {
    return null;
  }
}

export default function Planner() {
  const { now: serverNow } = useServerClock();
  const { openTaskDetail } = useShell();
  const utils = trpc.useUtils();

  const [plan, setPlan] = useState<PlanView | null>(null);
  const [approved, setApproved] = useState(false);
  const [loadedSavedDraft, setLoadedSavedDraft] = useState(false);
  const [activeTab, setActiveTab] = useState<"today" | "distribution" | "conditions" | "history">("today");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");

  // Study conditions & custom generation state
  const [selectedPace, setSelectedPace] = useState<StudyPace>("balanced");
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>("normal");
  const [moraleLevel, setMoraleLevel] = useState<MoraleLevel>("neutral");
  const [daysPerWeek, setDaysPerWeek] = useState<5 | 6 | 7>(6);
  const [resourceConstraints, setResourceConstraints] = useState("");
  const [customMode, setCustomMode] = useState<PlanningMode>("smart");
  const [customHorizonDays, setCustomHorizonDays] = useState<7 | 14>(7);
  const [customPrompt, setCustomPrompt] = useState(DEFAULT_CUSTOM_PROMPT);
  const [showCustomGenerator, setShowCustomGenerator] = useState(false);

  // Plan editor state
  const [editingStep, setEditingStep] = useState<{ index: number; title: string; detail: string } | null>(null);
  const [stepFilter, setStepFilter] = useState<"all" | "open" | "done">("all");

  const historyInitialized = useRef(false);
  const initialDailyGenerationStarted = useRef(false);
  const conditionsInitialized = useRef(false);

  const history = trpc.plans.list.useQuery();
  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: true,
  });
  const learning = trpc.learning.get.useQuery(undefined, { staleTime: 15_000 });
  const tasksQuery = trpc.tasks.list.useQuery(undefined, { staleTime: 15_000 });
  const calendarQuery = trpc.calendar.list.useQuery(
    { timeZone: "Africa/Cairo" },
    { staleTime: 30_000 },
  );
  const providersQuery = trpc.orchestration.providers.useQuery(undefined, { staleTime: 30_000 });

  const subjectIds = useMemo(() => profile.data?.subjectIds ?? [], [profile.data?.subjectIds]);
  const activeDailyPlan = trpc.plans.currentDaily.useQuery(undefined, {
    enabled: !profile.isLoading && !profile.isError && subjectIds.length > 0,
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    refetchInterval: query =>
      query.state.data?.needsRefresh ? 900 : query.state.data?.plan ? 20_000 : false,
  });

  const todayDateObj = serverNow ?? new Date();
  const todayCairo = getDateKeyInTimeZone(todayDateObj, "Africa/Cairo");
  const todayHeadingFormatted = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo",
  }).format(todayDateObj);

  const dailyMinutes = PACE_DAILY_CAPACITY[selectedPace];

  useEffect(() => {
    if (profile.isLoading || profile.isError || conditionsInitialized.current || !profile.data) return;
    const selection = (profile.data.selection ?? {}) as Record<string, any>;
    const conditions = (selection.studyConditions ?? {}) as Record<string, unknown>;
    const configuredMinutes = Number(conditions.dailyMinutes);
    if (Number.isFinite(configuredMinutes) && configuredMinutes > 0) {
      setSelectedPace(
        configuredMinutes <= 60 ? "relaxed" : configuredMinutes <= 150 ? "balanced" : "intensive",
      );
    }
    if (conditions.energyLevel === "low" || conditions.energyLevel === "normal" || conditions.energyLevel === "high") {
      setEnergyLevel(conditions.energyLevel);
    }
    if (conditions.moraleLevel === "low" || conditions.moraleLevel === "neutral" || conditions.moraleLevel === "good") {
      setMoraleLevel(conditions.moraleLevel);
    }
    if (conditions.daysPerWeek === 5 || conditions.daysPerWeek === 6 || conditions.daysPerWeek === 7) {
      setDaysPerWeek(conditions.daysPerWeek);
    }
    if (typeof conditions.resourceConstraints === "string") {
      setResourceConstraints(conditions.resourceConstraints);
    }
    conditionsInitialized.current = true;
  }, [profile.data, profile.isLoading, profile.isError]);

  const savedPlans = useMemo(
    () =>
      (history.data || [])
        .flatMap(record => {
          const saved = parseSavedPlan(record);
          const prompt = String(record.prompt || "");
          const isLegacyAnnualPlan =
            prompt.startsWith(ANNUAL_PLAN_PREFIX) ||
            saved?.title.includes("الخطة السنوية") ||
            saved?.title.includes("الخطة القديمة");
          const isDailyPlanRecord =
            prompt.startsWith(DAILY_SNAPSHOT_PREFIX) || prompt.startsWith(DAILY_PLAN_PREFIX);
          const isUncommittedAutoDraft = prompt.startsWith(DAILY_PLAN_DRAFT_PREFIX);
          const isLegacyManualPlan = prompt.startsWith(STUDY_PLAN_PREFIX);
          if (!saved || isLegacyAnnualPlan || isDailyPlanRecord || isUncommittedAutoDraft || isLegacyManualPlan) {
            return [];
          }
          return [{ id: record.id, createdAt: record.createdAt, plan: saved }];
        })
        .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()),
    [history.data],
  );

  // Mutations
  const ensureDaily = trpc.plans.ensureDaily.useMutation({
    onSuccess: async result => {
      setPlan({
        ...result.plan,
        habits: Array.isArray(result.plan.habits) ? result.plan.habits : [],
        steps: Array.isArray(result.plan.steps) ? result.plan.steps : [],
        reviewQuestion: "",
        taskSync: {
          stageCount: result.taskCount,
          taskCount: result.taskCount,
        },
      });
      setApproved(true);
      setLoadedSavedDraft(false);
      await Promise.all([
        utils.plans.currentDaily.invalidate(),
        utils.tasks.list.invalidate(),
        utils.goals.list.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.plans.list.invalidate(),
      ]);
      toast.success(
        result.generated
          ? "تم بناء خطة التنفيذ ومزامنة المهام."
          : "خطتك الحالية متزامنة مع أحدث بياناتك.",
      );
    },
    onError: error => toast.error("تعذّر تحديث الخطة: " + error.message),
  });

  const generateCustomPlan = trpc.plans.generate.useMutation({
    onSuccess: async result => {
      const parsed = parseSavedPlan({ planJson: JSON.stringify(result) });
      if (parsed) {
        setPlan(parsed);
        setApproved(false);
        setLoadedSavedDraft(true);
        setShowCustomGenerator(false);
        setActiveTab("distribution");
      }
      await utils.plans.list.invalidate();
      toast.success("تم إنشاء مسودة خطة مخصصة للمراجعة قبل الاعتماد.");
    },
    onError: error => toast.error("تعذّر إنشاء المسودة: " + error.message),
  });

  const approvePlan = trpc.plans.approve.useMutation({
    onSuccess: async result => {
      setApproved(true);
      setPlan(current => {
        if (!current) return current;
        const authoritative =
          "plan" in result && result.plan
            ? { ...(result.plan as unknown as PlanView), reviewQuestion: "" }
            : current;
        return {
          ...authoritative,
          taskSync: {
            parentGoalId: result.parentGoalId,
            stageCount: result.taskCount,
            taskCount: result.taskCount,
            routineId: result.routineId ?? null,
          },
        };
      });
      await Promise.all([
        utils.plans.currentDaily.invalidate(),
        utils.tasks.list.invalidate(),
        utils.goals.list.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.plans.list.invalidate(),
      ]);
      toast.success(`تم اعتماد الخطة وربط ${result.taskCount} خطوة بقائمة المهام.`);
    },
    onError: error => toast.error("تعذّر اعتماد الخطة: " + error.message),
  });

  const updateConditions = trpc.plans.updateStudyConditions.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
      ]);
      toast.success("تم حفظ ظروف الدراسة اليومية وستُعاد موازنة الأولويات تلقائيًا.");
    },
    onError: error => toast.error("تعذّر حفظ الظروف: " + error.message),
  });

  const deleteSavedPlan = trpc.plans.delete.useMutation({
    onSuccess: async () => {
      await utils.plans.list.invalidate();
      toast.success("تم حذف المسودة من السجل.");
    },
    onError: error => toast.error("تعذّر حذف الخطة: " + error.message),
  });

  const deleteAllPlans = trpc.plans.deleteAll.useMutation({
    onSuccess: async result => {
      setPlan(null);
      setApproved(false);
      setLoadedSavedDraft(false);
      historyInitialized.current = true;
      await Promise.all([
        utils.plans.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.tasks.list.invalidate(),
        utils.goals.list.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      toast.success(`تم حذف ${result.deletedPlans} خطة و${result.deletedTasks} مهمة مرتبطة.`);
    },
    onError: error => toast.error("تعذّر مسح الخطط: " + error.message),
  });

  useEffect(() => {
    const waitingForActivePlan = subjectIds.length > 0 && activeDailyPlan.isLoading;
    if (
      profile.isLoading ||
      profile.isError ||
      history.isLoading ||
      history.isError ||
      waitingForActivePlan ||
      historyInitialized.current
    ) {
      return;
    }
    historyInitialized.current = true;

    const active = activeDailyPlan.data?.plan
      ? parseSavedPlan({ planJson: JSON.stringify(activeDailyPlan.data.plan) })
      : null;
    if (active) {
      setPlan(active);
      setApproved(true);
      setLoadedSavedDraft(false);
      return;
    }
    if (savedPlans.length > 0) {
      setPlan(savedPlans[0].plan);
      setApproved(false);
      setLoadedSavedDraft(true);
    }
  }, [
    history.isLoading,
    history.isError,
    savedPlans,
    subjectIds.length,
    profile.isLoading,
    profile.isError,
    activeDailyPlan.isLoading,
    activeDailyPlan.isError,
    activeDailyPlan.data?.plan,
  ]);

  useEffect(() => {
    if (initialDailyGenerationStarted.current || ensureDaily.isPending || !historyInitialized.current) return;
    if (profile.isLoading || profile.isError || !subjectIds.length) return;
    if (history.isLoading || history.isError) return;
    if (activeDailyPlan.isLoading || activeDailyPlan.isError || !activeDailyPlan.data) return;
    if (activeDailyPlan.data.plan || activeDailyPlan.data.generatedAt || savedPlans.length > 0 || plan) return;

    initialDailyGenerationStarted.current = true;
    ensureDaily.mutate({ dailyMinutes, forceRebuild: false });
  }, [
    subjectIds.length,
    profile.isLoading,
    profile.isError,
    history.isLoading,
    history.isError,
    savedPlans.length,
    activeDailyPlan.data,
    activeDailyPlan.isLoading,
    activeDailyPlan.isError,
    plan,
    dailyMinutes,
    ensureDaily.isPending,
  ]);

  useEffect(() => {
    if (!historyInitialized.current || !approved || loadedSavedDraft || !activeDailyPlan.data?.plan) return;
    const refreshed = parseSavedPlan({ planJson: JSON.stringify(activeDailyPlan.data.plan) });
    if (refreshed) setPlan(refreshed);
  }, [activeDailyPlan.data?.plan, approved, loadedSavedDraft]);

  // Derived data: Honest Engine Mode
  const engineStatus = useMemo(() => {
    const providers = providersQuery.data?.providers ?? [];
    const externalAvailable = providers.filter(
      p => p.id !== "deterministic_local" && p.available && p.configured,
    );
    const snapshotEngine =
      typeof plan?.memorySnapshot?.engineMode === "string"
        ? plan.memorySnapshot.engineMode
        : typeof plan?.memorySnapshot?.providerUsed === "string"
          ? plan.memorySnapshot.providerUsed
          : null;

    if (externalAvailable.length > 0 && snapshotEngine && snapshotEngine !== "deterministic_local") {
      return {
        isDeterministic: false,
        badgeLabel: `مزود AI متصل (${externalAvailable[0].labelAr})`,
        detail: "الخطة مدعومة بالمزوّد اللغوي المهيأ مع التحقق الحتمي من المنهج والفجوات.",
      };
    }

    return {
      isDeterministic: true,
      badgeLabel: "المحرك المحلي الحتمي (صفر تكلفة)",
      detail:
        externalAvailable.length > 0
          ? "تم ترتيب الخطة حتميًا من بيانات المنهج والتزاماتك الحالية دون استدعاء نموذج لغوي خارجي."
          : "لا يوجد مزوّد لغوي خارجي متاح؛ يتم ترتيب خطة اليوم حتميًا بدقة من فجواتك ومهامك دون أي تكلفة.",
    };
  }, [providersQuery.data?.providers, plan?.memorySnapshot]);

  // Derived data: Upcoming Exams + Teacher Schedules Strip
  const selection = (profile.data?.selection ?? {}) as Record<string, any>;
  const teacherChoices = (selection.teacherChoices ?? profile.data?.teacherSelections ?? {}) as Record<
    string,
    string
  >;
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

  const upcomingExamDestinations = useMemo(() => {
    const completions = (selection.monthlyExamCompletions ?? {}) as Record<string, unknown>;
    const cairoExams = getCairoSecondYearBaccalaureateExams(profile.data)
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
        status: (exam.schoolConfirmed ? "confirmed" : "estimated") as "confirmed" | "estimated",
        sourceNote: exam.schoolConfirmed
          ? "موعد مؤكد من المدرسة"
          : "جدول مديرية القاهرة المقترح",
        daysUntil: Math.max(0, getCalendarDaysBetween(todayCairo, exam.date)),
      }));

    const calendarExams = (calendarQuery.data ?? []).flatMap(event => {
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
          subjectId: undefined as string | undefined,
          title,
          date: dateKey,
          status: "confirmed" as const,
          sourceNote: "موعد مسجل في تقويمك",
          daysUntil: Math.max(0, getCalendarDaysBetween(todayCairo, dateKey)),
        },
      ];
    });

    return [...calendarExams, ...cairoExams].sort((a, b) => a.date.localeCompare(b.date));
  }, [profile.data, selection.monthlyExamCompletions, todayCairo, calendarQuery.data]);

  const upcomingTeacherSessionGroups = useMemo(() => {
    const sessions = getPlannerTeacherSessions(profile.data, todayDateObj);
    return groupPlannerTeacherSessions(sessions);
  }, [profile.data, todayDateObj]);

  // Derived data: Primary Today Executable Tasks ("مهام اليوم — [اليوم والتاريخ]")
  const todayTasks = useMemo<TodayExecutableTask[]>(() => {
    const result: TodayExecutableTask[] = [];
    const seenExistingTaskIds = new Set<number>();

    if (plan?.steps?.length) {
      // Prioritize steps scheduled for today (dateOffsetDays === 0) or open prioritized steps
      const ordered = plan.steps
        .map((step, index) => ({ step, index }))
        .filter(({ step }) => step.scheduleState !== "deferred")
        .sort((a, b) => {
          const aToday = a.step.dateOffsetDays === 0 ? 0 : 1;
          const bToday = b.step.dateOffsetDays === 0 ? 0 : 1;
          if (aToday !== bToday) return aToday - bToday;
          return a.index - b.index;
        });

      const todayExplicit = ordered.filter(item => item.step.dateOffsetDays === 0);
      const primarySlice = todayExplicit.length > 0 ? todayExplicit : ordered.slice(0, 8);

      for (const { step, index } of primarySlice) {
        if (step.existingTask?.id) seenExistingTaskIds.add(step.existingTask.id);
        if (typeof step.plannerTaskId === "number") seenExistingTaskIds.add(step.plannerTaskId);

        const curriculum = getPlanStepCurriculum(step, subjectIds);
        const isDone =
          step.plannerTaskStatus === "done" || step.existingTask?.status === "done";

        let englishCategoryBadge: string | null = null;
        if (curriculum?.subjectId === "ENG1_G2_BAC" && step.curriculumNodeIds?.[0]) {
          const branch = getSIECheckpointProgressBranches(curriculum.subjectId).find(
            b => b.branchId === curriculum.branchId,
          );
          const choice = branch?.choices.find(c => c.nodeId === step.curriculumNodeIds?.[0]);
          if (choice) {
            englishCategoryBadge = getEnglishCategoryBadgeLabel(getEnglishLessonCategory(choice));
          }
        }

        const teacherId = curriculum?.subjectId ? teacherChoices[curriculum.subjectId] : undefined;
        const teacherName = teacherId ? getSIETeacher(teacherId)?.nameAr ?? null : null;

        result.push({
          key: `plan-step-${index}-${step.plannerTaskId ?? step.existingTask?.id ?? step.title}`,
          taskId: step.plannerTaskId ?? step.existingTask?.id,
          planTaskId: `step-${index}`,
          title: displayPlanStepTitle(step, subjectIds),
          description: displayPlanStepDetail(step, subjectIds),
          subjectId: curriculum?.subjectId ?? null,
          subjectName: curriculum?.subject ?? displayPlanStepCategory(step, subjectIds),
          branchId: curriculum?.branchId ?? null,
          branchName: curriculum?.branch ?? null,
          nodeId: step.curriculumNodeIds?.[0] ?? null,
          lessonTitle: curriculum?.lesson ?? null,
          englishCategoryBadge,
          teacherName: step.resourceRecommendation?.teacherName ?? teacherName,
          isDone,
          priority: step.priority ?? "medium",
          estimatedMinutes: step.minutes > 0 ? step.minutes : null,
          dayLabel: step.dateOffsetDays === 0 ? "اليوم" : step.day || "مهام اليوم",
          priorityReason: step.priorityReason,
          source: "daily_plan",
          confirmationStatus: step.existingTask ? "confirmed" : "estimated",
          reviewUrl: step.resourceRecommendation?.url ?? null,
          stepIndex: index,
        });
      }
    }

    // Add real DB tasks due today (or overdue open tasks) that aren't already represented in plan steps
    for (const task of tasksQuery.data ?? []) {
      if (seenExistingTaskIds.has(task.id)) continue;
      const dueDateKey = task.dueAt
        ? getDateKeyInTimeZone(
            task.dueAt instanceof Date ? task.dueAt : new Date(String(task.dueAt)),
            "Africa/Cairo",
          )
        : null;
      const isDueTodayOrOverdue = dueDateKey !== null && dueDateKey <= todayCairo;
      if (!isDueTodayOrOverdue && result.length >= 6) continue;
      if (task.status === "done" && dueDateKey !== todayCairo) continue;

      const match = subjectIds.length
        ? matchSIECheckpointTask(subjectIds, [task.title, task.notes ?? ""].join(" "))
        : null;
      const subjectName = match ? getSIESubject(match.subjectId)?.nameAr ?? null : null;
      const teacherId = match ? teacherChoices[match.subjectId] : undefined;

      result.push({
        key: `db-task-${task.id}`,
        taskId: task.id,
        title: match
          ? `${subjectName ?? "مادة دراسية"} · ${displayCurriculumTitle(match.title)}`
          : displayArabicText(task.title, "مهمة مسجلة"),
        description: displayArabicText(
          task.notes,
          "مهمة مسجلة في قائمتك — انقر لفتح التفاصيل وتحديث التنفيذ.",
        ),
        subjectId: match?.subjectId ?? null,
        subjectName: subjectName ?? displayArabicText(task.category, "مهمة عامة"),
        branchId: match?.branchId ?? null,
        branchName: match?.branchTitle ?? null,
        nodeId: match?.nodeId ?? null,
        lessonTitle: match ? displayCurriculumTitle(match.title) : null,
        teacherName: teacherId ? getSIETeacher(teacherId)?.nameAr ?? null : null,
        isDone: task.status === "done",
        priority: task.priority === "high" ? "high" : task.priority === "low" ? "low" : "medium",
        estimatedMinutes:
          typeof task.estimatedMinutes === "number" && task.estimatedMinutes > 0
            ? task.estimatedMinutes
            : null,
        dayLabel: dueDateKey === todayCairo ? "مستحق اليوم" : dueDateKey && dueDateKey < todayCairo ? "متأخر" : "مفتوح",
        source: "tasks",
        confirmationStatus: "confirmed",
      });
    }

    return result;
  }, [plan?.steps, tasksQuery.data, subjectIds, teacherChoices, todayCairo]);

  // Metrics
  const planStepCount = plan?.steps.length ?? 0;
  const completedPlanCount =
    plan?.steps.filter(s => s.plannerTaskStatus === "done" || s.existingTask?.status === "done").length ?? 0;
  const todayOpenCount = todayTasks.filter(t => !t.isDone).length;
  const todayDoneCount = todayTasks.filter(t => t.isDone).length;
  const taskRows = tasksQuery.data ?? [];
  const openTaskCount = taskRows.filter(t => t.status !== "done").length;

  // Plan editor helpers
  const updatePlan = (next: PlanView) => {
    setPlan({ ...next, quality: undefined });
    setApproved(false);
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    if (!plan) return;
    const dest = index + direction;
    if (dest < 0 || dest >= plan.steps.length) return;
    const steps = [...plan.steps];
    [steps[index], steps[dest]] = [steps[dest], steps[index]];
    updatePlan({ ...plan, steps });
  };

  const removeStep = (index: number) => {
    if (!plan || plan.steps.length <= 1) return;
    updatePlan({ ...plan, steps: plan.steps.filter((_, i) => i !== index) });
  };

  const addStep = () => {
    if (!plan) return;
    updatePlan({
      ...plan,
      steps: [
        ...plan.steps,
        {
          day: "اليوم",
          title: "مهمة مذاكرة جديدة",
          detail: "حدد الدرس أو الواجب المطلوب تنفيذه في هذه الخطوة.",
          minutes: 30,
          category: "دراسة",
          priority: "medium",
          dateOffsetDays: 0,
          dayIndex: plan.steps.length + 1,
          curriculumNodeIds: [],
        },
      ],
    });
  };

  const saveStepEdit = () => {
    if (!editingStep || !plan) return;
    updatePlan({
      ...plan,
      steps: plan.steps.map((step, i) =>
        i === editingStep.index
          ? {
              ...step,
              title: editingStep.title.trim() || step.title,
              detail: editingStep.detail.trim() || step.detail,
            }
          : step,
      ),
    });
    setEditingStep(null);
  };

  const approveCurrentPlan = () => {
    if (!plan || approvePlan.isPending) return;
    approvePlan.mutate({
      plan: {
        title: plan.title,
        summary: plan.summary,
        steps: plan.steps.map((step, index) => ({
          ...step,
          day: step.day || `اليوم ${index + 1}`,
        })),
      },
      schedule: {
        startDate: todayCairo,
        dailyMinutes,
        daysPerWeek,
        horizonDays: customHorizonDays,
        mode: "topic",
      },
    });
  };

  const saveConditions = () => {
    updateConditions.mutate({
      energyLevel,
      moraleLevel,
      dailyMinutes,
      daysPerWeek,
      resourceConstraints: resourceConstraints.trim(),
    });
  };

  const runCustomGenerate = () => {
    generateCustomPlan.mutate({
      prompt: customPrompt.trim().length >= 12 ? customPrompt.trim() : DEFAULT_CUSTOM_PROMPT,
      includeStudentProfile: true,
      dailyMinutes,
      daysPerWeek,
      planningMode: customMode,
      horizonDays: customHorizonDays,
      startDate: todayCairo,
      pace: selectedPace,
      paceLevel: selectedPace === "relaxed" ? 1 : selectedPace === "balanced" ? 2 : 3,
      deadline: null,
    });
  };

  const openExecutableTask = (task: TodayExecutableTask) => {
    openTaskDetail({
      taskId: task.taskId,
      planTaskId: task.planTaskId,
      title: task.title,
      description: task.description,
      subjectId: task.subjectId,
      subjectName: task.subjectName,
      branchId: task.branchId,
      branchName: task.branchName,
      nodeId: task.nodeId,
      lessonTitle: task.lessonTitle,
      teacherName: task.teacherName,
      status: task.isDone ? "done" : "todo",
      priority: task.priority,
      estimatedMinutes: task.estimatedMinutes,
      source: task.source,
      confirmationStatus: task.confirmationStatus,
      reviewUrl: task.reviewUrl,
    });
  };

  const filteredPlanEntries = useMemo(() => {
    if (!plan) return [];
    return plan.steps
      .map((step, index) => ({ step, index }))
      .filter(({ step }) => {
        const done = step.plannerTaskStatus === "done" || step.existingTask?.status === "done";
        if (stepFilter === "done") return done;
        if (stepFilter === "open") return !done;
        return true;
      });
  }, [plan, stepFilter]);

  const distributionLanes = useMemo(
    () => buildPlannerCurriculumLanes(filteredPlanEntries, subjectIds),
    [filteredPlanEntries, subjectIds],
  );

  const nextOpenStep = getNextOpenPlanStep(plan?.steps);

  return (
    <DashboardLayout
      title="خطة المذاكرة اليومية"
      description="تخطيط عملي بالمهام أولًا يربط جدول يومك بخريطة المسار المحدود ومواعيد الامتحانات والمدرسين."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={ensureDaily.isPending || !subjectIds.length}
            onClick={() => ensureDaily.mutate({ dailyMinutes, forceRebuild: true })}
            className="min-h-10 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs font-bold"
          >
            {ensureDaily.isPending ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
            )}
            تحديث الترتيب اليومي
          </Button>
          <a
            href="/reviews"
            data-testid="planner-youtube-reviews-link"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] px-3 text-xs font-bold text-foreground transition-colors hover:border-[var(--sf-gold-border)]"
          >
            مؤشرات المراجعة
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      }
    >
      <div className="space-y-6 pb-8">
        {history.isError && (
          <QueryErrorNotice onRetry={() => void history.refetch()} label="تعذّر تحميل سجل الخطط." />
        )}
        {profile.isError && (
          <QueryErrorNotice onRetry={() => void profile.refetch()} label="تعذّر تحميل ملفك الدراسي." />
        )}

        {/* Top Operational Banner + Honest Engine Indicator */}
        <GlassPanel accent="gold" intensity="strong" padding="lg" className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="sf-gold-pill">
                  <Cpu className="size-3.5" aria-hidden="true" />
                  {engineStatus.badgeLabel}
                </span>
                <StatusBadge
                  status={approved ? "approved" : plan ? "awaiting_approval" : "not_started"}
                  label={approved ? "خطة معتمدة ومتزامنة" : plan ? "مسودة بانتظار اعتمادك" : "بدون خطة نشطة"}
                />
                {activeDailyPlan.data?.needsRefresh && (
                  <StatusBadge status="running" label="جارٍ إعادة الموازنة" />
                )}
              </div>
              <h1 className="text-lg font-extrabold text-foreground sm:text-2xl">
                {plan ? displayArabicText(plan.title, "خطة المذاكرة بالمهام") : "تخطيط مذاكرتك بالمهام الفعلية"}
              </h1>
              <p className="max-w-3xl text-xs leading-6 text-muted-foreground sm:text-sm">
                {engineStatus.detail}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {plan && <PlanExportActions plan={plan} studentName={profile.data?.studentName} />}
              {plan && !approved && (
                <Button
                  type="button"
                  onClick={approveCurrentPlan}
                  disabled={approvePlan.isPending || !plan.steps.length}
                  className="sf-btn-gold"
                >
                  {approvePlan.isPending ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  )}
                  اعتماد الخطة ومزامنة المهام
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricTile
              label="مهام اليوم"
              value={todayTasks.length}
              hint={`${todayDoneCount.toLocaleString("ar-EG")} منجزة · ${todayOpenCount.toLocaleString("ar-EG")} متبقية`}
              tone="gold"
              icon={<BookOpenCheck className="size-4" />}
              loading={activeDailyPlan.isLoading && !plan}
            />
            <MetricTile
              label="خطوات الخطة"
              value={planStepCount}
              hint={`${completedPlanCount.toLocaleString("ar-EG")} مكتملة من التوزيع`}
              tone="completed"
              icon={<Layers className="size-4" />}
              loading={activeDailyPlan.isLoading && !plan}
            />
            <MetricTile
              label="المهام المفتوحة"
              value={openTaskCount}
              hint="في قائمة مهامك الفعلية"
              tone="wine"
              icon={<Clock3 className="size-4" />}
              loading={tasksQuery.isLoading}
            />
            <MetricTile
              label="الامتحان الأقرب"
              value={
                upcomingExamDestinations[0]
                  ? `${upcomingExamDestinations[0].daysUntil} يوم`
                  : "—"
              }
              hint={upcomingExamDestinations[0]?.title ?? "لم يُسجَّل موعد بعد"}
              tone="warning"
              icon={<Flag className="size-4" />}
              loading={profile.isLoading}
            />
          </div>
        </GlassPanel>

        {/* Primary Daily Execution Section: مهام اليوم — [اليوم والتاريخ] */}
        <SurfaceCard variant="elevated" padding="md" className="space-y-4">
          <header className="sf-section-header">
            <div className="sf-section-header-copy">
              <span className="eyebrow">التنفيذ اليومي بالمهام</span>
              <div className="sf-section-header-title-row">
                <h2
                  data-testid="planner-today-heading"
                  className="text-base font-bold text-foreground sm:text-lg"
                >
                  {`مهام اليوم — ${todayHeadingFormatted}`}
                </h2>
                <span className="sf-wine-badge num">
                  {todayOpenCount.toLocaleString("ar-EG")} متبقية
                </span>
              </div>
              <p className="max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                اضغط على أي مهمة لفتح نافذة التفاصيل الموحدة وتسجيل التقدم أو مراجعة الدرس.
              </p>
            </div>
            {nextOpenStep && (
              <div className="sf-section-header-actions">
                <span className="text-xs font-semibold text-[var(--sf-gold)]">
                  الأولوية الأولى: {displayPlanStepTitle(nextOpenStep, subjectIds)}
                </span>
              </div>
            )}
          </header>

          {profile.isLoading || (activeDailyPlan.isLoading && !plan) ? (
            <RouteSkeleton />
          ) : !subjectIds.length ? (
            <EmptyStateCard
              title="ملفك الدراسي يحتاج إلى استكمال"
              description="اختر الصف والمواد والمدرسين أولًا لنبني لك مهام يومية مرتبطة بمنهجك."
              action={
                <a href="/settings/academic" className="sf-btn-gold inline-flex items-center gap-2">
                  إعداد الملف الدراسي
                </a>
              }
            />
          ) : todayTasks.length === 0 ? (
            <EmptyStateCard
              compact
              title="لا توجد مهام يومية مفتوحة الآن"
              description="اضغط «تحديث الترتيب اليومي» لتوليد مهام جديدة من موضعك الحالي، أو افتح الخريطة المحدودة أدناه."
              action={
                <Button
                  type="button"
                  onClick={() => ensureDaily.mutate({ dailyMinutes, forceRebuild: true })}
                  disabled={ensureDaily.isPending}
                  className="sf-btn-gold"
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  إنشاء مهام اليوم
                </Button>
              }
            />
          ) : (
            <ol className="space-y-2.5">
              {todayTasks.map((task, idx) => (
                <li key={task.key}>
                  <button
                    type="button"
                    onClick={() => openExecutableTask(task)}
                    className={
                      "group flex w-full min-w-0 flex-col gap-2.5 rounded-2xl border p-3.5 text-right transition-all sm:flex-row sm:items-center sm:justify-between " +
                      (task.isDone
                        ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)]/25 opacity-85"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] hover:border-[var(--sf-gold-border)] hover:bg-[var(--sf-bg-surface)]")
                    }
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={
                          "grid size-8 shrink-0 place-items-center rounded-xl border text-xs font-bold num " +
                          (task.isDone
                            ? "border-[var(--sf-state-completed)] bg-[var(--sf-state-completed)] text-[#0B0B0D]"
                            : "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]")
                        }
                      >
                        {task.isDone ? <CheckCircle2 className="size-4" /> : idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-sm font-bold text-foreground group-hover:text-[var(--sf-gold-bright)]">
                            {task.title}
                          </strong>
                        </div>
                        <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {task.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {task.subjectName && (
                            <span className="rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                              {task.subjectName}
                            </span>
                          )}
                          {task.branchName && (
                            <span className="rounded-full border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                              {task.branchName}
                            </span>
                          )}
                          {task.englishCategoryBadge && (
                            <span className="rounded-full border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sf-gold-bright)]">
                              {task.englishCategoryBadge}
                            </span>
                          )}
                          <span className="rounded-full border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-2 py-0.5 text-[11px] text-muted-foreground num">
                            {task.estimatedMinutes ? `${task.estimatedMinutes} د` : "وقت مرن"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      <StatusBadge status={task.isDone ? "done" : "todo"} size="sm" />
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sf-gold)]">
                        فتح التفاصيل <ExternalLink className="size-3" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </SurfaceCard>

        {/* Prominent Finite Visual Study Map */}
        <FiniteStudyMap
          selectedSubjectId={selectedSubjectId}
          onSelectSubjectId={setSelectedSubjectId}
          compact
        />

        {/* Upcoming Exam Destinations & Teacher Schedules Strip */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SurfaceCard variant="wine" padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="محطات الامتحانات"
              title="الامتحانات القادمة وحالة تأكيدها"
              action={
                <a
                  href="/exams"
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] px-3 text-xs font-bold text-foreground hover:border-[var(--sf-gold)]"
                >
                  إدارة النطاق والمواعيد <ArrowUpRight className="size-3.5" />
                </a>
              }
            />
            {upcomingExamDestinations.length === 0 ? (
              <EmptyStateCard
                compact
                title="لا توجد امتحانات مسجلة حاليًا"
                description="أضف موعد الامتحان في التقويم أو راجع مركز الامتحانات لتظهر الوجهة هنا."
              />
            ) : (
              <ul className="space-y-2">
                {upcomingExamDestinations.slice(0, 4).map(exam => (
                  <li
                    key={exam.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]/90 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <strong className="block truncate text-xs font-bold text-foreground sm:text-sm">
                        {exam.title}
                      </strong>
                      <small className="text-[11px] text-muted-foreground">
                        {new Intl.DateTimeFormat("ar-EG", {
                          weekday: "short",
                          day: "numeric",
                          month: "long",
                          timeZone: "Africa/Cairo",
                        }).format(new Date(exam.date + "T12:00:00"))}{" "}
                        · بعد {exam.daysUntil.toLocaleString("ar-EG")} يوم
                      </small>
                    </div>
                    <ConfirmationBadge
                      status={exam.status}
                      sourceNote={exam.sourceNote}
                      size="sm"
                    />
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>

          <SurfaceCard variant="default" padding="md" className="space-y-3">
            <SectionHeader
              eyebrow="جداول المدرسين"
              title="الحصص الأسبوعية القادمة"
              action={
                <a
                  href="/exams"
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-xs font-bold text-foreground hover:border-[var(--sf-gold-border)]"
                >
                  متابعة الحصص <ArrowUpRight className="size-3.5" />
                </a>
              }
            />
            {upcomingTeacherSessionGroups.length === 0 ? (
              <EmptyStateCard
                compact
                title="لم تُسجّل مواعيد حصص"
                description="أضف مواعيد المدرسين من الملف الدراسي ليتم التحضير قبل كل حصة."
              />
            ) : (
              <ul className="space-y-2">
                {upcomingTeacherSessionGroups.slice(0, 4).map(group => {
                  const nextSession = group.sessions[0];
                  const isEstimated = unfixedScheduleSet.has(group.subjectId);
                  return (
                    <li
                      key={group.key}
                      data-testid={`planner-teacher-schedule-${group.subjectId}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <strong className="block truncate text-xs font-bold text-foreground sm:text-sm">
                          {group.subjectName} — {group.teacherName}
                        </strong>
                        <small className="text-[11px] text-muted-foreground">
                          {nextSession.dateLabel} ·{" "}
                          {formatTime12Hour(nextSession.time, "ar-EG", "UTC")}
                        </small>
                      </div>
                      <ConfirmationBadge
                        status={isEstimated ? "estimated" : "confirmed"}
                        label={isEstimated ? "موعد افتراضي" : "موعد مسجل"}
                        size="sm"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>
        </div>

        {/* Navigation Tabs for Plan Distribution, Study Conditions/Custom Generator, and Saved History */}
        <SurfaceCard variant="default" padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border-subtle)] pb-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="إدارة خطة المذاكرة">
              {(
                [
                  ["today", "قرار المحرك والتفاصيل", Sparkles],
                  ["distribution", "خطة التنفيذ الكاملة", Layers],
                  ["conditions", "ظروف الدراسة والتوليد المخصص", SlidersHorizontal],
                  ["history", "سجل المسودات", CalendarClock],
                ] as const
              ).map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tabKey}
                  onClick={() => setActiveTab(tabKey)}
                  className={
                    "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors " +
                    (activeTab === tabKey
                      ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                      : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground hover:text-foreground")
                  }
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowCustomGenerator(v => !v);
                setActiveTab("conditions");
              }}
              className="min-h-9 rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
            >
              <Plus className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
              إنشاء مسودة مخصصة
            </Button>
          </div>

          {activeTab === "today" && (
            <div className="space-y-4">
              {plan?.strategy ? (
                <div
                  className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                  data-testid="planner-decision-panel"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="eyebrow block">قرار محرك التخطيط</span>
                      <strong className="text-sm font-bold text-foreground">
                        {plan.strategy.revision.headline}
                      </strong>
                    </div>
                    <StatusBadge
                      status={plan.strategy.revision.status === "adapted" ? "partial" : "ready"}
                      label={
                        plan.strategy.revision.status === "baseline"
                          ? "النسخة الأساسية"
                          : plan.strategy.revision.status === "adapted"
                            ? "خطة معدّلة"
                            : "مستقرة"
                      }
                      size="sm"
                    />
                  </div>
                  <p className="text-xs leading-6 text-muted-foreground">
                    {plan.strategy.revision.rationale}
                  </p>
                  {plan.strategy.revision.triggers.length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {plan.strategy.revision.triggers.map((trigger, i) => (
                        <div
                          key={trigger.code + i}
                          className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3"
                        >
                          <strong className="block text-xs text-[var(--sf-gold)]">
                            {trigger.label}
                          </strong>
                          <p className="mt-1 text-xs text-muted-foreground">{trigger.detail}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <EmptyStateCard
                  compact
                  title="تفاصيل الترتيب جاهزة في الخطة"
                  description="انتقل إلى «خطة التنفيذ الكاملة» لعرض أو تعديل جميع الخطوات والوحدات."
                />
              )}

              {plan?.habits && plan.habits.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {plan.habits.map((habit, i) => (
                    <div
                      key={habit.title + i}
                      className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3"
                    >
                      <strong className="block text-xs font-bold text-foreground">
                        {displayArabicText(habit.title, "عادة مذاكرة")}
                      </strong>
                      <small className="mt-1 block text-[11px] text-muted-foreground">
                        {displayArabicText(habit.cue, "تذكير عملي للاستمرارية.")}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "distribution" && (
            <div className="space-y-4">
              {!plan ? (
                <EmptyStateCard
                  compact
                  title="لا توجد خطة محملة بعد"
                  description="اضغط «تحديث الترتيب اليومي» لتوليد خطتك من أحدث بياناتك."
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ["all", "الكل"],
                          ["open", "المتبقي"],
                          ["done", "المنجز"],
                        ] as const
                      ).map(([filterKey, label]) => (
                        <button
                          key={filterKey}
                          type="button"
                          onClick={() => setStepFilter(filterKey)}
                          className={
                            "min-h-8 rounded-full border px-3 text-xs font-bold " +
                            (stepFilter === filterKey
                              ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                              : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground")
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {!approved && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={addStep}
                          className="rounded-xl text-xs"
                        >
                          <Plus className="size-3.5" /> أضف خطوة
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={approveCurrentPlan}
                          disabled={approvePlan.isPending}
                          className="sf-btn-gold text-xs"
                        >
                          {approvePlan.isPending ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="size-3.5" />
                          )}
                          اعتماد التوزيع
                        </Button>
                      </div>
                    )}
                  </div>

                  {distributionLanes.length === 0 ? (
                    <EmptyStateCard
                      compact
                      title="لا توجد خطوات مطابقة للتصفية"
                      description="غيّر حالة التصفية لعرض بقية خطوات الخطة."
                    />
                  ) : (
                    <div className="space-y-3">
                      {distributionLanes.map(lane => (
                        <section
                          key={lane.key}
                          className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 space-y-2.5"
                        >
                          <header className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-foreground">{lane.title}</h3>
                            <span className="sf-gold-pill num text-[11px]">
                              {lane.items.length} خطوات
                            </span>
                          </header>

                          <div className="space-y-2">
                            {lane.items.map(({ step, index, curriculum }) => {
                              const isDone =
                                step.plannerTaskStatus === "done" ||
                                step.existingTask?.status === "done";
                              const nodeId = step.curriculumNodeIds?.[0];
                              return (
                                <article
                                  key={`${lane.key}-${index}`}
                                  className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3 space-y-2"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openTaskDetail({
                                          taskId: step.plannerTaskId ?? step.existingTask?.id,
                                          planTaskId: `step-${index}`,
                                          title: displayPlanStepTitle(step, subjectIds),
                                          description: displayPlanStepDetail(step, subjectIds),
                                          subjectId: curriculum?.subjectId ?? null,
                                          subjectName:
                                            curriculum?.subject ??
                                            displayPlanStepCategory(step, subjectIds),
                                          branchId: curriculum?.branchId ?? null,
                                          branchName: curriculum?.branch ?? null,
                                          nodeId: nodeId ?? null,
                                          lessonTitle: curriculum?.lesson ?? null,
                                          teacherName:
                                            step.resourceRecommendation?.teacherName ??
                                            (curriculum?.subjectId && teacherChoices[curriculum.subjectId]
                                              ? getSIETeacher(teacherChoices[curriculum.subjectId])?.nameAr ?? null
                                              : null),
                                          status: isDone ? "done" : "todo",
                                          priority: step.priority ?? "medium",
                                          estimatedMinutes: step.minutes > 0 ? step.minutes : null,
                                          source: "daily_plan",
                                          confirmationStatus: step.existingTask ? "confirmed" : "estimated",
                                        })
                                      }
                                      className="min-w-0 flex-1 text-right hover:text-[var(--sf-gold-bright)]"
                                    >
                                      <strong className="block text-xs font-bold text-foreground sm:text-sm">
                                        {displayPlanStepTitle(step, subjectIds)}
                                      </strong>
                                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                        {displayPlanStepDetail(step, subjectIds)}
                                      </p>
                                    </button>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <StatusBadge status={isDone ? "done" : "todo"} size="sm" />
                                      {step.minutes > 0 && (
                                        <span className="rounded-full border border-[var(--sf-border-default)] px-2 py-0.5 text-[11px] num text-muted-foreground">
                                          {step.minutes} د
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {(step.resourceRecommendation || (curriculum?.subjectId && curriculum?.branchId && nodeId)) && (
                                    <TaskReviewResourcePanel
                                      resource={step.resourceRecommendation}
                                      subjectId={curriculum?.subjectId}
                                      branchId={curriculum?.branchId}
                                      nodeId={nodeId}
                                      teacherId={curriculum?.subjectId ? teacherChoices[curriculum.subjectId] : undefined}
                                    />
                                  )}

                                  {!approved && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() =>
                                          setEditingStep({
                                            index,
                                            title: step.title,
                                            detail: step.detail,
                                          })
                                        }
                                        className="h-8 rounded-lg text-xs"
                                      >
                                        تعديل
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={index === 0}
                                        onClick={() => moveStep(index, -1)}
                                        className="h-8 rounded-lg text-xs"
                                      >
                                        <ArrowUp className="size-3.5" /> أعلى
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={index === plan.steps.length - 1}
                                        onClick={() => moveStep(index, 1)}
                                        className="h-8 rounded-lg text-xs"
                                      >
                                        <ArrowDown className="size-3.5" /> أسفل
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={plan.steps.length <= 1}
                                        onClick={() => removeStep(index)}
                                        className="h-8 rounded-lg text-xs text-destructive"
                                      >
                                        <X className="size-3.5" /> حذف
                                      </Button>
                                    </div>
                                  )}

                                  {editingStep?.index === index && (
                                    <div className="space-y-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-3">
                                      <input
                                        value={editingStep.title}
                                        onChange={e =>
                                          setEditingStep(cur => (cur ? { ...cur, title: e.target.value } : cur))
                                        }
                                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                                      />
                                      <textarea
                                        rows={2}
                                        value={editingStep.detail}
                                        onChange={e =>
                                          setEditingStep(cur => (cur ? { ...cur, detail: e.target.value } : cur))
                                        }
                                        className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground"
                                      />
                                      <div className="flex gap-2">
                                        <Button type="button" size="sm" onClick={saveStepEdit}>
                                          حفظ التعديل
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => setEditingStep(null)}
                                        >
                                          إلغاء
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "conditions" && (
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Update Study Conditions */}
              <div className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
                <div>
                  <span className="eyebrow block">الميزانية الزمنية والطاقة</span>
                  <h3 className="text-sm font-bold text-foreground">ظروف الدراسة اليومية</h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>السعة اليومية</span>
                    <select
                      value={selectedPace}
                      onChange={e => setSelectedPace(e.target.value as StudyPace)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value="relaxed">مرنة (60 دقيقة/يوم)</option>
                      <option value="balanced">متوازنة (120 دقيقة/يوم)</option>
                      <option value="intensive">مكثفة (180 دقيقة/يوم)</option>
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>أيام المذاكرة بالأسبوع</span>
                    <select
                      value={daysPerWeek}
                      onChange={e => setDaysPerWeek(Number(e.target.value) as 5 | 6 | 7)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value={5}>5 أيام</option>
                      <option value={6}>6 أيام</option>
                      <option value={7}>7 أيام</option>
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>مستوى الطاقة الحالي</span>
                    <select
                      value={energyLevel}
                      onChange={e => setEnergyLevel(e.target.value as EnergyLevel)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value="low">منخفضة</option>
                      <option value="normal">متوسطة</option>
                      <option value="high">عالية</option>
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>التركيز والمعنويات</span>
                    <select
                      value={moraleLevel}
                      onChange={e => setMoraleLevel(e.target.value as MoraleLevel)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value="low">مضغوطة</option>
                      <option value="neutral">مستقرة</option>
                      <option value="good">مرتفعة</option>
                    </select>
                  </label>
                </div>

                <label className="grid gap-1.5 text-xs font-semibold">
                  <span>قيود الوقت أو المصادر (اختياري)</span>
                  <input
                    value={resourceConstraints}
                    onChange={e => setResourceConstraints(e.target.value)}
                    maxLength={500}
                    placeholder="مثال: لديّ حصة فيزياء مسائية من 6 إلى 8..."
                    className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                  />
                </label>

                <Button
                  type="button"
                  onClick={saveConditions}
                  disabled={updateConditions.isPending || !subjectIds.length}
                  className="sf-btn-gold w-full sm:w-auto"
                >
                  {updateConditions.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  حفظ الظروف وإعادة الموازنة
                </Button>
              </div>

              {/* Custom Plan Generator (plans.generate) */}
              <div
                className={
                  "space-y-3 rounded-2xl border p-4 " +
                  (showCustomGenerator
                    ? "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]/20"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]")
                }
              >
                <div>
                  <span className="eyebrow block">مسودة مخصصة</span>
                  <h3 className="text-sm font-bold text-foreground">
                    توليد مسودة مراجعة قبل الاعتماد ({SIE_CATALOG_META.gradeYear})
                  </h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>أولوية التخطيط</span>
                    <select
                      value={customMode}
                      onChange={e => setCustomMode(e.target.value as PlanningMode)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value="smart">الخطة الذكية المتوازنة</option>
                      <option value="backlog">المتراكم أولًا</option>
                      <option value="teacher_sync">مواكبة حصص المدرسين</option>
                    </select>
                  </label>

                  <label className="grid gap-1.5 text-xs font-semibold">
                    <span>الأفق الزمني</span>
                    <select
                      value={customHorizonDays}
                      onChange={e => setCustomHorizonDays(Number(e.target.value) as 7 | 14)}
                      className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
                    >
                      <option value={7}>7 أيام</option>
                      <option value={14}>14 يومًا</option>
                    </select>
                  </label>
                </div>

                <label className="grid gap-1.5 text-xs font-semibold">
                  <span>توجيه الخطة</span>
                  <textarea
                    rows={3}
                    value={customPrompt}
                    onChange={e => setCustomPrompt(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background p-2.5 text-xs leading-5"
                  />
                </label>

                <Button
                  type="button"
                  onClick={runCustomGenerate}
                  disabled={generateCustomPlan.isPending || !subjectIds.length}
                  className="sf-btn-wine w-full sm:w-auto"
                >
                  {generateCustomPlan.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  توليد مسودة مخصصة
                </Button>
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-3">
              {savedPlans.length === 0 ? (
                <EmptyStateCard
                  compact
                  title="لا توجد مسودات محفوظة في السجل"
                  description="المسودات التي تنشئها عبر المولد المخصص تظهر هنا لمقارنتها أو اعتمادها."
                />
              ) : (
                <>
                  <ul className="space-y-2">
                    {savedPlans.map(item => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPlan(item.plan);
                            setApproved(false);
                            setLoadedSavedDraft(true);
                            setActiveTab("distribution");
                          }}
                          className="min-w-0 flex-1 text-right"
                        >
                          <strong className="block truncate text-xs font-bold text-foreground sm:text-sm">
                            {item.plan.title}
                          </strong>
                          <small className="block truncate text-[11px] text-muted-foreground">
                            {item.plan.steps.length} خطوة ·{" "}
                            {new Intl.DateTimeFormat("ar-EG", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            }).format(new Date(item.createdAt))}
                          </small>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deleteSavedPlan.isPending}
                          onClick={() => {
                            if (window.confirm("حذف هذه المسودة من السجل؟")) {
                              deleteSavedPlan.mutate({ id: item.id });
                            }
                          }}
                          className="text-xs text-destructive"
                        >
                          <Trash2 className="size-3.5" /> حذف
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deleteAllPlans.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            "سيتم حذف كل الخطط المحفوظة مع المهام المرتبطة بها فقط. هل تؤكد؟",
                          )
                        ) {
                          deleteAllPlans.mutate();
                        }
                      }}
                      className="text-xs text-destructive"
                    >
                      {deleteAllPlans.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                      مسح كل الخطط
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </SurfaceCard>
      </div>
    </DashboardLayout>
  );
}
