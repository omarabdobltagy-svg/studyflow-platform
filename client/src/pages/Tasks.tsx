import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { getSIESubject, matchSIECheckpointTask } from "@shared/sie-catalog";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { formatArabicNumber, formatArabicPercent } from "@/lib/arabic-numbers";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Circle,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

const priorityMeta = {
  high: { label: "عالية", dot: "bg-amber-400", pill: "bg-amber-500/15 text-amber-300 border border-amber-400/30" },
  medium: { label: "متوسطة", dot: "bg-amber-500", pill: "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200" },
  low: { label: "مرنة", dot: "bg-sky-500", pill: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-200" },
};

function displayDate(date: Date | null) {
  if (!date) return null;
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "short" }).format(new Date(date));
}

function dateInputValue(date: Date | null) {
  if (!date) return "";
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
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

function parseCompositeTaskNotes(notes: string | null | undefined): { description: string; metadata: CompositeReviewTask | null } {
  const value = String(notes ?? "");
  const markerIndex = value.lastIndexOf(COMPOSITE_TASK_MARKER);
  if (markerIndex < 0) return { description: value, metadata: null };
  const description = value.slice(0, markerIndex).trim();
  try {
    const parsed = JSON.parse(value.slice(markerIndex + COMPOSITE_TASK_MARKER.length));
    if (parsed?.version !== 1 || parsed?.kind !== "youtube_review" || !Array.isArray(parsed.subtasks)) {
      return { description, metadata: null };
    }
    const subtasks = parsed.subtasks.filter((item: any) =>
      item && typeof item.id === "string" && typeof item.title === "string"
      && typeof item.detail === "string" && Number.isInteger(item.startSeconds) && item.startSeconds >= 0
    ).map((item: any) => ({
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

function formatCompositeTaskNotes(description: string | null, metadata: CompositeReviewTask | null): string | null {
  if (!metadata) return description;
  return String(description ?? "").trim() + COMPOSITE_TASK_MARKER + JSON.stringify(metadata);
}

function hasEnglishWords(value: string | null | undefined) {
  return /[A-Za-z]{3,}/.test(String(value ?? ""));
}

function taskArabicPresentation(task: { title: string; category: string; notes: string | null }, subjectIds: string[]) {
  const parsedNotes = parseCompositeTaskNotes(task.notes);
  if (parsedNotes.metadata) {
    const videoTitle = hasEnglishWords(parsedNotes.metadata.videoTitle) ? "مراجعة المدرس" : parsedNotes.metadata.videoTitle;
    return {
      title: "مراجعة فيديو: " + videoTitle,
      category: "مراجعة فيديو" + (parsedNotes.metadata.teacherName ? " · " + parsedNotes.metadata.teacherName : ""),
      notes: parsedNotes.description || "التفاصيل محفوظة في مراجعة الفيديو المرتبطة.",
      compositeTask: parsedNotes.metadata,
    };
  }
  const match = matchSIECheckpointTask(subjectIds, [task.title, parsedNotes.description].join(" "));
  if (match) {
    const subject = getSIESubject(match.subjectId)?.nameAr ?? "مادة دراسية";
    return {
      title: subject + " · " + displayBranchTitle(match.branchTitle) + " · " + displayCurriculumTitle(match.title),
      category: subject + " · " + displayBranchTitle(match.branchTitle),
      notes: parsedNotes.description || "",
      compositeTask: null,
    };
  }
  return {
    title: task.title?.trim() || "مهمة بدون عنوان",
    category: task.category?.trim() || "عام",
    notes: parsedNotes.description || "",
    compositeTask: null,
  };
}

type MetricFilter = "none" | "todo" | "today" | "overdue" | "high" | "done";

const metricFilterLabels: Record<Exclude<MetricFilter, "none">, string> = {
  done: "المكتملة",
  todo: "قيد التنفيذ",
  today: "مستحقة اليوم",
  overdue: "متأخرة",
  high: "أولوية عالية",
};

export default function Tasks() {
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const [isDetailRoute, detailParams] = useRoute("/tasks/:id");
  const routeTaskId = isDetailRoute && detailParams?.id ? Number(detailParams.id) : null;

  const [isFormOpen, setFormOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("todo");
  const [metricFilter, setMetricFilter] = useState<MetricFilter>("none");
  const [searchQuery, setSearchQuery] = useState("");
  const [reportingTaskId, setReportingTaskId] = useState<number | null>(null);
  const [blockerReason, setBlockerReason] = useState<"low_time" | "not_understood" | "too_much" | "other_commitment" | "forgot" | "other">("low_time");
  const [blockerNote, setBlockerNote] = useState("");
  const [compositeTaskBusy, setCompositeTaskBusy] = useState(false);

  const tasksQuery = trpc.tasks.list.useQuery();
  const profileQuery = trpc.studentProfile.get.useQuery();
  const subjectIds = profileQuery.data?.subjectIds ?? [];
  const goalsQuery = trpc.goals.list.useQuery();

  const invalidateTaskQueries = async () => {
    await Promise.all([
      utils.tasks.list.invalidate(),
      utils.calendar.list.invalidate(),
      utils.dashboard.summary.invalidate(),
      utils.goals.list.invalidate(),
    ]);
  };

  const createTask = trpc.tasks.create.useMutation({
    onSuccess: () => {
      void invalidateTaskQueries();
      setFormOpen(false);
    },
    onError: error => toast.error(error.message),
  });
  const toggleTask = trpc.tasks.toggle.useMutation({
    onSuccess: change => {
      void invalidateTaskQueries();
      if (change?.changeId && Number.isFinite(Number(change.changeId))) {
        toast("تم تحديث حالة المهمة.", {
          action: {
            label: "تراجع",
            onClick: () => undoTask.mutate({ changeId: Number(change.changeId) }),
          },
        });
      }
    },
    onError: error => toast.error(error.message),
  });
  const reportNotCompleted = trpc.tasks.reportNotCompleted.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.tasks.list.invalidate(), utils.plans.currentDaily.invalidate()]);
      setReportingTaskId(null);
      setBlockerNote("");
      toast.success("اتسجل سبب عدم إكمال المهمة، وهيظهر لخطة المذاكرة في المراجعة القادمة.");
    },
    onError: error => toast.error(error.message || "تعذّر حفظ السبب."),
  });
  const undoTask = trpc.tasks.undo.useMutation({
    onSuccess: () => {
      void invalidateTaskQueries();
      toast.success("تم التراجع عن التغيير.");
    },
    onError: error => toast.error(error.message),
  });
  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: () => {
      void invalidateTaskQueries();
      setEditingTaskId(null);
      toast.success("تم حفظ تعديلات المهمة.");
    },
    onError: error => toast.error(error.message),
  });
  const persistCompositeTask = trpc.tasks.update.useMutation({
    onSuccess: () => { void invalidateTaskQueries(); },
    onError: error => toast.error(error.message),
  });
  const deleteTask = trpc.tasks.delete.useMutation({
    onSuccess: () => {
      void invalidateTaskQueries();
      setEditingTaskId(null);
    },
    onError: error => toast.error(error.message),
  });

  const allTasks = tasksQuery.data || [];
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const taskDateKey = (date: Date | null) => date
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date(date))
    : null;

  const todoCount = allTasks.filter(task => task.status === "todo").length;
  const doneCount = allTasks.filter(task => task.status === "done").length;
  const overdueCount = allTasks.filter(task => task.status === "todo" && task.dueAt && (taskDateKey(task.dueAt) ?? "") < todayKey).length;
  const dueTodayCount = allTasks.filter(task => task.status === "todo" && task.dueAt && taskDateKey(task.dueAt) === todayKey).length;
  const highPriorityCount = allTasks.filter(task => task.status === "todo" && task.priority === "high").length;
  const completionRate = allTasks.length ? Math.round((doneCount / allTasks.length) * 100) : 0;

  const shownTasks = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("ar");
    return (tasksQuery.data || [])
      .filter(task => {
        if (metricFilter === "done") return task.status === "done";
        if (metricFilter === "todo") return task.status === "todo";
        if (metricFilter === "today") return task.status === "todo" && Boolean(task.dueAt) && taskDateKey(task.dueAt) === todayKey;
        if (metricFilter === "overdue") return task.status === "todo" && Boolean(task.dueAt) && (taskDateKey(task.dueAt) ?? "") < todayKey;
        if (metricFilter === "high") return task.status === "todo" && task.priority === "high";
        return filter === "all" || task.status === filter;
      })
      .filter(task => !query || [task.title, task.category, task.notes || ""]
        .join(" ").toLocaleLowerCase("ar").includes(query))
      .sort((left, right) => {
        if (filter === "all" && left.status !== right.status) return left.status === "todo" ? -1 : 1;
        if (left.status === "todo" && right.status === "todo") {
          const priorityRank = (value: string) => value === "high" ? 3 : value === "medium" ? 2 : 1;
          const priorityDiff = priorityRank(right.priority) - priorityRank(left.priority);
          if (priorityDiff) return priorityDiff;
        }
        const leftDue = left.dueAt ? new Date(left.dueAt).getTime() : Number.POSITIVE_INFINITY;
        const rightDue = right.dueAt ? new Date(right.dueAt).getTime() : Number.POSITIVE_INFINITY;
        return leftDue - rightDue;
      });
  }, [tasksQuery.data, filter, metricFilter, searchQuery, todayKey]);

  const toggleMetricFilter = (next: Exclude<MetricFilter, "none">) => {
    setMetricFilter(current => {
      if (current === next) {
        if (next === "done") setFilter("all");
        return "none";
      }
      setFilter(next === "done" ? "done" : "todo");
      return next;
    });
  };

  type TaskRow = (typeof allTasks)[number];

  const handleDeleteTask = (task: TaskRow, navigateBackAfter = false) => {
    if (!window.confirm("هل تريد حذف هذه المهمة؟")) return;
    const snapshot = {
      title: task.title,
      notes: task.notes,
      category: task.category,
      priority: task.priority,
      dueAt: task.dueAt ? new Date(task.dueAt) : null,
      goalId: task.goalId ?? null,
      wasDone: task.status === "done",
    };
    deleteTask.mutate(
      { id: task.id },
      {
        onSuccess: () => {
          if (navigateBackAfter) setLocation("/tasks");
          toast("تم حذف المهمة.", {
            action: {
              label: "تراجع",
              onClick: async () => {
                try {
                  const recreated = await createTask.mutateAsync({
                    title: snapshot.title,
                    notes: snapshot.notes,
                    category: snapshot.category,
                    priority: snapshot.priority,
                    dueAt: snapshot.dueAt,
                    goalId: snapshot.goalId,
                  });
                  if (snapshot.wasDone && (recreated as any)?.id) {
                    await toggleTask.mutateAsync({ id: Number((recreated as any).id), done: true });
                  }
                  toast.success("تم استرجاع المهمة.");
                } catch {
                  toast.error("تعذّر استرجاع المهمة.");
                }
              },
            },
          });
        },
      },
    );
  };

  const saveCompositeSubtasks = async (task: TaskRow, metadata: CompositeReviewTask) => {
    await persistCompositeTask.mutateAsync({
      id: task.id,
      title: task.title,
      notes: formatCompositeTaskNotes(parseCompositeTaskNotes(task.notes).description, metadata),
      category: task.category,
      priority: task.priority,
      dueAt: task.dueAt,
      goalId: task.goalId,
      bookId: task.bookId,
    });
  };

  const setTaskDone = async (task: TaskRow, done: boolean) => {
    try {
      const parsed = parseCompositeTaskNotes(task.notes);
      if (parsed.metadata) {
        const metadata = {
          ...parsed.metadata,
          subtasks: parsed.metadata.subtasks.map(item => ({ ...item, completed: done })),
        };
        await saveCompositeSubtasks(task, metadata);
      }
      await toggleTask.mutateAsync({ id: task.id, done });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث المهمة.");
    }
  };

  const toggleCompositeSubtask = async (task: TaskRow, subtaskId: string) => {
    if (compositeTaskBusy) return;
    const parsed = parseCompositeTaskNotes(task.notes);
    if (!parsed.metadata) return;
    setCompositeTaskBusy(true);
    try {
      const selected = parsed.metadata.subtasks.find(item => item.id === subtaskId);
      if (!selected) return;
      const isCurrentlyDone = task.status === "done" || selected.completed;
      const subtasks = parsed.metadata.subtasks.map(item => item.id === subtaskId
        ? { ...item, completed: !isCurrentlyDone }
        : item);
      const metadata = { ...parsed.metadata, subtasks };
      await saveCompositeSubtasks(task, metadata);
      const allDone = subtasks.every(item => item.completed);
      if ((task.status === "done") !== allDone) {
        await toggleTask.mutateAsync({ id: task.id, done: allDone });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث خطوة المراجعة.");
    } finally {
      setCompositeTaskBusy(false);
    }
  };

  if (isDetailRoute) {
    const detailTask = routeTaskId !== null && Number.isFinite(routeTaskId)
      ? allTasks.find(task => task.id === routeTaskId) ?? null
      : null;
    const detailPresentation = detailTask ? taskArabicPresentation(detailTask, subjectIds) : null;

    return (
      <DashboardLayout
        title={detailPresentation ? detailPresentation.title : "تفاصيل المهمة"}
        description="تفاصيل المهمة وخيارات التعديل والمتابعة."
        action={
          <Button type="button" variant="outline" onClick={() => setLocation("/tasks")} className="min-h-11 gap-2 rounded-xl" data-testid="task-detail-back">
            <ArrowRight className="size-4" />
            رجوع للمهام
          </Button>
        }
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => setLocation("/tasks")} className="min-h-11 gap-2 rounded-xl px-3 text-sm font-bold text-primary hover:bg-primary/10">
            <ArrowRight className="size-4" />
            رجوع للمهام
          </Button>
        </div>

        {tasksQuery.isLoading ? (
          <section className="app-card p-6"><TaskSkeletons /></section>
        ) : !detailTask || !detailPresentation ? (
          <section className="app-card mx-auto max-w-xl rounded-3xl border border-border p-8 text-center">
            <h2 className="text-lg font-bold text-foreground">المهمة دي مش موجودة أو اتحذفت</h2>
            <p className="mt-2 text-sm text-muted-foreground">ارجع لقائمة المهام لعرض المهام الحالية أو إضافة مهمة جديدة.</p>
            <Button type="button" onClick={() => setLocation("/tasks")} className="mt-5 min-h-11 rounded-xl px-5 font-bold">
              <ArrowRight className="size-4" />
              رجوع للمهام
            </Button>
          </section>
        ) : editingTaskId === detailTask.id ? (
          <TaskEditForm
            task={detailTask}
            goals={goalsQuery.data || []}
            onClose={() => setEditingTaskId(null)}
            onSubmit={data => updateTask.mutate({ id: detailTask.id, ...data })}
            onDelete={() => handleDeleteTask(detailTask, true)}
            loading={updateTask.isPending}
          />
        ) : (
          <article className="app-card overflow-hidden rounded-3xl border border-border" data-testid="task-detail-page">
            <header className="border-b border-border/70 bg-card/90 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="eyebrow">تفاصيل المهمة</p>
                  <h2 className="mt-1.5 text-xl font-bold leading-8 text-foreground sm:text-2xl">{detailPresentation.title}</h2>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Tag className="size-3.5 text-primary" />
                    {detailPresentation.category}
                  </p>
                </div>
                <Badge className={cn("shrink-0 rounded-lg border-0 px-2.5 py-1 text-xs", priorityMeta[detailTask.priority].pill)}>
                  <span className={cn("ml-1.5 inline-block size-2 rounded-full", priorityMeta[detailTask.priority].dot)} />
                  أولوية {priorityMeta[detailTask.priority].label}
                </Badge>
              </div>
            </header>

            <div className="grid gap-5 p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
                  <span className="text-xs text-muted-foreground">الحالة</span>
                  <b className="mt-1 block text-sm text-foreground">{detailTask.status === "done" ? "مكتملة" : "قيد التنفيذ"}</b>
                </div>
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
                  <span className="text-xs text-muted-foreground">الأولوية</span>
                  <b className="mt-1 block text-sm text-foreground">{priorityMeta[detailTask.priority].label}</b>
                </div>
                <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
                  <span className="text-xs text-muted-foreground">موعد الاستحقاق</span>
                  <b className="mt-1 block text-sm text-foreground">{displayDate(detailTask.dueAt) || "بدون موعد"}</b>
                </div>
              </div>

              <section className="rounded-2xl border border-border/70 bg-background/60 p-4">
                <h3 className="text-sm font-bold text-foreground">تفاصيل التنفيذ</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-muted-foreground">
                  {detailPresentation.notes || "لا توجد تفاصيل إضافية مسجلة لهذه المهمة."}
                </p>
              </section>

              {detailPresentation.compositeTask && (
                <section className="sf-task-composite-review">
                  <header>
                    <div>
                      <span>مهمة مراجعة مركبة</span>
                      <strong>{detailPresentation.compositeTask.videoTitle}</strong>
                      {detailPresentation.compositeTask.teacherName && <small>{detailPresentation.compositeTask.teacherName}</small>}
                    </div>
                    <a href={detailPresentation.compositeTask.videoUrl} target="_blank" rel="noreferrer">
                      فتح الفيديو <ArrowUpRight className="size-3.5" />
                    </a>
                  </header>
                  <div className="sf-task-composite-progress">
                    <strong>
                      {formatArabicNumber(detailPresentation.compositeTask.subtasks.filter(item => detailTask.status === "done" || item.completed).length)} / {formatArabicNumber(detailPresentation.compositeTask.subtasks.length)}
                    </strong>
                    <span>خطوات مكتملة</span>
                  </div>
                  <ol>
                    {detailPresentation.compositeTask.subtasks.map((subtask, index) => {
                      const checked = detailTask.status === "done" || subtask.completed;
                      const timestampUrl = detailPresentation.compositeTask!.videoUrl + "#t=" + subtask.startSeconds;
                      const minutes = Math.floor(subtask.startSeconds / 60);
                      const seconds = subtask.startSeconds % 60;
                      return (
                        <li key={subtask.id} className={checked ? "is-done" : ""}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={compositeTaskBusy || persistCompositeTask.isPending}
                            onChange={() => void toggleCompositeSubtask(detailTask, subtask.id)}
                            aria-label={"إكمال خطوة " + subtask.title}
                          />
                          <div>
                            <strong>{formatArabicNumber(index + 1)}. {subtask.title}</strong>
                            <p>{subtask.detail}</p>
                            <a href={timestampUrl} target="_blank" rel="noreferrer">
                              ابدأ من {formatArabicNumber(minutes)}:{formatArabicNumber(String(seconds).padStart(2, "0"))}
                              <ArrowUpRight className="size-3.5" />
                            </a>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  <small className="sf-task-composite-hint">عند إكمال كل الخطوات، تُعلَّم المهمة الرئيسية كمكتملة تلقائيًا.</small>
                </section>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => { setReportingTaskId(detailTask.id); setBlockerReason("low_time"); setBlockerNote(""); }}>
                    تسجيل سبب عدم الإكمال
                  </Button>
                  <Button type="button" variant="ghost" className="min-h-11 rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => handleDeleteTask(detailTask, true)}>
                    <Trash2 className="size-4" />
                    حذف المهمة
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => setEditingTaskId(detailTask.id)}>
                    <Pencil className="size-4" />
                    تعديل
                  </Button>
                  <Button
                    type="button"
                    className="min-h-11 rounded-xl"
                    onClick={() => {
                      const done = detailTask.status !== "done";
                      if (done && detailTask.notes?.includes("طريقة المذاكرة:") && !window.confirm("هل أنهيت طريقة المذاكرة المطلوبة، وخلصت واجب أو امتحان المدرس لو كان مطلوبًا؟")) return;
                      void setTaskDone(detailTask, done);
                    }}
                  >
                    <Check className="size-4" />
                    {detailTask.status === "done" ? "إعادة فتح المهمة" : "إنهاء المهمة"}
                  </Button>
                </div>
              </div>
            </div>
          </article>
        )}

        {reportingTaskId !== null && (
          <section className="app-card mt-5 border-primary/20 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">تغذية راجعة لخطة المذاكرة</p>
                <h2 className="mt-1 font-bold">ليه ما كملتش المهمة؟</h2>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">إجابتك هتساعد النظام يقلل الحمل أو يغيّر ترتيب المهام بدل ما يكرر نفس الخطة.</p>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-11 rounded-xl" onClick={() => setReportingTaskId(null)} aria-label="إغلاق">
                <X className="size-4" />
              </Button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">السبب الأساسي
                <select value={blockerReason} onChange={e => setBlockerReason(e.target.value as typeof blockerReason)} className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal">
                  <option value="low_time">وقتي كان قليل</option>
                  <option value="not_understood">المحتوى مش واضح وفهمه صعب</option>
                  <option value="too_much">المهمة كبيرة أو صعبة</option>
                  <option value="other_commitment">انشغلت بحاجة تانية</option>
                  <option value="forgot">نسيت المهمة</option>
                  <option value="other">سبب آخر</option>
                </select>
              </label>
              <label className="block text-xs font-semibold">تفاصيل إضافية (اختياري)
                <Input value={blockerNote} onChange={e => setBlockerNote(e.target.value)} maxLength={500} placeholder="اكتب أي توضيح يساعدنا..." className="mt-2 h-11 bg-background text-sm font-normal" />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => setReportingTaskId(null)}>إلغاء</Button>
              <Button type="button" className="min-h-11 rounded-xl" disabled={reportNotCompleted.isPending} onClick={() => reportNotCompleted.mutate({ id: reportingTaskId, reason: blockerReason, note: blockerNote.trim() || undefined })}>
                {reportNotCompleted.isPending ? "بيتحفظ السبب…" : "إرسال السبب"}
              </Button>
            </div>
          </section>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="المهام"
      description="قائمة مرنة من المهام. لا يوجد وقت أو موعد إلزامي إلا إذا اخترته بنفسك."
      action={<Button onClick={() => setFormOpen(true)} className="pressable min-h-11 rounded-2xl bg-primary"><Plus className="size-4" />مهمة جديدة</Button>}
    >
      {tasksQuery.isError && <QueryErrorNotice onRetry={() => void tasksQuery.refetch()} label="تعذّر تحميل مهامك." />}
      {goalsQuery.isError && <QueryErrorNotice onRetry={() => void goalsQuery.refetch()} label="تعذّر تحميل الأهداف المتاحة لربط المهمة." />}

      {!tasksQuery.isError && (
        <section className="sf-task-overview mb-5">
          <div className="sf-task-overview-heading">
            <p>مساحة التنفيذ</p>
            <h2>حوّل التزاماتك إلى تقدم واضح</h2>
            <span>اضغط على أي مؤشر لتصفية القائمة فورًا، أو افتح أي مهمة لعرض تفاصيلها الكاملة.</span>
          </div>
          <div className="sf-task-overview-progress">
            <button
              type="button"
              onClick={() => toggleMetricFilter("done")}
              aria-pressed={metricFilter === "done"}
              data-testid="tasks-metric-done"
              className={cn(
                "sf-task-progress-copy text-right transition hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                metricFilter === "done" && "border-primary/65 bg-primary/10 ring-2 ring-primary/40",
              )}
            >
              <span>نسبة الإنجاز المسجلة</span>
              <strong>{formatArabicPercent(completionRate)}</strong>
              <div className="sf-task-progress-rail"><i style={{ width: completionRate + "%" }} /></div>
              <small>أُنجز {formatArabicNumber(doneCount)} من {formatArabicNumber(allTasks.length)} مهمة</small>
            </button>
            <div className="sf-task-overview-stats">
              <button
                type="button"
                onClick={() => toggleMetricFilter("todo")}
                aria-pressed={metricFilter === "todo"}
                data-testid="tasks-metric-todo"
                className={cn(
                  "rounded-2xl border border-border/75 bg-card/70 p-3.5 text-right transition hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  metricFilter === "todo" && "border-primary/65 bg-primary/15 ring-2 ring-primary/40",
                )}
              >
                <span className="block text-xs text-muted-foreground">قيد التنفيذ</span>
                <b className="mt-1.5 block text-xl font-bold text-foreground">{formatArabicNumber(todoCount)}</b>
              </button>
              <button
                type="button"
                onClick={() => toggleMetricFilter("today")}
                aria-pressed={metricFilter === "today"}
                data-testid="tasks-metric-today"
                className={cn(
                  "rounded-2xl border border-border/75 bg-card/70 p-3.5 text-right transition hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  metricFilter === "today" && "border-primary/65 bg-primary/15 ring-2 ring-primary/40",
                )}
              >
                <span className="block text-xs text-muted-foreground">مستحقة اليوم</span>
                <b className="mt-1.5 block text-xl font-bold text-foreground">{formatArabicNumber(dueTodayCount)}</b>
              </button>
              <button
                type="button"
                onClick={() => toggleMetricFilter("overdue")}
                aria-pressed={metricFilter === "overdue"}
                data-testid="tasks-metric-overdue"
                className={cn(
                  "rounded-2xl border border-border/75 bg-card/70 p-3.5 text-right transition hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  metricFilter === "overdue" && "border-primary/65 bg-primary/15 ring-2 ring-primary/40",
                )}
              >
                <span className="block text-xs text-muted-foreground">متأخرة</span>
                <b className="mt-1.5 block text-xl font-bold text-foreground">{formatArabicNumber(overdueCount)}</b>
              </button>
              <button
                type="button"
                onClick={() => toggleMetricFilter("high")}
                aria-pressed={metricFilter === "high"}
                data-testid="tasks-metric-high"
                className={cn(
                  "rounded-2xl border border-border/75 bg-card/70 p-3.5 text-right transition hover:border-primary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                  metricFilter === "high" && "border-primary/65 bg-primary/15 ring-2 ring-primary/40",
                )}
              >
                <span className="block text-xs text-muted-foreground">أولوية عالية</span>
                <b className="mt-1.5 block text-xl font-bold text-foreground">{formatArabicNumber(highPriorityCount)}</b>
              </button>
            </div>
          </div>
        </section>
      )}

      {isFormOpen && (
        <TaskForm
          goals={goalsQuery.data || []}
          onClose={() => setFormOpen(false)}
          onSubmit={data => createTask.mutate(data, { onSuccess: () => toast.success("أُضيفت المهمة إلى يومك.") })}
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
            const target = tasksQuery.data?.find(task => task.id === editingTaskId);
            if (target) handleDeleteTask(target);
          }}
          loading={updateTask.isPending}
        />
      ) : null}

      {reportingTaskId !== null && (
        <section className="app-card mb-5 border-primary/20 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">تغذية راجعة لخطة المذاكرة</p>
              <h2 className="mt-1 font-bold">ليه ما كملتش المهمة؟</h2>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">إجابتك هتساعد النظام يقلل الحمل أو يغيّر ترتيب المهام بدل ما يكرر نفس الخطة.</p>
            </div>
            <Button type="button" variant="ghost" size="icon" className="size-11 rounded-xl" onClick={() => setReportingTaskId(null)} aria-label="إغلاق">
              <X className="size-4" />
            </Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold">السبب الأساسي
              <select value={blockerReason} onChange={e => setBlockerReason(e.target.value as typeof blockerReason)} className="mt-2 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-normal">
                <option value="low_time">وقتي كان قليل</option>
                <option value="not_understood">المحتوى مش واضح وفهمه صعب</option>
                <option value="too_much">المهمة كبيرة أو صعبة</option>
                <option value="other_commitment">انشغلت بحاجة تانية</option>
                <option value="forgot">نسيت المهمة</option>
                <option value="other">سبب آخر</option>
              </select>
            </label>
            <label className="block text-xs font-semibold">تفاصيل إضافية (اختياري)
              <Input value={blockerNote} onChange={e => setBlockerNote(e.target.value)} maxLength={500} placeholder="اكتب أي توضيح يساعدنا..." className="mt-2 h-11 bg-background text-sm font-normal" />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11 rounded-xl" onClick={() => setReportingTaskId(null)}>إلغاء</Button>
            <Button type="button" className="min-h-11 rounded-xl" disabled={reportNotCompleted.isPending} onClick={() => reportNotCompleted.mutate({ id: reportingTaskId, reason: blockerReason, note: blockerNote.trim() || undefined })}>
              {reportNotCompleted.isPending ? "بيتحفظ السبب…" : "إرسال السبب"}
            </Button>
          </div>
        </section>
      )}

      <section className="app-card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-border/70 px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="eyebrow">قائمة التنفيذ</p>
              <h2 className="mt-1 text-lg font-bold">مهامك بحسب الأولوية</h2>
              <p className="mt-1 text-xs text-muted-foreground">المهام المفتوحة أولًا، ثم الأقرب موعدًا. ابحث بالعنوان أو المادة أو الملاحظات.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {metricFilter !== "none" && (
                <Button type="button" size="sm" variant="outline" onClick={() => { setMetricFilter("none"); setFilter("all"); }} className="min-h-9 rounded-xl border-primary/40 bg-primary/10 text-xs font-bold text-[#F6DC9D]">
                  التصفية: {metricFilterLabels[metricFilter]} ×
                </Button>
              )}
              <div className="flex rounded-2xl bg-muted/70 p-1 text-xs font-semibold">
                {([["todo", `قيد التنفيذ ${formatArabicNumber(todoCount)}`], ["done", `مكتملة ${formatArabicNumber(doneCount)}`], ["all", "الكل"]] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => { setMetricFilter("none"); setFilter(value); }}
                    aria-pressed={metricFilter === "none" && filter === value}
                    className={cn(
                      "pressable min-h-10 rounded-xl px-3.5 py-2 transition",
                      metricFilter === "none" && filter === value
                        ? "border border-primary/50 bg-primary/20 text-[#F6DC9D] font-bold shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="ابحث في مهامك..." aria-label="البحث في المهام" className="h-11 rounded-xl pr-10" />
            {searchQuery && <button type="button" onClick={() => setSearchQuery("")} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted-foreground hover:bg-muted" aria-label="مسح البحث"><X className="size-4" /></button>}
          </div>
        </div>
        <div className="divide-y divide-border/60">
          {tasksQuery.isLoading ? <TaskSkeletons /> : shownTasks.length ? shownTasks.map(task => {
            const meta = priorityMeta[task.priority];
            const presentation = taskArabicPresentation(task, subjectIds);
            return (
              <article key={task.id} data-testid={`task-row-${task.id}`} className="group flex items-center gap-2 border-b border-border/60 px-3 py-3 transition-colors hover:bg-muted/35 sm:gap-3 sm:px-5 sm:py-4">
                <button
                  type="button"
                  onClick={() => {
                    const done = task.status !== "done";
                    if (done && task.notes?.includes("طريقة المذاكرة:") && !window.confirm("هل أنهيت طريقة المذاكرة المطلوبة، وخلصت واجب أو امتحان المدرس لو كان مطلوبًا؟")) return;
                    void setTaskDone(task, done);
                  }}
                  disabled={toggleTask.isPending}
                  className="pressable flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  aria-label={task.status === "done" ? `إعادة فتح ${presentation.title}` : `إكمال ${presentation.title}`}
                  title={task.status === "done" ? "إعادة فتح المهمة" : "تعليم المهمة كمكتملة"}
                >
                  <span className={cn("flex size-6 items-center justify-center rounded-full border-2 transition-colors", task.status === "done" ? "border-emerald-500 bg-emerald-500 text-white" : "border-primary/45 text-primary group-hover:border-primary")}>
                    {task.status === "done" && <Check className="size-3.5" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLocation(`/tasks/${task.id}`)}
                  className="min-h-11 min-w-0 flex-1 rounded-xl py-1 text-right outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <span className={cn("block truncate text-sm font-semibold", task.status === "done" && "text-muted-foreground line-through")}>{presentation.title}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Tag className="size-3" />{presentation.category}</span>
                    {task.dueAt && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" />{displayDate(task.dueAt)}</span>}
                    {presentation.compositeTask && (
                      <span>
                        {formatArabicNumber(presentation.compositeTask.subtasks.filter(item => task.status === "done" || item.completed).length)} / {formatArabicNumber(presentation.compositeTask.subtasks.length)} خطوات
                      </span>
                    )}
                  </span>
                </button>
                <Badge className={cn("hidden shrink-0 rounded-lg border-0 px-2 py-1 text-[11px] sm:inline-flex", meta.pill)}>
                  <span className={cn("ml-1 inline-block size-1.5 rounded-full", meta.dot)} />{meta.label}
                </Badge>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setEditingTaskId(task.id)}
                    className="size-11 min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-foreground"
                    title="تعديل المهمة"
                    aria-label={`تعديل ${presentation.title}`}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-11 min-h-11 min-w-11 rounded-xl text-muted-foreground hover:text-foreground"
                        title="خيارات إضافية"
                        aria-label={`خيارات إضافية لـ ${presentation.title}`}
                        data-testid={`task-menu-${task.id}`}
                      >
                        <MoreVertical className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-48">
                      <DropdownMenuItem onClick={() => setLocation(`/tasks/${task.id}`)}>
                        فتح التفاصيل
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setEditingTaskId(task.id)}>
                        <Pencil className="size-3.5" />
                        تعديل المهمة
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setReportingTaskId(task.id); setBlockerReason("low_time"); setBlockerNote(""); }}>
                        <Circle className="size-3.5" />
                        تسجيل سبب عدم الإكمال
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => handleDeleteTask(task)} data-testid={`task-delete-${task.id}`}>
                        <Trash2 className="size-3.5" />
                        حذف المهمة
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </article>
            );
          }) : (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <Circle className="mb-3 size-8 text-muted-foreground/35" />
              <p className="font-semibold">{searchQuery ? "مفيش نتائج مطابقة للبحث" : "لا توجد مهام في هذه القائمة"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">{searchQuery ? "جرّب كلمة مختلفة أو امسح البحث لعرض المهام." : "أضف مهمة محددة وصغيرة بما يكفي لتبدأ بها اليوم."}</p>
              {metricFilter !== "none" ? (
                <Button variant="link" onClick={() => { setMetricFilter("none"); setFilter("all"); }} className="mt-2 text-primary">إلغاء التصفية</Button>
              ) : searchQuery ? (
                <Button variant="link" onClick={() => setSearchQuery("")} className="mt-2 text-primary">مسح البحث</Button>
              ) : (
                <Button variant="link" onClick={() => setFormOpen(true)} className="mt-2 gap-1 text-primary"><Plus className="size-4" />أضف مهمة</Button>
              )}
            </div>
          )}
        </div>
      </section>
    </DashboardLayout>
  );
}

type EditableTask = { title: string; notes: string | null; category: string; priority: "low" | "medium" | "high"; dueAt: Date | null; goalId: number | null; bookId: number | null };

function TaskEditForm({ task, goals, onClose, onSubmit, onDelete, loading }: { task: EditableTask; goals: { id: number; title: string }[]; onClose: () => void; onSubmit: (data: { title: string; notes: string | null; category: string; priority: "low" | "medium" | "high"; dueAt: Date | null; goalId: number | null; bookId: number | null }) => void; onDelete: () => void; loading: boolean }) {
  const [title, setTitle] = useState(task.title); const [notes, setNotes] = useState(parseCompositeTaskNotes(task.notes).description); const [category, setCategory] = useState(task.category);
  const compositeMetadata = parseCompositeTaskNotes(task.notes).metadata; const [priority, setPriority] = useState<"low" | "medium" | "high">(task.priority); const [date, setDate] = useState(dateInputValue(task.dueAt)); const [goalId, setGoalId] = useState(task.goalId ? String(task.goalId) : "none");
  const submit = (event: FormEvent) => { event.preventDefault(); if (!title.trim()) return toast.error("اكتب عنوان المهمة أولًا."); onSubmit({ title: title.trim(), notes: formatCompositeTaskNotes(notes.trim() || null, compositeMetadata), category: category.trim() || "عام", priority, dueAt: date ? new Date(`${date}T12:00:00`) : null, goalId: goalId === "none" ? null : Number(goalId), bookId: task.bookId }); };
  return <section className="enter app-card mb-6 overflow-hidden border-primary/20"><div className="flex items-center justify-between border-b border-border/65 px-5 py-4"><div><p className="eyebrow">تعديل سريع</p><h2 className="mt-1 font-bold">تفاصيل المهمة</h2></div><Button variant="ghost" size="icon" onClick={onClose} className="size-11 rounded-xl"><X className="size-4" /></Button></div><form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2"><div className="sm:col-span-2"><label className="mb-2 block text-sm font-semibold">المهمة</label><Input autoFocus value={title} onChange={event => setTitle(event.target.value)} className="h-11 rounded-xl bg-background" /></div><div className="sm:col-span-2"><label className="mb-2 block text-sm font-semibold">ملاحظات</label><Textarea value={notes} onChange={event => setNotes(event.target.value)} className="min-h-20 rounded-xl bg-background" /></div><div><label className="mb-2 block text-sm font-semibold">التصنيف</label><Input value={category} onChange={event => setCategory(event.target.value)} className="h-11 rounded-xl bg-background" /></div><div><label className="mb-2 block text-sm font-semibold">موعد استحقاق <span className="font-normal text-muted-foreground">(اختياري)</span></label><Input type="date" value={date} onChange={event => setDate(event.target.value)} className="h-11 rounded-xl bg-background" /></div><div><label className="mb-2 block text-sm font-semibold">الأولوية</label><Select value={priority} onValueChange={(value: "low" | "medium" | "high") => setPriority(value)}><SelectTrigger className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">عالية</SelectItem><SelectItem value="medium">متوسطة</SelectItem><SelectItem value="low">مرنة</SelectItem></SelectContent></Select></div><div><label className="mb-2 block text-sm font-semibold">ربط بهدف</label><Select value={goalId} onValueChange={setGoalId}><SelectTrigger className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">من دون هدف</SelectItem>{goals.map(goal => <SelectItem key={goal.id} value={String(goal.id)}>{goal.title}</SelectItem>)}</SelectContent></Select></div><div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2"><Button type="button" variant="ghost" onClick={onDelete} className="min-h-11 rounded-xl text-destructive hover:text-destructive"><Trash2 className="size-4" />حذف المهمة</Button><div className="flex gap-2"><Button type="button" variant="outline" onClick={onClose} className="min-h-11 rounded-xl">إلغاء</Button><Button disabled={loading} className="pressable min-h-11 rounded-xl bg-primary">حفظ التعديلات</Button></div></div></form></section>;
}

function TaskForm({ goals, onClose, onSubmit, loading }: { goals: { id: number; title: string }[]; onClose: () => void; onSubmit: (data: { title: string; notes: string | null; category: string; priority: "low" | "medium" | "high"; dueAt: Date | null; goalId: number | null }) => void; loading: boolean }) {
  const [title, setTitle] = useState(""); const [notes, setNotes] = useState(""); const [category, setCategory] = useState("شخصي"); const [priority, setPriority] = useState<"low" | "medium" | "high">("medium"); const [date, setDate] = useState(""); const [goalId, setGoalId] = useState("none");
  const submit = (event: FormEvent) => { event.preventDefault(); if (!title.trim()) return toast.error("اكتب عنوان المهمة أولًا."); onSubmit({ title: title.trim(), notes: notes.trim() || null, category, priority, dueAt: date ? new Date(`${date}T12:00:00`) : null, goalId: goalId === "none" ? null : Number(goalId) }); };
  return <section className="enter app-card mb-6 overflow-hidden border-primary/15"><div className="flex items-center justify-between border-b border-border/65 px-5 py-4"><div><p className="eyebrow">خطوة جديدة</p><h2 className="mt-1 font-bold">أضف مهمة إلى قائمتك</h2></div><Button variant="ghost" size="icon" className="size-11 rounded-xl" onClick={onClose}><X className="size-4" /></Button></div><form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2"><div className="sm:col-span-2"><label className="mb-2 block text-sm font-semibold">ما المهمة؟</label><Input autoFocus value={title} onChange={event => setTitle(event.target.value)} placeholder="مثال: مراجعة الملخص قبل المحاضرة" className="h-11 rounded-xl bg-background" /></div><div className="sm:col-span-2"><label className="mb-2 block text-sm font-semibold">تفاصيل التنفيذ أو المطلوب تسليمه</label><Textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="المطلوب، المصادر، أو خطوات التنفيذ التي تريد الرجوع إليها..." className="min-h-24 rounded-xl bg-background" maxLength={8000} /></div><div><label className="mb-2 block text-sm font-semibold">التصنيف</label><Input value={category} onChange={event => setCategory(event.target.value)} className="h-11 rounded-xl bg-background" /></div><div><label className="mb-2 block text-sm font-semibold">الموعد</label><Input type="date" value={date} onChange={event => setDate(event.target.value)} className="h-11 rounded-xl bg-background" /></div><div><label className="mb-2 block text-sm font-semibold">الأولوية</label><Select value={priority} onValueChange={(value: "low" | "medium" | "high") => setPriority(value)}><SelectTrigger className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">عالية</SelectItem><SelectItem value="medium">متوسطة</SelectItem><SelectItem value="low">مرنة</SelectItem></SelectContent></Select></div><div><label className="mb-2 block text-sm font-semibold">ربط بهدف <span className="font-normal text-muted-foreground">اختياري</span></label><Select value={goalId} onValueChange={setGoalId}><SelectTrigger className="h-11 rounded-xl bg-background"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">من دون هدف</SelectItem>{goals.map(goal => <SelectItem key={goal.id} value={String(goal.id)}>{goal.title}</SelectItem>)}</SelectContent></Select></div><div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={onClose} className="min-h-11 rounded-xl">إلغاء</Button><Button disabled={loading} className="pressable min-h-11 rounded-xl bg-primary">{loading ? "تتم الإضافة..." : "إضافة المهمة"}</Button></div></form></section>;
}

function TaskSkeletons() { return <>{[0, 1, 2, 3].map(i => <div key={i} className="flex items-center gap-3 px-5 py-5"><span className="size-6 animate-pulse rounded-full bg-muted" /><div className="flex-1 space-y-2"><div className="h-4 w-2/5 animate-pulse rounded bg-muted" /><div className="h-3 w-1/5 animate-pulse rounded bg-muted" /></div></div>)}</>; }
