import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  EmptyStateCard,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { useServerClock } from "@/lib/server-clock";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { getSIESubject, matchSIECheckpointTask } from "@shared/sie-catalog";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

type TaskFilter = "all" | "today" | "overdue" | "done";

const priorityMeta = {
  high: { label: "عالية", tone: "danger" as const },
  medium: { label: "متوسطة", tone: "gold" as const },
  low: { label: "مرنة", tone: "neutral" as const },
};

function formatCairoTodayHeading(value: Date | null) {
  return new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Cairo",
  }).format(value ?? new Date());
}

function displayDate(date: Date | null) {
  if (!date) return null;
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date(date));
}

function dateInputValue(date: Date | null) {
  if (!date) return "";
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
    value.getDate(),
  ).padStart(2, "0")}`;
}

const COMPOSITE_TASK_MARKER = "\n\n<!-- STUDYFLOW_COMPOSITE_TASK_V1 -->\n";
type CompositeReviewSubtask = {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
  startSeconds: number;
  curriculumNodeIds?: string[];
};
type CompositeReviewTask = {
  version: 1;
  kind: "youtube_review";
  videoTitle: string;
  videoUrl: string;
  teacherName: string;
  subtasks: CompositeReviewSubtask[];
};

function parseCompositeTaskNotes(
  notes: string | null | undefined,
): { description: string; metadata: CompositeReviewTask | null } {
  const value = String(notes ?? "");
  const markerIndex = value.lastIndexOf(COMPOSITE_TASK_MARKER);
  if (markerIndex < 0) return { description: value, metadata: null };
  const description = value.slice(0, markerIndex).trim();
  try {
    const parsed = JSON.parse(value.slice(markerIndex + COMPOSITE_TASK_MARKER.length));
    if (
      parsed?.version !== 1 ||
      parsed?.kind !== "youtube_review" ||
      !Array.isArray(parsed.subtasks)
    ) {
      return { description, metadata: null };
    }
    const subtasks = parsed.subtasks
      .filter(
        (item: any) =>
          item &&
          typeof item.id === "string" &&
          typeof item.title === "string" &&
          typeof item.detail === "string" &&
          Number.isInteger(item.startSeconds) &&
          item.startSeconds >= 0,
      )
      .map((item: any) => ({
        id: item.id,
        title: item.title,
        detail: item.detail,
        completed: item.completed === true,
        startSeconds: item.startSeconds,
        curriculumNodeIds: Array.isArray(item.curriculumNodeIds)
          ? item.curriculumNodeIds.filter((id: unknown) => typeof id === "string")
          : [],
      }));
    if (!subtasks.length || typeof parsed.videoUrl !== "string" || !parsed.videoUrl.startsWith("https://")) {
      return { description, metadata: null };
    }
    return {
      description,
      metadata: {
        version: 1,
        kind: "youtube_review",
        videoTitle: String(parsed.videoTitle || "مراجعة المدرس"),
        videoUrl: parsed.videoUrl,
        teacherName: String(parsed.teacherName || ""),
        subtasks,
      },
    };
  } catch {
    return { description, metadata: null };
  }
}

function formatCompositeTaskNotes(
  description: string | null,
  metadata: CompositeReviewTask | null,
): string | null {
  if (!metadata) return description;
  return String(description ?? "").trim() + COMPOSITE_TASK_MARKER + JSON.stringify(metadata);
}

function hasEnglishWords(value: string | null | undefined) {
  return /[A-Za-z]{3,}/.test(String(value ?? ""));
}

function taskArabicPresentation(
  task: { title: string; category: string; notes: string | null },
  subjectIds: string[],
) {
  const parsedNotes = parseCompositeTaskNotes(task.notes);
  if (parsedNotes.metadata) {
    const videoTitle = hasEnglishWords(parsedNotes.metadata.videoTitle)
      ? "مراجعة المدرس"
      : parsedNotes.metadata.videoTitle;
    return {
      title: "مراجعة فيديو: " + videoTitle,
      category:
        "مراجعة فيديو" +
        (parsedNotes.metadata.teacherName ? " · " + parsedNotes.metadata.teacherName : ""),
      notes: hasEnglishWords(parsedNotes.description)
        ? "التفاصيل محفوظة في مراجعة الفيديو المرتبطة."
        : parsedNotes.description,
      compositeTask: parsedNotes.metadata,
      match: null,
    };
  }
  const match = matchSIECheckpointTask(
    subjectIds,
    [task.title, parsedNotes.description].join(" "),
  );
  if (match) {
    const subject = getSIESubject(match.subjectId)?.nameAr ?? "مادة دراسية";
    return {
      title:
        subject +
        " · " +
        displayBranchTitle(match.branchTitle) +
        " · " +
        displayCurriculumTitle(match.title),
      category: subject + " · " + displayBranchTitle(match.branchTitle),
      notes: hasEnglishWords(parsedNotes.description)
        ? "التفاصيل محفوظة في التكليف الأصلي. راجع المصدر المرتبط قبل التنفيذ."
        : parsedNotes.description,
      compositeTask: null,
      match,
    };
  }
  return {
    title: hasEnglishWords(task.title) ? "مهمة دراسية مسجلة" : task.title,
    category: hasEnglishWords(task.category) ? "مهمة عامة" : task.category,
    notes: hasEnglishWords(parsedNotes.description)
      ? "التفاصيل محفوظة في السجل الأصلي. راجع المصدر قبل التنفيذ."
      : parsedNotes.description,
    compositeTask: null,
    match: null,
  };
}

export default function Tasks() {
  const utils = trpc.useUtils();
  const { openTaskDetail } = useShell();
  const { now: serverNow } = useServerClock();
  const [isFormOpen, setFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [reportingTaskId, setReportingTaskId] = useState<number | null>(null);
  const [blockerReason, setBlockerReason] = useState<
    "low_time" | "not_understood" | "too_much" | "other_commitment" | "forgot" | "other"
  >("low_time");
  const [blockerNote, setBlockerNote] = useState("");

  const tasksQuery = trpc.tasks.list.useQuery();
  const profileQuery = trpc.studentProfile.get.useQuery();
  const subjectIds = profileQuery.data?.subjectIds ?? [];
  const goalsQuery = trpc.goals.list.useQuery();

  const createTask = trpc.tasks.create.useMutation({
    onSuccess: () => {
      void utils.tasks.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      void utils.goals.list.invalidate();
      setFormOpen(false);
      toast.success("أُضيفت المهمة إلى يومك.");
    },
    onError: error => toast.error(error.message),
  });

  const toggleTask = trpc.tasks.toggle.useMutation({
    onSuccess: change => {
      void utils.tasks.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      void utils.goals.list.invalidate();
      if (change?.changeId) {
        toast("تم تحديث حالة المهمة.", {
          action: {
            label: "تراجع",
            onClick: () => undoTask.mutate({ changeId: change.changeId }),
          },
        });
      }
    },
    onError: error => toast.error(error.message),
  });

  const reportNotCompleted = trpc.tasks.reportNotCompleted.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
      ]);
      setReportingTaskId(null);
      setBlockerNote("");
      toast.success("اتسجل سبب عدم إكمال المهمة لمراعاته في المخطط.");
    },
    onError: error => toast.error(error.message || "تعذّر حفظ السبب."),
  });

  const undoTask = trpc.tasks.undo.useMutation({
    onSuccess: () => {
      void utils.tasks.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      void utils.goals.list.invalidate();
      toast.success("تم التراجع عن التغيير.");
    },
    onError: error => toast.error(error.message),
  });

  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: () => {
      void utils.tasks.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      void utils.goals.list.invalidate();
      setEditingTaskId(null);
      toast.success("تم حفظ تعديلات المهمة.");
    },
    onError: error => toast.error(error.message),
  });

  const deleteTask = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      void utils.tasks.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      void utils.goals.list.invalidate();
      setEditingTaskId(null);
      toast.success("حُذفت المهمة.");
    },
    onError: error => toast.error(error.message),
  });

  const reconcileCurriculum = trpc.ai.reconcileCurriculumTasks.useMutation({
    onSuccess: async result => {
      await Promise.all([
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      if (result.resolvedCount > 0) {
        toast.success(`تمت مواءمة ${result.resolvedCount.toLocaleString("ar-EG")} مهمة مع تقدمك.`);
      } else {
        toast.info("كل المهام متوافقة مع سجل المنهج الحالي.");
      }
    },
    onError: error => toast.error(error.message || "تعذّرت مواءمة المهام الآن."),
  });

  const allTasks = tasksQuery.data || [];
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(
    serverNow ?? new Date(),
  );
  const taskDateKey = (date: Date | null) =>
    date
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(date))
      : null;

  const todoCount = allTasks.filter(task => task.status === "todo").length;
  const doneCount = allTasks.filter(task => task.status === "done").length;
  const overdueCount = allTasks.filter(
    task => task.status === "todo" && task.dueAt && (taskDateKey(task.dueAt) ?? "") < todayKey,
  ).length;
  const dueTodayCount = allTasks.filter(
    task => task.status === "todo" && (!task.dueAt || taskDateKey(task.dueAt) === todayKey),
  ).length;

  const shownTasks = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("ar");
    return allTasks
      .filter(task => {
        if (filter === "done") return task.status === "done";
        if (filter === "overdue") {
          return (
            task.status === "todo" &&
            Boolean(task.dueAt) &&
            (taskDateKey(task.dueAt) ?? "") < todayKey
          );
        }
        if (filter === "today") {
          return (
            task.status === "todo" &&
            (!task.dueAt || taskDateKey(task.dueAt) === todayKey)
          );
        }
        return true;
      })
      .filter(
        task =>
          !query ||
          [task.title, task.category, task.notes || ""].join(" ").toLocaleLowerCase("ar").includes(query),
      )
      .sort((left, right) => {
        if (left.status !== right.status) return left.status === "todo" ? -1 : 1;
        if (left.status === "todo" && right.status === "todo") {
          const priorityRank = (value: string) =>
            value === "high" ? 3 : value === "medium" ? 2 : 1;
          const priorityDiff = priorityRank(right.priority) - priorityRank(left.priority);
          if (priorityDiff) return priorityDiff;
        }
        const leftDue = left.dueAt ? new Date(left.dueAt).getTime() : Number.POSITIVE_INFINITY;
        const rightDue = right.dueAt ? new Date(right.dueAt).getTime() : Number.POSITIVE_INFINITY;
        return leftDue - rightDue;
      });
  }, [allTasks, filter, searchQuery, todayKey]);

  const setTaskDone = async (task: (typeof allTasks)[number], done: boolean) => {
    try {
      await toggleTask.mutateAsync({ id: task.id, done });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث المهمة.");
    }
  };

  const todayHeadingText = `مهام اليوم — ${formatCairoTodayHeading(serverNow)}`;

  return (
    <DashboardLayout
      title="المهام والتنفيذ"
      description="مساحة مركّزة للمهام اليومية والمتأخرة والمرتبطة بالمنهج. اضغط على أي مهمة لفتح تفاصيلها."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={reconcileCurriculum.isPending}
            onClick={() => reconcileCurriculum.mutate()}
            className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
          >
            {reconcileCurriculum.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            مواءمة مع المنهج
          </Button>
          <Button
            type="button"
            onClick={() => setFormOpen(true)}
            className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
          >
            <Plus className="size-4" />
            مهمة جديدة
          </Button>
        </div>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-6">
        {tasksQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void tasksQuery.refetch()}
            label="تعذّر تحميل مهامك."
          />
        )}
        {goalsQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void goalsQuery.refetch()}
            label="تعذّر تحميل الأهداف المتاحة لربط المهمة."
          />
        )}

        {/* Real Metrics Strip */}
        {!tasksQuery.isError && (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricTile
              label="قيد التنفيذ"
              value={todoCount}
              tone="gold"
              icon={<ListTodo className="size-4" />}
              loading={tasksQuery.isLoading}
            />
            <MetricTile
              label="مهام اليوم"
              value={dueTodayCount}
              tone="default"
              icon={<Clock3 className="size-4" />}
              loading={tasksQuery.isLoading}
            />
            <MetricTile
              label="متأخرة"
              value={overdueCount}
              tone={overdueCount > 0 ? "danger" : "default"}
              icon={<AlertTriangle className="size-4" />}
              loading={tasksQuery.isLoading}
            />
            <MetricTile
              label="مكتملة"
              value={doneCount}
              tone="completed"
              icon={<CheckCircle2 className="size-4" />}
              loading={tasksQuery.isLoading}
            />
          </section>
        )}

        {isFormOpen && (
          <TaskForm
            goals={goalsQuery.data || []}
            onClose={() => setFormOpen(false)}
            onSubmit={data => createTask.mutate(data)}
            loading={createTask.isPending}
          />
        )}

        {editingTaskId !== null && tasksQuery.data?.find(task => task.id === editingTaskId) ? (
          <TaskEditForm
            task={tasksQuery.data.find(task => task.id === editingTaskId)!}
            goals={goalsQuery.data || []}
            onClose={() => setEditingTaskId(null)}
            onSubmit={data => updateTask.mutate({ id: editingTaskId, ...data })}
            onDelete={() => {
              if (window.confirm("هل تريد حذف هذه المهمة؟")) {
                deleteTask.mutate({ id: editingTaskId });
              }
            }}
            loading={updateTask.isPending}
          />
        ) : null}

        {reportingTaskId !== null && (
          <SurfaceCard variant="wine" padding="md">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">تغذية راجعة للمخطط</p>
                <h2 className="mt-1 text-base font-bold">ليه ما كملتش المهمة؟</h2>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  إجابتك بتساعد المخطط يعيد ترتيب الحمل بدل ما يكرر نفس الخطة.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="min-h-[44px] min-w-[44px] rounded-xl"
                onClick={() => setReportingTaskId(null)}
                aria-label="إغلاق"
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">
                السبب الأساسي
                <select
                  value={blockerReason}
                  onChange={e => setBlockerReason(e.target.value as typeof blockerReason)}
                  className="mt-2 h-11 w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm font-normal text-foreground"
                >
                  <option value="low_time">وقتي كان قليل</option>
                  <option value="not_understood">المحتوى مش واضح وفهمه صعب</option>
                  <option value="too_much">المهمة كبيرة أو صعبة</option>
                  <option value="other_commitment">انشغلت بحاجة تانية</option>
                  <option value="forgot">نسيت المهمة</option>
                  <option value="other">سبب آخر</option>
                </select>
              </label>
              <label className="block text-xs font-semibold">
                تفاصيل إضافية (اختياري)
                <Input
                  value={blockerNote}
                  onChange={e => setBlockerNote(e.target.value)}
                  maxLength={500}
                  placeholder="اكتب أي توضيح يساعدنا..."
                  className="mt-2 h-11 rounded-xl bg-[var(--sf-bg-base)] text-sm font-normal"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px] rounded-xl"
                onClick={() => setReportingTaskId(null)}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                className="sf-btn-gold min-h-[44px] rounded-xl"
                disabled={reportNotCompleted.isPending}
                onClick={() =>
                  reportNotCompleted.mutate({
                    id: reportingTaskId,
                    reason: blockerReason,
                    note: blockerNote.trim() || undefined,
                  })
                }
              >
                {reportNotCompleted.isPending ? "بيتحفظ السبب…" : "إرسال السبب"}
              </Button>
            </div>
          </SurfaceCard>
        )}

        {/* Primary Today Execution & Backlog List */}
        <SurfaceCard variant="elevated" padding="none" className="overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-[var(--sf-border-subtle)] p-4 sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="eyebrow">لوحة التنفيذ اليومي</p>
                <h2
                  data-testid="tasks-today-heading"
                  className="mt-1 text-lg font-extrabold text-foreground sm:text-xl"
                >
                  {todayHeadingText}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  المهام المفتوحة بالأولوية أولًا. اضغط على أي مهمة لفتح تفاصيلها الكاملة.
                </p>
              </div>
              <div
                className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1.5 sm:flex sm:flex-wrap"
                role="group"
                aria-label="تصفية المهام"
              >
                {(
                  [
                    ["all", `الكل (${allTasks.length})`],
                    ["today", `اليوم (${dueTodayCount})`],
                    ["overdue", `متأخرة (${overdueCount})`],
                    ["done", `مكتملة (${doneCount})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFilter(value)}
                    aria-pressed={filter === value}
                    className={cn(
                      "min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold transition",
                      filter === value
                        ? "bg-[var(--sf-gold)] text-[#0B0B0D] shadow-sm"
                        : "text-muted-foreground hover:bg-[var(--sf-bg-elevated)] hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="ابحث في مهامك بالعنوان أو المادة..."
                aria-label="البحث في المهام"
                className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] pr-10 pl-10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute left-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                  aria-label="مسح البحث"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[var(--sf-border-subtle)]">
            {tasksQuery.isLoading ? (
              <TaskSkeletons />
            ) : shownTasks.length ? (
              shownTasks.map(task => {
                const presentation = taskArabicPresentation(task, subjectIds);
                const pMeta = priorityMeta[task.priority];
                const isOverdue =
                  task.status === "todo" &&
                  Boolean(task.dueAt) &&
                  (taskDateKey(task.dueAt) ?? "") < todayKey;
                return (
                  <article
                    key={task.id}
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--sf-bg-base)] sm:flex-row sm:items-center sm:px-6"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const done = task.status !== "done";
                          if (
                            done &&
                            task.notes?.includes("طريقة المذاكرة:") &&
                            !window.confirm(
                              "هل أنهيت طريقة المذاكرة المطلوبة، وخلصت واجب أو امتحان المدرس لو كان مطلوبًا؟",
                            )
                          ) {
                            return;
                          }
                          void setTaskDone(task, done);
                        }}
                        disabled={toggleTask.isPending}
                        className={cn(
                          "pressable flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors",
                          task.status === "done"
                            ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]"
                            : "border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] text-[var(--sf-gold)] hover:bg-[var(--sf-gold-subtle)]",
                        )}
                        aria-label={
                          task.status === "done"
                            ? `إعادة فتح ${presentation.title}`
                            : `إكمال ${presentation.title}`
                        }
                      >
                        {task.status === "done" ? (
                          <Check className="size-4" />
                        ) : (
                          <span className="size-2.5 rounded-full border border-current" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openTaskDetail({
                            taskId: task.id,
                            title: presentation.title,
                            description: presentation.notes ?? null,
                            subjectId: presentation.match?.subjectId ?? null,
                            subjectName: presentation.match
                              ? getSIESubject(presentation.match.subjectId)?.nameAr ?? null
                              : null,
                            branchId: presentation.match?.branchId ?? null,
                            branchName: presentation.match
                              ? displayBranchTitle(presentation.match.branchTitle)
                              : null,
                            nodeId: presentation.match?.nodeId ?? null,
                            lessonTitle: presentation.match
                              ? displayCurriculumTitle(presentation.match.title)
                              : null,
                            teacherName: presentation.compositeTask?.teacherName ?? null,
                            status: task.status,
                            priority: task.priority,
                            dueDate: task.dueAt ?? null,
                            reviewUrl: presentation.compositeTask?.videoUrl ?? null,
                            notes: presentation.notes ?? null,
                            source: "tasks",
                          })
                        }
                        className="min-h-[44px] min-w-0 flex-1 rounded-xl text-right outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-gold)]"
                      >
                        <span
                          className={cn(
                            "block truncate text-sm font-bold text-foreground",
                            task.status === "done" && "text-muted-foreground line-through",
                          )}
                        >
                          {presentation.title}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Tag className="size-3 text-[var(--sf-gold)]" />
                            {presentation.category}
                          </span>
                          {task.dueAt && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1",
                                isOverdue && "font-semibold text-[var(--sf-state-danger)]",
                              )}
                            >
                              <CalendarDays className="size-3" />
                              {displayDate(task.dueAt)}
                              {isOverdue ? " (متأخرة)" : ""}
                            </span>
                          )}
                          {presentation.compositeTask && (
                            <span>
                              {presentation.compositeTask.subtasks
                                .filter(item => task.status === "done" || item.completed)
                                .length.toLocaleString("ar-EG")}{" "}
                              /{" "}
                              {presentation.compositeTask.subtasks.length.toLocaleString("ar-EG")}{" "}
                              خطوات
                            </span>
                          )}
                        </span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                      <StatusBadge
                        status={task.status === "done" ? "done" : "todo"}
                        label={
                          task.status === "done"
                            ? "مكتملة"
                            : `أولوية ${pMeta.label}`
                        }
                        size="sm"
                      />
                      <div className="flex items-center gap-1">
                        {task.status === "todo" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setReportingTaskId(task.id);
                              setBlockerReason("low_time");
                              setBlockerNote("");
                            }}
                            className="size-11 rounded-xl text-muted-foreground"
                            aria-label={`تسجيل سبب عدم إكمال ${presentation.title}`}
                            title="تسجيل سبب عدم الإكمال"
                          >
                            <Circle className="size-4" />
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => setEditingTaskId(task.id)}
                          className="size-11 rounded-xl"
                          aria-label={`تعديل ${presentation.title}`}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            if (window.confirm("حذف هذه المهمة؟")) {
                              deleteTask.mutate({ id: task.id });
                            }
                          }}
                          className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                          aria-label={`حذف ${presentation.title}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="p-6">
                <EmptyStateCard
                  title={
                    searchQuery ? "مفيش نتائج مطابقة للبحث" : "لا توجد مهام في هذه القائمة"
                  }
                  description={
                    searchQuery
                      ? "جرّب كلمة مختلفة أو امسح البحث لعرض المهام."
                      : "أضف مهمة محددة وصغيرة بما يكفي لتبدأ بها اليوم."
                  }
                  icon={<Circle className="size-6" />}
                  action={
                    searchQuery ? (
                      <Button
                        variant="outline"
                        onClick={() => setSearchQuery("")}
                        className="min-h-[44px] rounded-xl"
                      >
                        مسح البحث
                      </Button>
                    ) : (
                      <Button
                        onClick={() => setFormOpen(true)}
                        className="sf-btn-gold min-h-[44px] rounded-xl"
                      >
                        <Plus className="size-4" />
                        أضف مهمة
                      </Button>
                    )
                  }
                />
              </div>
            )}
          </div>
        </SurfaceCard>
      </div>
    </DashboardLayout>
  );
}

type EditableTask = {
  title: string;
  notes: string | null;
  category: string;
  priority: "low" | "medium" | "high";
  dueAt: Date | null;
  goalId: number | null;
  bookId: number | null;
};

function TaskEditForm({
  task,
  goals,
  onClose,
  onSubmit,
  onDelete,
  loading,
}: {
  task: EditableTask;
  goals: { id: number; title: string }[];
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    notes: string | null;
    category: string;
    priority: "low" | "medium" | "high";
    dueAt: Date | null;
    goalId: number | null;
    bookId: number | null;
  }) => void;
  onDelete: () => void;
  loading: boolean;
}) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(parseCompositeTaskNotes(task.notes).description);
  const [category, setCategory] = useState(task.category);
  const compositeMetadata = parseCompositeTaskNotes(task.notes).metadata;
  const [priority, setPriority] = useState<"low" | "medium" | "high">(task.priority);
  const [date, setDate] = useState(dateInputValue(task.dueAt));
  const [goalId, setGoalId] = useState(task.goalId ? String(task.goalId) : "none");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان المهمة أولًا.");
    onSubmit({
      title: title.trim(),
      notes: formatCompositeTaskNotes(notes.trim() || null, compositeMetadata),
      category: category.trim() || "عام",
      priority,
      dueAt: date ? new Date(`${date}T12:00:00`) : null,
      goalId: goalId === "none" ? null : Number(goalId),
      bookId: task.bookId,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">تعديل سريع</p>
          <h2 className="mt-1 text-base font-bold">تفاصيل المهمة</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="size-11 rounded-xl"
          aria-label="إغلاق التعديل"
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">المهمة</label>
          <Input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">ملاحظات</label>
          <Textarea
            value={notes}
            onChange={event => setNotes(event.target.value)}
            className="min-h-20 rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">التصنيف</label>
          <Input
            value={category}
            onChange={event => setCategory(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">
            موعد استحقاق <span className="font-normal text-muted-foreground">(اختياري)</span>
          </label>
          <Input
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">الأولوية</label>
          <Select
            value={priority}
            onValueChange={(value: "low" | "medium" | "high") => setPriority(value)}
          >
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="high">عالية</SelectItem>
              <SelectItem value="medium">متوسطة</SelectItem>
              <SelectItem value="low">مرنة</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">ربط بهدف</label>
          <Select value={goalId} onValueChange={setGoalId}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">من دون هدف</SelectItem>
              {goals.map(goal => (
                <SelectItem key={goal.id} value={String(goal.id)}>
                  {goal.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onDelete}
            className="min-h-[44px] rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
          >
            <Trash2 className="size-4" />
            حذف المهمة
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="min-h-[44px] rounded-xl"
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="sf-btn-gold min-h-[44px] rounded-xl"
            >
              حفظ التعديلات
            </Button>
          </div>
        </div>
      </form>
    </SurfaceCard>
  );
}

function TaskForm({
  goals,
  onClose,
  onSubmit,
  loading,
}: {
  goals: { id: number; title: string }[];
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    notes: string | null;
    category: string;
    priority: "low" | "medium" | "high";
    dueAt: Date | null;
    goalId: number | null;
  }) => void;
  loading: boolean;
}) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState("شخصي");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [date, setDate] = useState("");
  const [goalId, setGoalId] = useState("none");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان المهمة أولًا.");
    onSubmit({
      title: title.trim(),
      notes: notes.trim() || null,
      category,
      priority,
      dueAt: date ? new Date(`${date}T12:00:00`) : null,
      goalId: goalId === "none" ? null : Number(goalId),
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">خطوة جديدة</p>
          <h2 className="mt-1 text-base font-bold">أضف مهمة إلى قائمتك</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl"
          onClick={onClose}
          aria-label="إغلاق النموذج"
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">ما المهمة؟</label>
          <Input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="مثال: مراجعة الملخص قبل المحاضرة"
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">
            تفاصيل التنفيذ أو المطلوب تسليمه
          </label>
          <Textarea
            value={notes}
            onChange={event => setNotes(event.target.value)}
            placeholder="المطلوب، المصادر، أو خطوات التنفيذ التي تريد الرجوع إليها..."
            className="min-h-24 rounded-xl bg-[var(--sf-bg-base)]"
            maxLength={8000}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">التصنيف</label>
          <Input
            value={category}
            onChange={event => setCategory(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">الموعد</label>
          <Input
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">الأولوية</label>
          <Select
            value={priority}
            onValueChange={(value: "low" | "medium" | "high") => setPriority(value)}
          >
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="high">عالية</SelectItem>
              <SelectItem value="medium">متوسطة</SelectItem>
              <SelectItem value="low">مرنة</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">
            ربط بهدف <span className="font-normal text-muted-foreground">اختياري</span>
          </label>
          <Select value={goalId} onValueChange={setGoalId}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">من دون هدف</SelectItem>
              {goals.map(goal => (
                <SelectItem key={goal.id} value={String(goal.id)}>
                  {goal.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-[44px] rounded-xl"
          >
            إلغاء
          </Button>
          <Button
            type="submit"
            disabled={loading}
            className="sf-btn-gold min-h-[44px] rounded-xl"
          >
            {loading ? "تتم الإضافة..." : "إضافة المهمة"}
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

function TaskSkeletons() {
  return (
    <>
      {[0, 1, 2, 3].map(i => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <span className="sf-skeleton-shimmer size-11 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="sf-skeleton-shimmer h-4 w-2/5" />
            <div className="sf-skeleton-shimmer h-3 w-1/5" />
          </div>
        </div>
      ))}
    </>
  );
}
