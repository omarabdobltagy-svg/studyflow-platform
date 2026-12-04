import DashboardLayout from "@/components/DashboardLayout";
import PlanExportActions from "@/components/PlanExportActions";
import TaskReviewResourcePanel from "@/components/TaskReviewResourcePanel";
import { toUserErrorMessage } from "@shared/safe-display";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import { Button } from "@/components/ui/button";
import { createPortal } from "react-dom";
import { trpc } from "@/lib/trpc";
import { getNextOpenPlanStep } from "@/lib/plan-actions";
import { buildStableHomeStudyMapIds } from "@/lib/home-study-map";
import { resolveDailyPlanningMinutes } from "@/lib/planner-capacity";
import { getPlannerTeacherSessions, getTeacherSessionConflictKeys, groupPlannerTeacherSessions, type PlannerTeacherSession } from "@/lib/teacher-sessions";
import { formatTime12Hour, getDateKeyInTimeZone, getCalendarDaysBetween } from "@shared/date-time";
import { useServerClock } from "@/lib/server-clock";
import { buildPlannerCurriculumLanes, getPlannerStepCurriculum as getPlanStepCurriculum, getTeacherSessionPreparationSteps } from "@/lib/planner-curriculum";
import { ENGLISH_CURRICULUM_LABELS, displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import {
  SIE_CATALOG_META,
  getSIECheckpointProgressBranches,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
  matchSIECheckpointTask,
} from "@shared/sie-catalog";
import {
  getEffectiveStudentLessonState,
  isStudentLessonState,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Send,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import gsap from "gsap";
import "../planner-workspace-state.css";
import { getTodayTaskRows } from "@/lib/today-tasks";
import "../planner-today-tasks.css";

type PlanningMode = "smart" | "backlog" | "teacher_sync";
type GenerationProgress = {
  status: "running" | "complete" | "failed";
  currentStage: "profile" | "curriculum" | "model" | "validation" | "saving" | "complete";
  completedStages: Array<"profile" | "curriculum" | "model" | "validation" | "saving" | "complete">;
  detail: string;
  updatedAt: number;
  error?: string;
};
type PlanStep = {
  day: string;
  title: string;
  detail: string;
  examFocus?: boolean;
  examFocusDate?: string;
  studyMethod?: { stages: Array<{ title: string; instruction: string; reason: string; optional?: boolean }>; completionCriteria: string; teacherPolicyNote?: string };
  minutes: number;
  category: string;
  phaseId?: "exam_focus" | "backlog" | "teacher_sync" | "steady" | "review_later";
  priority?: "critical" | "high" | "medium" | "low";
  priorityScore?: number;
  priorityReason?: string;
  priorityEvidenceConfidence?: "low" | "medium" | "high";
  curriculumNodeIds?: string[];
  existingTask?: { id: number; title: string; status: "todo" | "done"; confidence: "exact" | "strong"; dueAt?: string | null };
  resourceRecommendation?: { title: string; url: string; teacherName?: string; reason: string };
  aiReviewBrief?: { summaryAr: string; topicsNotCovered: string[] };
  subtasks?: Array<{ id: string; title: string; detail: string; curriculumNodeIds?: string[]; startSeconds: number }>;
  difficulty?: "easy" | "medium" | "hard" | "unknown";
  lessonSize?: "small" | "medium" | "large" | "unknown";
  difficultyBasis?: "student_report" | "curriculum_profile" | "unknown";
  difficultyConfidence?: "low" | "medium" | "high";
  printedPageRange?: [number, number];
  sourcePages?: number[];
  scheduleState?: "scheduled" | "deferred";
  dayIndex?: number | null;
  dateOffsetDays?: number | null;
  scheduleNote?: string;
  sourceTitle?: string;
  sourceStepIndex?: number;
  segmentIndex?: number;
  segmentCount?: number;
  plannerTaskId?: number;
  plannerTaskStatus?: "todo" | "done";
};
type PlanQuality = {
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
type ExecutionStrategyPhase = { id: "exam_focus" | "backlog" | "teacher_sync" | "steady" | "review_later"; title: string; purpose: string; actions: string[]; completionCriteria: string };
type PlanView = {
  title: string;
  summary: string;
  executionStrategy?: { objective: string; rationale: string; phases?: ExecutionStrategyPhase[] };
  durationLabel: string;
  teacherReviewChecks?: Array<{
    externalId: string;
    title: string;
    url: string;
    teacherName: string;
    verdict: "in_exam_scope" | "outside_exam_scope" | "scope_unconfirmed" | "no_exact_match";
    matchedLessonTitles: string[];
    excludedLessonTitles: string[];
    examSubjectName?: string;
    examDate?: string;
    reason: string;
  }>;
  steps: PlanStep[];
  habits: { title: string; cue: string }[];
  quality?: PlanQuality;
  memorySnapshot?: Record<string, any>;
  strategy?: {
    baseline: { createdAt: string; title: string; summary: string; steps: Array<{ key: string; title: string; dayIndex: number | null; priority: string; phaseId: string; deferred: boolean }> };
    revision: { number: number; createdAt: string; status: "baseline" | "adapted" | "stable"; headline: string; rationale: string; hasPreviousVersion: boolean; triggers: Array<{ code: string; label: string; detail: string }>;
      diff: { added: Array<{ key: string; title: string }>; removed: Array<{ key: string; title: string }>; rescheduled: Array<{ key: string; title: string }>; reprioritized: Array<{ key: string; title: string }>; deferred: Array<{ key: string; title: string }>; preservedCount: number };
    };
    history: Array<{ number: number; createdAt: string; status: "baseline" | "adapted" | "stable"; headline: string; rationale: string; hasPreviousVersion: boolean; triggers: Array<{ code: string; label: string; detail: string }>; diff: any }>;
  };
  // Export component compatibility only; deliberately blank so no AI self-test is created.
  reviewQuestion: string;
  taskSync?: { parentGoalId?: number; stageCount: number; taskCount: number; routineId?: number | null };
};

type PlannerAssistantPatch = {
  title?: string;
  summary?: string;
  updates: Array<{
    index: number;
    changes: Partial<Pick<PlanStep, "title" | "detail" | "category" | "priority" | "phaseId">>;
  }>;
  removeIndexes: number[];
  order?: number[];
};

function applyPlannerAssistantPatch(plan: PlanView, patch: PlannerAssistantPatch): PlanView {
  const removed = new Set(patch.removeIndexes);
  const updatedSteps = plan.steps.map((step, index) => {
    const update = patch.updates.find(item => item.index === index);
    return update ? { ...step, ...update.changes } : step;
  });
  const remaining = plan.steps.map((_, index) => index).filter(index => !removed.has(index));
  const order = patch.order ?? remaining;
  return {
    ...plan,
    ...(patch.title ? { title: patch.title } : {}),
    ...(patch.summary ? { summary: patch.summary } : {}),
    steps: order.map(index => updatedSteps[index]).filter((step): step is PlanStep => Boolean(step)),
    quality: undefined,
  };
}
const DAILY_SNAPSHOT_PREFIX = "SIE_DAILY_PLAN_V4:";
const DAILY_PLAN_PREFIX = "SIE_DAILY_PLAN_V5:";
const DAILY_PLAN_DRAFT_PREFIX = "SIE_DAILY_PLAN_DRAFT_V1:";
const ANNUAL_PLAN_PREFIX = "SIE_ANNUAL_PLAN_V1:";
const STUDY_PLAN_PREFIX = "SIE_STUDY_PLAN_V2:";
const todayCairo = getDateKeyInTimeZone(new Date(), "Africa/Cairo");
const initialPrompt = "كوّن خطة مذاكرة منظمة لبياناتي الفعلية، بهيكل واضح: خطة رئيسية، مراحل تنفيذ، مواد، وحدات وفروع منهج، ثم دروس ومهام مرتبطة بكل فرع. لا تخلط بين المادة والفرع والدرس، ولا تحول الخطة إلى قائمة محاضرات منفصلة. رتّب الخطوات وفق المتراكم المؤكد، موضع شرح المدرس، الأولوية، المواعيد المسجلة، وصعوبة/حجم الدرس عندما تتوفر بياناتها. لكل خطوة اربط المادة والفرع والوحدة والدرس وحالة الإنجاز واليوم والأولوية وسبب الترتيب متى توفرت هذه البيانات. اكتب عناوين وتفاصيل مهام English باللغة الإنجليزية، وعناوين المواد الأخرى بالعربية الواضحة. لا تترجم عناوين English إلى العربية، ولا تنشئ اختبارات أو أسئلة أو واجبات من عندك، ولا تخترع مواعيد أو بيانات غير موجودة.";
const planningModeOptions: Array<{ value: PlanningMode; title: string; description: string; marker: string }> = [
  { value: "smart", title: "الخطة الذكية", description: "تخلّص المتراكم، وفي نفس الوقت تجهّزك لشرح المدرس القادم.", marker: "الموصى بها" },
  { value: "backlog", title: "المتراكم أولًا", description: "ركّز على المهام المفتوحة والفجوات المؤكدة قبل إضافة الجديد.", marker: "تركيز" },
  { value: "teacher_sync", title: "مواكبة المدرس", description: "حضّر للموضوع القادم قبل موعد الحصة وحافظ على متابعة الجديد.", marker: "استمرارية" },
];

function isEnglishOnlyText(value: string | null | undefined): boolean {
  const text = String(value ?? "").trim();
  return /[A-Za-z]{3,}/.test(text) && !/[\u0600-\u06FF]/.test(text);
}

function displayArabicText(value: string | null | undefined, fallback: string): string {
  const text = String(value ?? "").trim();
  if (!text) return fallback;
  if (isEnglishOnlyText(text)) return fallback;
  let localized = text;
  for (const [english, arabic] of Object.entries(ENGLISH_CURRICULUM_LABELS)) {
    localized = localized.replaceAll(english, arabic);
  }
  return localized
    .replace(/\bUnit\s+(\d+)\s*:/gi, "الوحدة $1:")
    .replace(/\bLesson\s+(\d+)\b/gi, "الدرس $1");
}

function displayTime12Hour(value: string): string {
  return formatTime12Hour(value, "ar-EG", "UTC");
}

function displayPlanStepTitle(step: PlanStep, subjectIds: string[]): string {
  const curriculum = getPlanStepCurriculum(step, subjectIds);
  if (curriculum) {
    const isEnglish = curriculum.subjectId === "ENG1_G2_BAC";
    const unitTitle = isEnglish ? curriculum.unitTitle : displayCurriculumTitle(curriculum.unitTitle);
    const unitLabel = curriculum.unitNumber
      ? (isEnglish ? "Unit " : "الوحدة ") + curriculum.unitNumber.toLocaleString(isEnglish ? "en" : "ar-EG")
        + (unitTitle ? " — " + unitTitle : "")
      : unitTitle
        ? (!isEnglish && curriculum.lessonType === "story" ? "القصة المقررة · " : "") + unitTitle
        : "";
    const lessonSequence = isEnglish
      ? curriculum.branchId === "ENG_VOCABULARY" ? "Unit " + (curriculum.unitNumber ?? "") + " · Vocabulary"
        : curriculum.branchId === "ENG_GRAMMAR" ? "Grammar · Lesson " + (curriculum.courseSequenceNumber || curriculum.lessonNumber || "")
          : curriculum.branchId === "ENG_GRE" ? "GRE · Checkpoint " + (curriculum.lessonNumber || "")
            : curriculum.branchId === "ENG_STORY" ? "Story · Chapter " + (curriculum.lessonNumber || "")
              : curriculum.lessonNumber ? "Lesson " + curriculum.lessonNumber : ""
      : curriculum.lessonNumber
        ? (curriculum.lessonType === "story" ? "الفصل " : "الدرس ") + curriculum.lessonNumber
        : curriculum.courseSequenceNumber
          ? "الدرس " + curriculum.courseSequenceNumber.toLocaleString("ar-EG")
          : "";
    const segment = step.segmentIndex && step.segmentCount && step.segmentCount > 1
      ? " — الجزء " + step.segmentIndex.toLocaleString("ar-EG") + " من " + step.segmentCount.toLocaleString("ar-EG")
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

function PlanDecisionPanel({plan}:{plan:PlanView}) {
  const strategy=plan.strategy;
  if(!strategy)return null;
  const revision=strategy.revision, baseline=strategy.baseline, diff=revision.diff;
  const changes=[
    ...diff.added.slice(0,3).map(x=>({label:"أُضيفت",title:x.title,key:"a"+x.key})),
    ...diff.removed.slice(0,3).map(x=>({label:"خرجت من التوزيع",title:x.title,key:"r"+x.key})),
    ...diff.rescheduled.slice(0,3).map(x=>({label:"تغيّر موعدها",title:x.title,key:"s"+x.key})),
    ...diff.reprioritized.slice(0,3).map(x=>({label:"تغيّرت أولويتها",title:x.title,key:"p"+x.key})),
    ...diff.deferred.slice(0,3).map(x=>({label:"تأجلت",title:x.title,key:"d"+x.key})),
  ];
  return (
    <section className="sf-plan-decision" data-testid="planner-decision-panel">
      <header><div><span>قرار محرك التخطيط</span><strong>{revision.headline}</strong></div>
        <span className={"sf-plan-decision-status "+(revision.status==="adapted"?"is-adapted":"")}>{revision.status==="baseline"?"النسخة الأساسية":revision.status==="adapted"?"خطة معدّلة":"لا تغيير جوهري"}</span>
      </header>
      <p className="sf-plan-decision-rationale">{revision.rationale}</p>
      <div className="sf-plan-decision-compare">
        <article><small>الخطة الأصلية</small><strong>{baseline.title}</strong><b>{baseline.steps.length.toLocaleString("ar-EG")} خطوة</b><p>{displayArabicText(baseline.summary,"النسخة الأولى المحفوظة من خطة المذاكرة.")}</p></article>
        <article><small>التوزيع الحالي</small><strong>{displayArabicText(plan.title,"خطة المذاكرة")}</strong><b>{plan.steps.length.toLocaleString("ar-EG")} خطوة</b><p>{displayArabicText(plan.summary,"التوزيع الحالي وفق آخر بياناتك.")}</p></article>
      </div>
      {revision.triggers.length>0&&<div className="sf-plan-decision-triggers">{revision.triggers.map((x,i)=><article key={x.code+i}><b>{x.label}</b><p>{x.detail}</p></article>)}</div>}
      {revision.hasPreviousVersion&&<div className="sf-plan-decision-changes">
        <div><span>أُضيفت</span><b>{diff.added.length.toLocaleString("ar-EG")}</b></div>
        <div><span>أُزيلت</span><b>{diff.removed.length.toLocaleString("ar-EG")}</b></div>
        <div><span>تغيّر توقيتها</span><b>{diff.rescheduled.length.toLocaleString("ar-EG")}</b></div>
        <div><span>تأجلت</span><b>{diff.deferred.length.toLocaleString("ar-EG")}</b></div>
      </div>}
      {changes.length>0&&<ul className="sf-plan-decision-change-list">{changes.map(x=><li key={x.key}><span>{x.label}</span><strong>{x.title}</strong></li>)}</ul>}
      {!revision.hasPreviousVersion&&<small className="sf-plan-decision-baseline-note">دي نقطة القياس الأولى. هتظهر المقارنة التفصيلية عند أول تعديل لاحق.</small>}
    </section>
  );
}

function PlanReviewSubtasks({ step, subjectIds, teacherId, showVideoSearch = false }: { step: PlanStep; subjectIds: string[]; teacherId?: string; showVideoSearch?: boolean }) {
  if (!step.subtasks?.length && !step.aiReviewBrief && !step.resourceRecommendation && !step.examFocus && !showVideoSearch) return null;
  const curriculum = getPlanStepCurriculum(step, subjectIds);
  const nodeId = step.curriculumNodeIds?.[0];
  const branchId = curriculum && nodeId
    ? getSIECheckpointProgressBranches(curriculum.subjectId).find(branch => branch.choices.some(choice => choice.nodeId === nodeId))?.branchId
    : undefined;
  return (
    <section className="sf-sp-composite-subtasks">
      {(step.resourceRecommendation || step.examFocus || showVideoSearch) && (
        <TaskReviewResourcePanel
          resource={step.resourceRecommendation}
          subjectId={curriculum?.subjectId}
          branchId={branchId}
          nodeId={nodeId}
          teacherId={teacherId}
        />
      )}
      {step.aiReviewBrief && (
        <div className="sf-sp-ai-review-brief" data-testid="ai-review-brief">
          <header>
            <strong>تحليل SIE للمراجعة</strong>
            {step.resourceRecommendation?.teacherName && <span>{step.resourceRecommendation.teacherName}</span>}
          </header>
          <p>{displayArabicText(step.aiReviewBrief.summaryAr, "حلّل المساعد محتوى هذا المصدر وربط الأجزاء المطابقة بالدروس التي تحتاج إلى مراجعة.")}</p>
          {step.aiReviewBrief.topicsNotCovered.length > 0 && (
            <div className="sf-sp-review-scope-note">
              <strong>موضوعات تحتاج تغطية منفصلة</strong>
              <ul>{step.aiReviewBrief.topicsNotCovered.map((topic, index) => <li key={index}>{displayArabicText(topic, "موضوع خارج نطاق المراجعة")}</li>)}</ul>
            </div>
          )}
        </div>
      )}
      {step.subtasks?.length ? (
        <>
          <header>
            <strong>الموضوعات المطابقة لمنهجك</strong>
            <span>{step.subtasks.length.toLocaleString("ar-EG")} موضوعات</span>
          </header>
          <ol>
            {step.subtasks.map((subtask, index) => {
              return (
                <li key={subtask.id}>
                  <span className="sf-sp-composite-subtask-index">{(index + 1).toLocaleString("ar-EG")}</span>
                  <div>
                    <strong>{displayArabicText(subtask.title, "موضوع مراجعة")}</strong>
                    <p>{displayArabicText(subtask.detail, "راجع الجزء المحدد من المراجعة.")}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
    </section>
  );
}

function parseSavedPlan(record: { planJson: string }): PlanView | null {
  try {
    const saved = JSON.parse(record.planJson) as Partial<PlanView>;
    if (!saved || typeof saved.title !== "string" || !Array.isArray(saved.steps) || saved.steps.length === 0) return null;
    return {
      title: saved.title,
      summary: typeof saved.summary === "string" ? saved.summary : "خطة دراسية مبنية على ملفك وتقدمك.",
      executionStrategy: saved.executionStrategy as PlanView["executionStrategy"],
      durationLabel: "مهام مرنة",
      teacherReviewChecks: Array.isArray(saved.teacherReviewChecks) ? saved.teacherReviewChecks : [],
      steps: saved.steps.map((raw: any, index) => ({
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
      strategy: saved.strategy && typeof saved.strategy === "object" ? saved.strategy as PlanView["strategy"] : undefined,
      reviewQuestion: "",
    };
  } catch {
    return null;
  }
}

export default function Planner() {
  const { now: serverNow } = useServerClock();
  const utils = trpc.useUtils();
  const [plan, setPlan] = useState<PlanView | null>(null);
  const planningMode: PlanningMode = "smart";
  const [approved, setApproved] = useState(false);
  const [loadedSavedDraft, setLoadedSavedDraft] = useState(false);
  const [showGenerationDetails, setShowGenerationDetails] = useState(false);
  const [generationDetailsHiddenForRun, setGenerationDetailsHiddenForRun] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const historyInitialized = useRef(false);
  const initialDailyGenerationStarted = useRef(false);
  const qualityRequestVersion = useRef(0);
  const [qualityUpdating, setQualityUpdating] = useState(false);
  // The plan map is the primary workspace; the remaining tabs are supporting views.
  const [plannerTab, setPlannerTab] = useState<"schedule" | "curriculum" | "tasks" | "history">("schedule");
  const [todayTasksOpen, setTodayTasksOpen] = useState(false);
  const [expandedTodayTaskId, setExpandedTodayTaskId] = useState<number | null>(null);
  const todayTasksDialogRef = useRef<HTMLElement | null>(null);
  const todayTasksTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!todayTasksOpen) return;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => todayTasksDialogRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setTodayTasksOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = todayTasksDialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousActive?.focus({ preventScroll: true });
    };
  }, [todayTasksOpen]);

  const history = trpc.plans.list.useQuery();
  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: true,
  });
  const dailyMinutes = resolveDailyPlanningMinutes(
    ((profile.data?.selection ?? {}) as Record<string, any>).studyConditions?.dailyMinutes,
  );
  const upcomingTeacherSessions = useMemo(
    () => getPlannerTeacherSessions(profile.data),
    [profile.data?.selection, profile.data?.subjectIds, profile.data?.teacherSelections, (profile.data?.selection as Record<string, any> | undefined)?.teacherSchedules],
  );
  const todayCairo = getDateKeyInTimeZone(serverNow ?? new Date(), "Africa/Cairo");
  const learning = trpc.learning.get.useQuery(undefined, { staleTime: 15_000 });
  const tasksQuery = trpc.tasks.list.useQuery(undefined, { staleTime: 15_000 });
  const activeDailyPlan = trpc.plans.currentDaily.useQuery(undefined, {
    enabled: !profile.isLoading && !profile.isError && Boolean(profile.data?.subjectIds?.length),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    // A stale fingerprint is not proof that generation is running. Check it at a bounded interval.
    refetchInterval: query => query.state.data?.needsRefresh ? 10_000 : query.state.data?.plan ? 30_000 : false,
  });

  const progressPreview = useMemo(() => {
    const subjects = profile.data?.subjectIds ?? [];
    const gaps = (learning.data as any)?.gapByBranch ?? {};
    return subjects.map(subjectId => {
      const branches = getSIEStudentVisibleBranches(subjectId);
      const snapshots = branches.map(branch => {
        const gap = gaps[subjectId]?.[branch.branchId];
        const position = typeof gap?.studentPosition === "number" ? gap.studentPosition : null;
        const next = position !== null && position < branch.choices.length ? branch.choices[position] : null;
        return {
          next: next?.title ? displayCurriculumTitle(next.title) : null,
          lastCompleted: gap?.studentFrontierTitle ? displayCurriculumTitle(gap.studentFrontierTitle) : null,
          completed: position === null ? 0 : Math.max(0, Math.min(position, branch.choices.length)),
          total: branch.choices.length,
          gapCount: typeof gap?.gapCount === "number" ? gap.gapCount : null,
        };
      });
      const next = snapshots.find(item => item.next)?.next ?? null;
      const lastCompleted = [...snapshots].reverse().find(item => item.lastCompleted)?.lastCompleted ?? "لم يبدأ بعد";
      const completedCount = snapshots.reduce((sum, item) => sum + item.completed, 0);
      const totalCount = snapshots.reduce((sum, item) => sum + item.total, 0);
      const allGapsKnown = snapshots.length > 0 && snapshots.every(item => item.gapCount !== null);
      const gapCount = allGapsKnown ? snapshots.reduce((sum, item) => sum + (item.gapCount ?? 0), 0) : null;
      return {
        key: subjectId,
        subjectId,
        subject: getSIESubject(subjectId)?.nameAr ?? subjectId,
        lastCompleted,
        next: next ?? (totalCount > 0 && completedCount >= totalCount ? "اكتمل المنهج المسجل" : "غير محدد"),
        completedCount,
        totalCount,
        gapCount,
      };
    });
  }, [profile.data?.subjectIds, learning.data]);
  const mappedOpenTasks = useMemo(() => {
    const subjects = profile.data?.subjectIds ?? [];
    return (tasksQuery.data ?? [])
      .filter((task: any) => task.status !== "done")
      .map((task: any) => ({
        task,
        match: matchSIECheckpointTask(subjects, [task.title, task.notes || ""].join(" ")),
      }));
  }, [tasksQuery.data, profile.data?.subjectIds]);
  const progressivePath = useMemo(() => {
    type PathLesson = {
      key: string;
      subjectId: string;
      branchId: string;
      branchTitle: string;
      subject: string;
      lesson: string;
      state: StudentLessonState;
    };
    const selection = (profile.data?.selection ?? {}) as Record<string, any>;
    const courseProgress = (selection.learningCourseProgress ?? {}) as Record<string, any>;
    const subjectLessonProgress = (selection.subjectLessonProgress ?? {}) as Record<string, any>;
    const sq3rProgress = (selection.sq3rProgress ?? {}) as Record<string, any>;
    const gaps = (learning.data as any)?.gapByBranch ?? {};
    const unseen: PathLesson[] = [];
    const deferred: PathLesson[] = [];
    const allLessons: PathLesson[] = [];
    let unknownLessons = 0;

    for (const subjectId of profile.data?.subjectIds ?? []) {
      const subjectRecord = courseProgress[subjectId] ?? {};
      const branchRecords = (subjectRecord.branches ?? {}) as Record<string, Record<string, any>>;
      const lessonRecords = {
        ...(subjectLessonProgress[subjectId] ?? {}),
        ...(sq3rProgress[subjectId] ?? {}),
      };
      const subjectLabel = getSIESubject(subjectId)?.nameAr ?? subjectId;

      for (const branch of getSIEStudentVisibleBranches(subjectId)) {
        let savedBranch = branchRecords[branch.branchId] ?? {};
        if (subjectId === "ARB_G2_BAC" && branch.branchId === "ARB_READING" && !Object.keys(savedBranch).length) {
          savedBranch = Object.values(branchRecords).find(record =>
            branch.choices.some(choice => [
              record.lastCompletedLessonId,
              record.teacherTeachingFrontierId,
              record.schoolClassFrontierId,
            ].includes(choice.nodeId))
          ) ?? {};
        }
        const savedLessonStates = (savedBranch.lessonStates ?? {}) as Record<string, { state?: StudentLessonState }>;
        const modelVersion = Number(savedBranch.lessonStateModelVersion ?? 0);
        const gap = gaps[subjectId]?.[branch.branchId];
        const studentPosition = typeof gap?.studentPosition === "number" ? gap.studentPosition : null;
        const referencePosition = typeof gap?.referencePosition === "number" ? gap.referencePosition : null;
        const studentFrontierId = gap?.studentFrontierId ?? "__UNKNOWN__";

        for (const [index, choice] of branch.choices.entries()) {
          const saved = savedLessonStates[choice.nodeId];
          const hasExplicitState = isStudentLessonState(saved?.state);
          let state: StudentLessonState = getEffectiveStudentLessonState({
            choices: branch.choices,
            nodeId: choice.nodeId,
            studentFrontierId,
            lessonStateModelVersion: modelVersion,
            saved,
          });
          if (!hasExplicitState) {
            // A lesson is accumulated only inside the instructor's covered range.
            // Future syllabus checkpoints are not backlog just because the student
            // frontier has not reached them yet.
            if (referencePosition === null || index >= referencePosition || studentPosition === null) {
              state = "not_recorded";
            } else {
              state = index < studentPosition ? "watched_only" : "not_watched";
            }
          }

          const lessonRecord = lessonRecords[choice.nodeId];
          const completedBySq3r = Array.isArray(lessonRecord?.completedSteps)
            && new Set(lessonRecord.completedSteps).size === 5;
          if (completedBySq3r) state = "studied";
          const item: PathLesson = {
            key: subjectId + "::" + branch.branchId + "::" + choice.nodeId,
            subjectId,
            branchId: branch.branchId,
            branchTitle: displayBranchTitle(branch.branchTitle),
            subject: subjectLabel,
            lesson: displayCurriculumTitle(choice.title),
            state,
          };
          allLessons.push(item);
          if (state === "studied") continue;
          if (state === "not_recorded") {
            if (referencePosition !== null && index < referencePosition) unknownLessons += 1;
            continue;
          }
          if (state === "not_watched") unseen.push(item);
          else if (state === "watched_only" || state === "needs_review") deferred.push(item);
        }

      }
    }

    return { unseen, deferred, unknownLessons, allLessons };
  }, [profile.data?.selection, profile.data?.subjectIds, learning.data]);

  const curriculumPath = useMemo(() => {
    const lessonByKey = new Map(progressivePath.allLessons.map(lesson => [lesson.key, lesson]));
    return (profile.data?.subjectIds ?? []).map(subjectId => {
      const subject = getSIESubject(subjectId);
      const branches = getSIEStudentVisibleBranches(subjectId).map(branch => {
        const lessons = branch.choices
          .map(choice => lessonByKey.get(subjectId + "::" + branch.branchId + "::" + choice.nodeId))
          .filter((lesson): lesson is NonNullable<typeof lesson> => Boolean(lesson));
        const completedCount = lessons.filter(lesson => lesson.state === "studied").length;
        const unknownCount = lessons.filter(lesson => lesson.state === "not_recorded").length;
        const unseenCount = lessons.filter(lesson => lesson.state === "not_watched").length;
        const deferredCount = lessons.filter(lesson => lesson.state === "watched_only" || lesson.state === "needs_review").length;
        const nextLesson = lessons.find(lesson =>
          lesson.state === "not_watched" || lesson.state === "watched_only" || lesson.state === "needs_review"
        ) ?? null;
        return {
          id: branch.branchId,
          title: displayBranchTitle(branch.branchTitle),
          lessons,
          totalCount: branch.choices.length,
          completedCount,
          unknownCount,
          unseenCount,
          deferredCount,
          nextLesson,
          completionPercent: branch.choices.length ? Math.round(completedCount / branch.choices.length * 100) : 0,
        };
      }).filter(branch => branch.lessons.length > 0);
      return {
        subjectId,
        subjectName: subject?.nameAr ?? subjectId,
        branches,
        lessonCount: branches.reduce((sum, branch) => sum + branch.totalCount, 0),
        completedCount: branches.reduce((sum, branch) => sum + branch.completedCount, 0),
      };
    }).filter(subject => subject.branches.length > 0);
  }, [profile.data?.subjectIds, progressivePath.allLessons]);

  const isPreflightReady = !profile.isLoading && !learning.isLoading && !tasksQuery.isLoading
    && !profile.isError && !learning.isError && !tasksQuery.isError;

  const savedPlans = useMemo(() => (history.data || [])
    .flatMap(record => {
      const saved = parseSavedPlan(record);
      const prompt = String(record.prompt || "");
      const isLegacyAnnualPlan = prompt.startsWith(ANNUAL_PLAN_PREFIX)
        || saved?.title.includes("الخطة السنوية")
        || saved?.title.includes("الخطة القديمة");
      const isDailyPlanRecord = prompt.startsWith(DAILY_SNAPSHOT_PREFIX)
        || prompt.startsWith(DAILY_PLAN_PREFIX);
      const isUncommittedAutoDraft = prompt.startsWith(DAILY_PLAN_DRAFT_PREFIX);
      const isLegacyManualPlan = prompt.startsWith(STUDY_PLAN_PREFIX);
      if (!saved || isLegacyAnnualPlan || isDailyPlanRecord || isUncommittedAutoDraft || isLegacyManualPlan) return [];
      return [{ id: record.id, createdAt: record.createdAt, plan: saved }];
    })
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()), [history.data]);

  const ensureDaily = trpc.plans.ensureDaily.useMutation({
    onSuccess: async result => {
      qualityRequestVersion.current += 1;
      setQualityUpdating(false);
      setGenerationError(null);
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
      toast.success(result.generated
        ? "تم تحديث خطة واحدة ومزامنة المهام مع مواعيدها."
        : "الخطة الحالية متوافقة مع بياناتك؛ لم يتم إنشاء نسخة جديدة.");
    },
    onError: error => {
      const message = toUserErrorMessage(error, "تعذّر الوصول إلى نتيجة صالحة من محرك التخطيط.");
      setGenerationError(message);
      toast.error("تعذّر تحديث الخطة: " + message);
    },
  });

  const aiActivity = trpc.ai.activity.useQuery(undefined, {
    enabled: Boolean(profile.data?.subjectIds?.length),
    refetchInterval: query => {
      const active = query.state.data?.active ?? [];
      const plannerIsRunning = active.some(item => item.kind === "daily_plan");
      return activeDailyPlan.isLoading || ensureDaily.isPending || plannerIsRunning ? 4_000 : false;
    },
    refetchOnWindowFocus: false,
  });
  const backgroundPlanRunning = (aiActivity.data?.active ?? []).some(item => item.kind === "daily_plan");
  const generationProgress = trpc.plans.generationProgress.useQuery(undefined, {
    enabled: ensureDaily.isPending || backgroundPlanRunning || Boolean(activeDailyPlan.data?.needsRefresh),
    refetchInterval: query => {
      const progress = query.state.data;
      const progressIsFresh = progress?.status === "running"
        && Number.isFinite(progress.updatedAt)
        && Date.now() - progress.updatedAt < 90_000;
      return ensureDaily.isPending || backgroundPlanRunning || progressIsFresh ? 2_500 : false;
    },
    refetchOnWindowFocus: false,
  });
  const generationProgressIsFresh = generationProgress.data?.status === "running"
    && Number.isFinite(generationProgress.data.updatedAt)
    && Date.now() - generationProgress.data.updatedAt < 90_000;
  const isPlanGenerationRunning = ensureDaily.isPending
    || backgroundPlanRunning
    || generationProgressIsFresh;

  useEffect(() => {
    if (!isPlanGenerationRunning) {
      setShowGenerationDetails(false);
      setGenerationDetailsHiddenForRun(false);
      return;
    }
    if (!generationDetailsHiddenForRun) setShowGenerationDetails(true);
  }, [isPlanGenerationRunning, generationDetailsHiddenForRun]);
  const previewQuality = trpc.plans.previewQuality.useMutation();

  const approvePlan = trpc.plans.approve.useMutation({
    onSuccess: async result => {
      qualityRequestVersion.current += 1;
      setQualityUpdating(false);
      setApproved(true);
      setPlan(current => {
        if (!current) return current;
        const authoritative = "plan" in result && result.plan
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
      toast.success(`تم اعتماد خطة المذاكرة وربط ${result.taskCount} خطوة بالمهام.`);
    },
    onError: error => toast.error("تعذّر اعتماد الخطة: " + toUserErrorMessage(error)),
  });

  const deleteSavedPlan = trpc.plans.delete.useMutation({
    onSuccess: async () => {
      await utils.plans.list.invalidate();
      toast.success("تم حذف الخطة من السجل.");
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
      toast.success(`تم حذف ${result.deletedPlans} خطة و${result.deletedTasks} مهمة مولّدة من الخطط.`);
    },
    onError: error => toast.error("تعذّر مسح الخطط: " + error.message),
  });

  const runGeneration = () => {
    setGenerationError(null);
    setGenerationDetailsHiddenForRun(false);
    setShowGenerationDetails(true);
    ensureDaily.mutate({ dailyMinutes, forceRebuild: true });
  };

  useEffect(() => {
    const waitingForActivePlan = Boolean(profile.data?.subjectIds?.length) && activeDailyPlan.isLoading;
    if (profile.isLoading || profile.isError || history.isLoading || history.isError || waitingForActivePlan || historyInitialized.current) return;
    historyInitialized.current = true;

    // The current active plan is not a deletable history draft. Load it from the
    // read-only daily snapshot; otherwise fall back to the latest saved draft.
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
    profile.data?.subjectIds,
    profile.isLoading,
    profile.isError,
    activeDailyPlan.isLoading,
    activeDailyPlan.isError,
    activeDailyPlan.data?.plan,
  ]);

  useEffect(() => {
    // Preserve autonomous first-plan setup without making the currentDaily GET
    // endpoint perform writes. Trigger one idempotent mutation after all read
    // queries and saved-plan history have settled.
    if (initialDailyGenerationStarted.current || ensureDaily.isPending || !historyInitialized.current) return;
    if (profile.isLoading || profile.isError || !profile.data?.subjectIds?.length) return;
    if (history.isLoading || history.isError) return;
    if (activeDailyPlan.isLoading || activeDailyPlan.isError || !activeDailyPlan.data) return;
    if (activeDailyPlan.data.plan || activeDailyPlan.data.generatedAt || savedPlans.length > 0 || plan) return;

    initialDailyGenerationStarted.current = true;
    ensureDaily.mutate({ dailyMinutes, forceRebuild: false });
  }, [
    profile.data?.subjectIds,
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
    // Reflect successful background replans only while the page still displays
    // an untouched active plan. Manual edits and opened drafts are never replaced.
    if (!historyInitialized.current || !approved || loadedSavedDraft || !activeDailyPlan.data?.plan) return;
    const refreshed = parseSavedPlan({ planJson: JSON.stringify(activeDailyPlan.data.plan) });
    if (refreshed) setPlan(refreshed);
  }, [activeDailyPlan.data?.plan, approved, loadedSavedDraft]);

  const updatePlan = (next: PlanView) => {
    const requestVersion = ++qualityRequestVersion.current;
    setPlan({ ...next, quality: undefined });
    setApproved(false);
    if (!next.steps.length) {
      setQualityUpdating(false);
      return;
    }
    setQualityUpdating(true);
    previewQuality.mutate({
      dailyMinutes,
      daysPerWeek: 6,
      horizonDays: 7,
      steps: next.steps.map((step, index) => ({
        title: step.title,
        category: step.category || "دراسة",
        minutes: Math.max(0, Math.round(Number(step.minutes) || 0)),
        scheduleState: step.scheduleState ?? "scheduled",
        dayIndex: step.dayIndex ?? (typeof step.dateOffsetDays === "number" ? step.dateOffsetDays + 1 : null),
        sourceTitle: step.sourceTitle ?? step.title,
        sourceStepIndex: step.sourceStepIndex ?? index,
      })),
    }, {
      onSuccess: quality => {
        if (requestVersion !== qualityRequestVersion.current) return;
        setPlan(current => current ? { ...current, quality } : current);
        setQualityUpdating(false);
      },
      onError: () => {
        if (requestVersion !== qualityRequestVersion.current) return;
        setQualityUpdating(false);
        toast.error("تعذّر إعادة احتساب جودة التوزيع. جرّب تعديل الخطة مرة أخرى.");
      },
    });
  };

  const updateStep = (index: number, patch: Partial<PlanStep>) => {
    if (!plan) return;
    updatePlan({ ...plan, steps: plan.steps.map((step, stepIndex) => stepIndex === index ? { ...step, ...patch } : step) });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    if (!plan) return;
    const destination = index + direction;
    if (destination < 0 || destination >= plan.steps.length) return;
    const steps = [...plan.steps];
    [steps[index], steps[destination]] = [steps[destination], steps[index]];
    updatePlan({ ...plan, steps });
  };

  const removeStep = (index: number) => {
    if (!plan || plan.steps.length <= 1) return;
    updatePlan({ ...plan, steps: plan.steps.filter((_, stepIndex) => stepIndex !== index) });
  };

  const addStep = () => {
    if (!plan) return;
    updatePlan({
      ...plan,
      steps: [...plan.steps, {
        day: "موعد غير محدد",
        title: "مهمة جديدة",
        detail: "اكتب ما الذي تريد إنجازه في هذه المهمة.",
        minutes: 0,
        dateOffsetDays: Math.max(0, ...plan.steps.map(step => step.dateOffsetDays ?? 0)) + 1,
        dayIndex: plan.steps.length + 1,
        category: "دراسة",
        priority: "medium",
        difficulty: "unknown",
        lessonSize: "unknown",
        difficultyBasis: "unknown",
        difficultyConfidence: "low",
        curriculumNodeIds: [],
      }],
    });
  };

  const approveCurrentPlan = (nextPlan?: PlanView) => {
    const planToApprove = nextPlan ?? plan;
    if (!planToApprove || approvePlan.isPending) return;
    approvePlan.mutate({
      plan: {
        title: planToApprove.title,
        summary: planToApprove.summary,
        steps: planToApprove.steps.map((step, index) => ({
          ...step,
          day: step.day || `اليوم ${index + 1}`,
        })),
      },
      schedule: { startDate: todayCairo, dailyMinutes, daysPerWeek: 6, horizonDays: 7, mode: "topic" },
    });
  };

  const handleDeleteAll = () => {
    const confirmed = window.confirm(
      "سيتم حذف كل خطط الذكاء الاصطناعي المحفوظة، مع المهام ومراحل الأهداف التي أنشأتها هذه الخطط فقط. لن تُحذف المهام اليدوية أو تقدمك في المنهج أو ملفك الدراسي. هل تؤكد؟",
    );
    if (confirmed) deleteAllPlans.mutate();
  };



  const planStepCount = plan?.steps.length ?? 0;
  const completedPlanCount = plan?.steps.filter(step => step.plannerTaskStatus === "done" || step.existingTask?.status === "done").length ?? 0;
  const planProgress = planStepCount
    ? Math.max(0, Math.min(100, Math.round((completedPlanCount / planStepCount) * 100)))
    : 0;
  const planRingCircumference = Math.PI * 100;
  const nextPlanStep = getNextOpenPlanStep(plan?.steps);
  const taskRows = tasksQuery.data ?? [];
  const openTaskRows = taskRows.filter(task => task.status !== "done");
  const overdueTaskRows = openTaskRows.filter(task => task.dueAt && new Date(task.dueAt).getTime() < Date.now());
  // Show every persisted task due today in Cairo; no arbitrary queue or first-N limit.
  const todayAllTaskRows = useMemo(() => getTodayTaskRows(taskRows, todayCairo), [taskRows, todayCairo]);
  const todayTaskRows = todayAllTaskRows.filter(task => task.status !== "done");
  const todayCompletedCount = todayAllTaskRows.length - todayTaskRows.length;
  const todayCompletionPercent = todayAllTaskRows.length
    ? Math.round((todayCompletedCount / todayAllTaskRows.length) * 100)
    : 0;
  const todayDateLabel = new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", year: "numeric",
  }).format(serverNow ?? new Date());
  const planSubjectCount = plan
    ? new Set(plan.steps.map(step => getPlanStepCurriculum(step, profile.data?.subjectIds ?? [])?.subjectId).filter(Boolean)).size
    : 0;
  const planNeedsRefresh = Boolean(activeDailyPlan.data?.needsRefresh);

  return (
    <DashboardLayout title="خطة المذاكرة" description="قرار واضح، وتسلسل تنفيذ يربط المواد والالتزامات والمراجعات بتقدمك الفعلي.">
      <div className="sf-study-plan-v2">
        {history.isError && <QueryErrorNotice onRetry={() => void history.refetch()} label="تعذّر تحميل خططك المحفوظة." />}
        {profile.isError && <QueryErrorNotice onRetry={() => void profile.refetch()} label="تعذّر تحميل ملفك الدراسي. أعد المحاولة قبل إنشاء الخطة." />}
        {generationError && plan && (
          <section className="sf-planner-ai-error" role="alert" aria-live="assertive" data-testid="planner-generation-error">
            <div>
              <strong>الذكاء الاصطناعي لم يُكمل بناء الخطة</strong>
              <p>{generationError}</p>
              <small>الخطة المحفوظة لم تُستبدل بنتيجة ناقصة. راجع اتصال مزوّد الذكاء الاصطناعي أو أعد المحاولة.</small>
            </div>
            <Button type="button" onClick={runGeneration} disabled={ensureDaily.isPending}>
              {ensureDaily.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              إعادة المحاولة
            </Button>
          </section>
        )}

        <header className="sf-sp-hero" data-scroll-reveal>
          <div className="sf-sp-hero-copy">
            <div className="sf-sp-hero-meta">
              <span className="sf-sp-kicker">مساحة التخطيط الدراسي</span>
              <span className={"sf-sp-status " + (approved ? "is-active" : plan ? "is-draft" : "is-empty")}>
                {approved ? "خطة معتمدة" : plan ? "مسودة للمراجعة" : "لم تُنشأ خطة بعد"}
              </span>
            </div>
            <h1>خطة مذاكرتك.</h1>
            <p>هنا ستجد ما تحتاج إلى إنجازه أولًا، وكيف توزّعت مهامك على الأيام، وما الذي تغيّر في خطتك. ابدأ من أول خطوة مفتوحة.</p>
            <a
              href="/reviews"
              data-testid="planner-youtube-reviews-link"
              className="inline-flex min-h-10 w-fit items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary transition-colors hover:border-primary/55 hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              اكتشف مراجعات مدرسك المطابقة للمنهج <ArrowUpRight className="size-3.5" />
            </a>
            <div className="sf-sp-context">
              {profile.data?.track && <span>{profile.data.track}</span>}
              <span>{(profile.data?.subjectIds?.length ?? 0).toLocaleString("ar-EG")} مواد دراسية</span>
              <span>الذكاء الاصطناعي يرتّب الأولويات تلقائيًا</span>
            </div>
          </div>
          <div className="sf-sp-hero-progress">
            <div className="sf-sp-ring" role="img" aria-label={plan ? "تم إنجاز " + completedPlanCount.toLocaleString("ar-EG") + " من " + planStepCount.toLocaleString("ar-EG") + " مهمة" : "لم يتم إنشاء الخطة بعد"}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="sf-sp-ring-track" cx="60" cy="60" r="50" />
                <circle className={"sf-sp-ring-value" + (planProgress === 0 ? " is-zero" : "")} cx="60" cy="60" r="50"
                  strokeDasharray={planRingCircumference}
                  style={{ "--sf-ring-offset": String(planRingCircumference * (1 - planProgress / 100)) } as React.CSSProperties} />
              </svg>
              <div className="sf-sp-ring-center">
                <strong>{plan ? planProgress.toLocaleString("ar-EG") + "%" : "—"}</strong>
                <span>نسبة إنجاز الخطة</span>
                <small>{planStepCount > 0 ? completedPlanCount.toLocaleString("ar-EG") + " / " + planStepCount.toLocaleString("ar-EG") : "لم تبدأ بعد"}</small>
              </div>
            </div>
            <p>{plan ? completedPlanCount.toLocaleString("ar-EG") + " من " + planStepCount.toLocaleString("ar-EG") + " مهمة مكتملة" : "ستظهر نسبة التنفيذ بعد إنشاء الخطة واعتمادها."}</p>
          </div>
        </header>

        <section className="sf-sp-metrics" data-scroll-reveal aria-label="ملخص بيانات المذاكرة">
          <article className="sf-sp-metric"><span>المهام المفتوحة</span><strong>{tasksQuery.isLoading ? "…" : openTaskRows.length.toLocaleString("ar-EG")}</strong><small>من قائمة مهامك الفعلية</small></article>
          <article className="sf-sp-metric"><span>مهام مستحقة اليوم</span><strong>{tasksQuery.isLoading ? "…" : todayTaskRows.length.toLocaleString("ar-EG")}</strong><small>وفق المواعيد المسجلة</small></article>
          <article className="sf-sp-metric"><span>مهام تجاوزت موعدها</span><strong>{tasksQuery.isLoading ? "…" : overdueTaskRows.length.toLocaleString("ar-EG")}</strong><small>تحتاج إلى إعادة ترتيب</small></article>
          <article className="sf-sp-metric"><span>المواد الممثلة في الخطة</span><strong>{plan ? planSubjectCount.toLocaleString("ar-EG") : "—"}</strong><small>{plan ? "من المواد المحددة في ملفك" : "تظهر بعد بناء الخطة"}</small></article>
        </section>

        <nav className="sf-sp-tabs" role="tablist" aria-label="أقسام خطة المذاكرة">
          {([
            ["schedule", "الخريطة", CalendarClock],
            ["curriculum", "المواد", BrainCircuit],
            ["tasks", "المهام", CheckCircle2],
            ["history", "السجل", RefreshCw],
          ] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" role="tab" aria-selected={plannerTab === key} className="sf-sp-tab" onClick={() => setPlannerTab(key)}>
              <Icon className="size-4" /><span>{label}</span>
            </button>
          ))}
        </nav>

        {plannerTab === "schedule" && (
          <div className="sf-sp-panel" data-scroll-reveal>
            {tasksQuery.isError ? (
              <QueryErrorNotice onRetry={() => void tasksQuery.refetch()} label="تعذّر تحميل مهام اليوم. أعد المحاولة." />
            ) : (
              <section className="sf-today-tasks-entry" aria-label="مهام اليوم">
                <button
                  ref={todayTasksTriggerRef}
                  type="button"
                  className="sf-today-tasks-entry-button"
                  onClick={() => setTodayTasksOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={todayTasksOpen}
                  aria-label={"فتح مهام اليوم " + todayDateLabel + "، " + todayAllTaskRows.length.toLocaleString("ar-EG") + " مهمة"}
                  disabled={tasksQuery.isLoading}
                >
                  <span className="sf-today-tasks-entry-icon"><CalendarClock className="size-5" /></span>
                  <span className="sf-today-tasks-entry-copy">
                    <small>قائمة التنفيذ اليومية</small>
                    <strong>مهام اليوم — {todayDateLabel}</strong>
                    <span>{tasksQuery.isLoading ? "جارٍ تحميل المهام المسجلة..." : todayAllTaskRows.length
                      ? todayAllTaskRows.length.toLocaleString("ar-EG") + " مهمة · " + todayTaskRows.length.toLocaleString("ar-EG") + " مفتوحة · " + todayCompletedCount.toLocaleString("ar-EG") + " مكتملة"
                      : "لا توجد مهام مستحقة مسجلة لهذا اليوم"}</span>
                  </span>
                  <span className="sf-today-tasks-entry-action">{tasksQuery.isLoading ? "تحميل" : "عرض مهام اليوم"} <ArrowUpRight className="size-4" /></span>
                </button>
              </section>
            )}
            {isPlanGenerationRunning ? (
              <section className="sf-sp-generation-in-distribution sf-sp-generation-active" aria-label="حالة بناء خريطة المذاكرة">
                <PlanLoading
                  progress={generationProgress.data ?? null}
                  gradeLabel={SIE_CATALOG_META.gradeYear}
                />
              </section>
            ) : planNeedsRefresh && approved ? (
              <section className="sf-sp-generation-in-distribution" role="status" aria-live="polite">
                {generationProgress.data?.status === "running" ? (
                  <div className="sf-sp-generation-active">
                    <PlanLoading progress={generationProgress.data} gradeLabel={SIE_CATALOG_META.gradeYear} />
                  </div>
                ) : (
                  <>
                    <div className="sf-sp-generation-context">
                      <span className="sf-plan-generation-inline-mark"><RefreshCw className="size-4" /></span>
                      <div>
                        <strong>تحديث في بيانات خطة المذاكرة</strong>
                        <p>نراجع موضع المدرس وتقدمك والاختبارات. سيظهر التوزيع الجديد بعد اكتمال التحقق والحفظ.</p>
                      </div>
                    </div>
                    <div className="sf-sp-replan-pending" role="status" aria-live="polite">
                    <div>
                      <strong>{generationProgress.data?.status === "failed" ? "تعذّر إكمال إعادة الترتيب" : "الخطة تحتاج إلى مواءمة"}</strong>
                      <p>{generationProgress.data?.status === "failed"
                        ? generationProgress.data.detail || generationProgress.data.error || "لم تكتمل آخر محاولة. الخطة المحفوظة ما زالت متاحة."
                        : "تم رصد تغيّر في بياناتك، لكن لا توجد عملية إعادة ترتيب نشطة الآن. لن نعرض مراحل تحميل غير حقيقية."}</p>
                    </div>
                    <Button type="button" onClick={runGeneration} disabled={ensureDaily.isPending}>
                      {ensureDaily.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                      إعادة مواءمة الخطة
                    </Button>
                    </div>
                  </>
                )}
              </section>
            ) : activeDailyPlan.isLoading || history.isLoading ? (
              <section className="sf-sp-empty" role="status" aria-live="polite">
                <h2>بنحمّل خريطة خطتك</h2>
                <p>نقرأ آخر نسخة محفوظة ونربط خطواتها بالمواد وحالة التنفيذ.</p>
                <div className="sf-sp-skeletons"><span /><span /><span /></div>
              </section>
            ) : plan ? (
              <>
                <section className="sf-sp-plan-context" data-testid="planner-plan-context" aria-label="سياق خطة المذاكرة">
                  <header className="sf-sp-plan-context-heading">
                    <div>
                      <span className="sf-sp-eyebrow">سياق الخطة الكامل</span>
                      <h2>{plan.title || "خطة مذاكرتك"}</h2>
                      <p>{plan.summary || "خطة مبنية على تقدمك الفعلي والمواد المختارة والتزاماتك الدراسية."}</p>
                    </div>
                    <span className={"sf-sp-status " + (approved ? "is-active" : "is-draft")}>{approved ? "خطة معتمدة" : "قيد المراجعة"}</span>
                  </header>
                  <div className="sf-sp-plan-context-metrics">
                    <article><small>إنجاز الخطة</small><strong>{planProgress.toLocaleString("ar-EG")}%</strong><span>{completedPlanCount.toLocaleString("ar-EG")} من {planStepCount.toLocaleString("ar-EG")} خطوة</span></article>
                    <article><small>المواد</small><strong>{planSubjectCount.toLocaleString("ar-EG")}</strong><span>مرتبطة بملفك الدراسي</span></article>
                    <article><small>المهام المفتوحة</small><strong>{openTaskRows.length.toLocaleString("ar-EG")}</strong><span>من قائمة مهامك الفعلية</span></article>
                  </div>
                  <div className="sf-sp-plan-next-action">
                    <div>
                      <span className="sf-sp-eyebrow">الخطوة التالية</span>
                      <strong>{nextPlanStep ? displayPlanStepTitle(nextPlanStep, profile.data?.subjectIds ?? []) : "اكتملت خطوات الخطة الحالية"}</strong>
                      <p>{nextPlanStep ? displayPlanStepDetail(nextPlanStep, profile.data?.subjectIds ?? []) : "يمكنك مراجعة سجل الخطة أو تحديثها عندما تتغير بياناتك."}</p>
                    </div>
                    {nextPlanStep?.priority && <span className="sf-sp-plan-priority">{({critical:"عاجلة",high:"أولوية عالية",medium:"متوسطة",low:"مرنة"} as Record<string,string>)[nextPlanStep.priority] || "أولوية عادية"}</span>}
                  </div>
                </section>
                <div className="sf-sp-workspace-stack" data-testid="planner-workspace-stack">
                  {plan && <PlanAssistantChat
                    plan={plan}
                    subjectIds={profile.data?.subjectIds ?? []}
                    editable={true}
                    onChange={updatePlan}
                    onProposalApplied={() => setPlannerTab("schedule")}
                  />}
                  <PlanCard plan={plan} subjectIds={profile.data?.subjectIds ?? []} teacherSessions={upcomingTeacherSessions} teacherChoices={((profile.data?.selection as Record<string, any> | undefined)?.teacherChoices ?? profile.data?.teacherSelections ?? {}) as Record<string, string>} title={approved ? "الخطة المعتمدة" : loadedSavedDraft ? "مسودة محفوظة" : "مقترح للمراجعة"} studentName={profile.data?.studentName} editable={!approved} onChange={updatePlan} onApprove={approveCurrentPlan} onAddStep={addStep} onRemoveStep={removeStep} onMoveStep={moveStep} approving={approvePlan.isPending} approved={approved} qualityUpdating={qualityUpdating} onShowHistory={() => setPlannerTab("history")} />
                </div>
              </>
            ) : (
              <section className={"sf-sp-empty sf-map-empty-state" + ((generationError || generationProgress.data?.status === "failed") ? " is-failed" : "")} data-testid="planner-map-empty">
                <span className="sf-map-empty-orbit" aria-hidden="true"><Sparkles className="size-7" /></span>
                <span className="sf-sp-eyebrow">خريطة المذاكرة</span>
                <h2>{profile.data?.subjectIds?.length ? "خريطتك الدراسية جاهزة للإنشاء" : "أكمل ملفك الدراسي أولًا"}</h2>
                <p>{profile.data?.subjectIds?.length
                  ? "سيبني SIE المسارات من موادك ومواضع تقدمك الفعلية ومواعيد المدرسين، ثم يعرض كل خطوة داخل خريطة واحدة."
                  : "حدّد موادك ومدرسيك ومواضعك الدراسية من الملخص، وبعدها ستظهر خريطة المنهج هنا."}</p>
                {(generationError || generationProgress.data?.status === "failed") && (
                  <p className="sf-map-empty-error" role="alert">
                    {generationError || generationProgress.data?.detail || "تعذّر إكمال إنشاء الخطة. الخطة المحفوظة لم تتغير."}
                  </p>
                )}
                {profile.data?.subjectIds?.length ? (
                  <Button type="button" className="sf-map-empty-action" onClick={runGeneration}
                    disabled={!isPreflightReady || isPlanGenerationRunning || ensureDaily.isPending}>
                    {ensureDaily.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                    {generationProgress.data?.status === "failed" ? "إعادة المحاولة" : "إنشاء خريطة المذاكرة"}
                  </Button>
                ) : (
                  <Button type="button" className="sf-map-empty-action" onClick={() => setPlannerTab("schedule")}>
                    إعداد الملف الدراسي
                  </Button>
                )}
              </section>
            )}
            {todayTasksOpen && typeof document !== "undefined" && createPortal(
              <div className="sf-today-tasks-overlay" role="presentation" onMouseDown={event => {
                if (event.target === event.currentTarget) setTodayTasksOpen(false);
              }}>
                <section
                  ref={todayTasksDialogRef}
                  className="sf-today-tasks-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="sf-today-tasks-title"
                  tabIndex={-1}
                >
                  <header className="sf-today-tasks-dialog-header">
                    <div>
                      <span>قائمة التنفيذ اليومية</span>
                      <h2 id="sf-today-tasks-title">مهام اليوم — {todayDateLabel}</h2>
                      <p>{tasksQuery.isLoading ? "جارٍ تحميل المهام المسجلة..." : todayAllTaskRows.length.toLocaleString("ar-EG") + " مهمة مستحقة اليوم"}</p>
                    </div>
                    <button type="button" className="sf-today-tasks-close" onClick={() => setTodayTasksOpen(false)} aria-label="إغلاق مهام اليوم"><X className="size-5" /></button>
                  </header>
                  <div className="sf-today-tasks-progress">
                    <div className="sf-today-tasks-progress-stat">
                      <strong>{todayCompletedCount.toLocaleString("ar-EG")} / {todayAllTaskRows.length.toLocaleString("ar-EG")}</strong>
                      <span>مهام مكتملة</span>
                    </div>
                    <div className="sf-today-tasks-progress-stat">
                      <strong>{todayTaskRows.length.toLocaleString("ar-EG")}</strong>
                      <span>متبقية للتنفيذ</span>
                    </div>
                    <div className="sf-today-tasks-progress-track" role="progressbar" aria-label="نسبة إنجاز مهام اليوم" aria-valuemin={0} aria-valuemax={100} aria-valuenow={todayCompletionPercent}>
                      <span style={{ width: todayCompletionPercent + "%" }} />
                    </div>
                  </div>
                  <div className="sf-today-tasks-list-heading">
                    <strong>قائمة التنفيذ</strong>
                    <span>كل المهام المسجلة بموعد اليوم، مرتبة حسب الأولوية والوقت</span>
                  </div>
                  <div className="sf-today-tasks-list" aria-label="قائمة مهام اليوم">
                    {todayAllTaskRows.length ? todayAllTaskRows.map(task => {
                      const dueDate = task.dueAt ? new Date(task.dueAt) : null;
                      const dueTime = dueDate && Number.isFinite(dueDate.getTime())
                        ? new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit" }).format(dueDate)
                        : null;
                      const isExpanded = expandedTodayTaskId === task.id;
                      const detailId = "sf-today-task-detail-" + task.id;
                      const priority = task.priority === "high" ? "high" : task.priority === "low" ? "low" : "medium";
                      return (
                        <article key={task.id} className={"sf-today-task-item" + (task.status === "done" ? " is-complete" : "") + (isExpanded ? " is-expanded" : "")}>
                          <button
                            type="button"
                            id={"sf-today-task-trigger-" + task.id}
                            className="sf-today-task-toggle"
                            onClick={() => setExpandedTodayTaskId(isExpanded ? null : task.id)}
                            aria-expanded={isExpanded}
                            aria-controls={detailId}
                          >
                            <span className="sf-today-task-state-mark" aria-hidden="true">
                              {task.status === "done" ? <CheckCircle2 className="size-5" /> : <span />}
                            </span>
                            <span className="sf-today-task-copy">
                              <strong>{task.title}</strong>
                              <small><span>{task.category || "مهمة دراسية"}</span><i aria-hidden="true" />{task.status === "done" ? "مكتملة" : "مفتوحة"}</small>
                            </span>
                            <span className={"sf-today-task-priority is-" + priority}>{priority === "high" ? "أولوية عالية" : priority === "low" ? "مرنة" : "متوسطة"}</span>
                            <span className="sf-today-task-time">{dueTime || "اليوم"}</span>
                            <ArrowDown className="sf-today-task-chevron size-4" aria-hidden="true" />
                          </button>
                          {isExpanded && (
                            <div id={detailId} className="sf-today-task-detail" role="region" aria-labelledby={"sf-today-task-trigger-" + task.id}>
                              {task.notes && <p>{task.notes}</p>}
                              <div>
                                <span>{task.status === "done" ? "تم تسجيل إنجاز هذه المهمة." : "هذه المهمة ما زالت ضمن المطلوب إنجازه اليوم."}</span>
                                <a href={"/tasks?taskId=" + encodeURIComponent(String(task.id))}>فتح المهمة وتحديث حالتها <ArrowUpRight className="size-4" /></a>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    }) : (
                      <div className="sf-today-tasks-empty">
                        <CheckCircle2 className="size-7" />
                        <strong>لا توجد مهام مستحقة اليوم.</strong>
                        <span>ستظهر هنا جميع المهام المسجلة بموعد هذا اليوم، دون اختصار القائمة أو إنشاء مهام إضافية.</span>
                      </div>
                    )}
                  </div>
                  <footer className="sf-today-tasks-dialog-footer">
                    <a href="/tasks">إدارة كل المهام <ArrowUpRight className="size-4" /></a>
                    <button type="button" onClick={() => setTodayTasksOpen(false)}>إغلاق القائمة</button>
                  </footer>
                </section>
              </div>,
              document.body,
            )}
          </div>
        )}

        {plannerTab === "curriculum" && (
          <div className="sf-sp-panel sf-sp-curriculum-panel">
            <section className="sf-sp-section-card" data-scroll-reveal>
              <div className="sf-sp-section-heading">
                <div>
                  <span className="sf-sp-eyebrow">المسار التدريجي</span>
                  <h2>كل الدروس حسب أولويتها</h2>
                </div>
                <a href="/learning-map" className="sf-sp-text-action">تحديث موضعك <ArrowUpRight className="size-4" /></a>
              </div>
              <p className="sf-sp-muted-intro">القائمة تعرض كل درس حالته معروفة، لا عينة من أول الخطة فقط. الجدول اليومي يختار منها ما يناسب وقتك.</p>

              <div className="sf-sp-board-metrics">
                <article><span>شرح لم يُشاهد</span><strong data-count-up={progressivePath.unseen.length}>{progressivePath.unseen.length.toLocaleString("ar-EG")}</strong></article>
                <article><span>مذاكرة أو مراجعة مؤجلة</span><strong data-count-up={progressivePath.deferred.length}>{progressivePath.deferred.length.toLocaleString("ar-EG")}</strong></article>
                <article><span>حالة تحتاج إلى تسجيل</span><strong data-count-up={progressivePath.unknownLessons}>{progressivePath.unknownLessons.toLocaleString("ar-EG")}</strong></article>
              </div>

              <div className="sf-sp-path-explainer">
                <span>هيكل المسار</span>
                <strong>الخطة ← المادة ← الفرع / الوحدة ← الدرس</strong>
                <p>كل مستوى مرتبط بالمنهج المسجل. حالة الدرس تُعرض كما هي، ولا نعتبر الدروس التي لم يُسجل شرحها متراكماً عليك.</p>
              </div>

              {profile.isLoading || learning.isLoading ? (
                <div className="sf-sp-skeletons"><span /><span /><span /></div>
              ) : curriculumPath.length ? (
                <div className="sf-sp-path-subjects">
                  {curriculumPath.map(subject => (
                    <section key={subject.subjectId} className="sf-sp-path-subject">
                      <header>
                        <div>
                          <span className="sf-sp-eyebrow">المادة</span>
                          <h3>{subject.subjectName}</h3>
                        </div>
                        <span className="sf-sp-path-subject-count">
                          {subject.completedCount.toLocaleString("ar-EG")} / {subject.lessonCount.toLocaleString("ar-EG")} مكتمل
                        </span>
                      </header>
                      <div className="sf-sp-path-branches">
                        {subject.branches.map(branch => (
                          <details key={branch.id} className="sf-sp-path-branch">
                            <summary>
                              <span className="sf-sp-path-branch-title">
                                <strong>{branch.title}</strong>
                                <small>{branch.nextLesson ? "التالي: " + branch.nextLesson.lesson : "لا توجد خطوة مفتوحة مؤكدة"}</small>
                              </span>
                              <span className="sf-sp-path-branch-progress">
                                <b>{branch.completedCount.toLocaleString("ar-EG")} / {branch.totalCount.toLocaleString("ar-EG")}</b>
                                <i><b style={{ width: branch.completionPercent + "%" }} /></i>
                              </span>
                              <span className="sf-sp-path-branch-chevron"><ArrowDown className="size-4" /></span>
                            </summary>
                            <div className="sf-sp-path-branch-body">
                              <div className="sf-sp-path-branch-stats">
                                <span>{branch.unseenCount.toLocaleString("ar-EG")} شرح غير مشاهد</span>
                                <span>{branch.deferredCount.toLocaleString("ar-EG")} للمذاكرة / المراجعة</span>
                                <span>{branch.unknownCount.toLocaleString("ar-EG")} غير مسجل</span>
                              </div>
                              <ol>
                                {branch.lessons.map((lesson, index) => {
                                  const label = lesson.state === "studied" ? "مكتمل"
                                    : lesson.state === "not_watched" ? "شرح غير مشاهد"
                                      : lesson.state === "watched_only" ? "شاهدت الشرح — لم تسجل المذاكرة"
                                        : lesson.state === "needs_review" ? "يحتاج مراجعة"
                                          : "الحالة غير مسجلة";
                                  return (
                                    <li key={lesson.key} className={"sf-sp-path-lesson state-" + lesson.state}>
                                      <span>{(index + 1).toLocaleString("ar-EG")}</span>
                                      <strong>{lesson.lesson}</strong>
                                      <small>{label}</small>
                                    </li>
                                  );
                                })}
                              </ol>
                            </div>
                          </details>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="sf-sp-empty-inline">لا توجد بيانات فروع ودروس مؤكدة للمواد المحددة حتى الآن. حدّث موضعك الدراسي من خريطة المنهج.</div>
              )}
            </section>
          </div>
        )}

        {plannerTab === "tasks" && (
          <div className="sf-sp-panel">
            <section className="sf-sp-section-card" data-scroll-reveal>
              <div className="sf-sp-section-heading"><div><span className="sf-sp-eyebrow">قائمة العمل الفعلية</span><h2>مهام مفتوحة تؤثر على ترتيب المذاكرة</h2></div><a href="/tasks" className="sf-sp-text-action">إدارة كل المهام <ArrowUpRight className="size-4" /></a></div>
              {tasksQuery.isLoading ? <div className="sf-sp-skeletons"><span /><span /><span /></div> : mappedOpenTasks.length ? (
                <div className="sf-sp-task-list">
                  {mappedOpenTasks.map(({task,match}) => (
                    <article key={task.id} className="sf-sp-task-row">
                      <span className="sf-sp-task-check" aria-hidden="true" />
                      <div className="min-w-0 flex-1"><strong>{match ? (getSIESubject(match.subjectId)?.nameAr ?? "مادة دراسية") + " · " + displayCurriculumTitle(match.title) : displayArabicText(task.title, "مهمة مسجلة")}</strong><small className="block mt-1">{match ? (getSIESubject(match.subjectId)?.nameAr ?? "مادة دراسية") : displayArabicText(task.category, "مهمة عامة")}</small>{task.notes && <details className="mt-2"><summary className="cursor-pointer text-xs text-primary">عرض التفاصيل</summary><p className="mt-2 text-sm leading-6 text-muted-foreground">{displayArabicText(task.notes, "التفاصيل محفوظة في التكليف الأصلي.")}</p></details>}</div>
                      <div className="sf-sp-task-meta"><span>{task.priority === "high" ? "أولوية عالية" : task.priority === "low" ? "مرنة" : "متوسطة"}</span><small>{task.dueAt ? new Intl.DateTimeFormat("ar-EG",{timeZone:"Africa/Cairo",day:"numeric",month:"short"}).format(new Date(task.dueAt)) : "بلا موعد"}</small></div>
                    </article>
                  ))}
                </div>
              ) : <div className="sf-sp-empty-inline">لا توجد مهام مفتوحة مرتبطة بموادك حاليًا.</div>}
            </section>
          </div>
        )}

        {plannerTab === "history" && (
          <div className="sf-sp-panel">
            <section className="sf-sp-section-card" data-scroll-reveal>
              <div className="sf-sp-section-heading"><div><span className="sf-sp-eyebrow">النسخ المحفوظة</span><h2>سجل خططك السابقة</h2></div><span className="sf-sp-count">{savedPlans.length.toLocaleString("ar-EG")} خطة</span></div>
              {savedPlans.length ? (
                <div className="sf-sp-history-list">
                  {savedPlans.map(item => (
                    <article key={item.id} className="sf-sp-history-row">
                      <button type="button" onClick={() => {setPlan(item.plan);setApproved(false);setLoadedSavedDraft(true);setPlannerTab("schedule");}}>
                        <strong>{item.plan.title}</strong><span>{item.plan.summary}</span><small>{new Intl.DateTimeFormat("ar-EG",{day:"numeric",month:"long",year:"numeric"}).format(new Date(item.createdAt))}</small>
                      </button>
                      <Button type="button" variant="ghost" size="sm" disabled={deleteSavedPlan.isPending} onClick={() => {if(window.confirm("حذف هذه الخطة من السجل؟")) deleteSavedPlan.mutate({id:item.id});}}><Trash2 className="size-3.5" />حذف</Button>
                    </article>
                  ))}
                </div>
              ) : <div className="sf-sp-empty-inline">لا توجد مسودات محفوظة حتى الآن.</div>}
              {savedPlans.length > 0 && <div className="sf-sp-history-footer"><Button type="button" variant="ghost" className="text-destructive" onClick={handleDeleteAll} disabled={deleteAllPlans.isPending}>{deleteAllPlans.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} مسح كل الخطط المولّدة</Button></div>}
            </section>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}


function PlanGenerationInlineStatus({ progress, onShow }: { progress: GenerationProgress | null; onShow: () => void }) {
  return (
    <section className="sf-plan-generation-inline" role="status" aria-live="polite">
      <span className="sf-plan-generation-inline-mark"><Loader2 className="size-4 animate-spin" /></span>
      <div>
        <strong>تحديث خطة المذاكرة جارٍ في الخلفية</strong>
        <p>{progress?.detail || "نراجع الصف والمواد والمهام ومواعيد المدرسين قبل ترتيب التوزيع الجديد."}</p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={onShow}>عرض التقدم</Button>
    </section>
  );
}

function PlanLoading({ progress, gradeLabel, onHide }: { progress: GenerationProgress | null; gradeLabel?: string; onHide?: () => void }) {
  const stages: Array<{ id: GenerationProgress["currentStage"]; title: string; detail: string }> = [
    { id: "profile", title: "مراجعة ملفك وتقدمك", detail: "قراءة المواد المختارة وآخر موضع مؤكد لكل مادة وما أنجزته بالفعل." },
    { id: "curriculum", title: "مطابقة خريطة المنهج", detail: "ربط المهام بالدروس والوحدات، واستبعاد الخطوات التي لم تعد مؤهلة." },
    { id: "model", title: "اتخاذ قرارات التوزيع", detail: "موازنة المتراكم مع الدروس القادمة ومواعيد المدرسين وأولوياتك." },
    { id: "validation", title: "فحص الخطة وقواعدها", detail: "مراجعة عدم تكرار المهام، وعدم إعادة درس مكتمل أو اختراع واجب ومحتوى." },
    { id: "saving", title: "حفظ الخطة وربط المهام", detail: "تحديث شجرة المهام مع الحفاظ على العمل المنجز والالتزامات الحقيقية." },
  ];
  const completedStageIds = new Set(
    Array.isArray(progress?.completedStages) ? progress.completedStages : [],
  );
  const completedCount = progress?.status === "complete"
    ? stages.length
    : stages.filter(stage => completedStageIds.has(stage.id)).length;
  const currentIndex = stages.findIndex(stage => stage.id === progress?.currentStage);
  const completedPercent = progress
    ? Math.max(0, Math.min(100, Math.round((completedCount / stages.length) * 100)))
    : null;
  const displayPercent = completedPercent ?? 0;
  const ringCircumference = Math.PI * 100;
  const updatedLabel = progress?.updatedAt
    ? new Intl.DateTimeFormat("ar-EG", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "Africa/Cairo" }).format(new Date(progress.updatedAt))
    : null;
  return (
    <section className="sf-plan-loading" role="status" aria-live="polite" aria-label="مراحل بناء خطة المذاكرة">
      <header className="sf-plan-loading-heading">
        <span className="sf-plan-loading-mark"><Sparkles className="size-5" /></span>
        <div className="sf-plan-loading-copy">
          <p>منظومة التخطيط الدراسي</p>
          <h3>نحوّل بياناتك إلى ترتيب قابل للتنفيذ</h3>
          {gradeLabel && <span className="sf-plan-loading-grade">أنت في: {gradeLabel}</span>}
          <span>{progress?.detail || "نراجع ملفك الدراسي والمهام وتقدم المنهج قبل ترتيب الأولويات."}</span>
          <small className="sf-plan-loading-primary-badge"><i /> تحليل المنهج والأولويات</small>
        </div>
        <div className="sf-plan-loading-visual" role="img" aria-label={completedPercent === null ? "جارٍ انتظار أول تحديث لتقدم بناء الخطة" : "اكتمل بناء الخطة بنسبة " + completedPercent + " بالمئة"}>
          <div className="sf-plan-loading-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
              <circle cx="60" cy="60" r="50" className="sf-plan-loading-ring-track" fill="none" strokeWidth={7} />
              <circle cx="60" cy="60" r="50" className={"sf-plan-loading-ring-value" + (completedPercent === 0 ? " is-zero" : "")}
                fill="none" strokeWidth={7} strokeLinecap="round"
                strokeDasharray={ringCircumference} strokeDashoffset={ringCircumference * (1 - displayPercent / 100)} />
            </svg>
            <div className="sf-plan-loading-ring-core"><strong>{completedPercent === null ? "—" : completedPercent.toLocaleString("ar-EG") + "%"}</strong><span>{completedCount.toLocaleString("ar-EG")} من {stages.length.toLocaleString("ar-EG")} مراحل</span></div>
          </div>
          <div className="sf-plan-loading-visual-label"><span>تقدم بناء الخطة</span><strong>{completedCount.toLocaleString("ar-EG")} / {stages.length.toLocaleString("ar-EG")}</strong></div>
        </div>
        <div className="sf-plan-loading-heading-actions">
          <Loader2 className="sf-plan-loading-spinner size-5" />
          {onHide && <button type="button" className="sf-plan-loading-hide" onClick={onHide}>إخفاء هذه المرة <X className="size-3.5" /></button>}
        </div>
      </header>
      <div className="sf-plan-loading-summary">
        <strong>{progress ? completedCount.toLocaleString("ar-EG") + " من " + stages.length.toLocaleString("ar-EG") + " مراحل منجزة" : "بانتظار أول تحديث من محرك التخطيط"}</strong>
        {updatedLabel && <span>آخر تحديث {updatedLabel}</span>}
      </div>
      <div className={"sf-plan-loading-progress" + (completedPercent === null ? " is-indeterminate" : completedPercent === 0 ? " is-zero" : "")} role="progressbar" aria-label="تقدم بناء الخطة" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={completedPercent ?? undefined} aria-valuetext={completedPercent === null ? "في انتظار أول تحديث من محرك التخطيط" : completedPercent + "% — " + completedCount + " من " + stages.length + " مراحل"}>
        <span style={completedPercent === null ? undefined : { width: completedPercent + "%" }} />
      </div>
      <ol className="sf-plan-loading-stages">
        {stages.map((stage, index) => {
          const done = completedStageIds.has(stage.id);
          const current = progress?.status === "running" && progress.currentStage === stage.id;
          return (
            <li key={stage.id} className={current ? "is-current" : done ? "is-done" : "is-pending"}>
              <span className="sf-plan-loading-index">
                {done ? <CheckCircle2 className="size-4" /> : current ? <Loader2 className="size-4 animate-spin" /> : (index + 1).toLocaleString("ar-EG")}
              </span>
              <div className="sf-plan-loading-stage-copy">
                <strong>{stage.title}</strong>
                <p>{stage.detail}</p>
              </div>
              <span className="sf-plan-loading-state">{done ? "اكتملت" : current ? "جارٍ الآن" : "في الانتظار"}</span>
            </li>
          );
        })}
      </ol>
      <footer className="sf-plan-loading-footer">
        {currentIndex >= 0
          ? "المرحلة الحالية: " + stages[currentIndex].title
          : "يبدأ التنفيذ بعد اكتمال قراءة بيانات الخطة."}
      </footer>
    </section>
  );
}

function PlanCard({ plan, subjectIds, teacherSessions, teacherChoices, title, studentName, editable, onChange, onApprove, onAddStep, onRemoveStep, onMoveStep, approving, approved, qualityUpdating, onShowHistory }: {
  plan: PlanView; subjectIds: string[]; teacherSessions: PlannerTeacherSession[]; teacherChoices?: Record<string, string>; title: string; studentName?: string; editable: boolean;
  onChange: (next: PlanView) => void; onApprove: (nextPlan?: PlanView) => void; onAddStep: () => void;
  onRemoveStep: (index: number) => void; onMoveStep: (index: number, direction: -1 | 1) => void;
  approving: boolean; approved: boolean; qualityUpdating: boolean; onShowHistory?: () => void;
}) {
  const [editing, setEditing] = useState<{ index: number; title: string; detail: string } | null>(null);
  const [filter, setFilter] = useState<"all" | "open" | "done">("all");
  const mapStepIds = useMemo(() => buildStableHomeStudyMapIds(plan.steps), [plan.steps]);
  const [selectedMapStepId, setSelectedMapStepId] = useState<string | null>(() => {
    const firstOpen = plan.steps.findIndex(step =>
      step.plannerTaskStatus !== "done" && step.existingTask?.status !== "done"
    );
    const initialIds = buildStableHomeStudyMapIds(plan.steps);
    return firstOpen >= 0 ? initialIds[firstOpen] ?? null : initialIds[0] ?? null;
  });
  const selectedMapStepIndex = selectedMapStepId ? mapStepIds.indexOf(selectedMapStepId) : -1;
  const teacherSessionGroups = useMemo(() => groupPlannerTeacherSessions(teacherSessions), [teacherSessions]);
  const teacherAppointmentCount = teacherSessionGroups.reduce((count, group) => count + group.sessions.length, 0);
  const teacherSessionConflictKeys = useMemo(
    () => getTeacherSessionConflictKeys(teacherSessions),
    [teacherSessions],
  );
  const [teacherScheduleExpanded, setTeacherScheduleExpanded] = useState(true);
  const executionBoardRef = useRef<HTMLElement | null>(null);
  const completedCount = plan.steps.filter(step => step.plannerTaskStatus === "done" || step.existingTask?.status === "done").length;
    const subjectCount = new Set(plan.steps.map(step => getPlanStepCurriculum(step, subjectIds)?.subjectId).filter(Boolean)).size;
  const confirmedTaskCount = plan.steps.filter(step => Boolean(step.existingTask)).length;
  const coveredCurriculumCount = new Set(plan.steps.flatMap(step => step.curriculumNodeIds ?? [])).size;
  const backlogCoverageMatch = /المتراكم الفعلي:\s*(\d+)\s*نقطة مؤكدة؛ أُدرج\s*(\d+)/.exec(plan.summary);
  const backlogExpectedCount = backlogCoverageMatch ? Number(backlogCoverageMatch[1]) : null;
  const backlogIncludedCount = backlogCoverageMatch ? Number(backlogCoverageMatch[2]) : null;
  const backlogCoverageLabel = backlogExpectedCount === null || backlogIncludedCount === null
    ? "غير متاح"
    : backlogIncludedCount.toLocaleString("ar-EG") + " / " + backlogExpectedCount.toLocaleString("ar-EG");
  const plannedReviewCount = new Set(plan.steps.filter(step=>step.aiReviewBrief||step.subtasks?.length).map(step=>step.existingTask?.id??step.curriculumNodeIds?.[0]??step.title)).size;
  const phaseLabels: Record<string,string> = {
    exam_focus: "استعداد الامتحان الأقرب",
    backlog: "التزامات مفتوحة",
    teacher_sync: "شرح قبل الحصة",
    steady: "شرح غير مشاهد",
    review_later: "بعد الدروس الجديدة",
    deferred: "مؤجل",
  };
  const mapEntries = plan.steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => {
      const isDone = step.plannerTaskStatus === "done" || step.existingTask?.status === "done";
      if (filter === "done") return isDone;
      if (filter === "open") return !isDone;
      return true;
    });
  // Group by actual syllabus unit first. Branch badges remain visible within a
  // unit so Arabic multi-branch units and English Vocabulary/Grammar stay linked.
  const mapLanes = buildPlannerCurriculumLanes(mapEntries, subjectIds);
  const firstOpenMapStep = getNextOpenPlanStep(plan.steps);
  const currentStepIndex = firstOpenMapStep ? plan.steps.indexOf(firstOpenMapStep) : -1;
  const focusStepIndex = selectedMapStepIndex >= 0 && selectedMapStepIndex < plan.steps.length
    ? selectedMapStepIndex : currentStepIndex >= 0 ? currentStepIndex : plan.steps.length ? 0 : -1;
  useEffect(() => {
    if (selectedMapStepId && selectedMapStepIndex >= 0) return;
    const firstOpen = plan.steps.findIndex(step =>
      step.plannerTaskStatus !== "done" && step.existingTask?.status !== "done"
    );
    const nextId = firstOpen >= 0 ? mapStepIds[firstOpen] ?? null : mapStepIds[0] ?? null;
    if (selectedMapStepId !== nextId) setSelectedMapStepId(nextId);
  }, [mapStepIds, plan.steps, selectedMapStepId, selectedMapStepIndex]);
  const focusStep = focusStepIndex >= 0 ? plan.steps[focusStepIndex] : null;
  const focusCurriculum = focusStep ? getPlanStepCurriculum(focusStep, subjectIds) : null;
  const completionPercent = plan.steps.length ? Math.round(completedCount / plan.steps.length * 100) : 0;
  const jumpToFocusStep = () => {
    if (focusStepIndex < 0) return;
    setSelectedMapStepId(mapStepIds[focusStepIndex] ?? null);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      executionBoardRef.current?.querySelector<HTMLElement>(`[data-step-index="${focusStepIndex}"]`)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    }));
  };
  useEffect(() => {
    const root = executionBoardRef.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-motion-reveal]"));
    if (!targets.length) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target as HTMLElement;
        observer.unobserve(target);
        gsap.fromTo(target,
          { autoAlpha: 0, y: 22, rotateX: 2, transformPerspective: 900 },
          { autoAlpha: 1, y: 0, rotateX: 0, duration: .66, ease: "power3.out", clearProps: "transform,opacity,visibility" },
        );
      }
    }, { threshold: .12, rootMargin: "0px 0px -5% 0px" });
    targets.forEach(target => observer.observe(target));
    return () => { observer.disconnect(); gsap.killTweensOf(targets); };
  }, [mapLanes.length, mapEntries.length]);
  const saveEdit = () => {
    if (!editing) return;
    onChange({
      ...plan,
      steps: plan.steps.map((step,index) => index === editing.index
        ? { ...step, title: editing.title.trim() || step.title, detail: editing.detail.trim() || step.detail }
        : step),
    });
    setEditing(null);
  };
  const formatDate = (value?: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "short" }).format(date);
  };
  const priorityLabel: Record<string,string> = {critical:"عاجلة",high:"أولوية عالية",medium:"متوسطة",low:"مرنة"};
  const summary = displayArabicText(plan.summary.split("\n\n")[0], "خطة مرتبة حسب التزاماتك والمواد المتاحة في ملفك الدراسي.");
  return (
    <section className="sf-sp-plan-board">
      <header className="sf-sp-board-header">
        <div className="sf-sp-board-title">
          <span className="sf-sp-eyebrow">خريطة المذاكرة</span>
          <div className="sf-sp-section-heading">
            <div><h2>{displayArabicText(plan.title, "خطة المذاكرة")}</h2><p>{summary}</p></div>
            <span className={"sf-sp-status " + (approved ? "is-active" : "is-draft")}>{approved ? "معتمدة" : "بانتظار الاعتماد"}</span>
          </div>
          {studentName && <small>مبنية على البيانات المسجلة في ملف {studentName}</small>}
        </div>
        <PlanExportActions plan={plan} studentName={studentName} />
      </header>

      <div className="sf-sp-board-metrics">
        <article><span>إجمالي الخطوات</span><strong data-count-up={plan.steps.length}>{plan.steps.length.toLocaleString("ar-EG")}</strong></article>
        <article><span>المهام المنفذة</span><strong data-count-up={completedCount}>{completedCount.toLocaleString("ar-EG")}</strong></article>
        <article><span>المتراكم المؤكد المدرج / الإجمالي</span><strong>{backlogCoverageLabel}</strong></article>
        <article><span>نقاط المنهج المرتبطة</span><strong data-count-up={coveredCurriculumCount}>{coveredCurriculumCount.toLocaleString("ar-EG")}</strong></article>
        <article><span>مراجعات موجهة</span><strong data-count-up={plannedReviewCount}>{plannedReviewCount.toLocaleString("ar-EG")}</strong></article>
        <article><span>التزامات مسجلة</span><strong data-count-up={confirmedTaskCount}>{confirmedTaskCount.toLocaleString("ar-EG")}</strong></article>
      </div>

      <section className="sf-sp-plan-phases" aria-label="مراحل الخطة">
        <header>
          <span>بنية الخطة</span>
          <h3>خطة واحدة، بمراحل مترابطة</h3>
          <p>المراحل ترتب الأولويات؛ وداخل كل مرحلة تظهر المادة ثم الوحدة أو الفرع ثم الدروس والمهام.</p>
        </header>
        <div className="sf-sp-plan-phase-list">
          {(["exam_focus", "backlog", "teacher_sync", "steady", "review_later"] as const).flatMap((phaseId, index) => {
            const steps = plan.steps.filter(step => step.phaseId === phaseId);
            if (!steps.length) return [];
            const done = steps.filter(step => step.plannerTaskStatus === "done" || step.existingTask?.status === "done").length;
            const percent = Math.round(done / steps.length * 100);
            return [(
              <article key={phaseId}>
                <small>المرحلة {(index + 1).toLocaleString("ar-EG")}</small>
                <strong>{phaseLabels[phaseId]}</strong>
                <span>{done.toLocaleString("ar-EG")} / {steps.length.toLocaleString("ar-EG")} خطوة</span>
                <i><b style={{ width: percent + "%" }} /></i>
              </article>
            )];
          })}
        </div>
      </section>

      {plan.teacherReviewChecks && plan.teacherReviewChecks.length > 0 && (
        <section className="sf-sp-review-audit" aria-label="نتيجة مطابقة مراجعات المدرسين">
          <header className="sf-sp-review-audit-heading">
            <div>
              <span>REVIEW MATCH AUDIT</span>
              <h3>لماذا ظهرت هذه المراجعات في خطتك؟</h3>
              <p>كل نتيجة مرتبطة بعنوان درس محدد ونطاق امتحان محفوظ؛ لا نعتمد على تشابه كلمات العنوان.</p>
            </div>
            <strong>{plan.teacherReviewChecks.length.toLocaleString("ar-EG")} فيديوهات تم فحصها</strong>
          </header>
          <div className="sf-sp-review-audit-list">
            {plan.teacherReviewChecks.map(check => {
              const verdictLabel = check.verdict === "in_exam_scope" ? "داخل نطاق الشهر"
                : check.verdict === "outside_exam_scope" ? "خارج النطاق · مستبعد"
                  : check.verdict === "scope_unconfirmed" ? "النطاق غير مسجل"
                    : "لم يثبت تطابق منهجي";
              const verdictClass = check.verdict === "in_exam_scope" ? "is-match"
                : check.verdict === "outside_exam_scope" ? "is-excluded" : "is-unconfirmed";
              return (
                <article className="sf-sp-review-audit-item" key={check.externalId}>
                  <div className="sf-sp-review-audit-top">
                    <div>
                      <strong>{displayArabicText(check.title, "مراجعة من المدرس")}</strong>
                      <span>{check.teacherName}</span>
                    </div>
                    <span className={"sf-sp-review-audit-verdict " + verdictClass}>{verdictLabel}</span>
                  </div>
                  <p>{check.reason}</p>
                  {!!check.matchedLessonTitles.length && (
                    <div className="sf-sp-review-audit-lessons">
                      <span>الدروس المطابقة</span>
                      <strong>{check.matchedLessonTitles.join(" · ")}</strong>
                    </div>
                  )}
                  {!!check.excludedLessonTitles.length && (
                    <div className="sf-sp-review-audit-lessons is-excluded">
                      <span>دروس تم استبعادها</span>
                      <strong>{check.excludedLessonTitles.join(" · ")}</strong>
                    </div>
                  )}
                  {check.examSubjectName && check.examDate && (
                    <small className="sf-sp-review-audit-exam">امتحان {check.examSubjectName} · {check.examDate}</small>
                  )}
                  <a href={check.url} target="_blank" rel="noopener noreferrer">فتح الفيديو الأصلي <ArrowUpRight className="size-3.5" /></a>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {teacherSessionGroups.length > 0 && (
        <section className="sf-sp-teacher-schedule" aria-label="المواعيد الأسبوعية للمدرسين">
          <header>
            <div><span>الجدول الأسبوعي</span><h3>كل مواعيد المدرسين</h3></div>
            <div className="sf-sp-schedule-header-actions">
              <small>
                {teacherAppointmentCount.toLocaleString("ar-EG")} مواعيد · {teacherSessionGroups.length.toLocaleString("ar-EG")} مدرسين
                {teacherSessionConflictKeys.size > 0 ? " · " + teacherSessionConflictKeys.size.toLocaleString("ar-EG") + " تعارضات في وقت البداية" : ""}
              </small>
              <button type="button" className="sf-sp-schedule-toggle" aria-expanded={teacherScheduleExpanded}
                aria-controls="sf-sp-teacher-session-list" onClick={() => setTeacherScheduleExpanded(value => !value)}>
                {teacherScheduleExpanded ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
                {teacherScheduleExpanded ? "طي الجدول" : "عرض المواعيد"}
              </button>
            </div>
          </header>
          {teacherScheduleExpanded && <div id="sf-sp-teacher-session-list" className="sf-sp-teacher-session-list">
            {teacherSessionGroups.map(group => {
              const nearestSession = group.sessions[0];
              const preparationSteps = getTeacherSessionPreparationSteps(plan.steps, group.subjectId, subjectIds, 2, nearestSession?.dateOffsetDays ?? 0);
              return (
                <article key={group.key} data-testid={"planner-teacher-schedule-" + group.subjectId} className="sf-sp-teacher-session-card">
                  <div className="sf-sp-teacher-session-main">
                    <div className="sf-sp-teacher-session-copy">
                      <strong>{group.teacherName}</strong>
                      <span>{group.subjectName} · كل المواعيد المسجلة</span>
                    </div>
                  </div>
                  <div className="sf-sp-teacher-session-slots" aria-label={"كل مواعيد " + group.teacherName}>
                    {group.sessions.map(session => {
                      const isConflict = teacherSessionConflictKeys.has(session.sortDate + "::" + session.time);
                      return (
                        <div key={session.key} className={"sf-sp-teacher-session-slot" + (isConflict ? " is-conflict" : "")} data-testid={"planner-teacher-slot-" + group.subjectId + "-" + session.dayOfWeek} aria-label={isConflict ? "موعد يتزامن مع حصة أخرى في نفس وقت البداية" : undefined}>
                          <span>{new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", weekday: "long" }).format(new Date(session.sortDate + "T12:00:00.000Z"))}</span>
                          <strong>{displayTime12Hour(session.time)}</strong>
                          <small>وقت بداية الحصة</small>
                          {isConflict && <em>يتزامن مع حصة أخرى</em>}
                        </div>
                      );
                    })}
                  </div>
                  <div className="sf-sp-session-preparation">
                    <span className="sf-sp-session-preparation-label">التحضير قبل أقرب موعد</span>
                    {preparationSteps.length > 0 ? (
                      <div className="sf-sp-session-preparation-list">
                        {preparationSteps.map(step => {
                          const index = plan.steps.indexOf(step);
                          return (
                            <button
                              key={step.existingTask?.id ?? step.plannerTaskId ?? step.title}
                              type="button"
                              data-testid={"planner-session-prep-" + (step.existingTask?.id ?? step.plannerTaskId ?? index)}
                              onClick={() => setSelectedMapStepId(mapStepIds[index] ?? null)}
                              aria-label={"عرض مهمة التحضير: " + displayPlanStepTitle(step, subjectIds)}
                            >
                              <span>{displayPlanStepTitle(step, subjectIds)}</span>
                              <small>{step.day || "ضمن الخطة الحالية"}</small>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p>لا يوجد متراكم مؤكد مرتبط بهذه المادة في الخطة الحالية. سيحافظ المساعد على موعد الحصة، ولن يخترع عنوان المحاضرة أو واجبًا جديدًا قبل توفر معلومة موثوقة.</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>}
        </section>
      )}

      {plan.executionStrategy && (
        <section className="sf-sp-plan-rationale">
          <span className="sf-sp-eyebrow">ترتيب التنفيذ</span>
          <h3>{displayArabicText(plan.executionStrategy.objective, "الشرح غير المشاهد أولًا، ثم الالتزامات، وبعدها المراجعة.")}</h3>
          {plan.executionStrategy.phases?.length ? (
            <div className="sf-sp-phase-summary">
              {plan.executionStrategy.phases.map(phase => {
                const count = plan.steps.filter(step => step.phaseId === phase.id).length;
                return count > 0 ? (
                  <article key={phase.id}>
                    <span>{count.toLocaleString("ar-EG")}</span>
                    <div><strong>{phaseLabels[phase.id] ?? phase.title}</strong></div>
                  </article>
                ) : null;
              })}
            </div>
          ) : null}
        </section>
      )}

      {(plan.quality || qualityUpdating) && (
        <section className={"sf-sp-quality sf-sp-quality-" + (plan.quality?.status ?? "partial")} aria-live="polite">
          <div>
            <strong>{qualityUpdating ? "جارٍ إعادة احتساب جودة التوزيع" : plan.quality?.status === "ready" ? "الخطة جاهزة للاعتماد" : plan.quality?.status === "partial" ? "الخطة تحتاج مراجعة" : "هناك عائق يمنع الاعتماد"}</strong>
            <p>{plan.quality ? "تقييم التوزيع: " + plan.quality.score.toLocaleString("ar-EG") + " من 100." : "نراجع سعة الأيام، المدد، والتكرار بعد التعديل."}</p>
          </div>
          {plan.quality && <div>{plan.quality.blockers.map((item,index)=><small key={"b"+index}>{displayArabicText(item,"يوجد عائق يحتاج مراجعة.")}</small>)}{plan.quality.warnings.map((item,index)=><small key={"w"+index}>{displayArabicText(item,"هناك ملاحظة على توزيع الخطة.")}</small>)}</div>}
        </section>
      )}

      <section ref={executionBoardRef} className="sf-execution-board" data-testid="planner-execution-board">
        <header className="sf-execution-board-header">
          <div><span className="sf-sp-eyebrow">المسار التفاعلي للمنهج</span><h3>خريطة المواد والوحدات والدروس</h3><p>كل مادة تظهر في مسار مستقل؛ افتح الوحدة ثم الدرس لمعرفة الخطوة التالية وسبب ترتيبها، وسجّل تقدمك بعد التنفيذ.</p></div>
          <div className="sf-execution-filters" role="group" aria-label="تصفية خطوات الخطة">
            {([["all","كل الخطوات"],["open","المتبقي"],["done","المكتمل"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} data-testid={"planner-filter-"+key} onClick={()=>{setFilter(key);setSelectedMapStepId(null);}}>{label}</button>)}
          </div>
        </header>
        <div className="sf-execution-summary">
          <div><small>الخطوة التالية</small><strong>{firstOpenMapStep?displayPlanStepTitle(firstOpenMapStep,subjectIds):"اكتملت خطوات الخطة"}</strong></div>
          <div><small>المواد والمسارات</small><strong>{mapLanes.length.toLocaleString("ar-EG")}</strong></div>
          <div><small>الخطوات المتبقية</small><strong>{(plan.steps.length-completedCount).toLocaleString("ar-EG")}</strong></div>
        </div>
        <ol className="sf-execution-route-guide" aria-label="مسار تنفيذ الخطة">
          <li><strong>ابدأ</strong><span>افتح الخطوة التالية في المنهج.</span></li>
          <li><strong>راجع</strong><span>شاهد مراجعة موثقة أو ابحث عنها عند توفرها.</span></li>
          <li><strong>سجّل</strong><span>حدّث حالة الدرس بعد تنفيذه.</span></li>
          <li><strong>راجع النسخ</strong><span>قارن المسودة الحالية بالخطط السابقة قبل اعتماد أي تغيير.</span><button type="button" onClick={onShowHistory}>سجل الخطط</button></li>
        </ol>
        {focusStep && (
          <section className={"sf-execution-focus-scene" + (focusStep.examFocus ? " is-exam-focus" : "")} data-testid="planner-focus-scene" data-motion-reveal>
            <div className="sf-execution-focus-copy">
              <div className="sf-execution-focus-kicker"><span><Sparkles className="size-3.5" /> التركيز الحالي</span><small>{focusStep.examFocus ? "EXAM PRIORITY" : "NEXT ACTION"}</small></div>
              <div className="sf-execution-focus-context">
                <span>{focusCurriculum?.subject ?? displayPlanStepCategory(focusStep, subjectIds)}</span>
                <span>{focusStep.phaseId ? (phaseLabels[focusStep.phaseId] ?? "ضمن الخطة") : "خطوة دراسية"}</span>
                {focusStep.priority && <span>{priorityLabel[focusStep.priority] ?? "أولوية عادية"}</span>}
              </div>
              <h4>{displayPlanStepTitle(focusStep, subjectIds)}</h4>
              <p>{displayPlanStepDetail(focusStep, subjectIds)}</p>
              <div className="sf-execution-focus-meta">
                {focusStep.day && <span><CalendarClock className="size-3.5" />{focusStep.day}</span>}
                {focusStep.minutes > 0 && <span>{focusStep.minutes.toLocaleString("ar-EG")} دقيقة</span>}
                {focusStep.examFocus && <span>مرتبطة بالامتحان الأقرب</span>}
              </div>
              <Button type="button" size="sm" onClick={jumpToFocusStep}>اعرض مكان الخطوة في المسار <ArrowUpRight className="size-3.5" /></Button>
            </div>
            <div className="sf-execution-focus-completion">
              <span>معدل الإنجاز</span><strong>{completedCount.toLocaleString("ar-EG")}<small> / {plan.steps.length.toLocaleString("ar-EG")}</small></strong>
              <i><b style={{ width: completionPercent + "%" }} /></i>
              <small>{completionPercent === 100 ? "اكتملت كل خطوات الخطة" : "يتبقى " + (plan.steps.length - completedCount).toLocaleString("ar-EG") + " خطوة"}</small>
            </div>
          </section>
        )}
        {mapLanes.length?(
          <div className="sf-execution-subjects" data-testid="planner-subject-lanes">
            {mapLanes.map((lane,laneIndex)=>{
              const laneDone=lane.items.filter(({step})=>step.plannerTaskStatus==="done"||step.existingTask?.status==="done").length;
              const laneTotal=lane.items.length, lanePercent=laneTotal?Math.round(laneDone/laneTotal*100):0;
              const laneHasSelection=lane.items.some(({index})=>index===selectedMapStepIndex);
              return (
                <details key={lane.key} className="sf-execution-subject" open={laneIndex===0||laneHasSelection}>
                  <summary className="sf-execution-subject-summary">
                    <span className="sf-execution-subject-icon"><BrainCircuit className="size-5"/></span>
                    <span className="sf-execution-subject-copy"><small>{lane.isOfficialUnit?"وحدة دراسية":lane.subjectId?"المادة":"مهام عامة"}</small><strong>{lane.title}</strong><i><b style={{width:lanePercent+"%"}}/></i></span>
                    <span className="sf-execution-subject-count">{laneDone.toLocaleString("ar-EG")} / {laneTotal.toLocaleString("ar-EG")}</span>
                    <span className="sf-execution-subject-ring" style={{ background: "conic-gradient(#D6BC83 " + lanePercent + "%, rgba(255,255,255,.08) 0)" }} aria-label={"إنجاز " + lanePercent + " بالمئة"}><b>{lanePercent.toLocaleString("ar-EG")}%</b></span>
                    <ArrowDown className="sf-execution-chevron size-4"/>
                  </summary>
                  <div className="sf-execution-steps">
                    {lane.items.map(({step,index,curriculum},laneStepIndex)=>{
                      const isDone=step.plannerTaskStatus==="done"||step.existingTask?.status==="done";
                      const isNext=index===currentStepIndex&&!isDone;
                      const isReview=Boolean(step.aiReviewBrief||step.subtasks?.length||(step.resourceRecommendation&&/مراجعة|review|revision/i.test(step.resourceRecommendation.reason||"")));
                      const statusLabel=isDone?"مكتملة":isNext?"ابدأ من هنا":isReview?"مراجعة موجهة":step.existingTask?"التزام مسجل":"ضمن الخطة";
                      const nodeId=step.curriculumNodeIds?.[0];
                      const branchId=curriculum&&nodeId?getSIECheckpointProgressBranches(curriculum.subjectId).find(branch=>branch.choices.some(choice=>choice.nodeId===nodeId))?.branchId:undefined;
                      return (
                        <article key={step.plannerTaskId??step.existingTask?.id??step.sourceStepIndex??index} className={"sf-execution-step"+(step.examFocus?" is-exam-focus":"")+(isDone?" is-done":isNext?" is-next":isReview?" is-review":"")} data-step-index={index} data-motion-reveal data-testid={"planner-step-"+(nodeId??step.existingTask?.id??index)}>
                          <span className="sf-execution-step-index" aria-label={isDone ? "خطوة مكتملة" : isNext ? "الخطوة التالية" : "خطوة ضمن المسار"}>{isDone ? <CheckCircle2 className="size-4" /> : <i aria-hidden="true" />}</span>
                          <details className="sf-execution-step-details" open={selectedMapStepIndex===index} onToggle={event=>{if(event.currentTarget.open)setSelectedMapStepId(mapStepIds[index] ?? null);else if(selectedMapStepIndex===index)setSelectedMapStepId(null);}}>
                            <summary>
                              <span className="sf-execution-step-meta"><span>{statusLabel}</span>{step.day&&<span>{step.day}</span>}{step.priority&&<span>{priorityLabel[step.priority]??"أولوية عادية"}</span>}</span>
                              <strong>{displayPlanStepTitle(step,subjectIds)}</strong>
                              <p>{displayPlanStepDetail(step,subjectIds)}</p>
                              <ArrowDown className="sf-execution-step-chevron size-4"/>
                            </summary>
                            <div className="sf-execution-step-body">
                              {step.priorityReason&&<div className="sf-execution-reason"><small>لماذا اختيرت هذه الخطوة؟</small><p>{displayArabicText(step.priorityReason,"تم اختيارها حسب موضعك الدراسي والتزاماتك.")}</p></div>}
                              {step.studyMethod&&<div className="sf-execution-method"><strong>طريقة التنفيذ</strong><ol>{step.studyMethod.stages.map((stage,stageIndex)=><li key={stageIndex}><b>{(stageIndex+1).toLocaleString("ar-EG")}. {displayArabicText(stage.title,"مرحلة المذاكرة")}</b><p>{displayArabicText(stage.instruction,"نفّذ هذه المرحلة من مصدر المادة ثم حدّث تقدمك.")}</p></li>)}</ol><small>تكتمل الخطوة عند: {displayArabicText(step.studyMethod.completionCriteria,"تنفيذ المراحل وتسجيل تقدمك الفعلي.")}</small></div>}
                              {step.scheduleNote&&<p className="sf-execution-note">{displayArabicText(step.scheduleNote,"تم تعديل موعد هذه الخطوة مع الحفاظ عليها في الخطة.")}</p>}
                              {step.existingTask&&<p className="sf-execution-note">هذه الخطوة مرتبطة بالتزام مسجل بالفعل؛ لن تُنشأ نسخة مكررة منها.</p>}
                              <PlanReviewSubtasks
                                step={step}
                                subjectIds={subjectIds}
                                teacherId={teacherChoices?.[curriculum?.subjectId ?? ""]}
                                showVideoSearch={isNext && Boolean(curriculum && branchId && nodeId)}
                              />
                              <div className="sf-execution-step-actions">
                                {curriculum&&branchId&&nodeId&&<a href={"/study?subject="+encodeURIComponent(curriculum.subjectId)+"&branch="+encodeURIComponent(branchId)+"&lesson="+encodeURIComponent(nodeId)}>افتح الدرس في مساحة المذاكرة <ArrowUpRight className="size-3.5"/></a>}
                                {step.existingTask&&<a href="/tasks">افتح المهمة المسجلة <ArrowUpRight className="size-3.5"/></a>}
                                {editable&&<div><Button type="button" size="sm" variant="ghost" onClick={()=>setEditing({index,title:step.title,detail:step.detail})}>تعديل</Button><Button type="button" size="sm" variant="ghost" disabled={index===0} onClick={()=>onMoveStep(index,-1)}><ArrowUp className="size-3.5"/>أعلى</Button><Button type="button" size="sm" variant="ghost" disabled={index===plan.steps.length-1} onClick={()=>onMoveStep(index,1)}><ArrowDown className="size-3.5"/>أسفل</Button><Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={plan.steps.length<=1} onClick={()=>onRemoveStep(index)}><X className="size-3.5"/>حذف</Button></div>}
                              </div>
                              {editing?.index===index&&<div className="sf-sp-step-editor"><label><span>عنوان المهمة</span><input value={editing.title} onChange={event=>setEditing(current=>current?{...current,title:event.target.value}:current)}/></label><label><span>تفاصيل التنفيذ</span><textarea rows={3} value={editing.detail} onChange={event=>setEditing(current=>current?{...current,detail:event.target.value}:current)}/></label><div><Button type="button" variant="ghost" size="sm" onClick={()=>setEditing(null)}>إلغاء</Button><Button type="button" size="sm" onClick={saveEdit}>حفظ</Button></div></div>}
                            </div>
                          </details>
                        </article>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
        ):<div className="sf-sp-empty-inline">{filter==="done"?"لا توجد خطوات مكتملة.":filter==="open"?"لا توجد خطوات متبقية.":"لا توجد خطوات في الخطة بعد."}</div>}
      </section>

      {editable ? (
        <footer className="sf-sp-board-footer">
          <Button type="button" variant="outline" onClick={onAddStep}><Plus className="size-4" />أضف خطوة</Button>
          <div><small>سيعاد فحص ترتيب الخطة عند اعتمادها. لن تُنشأ مواعيد أو واجبات غير مسجلة.</small><Button type="button" onClick={() => onApprove(plan)} disabled={approving || !plan.steps.length || !plan.title.trim()}>{approving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}اعتماد التوزيع وإنشاء المهام</Button></div>
        </footer>
      ) : (
        <footer className="sf-sp-approved-footer"><CheckCircle2 className="size-4" /><span>هذه الخطة معتمدة، والمهام مرتبطة بقائمة عملك. تعديل المصدر يتم من المهام أو من تقدم المنهج.</span>{plan.taskSync && <strong>{plan.taskSync.taskCount.toLocaleString("ar-EG")} مهمة مرتبطة</strong>}</footer>
      )}

      {plan.habits.length>0&&<details className="sf-sp-plan-extra"><summary>عادات داعمة للخطة</summary><div className="sf-sp-habits">{plan.habits.map((habit,index)=><article key={habit.title+index}><strong>{displayArabicText(habit.title,"عادة دراسية")}</strong><small>{displayArabicText(habit.cue,"استخدمها لدعم الاستمرارية في المذاكرة.")}</small></article>)}</div></details>}
    </section>
  );
}


function PlanAssistantChat({ plan, subjectIds, editable, onChange, onProposalApplied }: {
  plan: PlanView;
  subjectIds: string[];
  editable: boolean;
  onChange: (next: PlanView) => void;
  onProposalApplied?: () => void;
}) {
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [draft, setDraft] = useState("");
  const [pendingPatch, setPendingPatch] = useState<PlannerAssistantPatch | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [retryMessages, setRetryMessages] = useState<Array<{ role: "user" | "assistant"; content: string }> | null>(null);
  const context = useMemo(() => [
    "السياق: المستخدم يتحدث من صفحة خطة المذاكرة في SIE.",
    "أجب دائمًا بالعربية المصرية الواضحة، ولا تستخدم عناوين إنجليزية في الشرح.",
    "اسم الخطة: " + displayArabicText(plan.title, "خطة المذاكرة"),
    "ملخص الخطة: " + displayArabicText(plan.summary, "خطة مرتبة حسب التزاماتك وتقدمك الفعلي."),
    "خطوات الخطة الحالية:",
    ...plan.steps.map((step, index) =>
      `${index + 1}. ${displayPlanStepTitle(step, subjectIds)} | ${displayPlanStepCategory(step, subjectIds)} | ${displayPlanStepDetail(step, subjectIds)}${step.priorityReason ? " | سبب الأولوية: " + displayArabicText(step.priorityReason, "تم اختيارها حسب الأولوية المسجلة.") : ""}`
    ),
  ].join("\n").slice(0, 7_500), [plan, subjectIds]);

  const buildChatPayload = (messageHistory: Array<{ role: "user" | "assistant"; content: string }>) => ({
    messages: messageHistory,
    memory: "",
    context,
    ...(editable ? {
      planner: {
        title: plan.title,
        summary: plan.summary,
        strategy: plan.strategy ? {
          baselineTitle: plan.strategy.baseline.title,
          baselineSummary: plan.strategy.baseline.summary,
          revisionHeadline: plan.strategy.revision.headline,
          revisionRationale: plan.strategy.revision.rationale,
        } : undefined,
        steps: plan.steps.map(step => ({
          title: displayPlanStepTitle(step, subjectIds),
          detail: displayPlanStepDetail(step, subjectIds),
          category: displayPlanStepCategory(step, subjectIds),
          priority: step.priority,
          phaseId: step.phaseId,
          completed: step.plannerTaskStatus === "done" || step.existingTask?.status === "done",
          linkedTask: Boolean(step.existingTask),
        })),
      },
    } : {}),
  });

  const chat = trpc.ai.chat.useMutation({
    onSuccess: result => {
      setMessages(current => [...current, { role: "assistant" as const, content: result.content }].slice(-20));
      setChatError(null);
      setRetryMessages(null);
      const planPatch = "planPatch" in result ? result.planPatch : undefined;
      if (planPatch && editable) setPendingPatch(planPatch as PlannerAssistantPatch);
    },
    onError: error => {
      const message = toUserErrorMessage(error, "تعذّر الوصول إلى مساعد الخطة.");
      setChatError(message);
      toast.error(message);
    },
  });

  const retryLastMessage = () => {
    if (!retryMessages || chat.isPending) return;
    setChatError(null);
    chat.mutate(buildChatPayload(retryMessages));
  };

  const acceptProposal = () => {
    if(!pendingPatch||!editable)return;
    const next=applyPlannerAssistantPatch(plan,pendingPatch);
    setPendingPatch(null);
    onChange(next);
    toast.success("تم تطبيق الاقتراح على مسودة الخطة. راجع التوزيع ثم اعتمده لإنشاء المهام.");
    onProposalApplied?.();
  };
  const rejectProposal = () => setPendingPatch(null);

  const sendMessage = () => {
    const content = draft.trim();
    if (!content || chat.isPending) return;
    const nextMessages = [...messages, { role: "user" as const, content }].slice(-20);
    setMessages(nextMessages);
    setRetryMessages(nextMessages);
    setChatError(null);
    setDraft("");
    chat.mutate(buildChatPayload(nextMessages));
  };

  return (
    <section className="sf-plan-chat min-w-0 w-full overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/20 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><MessageCircle className="size-5" /></span>
          <div className="min-w-0">
            <h3 className="font-bold">اتكلم مع مساعد خطتك</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">اسأله عن ترتيب الأيام أو وقت أي خطوة أو اطلب اقتراحًا لتعديل الخطة.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-background px-3 py-1.5 text-[10px] text-muted-foreground">{editable ? "تحرير المسودة متاح" : "الخطة المعتمدة — وضع القراءة"}</span>
          <span className="rounded-full border border-border bg-background px-3 py-1.5 text-[10px] text-muted-foreground">سياق خطتك متصل</span>
        </div>
      </header>
      <div className="grid gap-3 p-3 sm:p-4">
        <div className="max-h-[360px] min-h-24 space-y-3 overflow-y-auto rounded-xl bg-muted/15 p-3" aria-live="polite">
          {!messages.length && (
            <div className="flex min-h-20 items-center gap-3 text-sm text-muted-foreground">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><BrainCircuit className="size-4" /></span>
              <p>{editable
                ? "أنا شايف تفاصيل الخطة. اطلب تفسير الفرق بين خطة البداية والتوزيع الحالي أو تعديل ترتيب المهام وأولوياتها دون حذف التراكم."
                : "أنا شايف تفاصيل الخطة المعتمدة. اسأل عن سبب الترتيب أو اطلب اقتراحًا؛ التعديل الفعلي يتطلب إنشاء مسودة جديدة."}</p>
            </div>
          )}
          {messages.map((message, index) => (
            <div key={`${index}-${message.role}`} className={message.role === "user" ? "flex justify-start" : "flex justify-end"}>
              <div className={"max-w-[92%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-7 " + (message.role === "user"
                ? "rounded-br-md bg-primary text-primary-foreground"
                : "rounded-bl-md border border-border bg-card text-foreground")}>
                {message.content}
              </div>
            </div>
          ))}
          {chat.isPending && <div className="flex justify-end"><span className="rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">المساعد بيحلل الخطة...</span></div>}
        </div>
        {chatError && (
          <div className="sf-plan-chat-error" role="alert" aria-live="assertive" data-testid="planner-assistant-error">
            <div>
              <strong>تعذّر إكمال طلبك</strong>
              <p>{chatError}</p>
              <small>رسالتك محفوظة؛ يمكنك إعادة المحاولة دون كتابتها مرة أخرى.</small>
            </div>
            <Button type="button" variant="outline" onClick={retryLastMessage} disabled={!retryMessages || chat.isPending}>
              <RefreshCw className="size-4" /> إعادة المحاولة
            </Button>
          </div>
        )}
        {pendingPatch&&<section className="sf-plan-proposal" data-testid="planner-assistant-proposal">
          <div className="sf-plan-proposal-copy">
            <span>اقتراح جاهز للمراجعة</span>
            <strong>{pendingPatch.updates.length.toLocaleString("ar-EG")} تعديل على الخطوات{pendingPatch.title?" وتحديث عنوان الخطة":""}{pendingPatch.summary?" وملخصها":""}{pendingPatch.order?" مع إعادة ترتيبها":""}</strong>
            <p>لم تتغير خطة التنفيذ بعد. راجع الفرق ثم طبّق الاقتراح على المسودة.</p>
            {pendingPatch.updates.slice(0,3).map((update,index)=>{
              const before=plan.steps[update.index];
              if(!before)return null;
              return <article key={update.index}><small>الخطوة { (update.index+1).toLocaleString("ar-EG") }</small><div><span>قبل</span><b>{displayPlanStepTitle(before,subjectIds)}</b></div><div><span>بعد</span><b>{update.changes.title?displayArabicText(update.changes.title,displayPlanStepTitle(before,subjectIds)):displayPlanStepTitle(before,subjectIds)}</b></div>{update.changes.detail&&<p>{displayArabicText(update.changes.detail,"تفاصيل معدلة للخطوة.")}</p>}</article>;
            })}
          </div>
          <div><Button type="button" variant="outline" onClick={rejectProposal}>رفض الاقتراح</Button><Button type="button" onClick={acceptProposal} disabled={!editable}>تطبيق الاقتراح</Button></div>
        </section>}
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
              }
            }}
            rows={2}
            maxLength={4_000}
            placeholder="اكتب سؤالك عن الخطة..."
            aria-label="اكتب رسالة لمساعد الخطة"
            className="min-h-12 max-h-32 min-w-0 flex-1 resize-y rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-6 text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/60"
          />
          <Button type="button" onClick={sendMessage} disabled={!draft.trim() || chat.isPending || Boolean(pendingPatch)} className="h-12 shrink-0 rounded-xl px-4">
            <Send className="size-4" /><span className="hidden sm:inline">إرسال</span>
          </Button>
        </div>
        <p className="px-1 text-[10px] text-muted-foreground">{editable
          ? "المساعد يستخدم نفس قرارات محرك التخطيط، ويعدّل ترتيب المهام وأولوياتها دون حذف الخطة الأساسية أو الواجبات الأصلية."
          : "المساعد يشرح الخطة ويقترح البدائل؛ لا يغيّر المهام الفعلية من وضع القراءة."}</p>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-border/70 bg-card/75 p-3">
    <span className="text-[11px] text-muted-foreground">{label}</span>
    <b className="mt-1 block text-sm font-bold">{value}</b>
  </div>;
}
