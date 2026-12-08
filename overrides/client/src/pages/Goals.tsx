import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  EmptyStateCard,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useShell } from "@/contexts/ShellContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  Filter,
  Flag,
  ListTree,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

type ProgressFilter = "all" | "overdue" | "incomplete" | "completed";
type ProgressSort = "progress" | "due" | "overdue" | "updated";

const goalColorStyle: Record<string, string> = {
  red: "border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] text-[var(--sf-ink-primary)]",
  wine: "border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] text-[var(--sf-ink-primary)]",
  gold: "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]",
  charcoal: "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)]",
  emerald: "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]",
};

type EditableGoal = {
  id: number;
  title: string;
  description: string | null;
  kind: "short" | "long";
  category: string;
  color: string;
  targetDate: Date | null;
  status: "active" | "completed" | "paused";
  updatedAt: Date;
};

type GoalRecord = EditableGoal & {
  parentGoalId: number | null;
  sortOrder: number;
  taskCount: number;
  completedTaskCount: number;
  progress: number;
};

type TaskRecord = {
  id: number;
  title: string;
  goalId: number | null;
  status: "todo" | "done";
  dueAt: Date | null;
  updatedAt: Date;
};

export default function Goals() {
  const utils = trpc.useUtils();
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<EditableGoal | null>(null);
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>("all");
  const [progressSort, setProgressSort] = useState<ProgressSort>("progress");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const goalsQuery = trpc.goals.list.useQuery();
  const tasksQuery = trpc.tasks.list.useQuery();

  const createGoal = trpc.goals.create.useMutation({
    onSuccess: () => {
      void utils.goals.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setFormOpen(false);
      toast.success("تم إنشاء الهدف.");
    },
    onError: error => toast.error(error.message),
  });

  const setStatus = trpc.goals.setStatus.useMutation({
    onSuccess: () => {
      void utils.goals.list.invalidate();
      void utils.dashboard.summary.invalidate();
      toast.success("تم تحديث حالة الهدف.");
    },
    onError: error => toast.error(error.message),
  });

  const updateGoal = trpc.goals.update.useMutation({
    onSuccess: () => {
      void utils.goals.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setEditingGoal(null);
      toast.success("تم حفظ تعديلات الهدف.");
    },
    onError: error => toast.error(error.message),
  });

  const deleteGoal = trpc.goals.delete.useMutation({
    onSuccess: () => {
      void utils.goals.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setEditingGoal(null);
      toast.success("حُذف الهدف.");
    },
    onError: error => toast.error(error.message),
  });

  const allGoals = (goalsQuery.data || []) as GoalRecord[];
  const allTasks = (tasksQuery.data || []) as TaskRecord[];
  const stagesFor = (parentGoalId: number) =>
    allGoals
      .filter(goal => goal.parentGoalId === parentGoalId)
      .sort((first, second) => first.sortOrder - second.sortOrder);

  const active = allGoals.filter(goal => goal.status === "active" && !goal.parentGoalId);
  const completed = allGoals.filter(goal => goal.status === "completed" && !goal.parentGoalId);

  const categories = useMemo(
    () => Array.from(new Set(active.map(goal => goal.category))).sort((a, b) => a.localeCompare(b, "ar")),
    [active],
  );

  const visibleActive = useMemo(
    () =>
      active
        .filter(goal => {
          const summary = goalProgress(goal, stagesFor(goal.id), allTasks);
          const categoryMatch = categoryFilter === "all" || goal.category === categoryFilter;
          const filterMatch =
            progressFilter === "all" ||
            (progressFilter === "overdue" && summary.overdueCount > 0) ||
            (progressFilter === "incomplete" && summary.progress < 100) ||
            (progressFilter === "completed" && summary.progress === 100);
          return categoryMatch && filterMatch;
        })
        .sort((first, second) => compareGoals(first, second, stagesFor, allTasks, progressSort)),
    [active, allTasks, categoryFilter, progressFilter, progressSort],
  );

  const averageProgress = active.length
    ? Math.round(
        active.reduce(
          (sum, goal) => sum + goalProgress(goal, stagesFor(goal.id), allTasks).progress,
          0,
        ) / active.length,
      )
    : 0;

  return (
    <DashboardLayout
      title="الأهداف الدراسية"
      description="حوّل كل هدف إلى خطوات ملموسة مرتبطة بمهامك؛ نسبة التقدم تُحسب من الإنجاز الفعلي فقط."
      action={
        <Button
          onClick={() => setFormOpen(true)}
          className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
        >
          <Plus className="size-4" />
          هدف جديد
        </Button>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-6">
        {goalsQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void goalsQuery.refetch()}
            label="تعذّر تحميل أهدافك."
          />
        )}
        {tasksQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void tasksQuery.refetch()}
            label="تعذّر تحميل المهام اللازمة لحساب تقدم الأهداف."
          />
        )}

        {formOpen && (
          <GoalForm
            onClose={() => setFormOpen(false)}
            loading={createGoal.isPending}
            onSubmit={data => createGoal.mutate(data)}
          />
        )}

        {editingGoal && (
          <GoalEditForm
            goal={editingGoal}
            onClose={() => setEditingGoal(null)}
            loading={updateGoal.isPending}
            onSubmit={data => updateGoal.mutate({ id: editingGoal.id, ...data, status: editingGoal.status })}
          />
        )}

        {/* Metrics Strip */}
        <section className="grid gap-3 sm:grid-cols-3">
          <MetricTile
            label="أهداف نشطة"
            value={active.length}
            tone="gold"
            icon={<Target className="size-4" />}
            loading={goalsQuery.isLoading}
          />
          <MetricTile
            label="أهداف مكتملة"
            value={completed.length}
            tone="completed"
            icon={<CheckCircle2 className="size-4" />}
            loading={goalsQuery.isLoading}
          />
          <MetricTile
            label="متوسط التقدم الفعلي"
            value={`${averageProgress}%`}
            tone="wine"
            icon={<CircleDashed className="size-4" />}
            loading={goalsQuery.isLoading}
          />
        </section>

        {/* Filter & Sort Bar */}
        <SurfaceCard padding="md" className="no-print">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Filter className="size-4 text-[var(--sf-gold)]" />
              <div>
                <p className="text-sm font-bold text-foreground">تصفية وترتيب الأهداف</p>
                <p className="text-xs text-muted-foreground">
                  ركّز على المتأخر أو الأقل تقدمًا أولًا.
                </p>
              </div>
            </div>
            <span className="sf-gold-pill num">
              {visibleActive.length.toLocaleString("ar-EG")} هدف ظاهر
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold">
              <span className="mb-1.5 block text-muted-foreground">الحالة</span>
              <Select
                value={progressFilter}
                onValueChange={(value: ProgressFilter) => setProgressFilter(value)}
              >
                <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الأهداف</SelectItem>
                  <SelectItem value="overdue">بها مهام متأخرة</SelectItem>
                  <SelectItem value="incomplete">غير مكتملة</SelectItem>
                  <SelectItem value="completed">مكتملة بالكامل</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="text-xs font-semibold">
              <span className="mb-1.5 block text-muted-foreground">التصنيف</span>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل التصنيفات</SelectItem>
                  {categories.map(item => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="text-xs font-semibold">
              <span className="mb-1.5 block text-muted-foreground">الفرز</span>
              <Select
                value={progressSort}
                onValueChange={(value: ProgressSort) => setProgressSort(value)}
              >
                <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="progress">الأقل تقدمًا أولًا</SelectItem>
                  <SelectItem value="overdue">الأكثر تأخرًا أولًا</SelectItem>
                  <SelectItem value="due">الأقرب موعدًا أولًا</SelectItem>
                  <SelectItem value="updated">الأحدث تحديثًا أولًا</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>
        </SurfaceCard>

        {/* Active Goals */}
        <section className="space-y-4">
          <SectionHeader
            eyebrow="قيد التنفيذ"
            title="الأهداف النشطة"
            badge={<span className="sf-gold-pill num">{visibleActive.length}</span>}
          />
          {goalsQuery.isLoading ? (
            <GoalSkeletons />
          ) : visibleActive.length ? (
            <div className="space-y-4">
              {visibleActive.map(goal => (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  stages={stagesFor(goal.id)}
                  tasks={allTasks}
                  completing={setStatus.isPending}
                  onComplete={id => setStatus.mutate({ id, status: "completed" })}
                  onEdit={setEditingGoal}
                  onDelete={id => {
                    if (window.confirm("حذف هذا الهدف؟ ستبقى المهام دون ربط به.")) {
                      deleteGoal.mutate({ id });
                    }
                  }}
                />
              ))}
            </div>
          ) : active.length ? (
            <EmptyStateCard
              title="لا توجد أهداف تطابق هذه التصفية"
              description="غيّر الحالة أو التصنيف حتى ترى بقية خطتك."
              icon={<ListTree className="size-6" />}
            />
          ) : (
            <EmptyStateCard
              title="امنح يومك وجهة"
              description="أنشئ هدفًا، ثم اربطه بمهام صغيرة. سيحسب التطبيق نسبة تقدمك تلقائيًا."
              icon={<Target className="size-6" />}
              action={
                <Button
                  onClick={() => setFormOpen(true)}
                  className="sf-btn-gold min-h-[44px] rounded-xl"
                >
                  <Plus className="size-4" />
                  أنشئ أول هدف
                </Button>
              }
            />
          )}
        </section>

        {/* Completed Goals */}
        {completed.length > 0 && (
          <section className="space-y-4 pt-2">
            <SectionHeader
              eyebrow="السجل المنجز"
              title="منجزاتك"
              badge={<StatusBadge status="completed" label={`${completed.length} مكتمل`} size="sm" />}
            />
            <div className="grid gap-3 md:grid-cols-2">
              {completed.map(goal => (
                <SurfaceCard
                  key={goal.id}
                  as="article"
                  padding="md"
                  className="flex items-center gap-4 opacity-85"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]">
                    <CheckCircle2 className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-foreground">{goal.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{goal.category}</p>
                  </div>
                  <span className="num text-sm font-bold text-[var(--sf-state-completed)]">
                    {goalProgress(goal, stagesFor(goal.id), allTasks).progress}%
                  </span>
                </SurfaceCard>
              ))}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

function goalProgress(goal: GoalRecord, stages: GoalRecord[], tasks: TaskRecord[] = []) {
  const goalIds = new Set([goal.id, ...stages.map(stage => stage.id)]);
  const relatedTasks = tasks.length
    ? tasks.filter(task => task.goalId !== null && goalIds.has(task.goalId))
    : [];
  const taskCount =
    relatedTasks.length ||
    (stages.length ? stages.reduce((sum, stage) => sum + stage.taskCount, 0) : goal.taskCount);
  const completedTaskCount = relatedTasks.length
    ? relatedTasks.filter(task => task.status === "done").length
    : stages.length
      ? stages.reduce((sum, stage) => sum + stage.completedTaskCount, 0)
      : goal.completedTaskCount;
  const overdueCount = relatedTasks.filter(
    task => task.status !== "done" && task.dueAt && new Date(task.dueAt).getTime() < Date.now(),
  ).length;
  return {
    taskCount,
    completedTaskCount,
    overdueCount,
    progress: taskCount ? Math.round((completedTaskCount / taskCount) * 100) : 0,
  };
}

function compareGoals(
  first: GoalRecord,
  second: GoalRecord,
  stagesFor: (id: number) => GoalRecord[],
  tasks: TaskRecord[],
  sort: ProgressSort,
) {
  const a = goalProgress(first, stagesFor(first.id), tasks);
  const b = goalProgress(second, stagesFor(second.id), tasks);
  if (sort === "overdue") return b.overdueCount - a.overdueCount || a.progress - b.progress;
  if (sort === "due") {
    return (
      (first.targetDate ? new Date(first.targetDate).getTime() : Number.MAX_SAFE_INTEGER) -
      (second.targetDate ? new Date(second.targetDate).getTime() : Number.MAX_SAFE_INTEGER)
    );
  }
  if (sort === "updated") {
    return new Date(second.updatedAt).getTime() - new Date(first.updatedAt).getTime();
  }
  return a.progress - b.progress;
}

function GoalCard({
  goal,
  stages,
  tasks,
  completing,
  onComplete,
  onEdit,
  onDelete,
}: {
  goal: GoalRecord;
  stages: GoalRecord[];
  tasks: TaskRecord[];
  completing: boolean;
  onComplete: (id: number) => void;
  onEdit: (goal: EditableGoal) => void;
  onDelete: (id: number) => void;
}) {
  const summary = goalProgress(goal, stages, tasks);
  const canComplete = !stages.length || summary.progress === 100;
  const utils = trpc.useUtils();
  const { openTaskDetail } = useShell();
  const [showTaskEntry, setShowTaskEntry] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");

  const addTask = trpc.tasks.create.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.tasks.list.invalidate(),
        utils.goals.list.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      setTaskTitle("");
      setShowTaskEntry(false);
      toast.success("أُضيفت خطوة إلى الهدف.");
    },
    onError: error => toast.error(error.message),
  });

  const toggleTask = trpc.tasks.toggle.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.tasks.list.invalidate(),
        utils.goals.list.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });

  const goalIds = new Set([goal.id, ...stages.map(stage => stage.id)]);
  const relatedTasks = tasks.filter(task => task.goalId !== null && goalIds.has(task.goalId));

  const submitTask = (event: FormEvent) => {
    event.preventDefault();
    if (!taskTitle.trim()) return;
    addTask.mutate({
      title: taskTitle.trim(),
      category: goal.category || "عام",
      priority: "medium",
      goalId: goal.id,
      dueAt: null,
    });
  };

  return (
    <SurfaceCard as="article" variant="elevated" padding="none" className="overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-6">
        <span
          className={cn(
            "flex size-12 shrink-0 items-center justify-center rounded-2xl border",
            goalColorStyle[goal.color] ?? goalColorStyle.gold,
          )}
        >
          <Flag className="size-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-foreground">{goal.title}</h3>
            <Badge variant="secondary" className="rounded-full text-[11px]">
              {goal.kind === "long" ? "طويل المدى" : "قصير المدى"}
            </Badge>
            {summary.overdueCount > 0 && (
              <StatusBadge
                status="blocked"
                label={`${summary.overdueCount} متأخرة`}
                size="sm"
              />
            )}
          </div>
          {goal.description && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-6 text-muted-foreground sm:text-sm">
              {goal.description}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{goal.category}</span>
            <span className="num">
              {summary.completedTaskCount} من {summary.taskCount} مهام
            </span>
            {goal.targetDate && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-3.5 text-[var(--sf-gold)]" />
                ينتهي{" "}
                {new Intl.DateTimeFormat("ar-EG", {
                  day: "numeric",
                  month: "long",
                }).format(new Date(goal.targetDate))}
              </span>
            )}
          </div>
        </div>

        <div className="sm:w-44">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">التقدم</span>
            <span className="num font-bold text-[var(--sf-gold-bright)]">
              {summary.progress}%
            </span>
          </div>
          <Progress value={summary.progress} className="h-2 bg-[var(--sf-bg-base)]" />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            title={!canComplete ? "أكمل مهام المراحل أولًا" : undefined}
            onClick={() => onComplete(goal.id)}
            disabled={completing || !canComplete}
            className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
          >
            إتمام
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(goal)}
            className="size-11 rounded-xl"
            aria-label={`تعديل ${goal.title}`}
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(goal.id)}
            className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
            aria-label={`حذف ${goal.title}`}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {stages.length > 0 && (
        <div className="border-t border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-4 py-4 sm:px-6">
          <div className="mb-3 flex items-center gap-2">
            <ListTree className="size-4 text-[var(--sf-gold)]" />
            <p className="text-sm font-bold">مراحل هذه الخطة</p>
            <span className="text-xs text-muted-foreground">({stages.length} مراحل)</span>
          </div>
          <div className="space-y-2">
            {stages.map((stage, index) => (
              <div
                key={stage.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3 sm:flex-row sm:items-center"
              >
                <span className="num flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-xs font-bold text-[var(--sf-gold-bright)]">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold">{stage.title}</p>
                    {stage.status === "completed" && <StatusBadge status="completed" size="sm" />}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {stage.completedTaskCount} من {stage.taskCount} مهام
                  </p>
                </div>
                <div className="flex items-center gap-3 sm:w-48">
                  <Progress value={stage.progress} className="h-1.5 flex-1 bg-[var(--sf-bg-base)]" />
                  <span className="num text-xs font-bold text-[var(--sf-gold-bright)]">
                    {stage.progress}%
                  </span>
                  {stage.status === "active" && (
                    <Button
                      variant="outline"
                      onClick={() => onComplete(stage.id)}
                      disabled={completing || stage.progress < 100}
                      className="min-h-[44px] rounded-xl text-xs"
                    >
                      إتمام
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-4 py-4 sm:px-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <ListTree className="size-4 text-[var(--sf-gold)]" />
              <p className="text-sm font-bold">خطوات التنفيذ</p>
              <span className="sf-gold-pill num">{relatedTasks.length}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              التقدم يُحسب من المهام المكتملة فعلًا.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowTaskEntry(value => !value)}
            className="min-h-[44px] shrink-0 rounded-xl text-xs font-bold"
          >
            <Plus className="size-4" />
            إضافة خطوة
          </Button>
        </div>

        {showTaskEntry && (
          <form
            onSubmit={submitTask}
            className="mb-3 flex flex-col gap-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] p-3 sm:flex-row"
          >
            <Input
              autoFocus
              value={taskTitle}
              onChange={event => setTaskTitle(event.target.value)}
              placeholder="ما الخطوة التالية لتحقيق الهدف؟"
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--sf-bg-base)]"
            />
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={addTask.isPending || !taskTitle.trim()}
                className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
              >
                {addTask.isPending ? "إضافة..." : "إضافة"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowTaskEntry(false)}
                className="min-h-[44px] rounded-xl text-xs"
              >
                إلغاء
              </Button>
            </div>
          </form>
        )}

        {relatedTasks.length ? (
          <div className="space-y-1.5">
            {relatedTasks.slice(0, 6).map(task => (
              <div
                key={task.id}
                className="flex items-center gap-2.5 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-2.5 py-2"
              >
                <button
                  type="button"
                  onClick={() =>
                    toggleTask.mutate({ id: task.id, done: task.status !== "done" })
                  }
                  disabled={toggleTask.isPending}
                  aria-label={task.status === "done" ? "إعادة فتح المهمة" : "إكمال المهمة"}
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl border transition",
                    task.status === "done"
                      ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]"
                      : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground",
                  )}
                >
                  {task.status === "done" ? (
                    <CheckCircle2 className="size-4" />
                  ) : (
                    <span className="size-2 rounded-full bg-[var(--sf-gold)]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openTaskDetail({
                      taskId: task.id,
                      title: task.title,
                      status: task.status,
                      dueDate: task.dueAt,
                      source: "home",
                    })
                  }
                  className={cn(
                    "min-h-[44px] min-w-0 flex-1 text-right text-sm font-medium",
                    task.status === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {task.title}
                </button>
                <StatusBadge
                  status={task.status === "done" ? "done" : "todo"}
                  size="sm"
                />
              </div>
            ))}
            {relatedTasks.length > 6 && (
              <p className="px-2 pt-1 text-xs text-muted-foreground">
                و{(relatedTasks.length - 6).toLocaleString("ar-EG")} خطوات أخرى ضمن قائمة المهام.
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-3 py-4 text-center text-xs text-muted-foreground">
            أضف أول خطوة ليبدأ قياس تقدم الهدف تلقائيًا.
          </p>
        )}
      </div>
    </SurfaceCard>
  );
}

function GoalEditForm({
  goal,
  onClose,
  onSubmit,
  loading,
}: {
  goal: EditableGoal;
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    title: string;
    description: string | null;
    kind: "short" | "long";
    category: string;
    color: string;
    targetDate: Date | null;
  }) => void;
}) {
  const [title, setTitle] = useState(goal.title);
  const [description, setDescription] = useState(goal.description || "");
  const [kind, setKind] = useState<"short" | "long">(goal.kind);
  const [category, setCategory] = useState(goal.category);
  const [color, setColor] = useState(
    goal.color === "violet"
      ? "charcoal"
      : goal.color === "teal"
        ? "red"
        : goal.color === "sky" || goal.color === "emerald" || goal.color === "amber"
          ? "gold"
          : goal.color,
  );
  const [date, setDate] = useState(
    goal.targetDate ? new Date(goal.targetDate).toISOString().slice(0, 10) : "",
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان الهدف أولًا.");
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      kind,
      category: category.trim() || "شخصي",
      color,
      targetDate: date ? new Date(`${date}T12:00:00`) : null,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">تعديل الهدف</p>
          <h2 className="mt-1 text-base font-bold">حدّث وجهتك وخطتك</h2>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="size-11 rounded-xl"
          aria-label="إغلاق"
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">عنوان الهدف</label>
          <Input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">الوصف</label>
          <Textarea
            value={description}
            onChange={event => setDescription(event.target.value)}
            className="min-h-20 rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">مدى الهدف</label>
          <Select value={kind} onValueChange={(value: "short" | "long") => setKind(value)}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="short">قصير المدى</SelectItem>
              <SelectItem value="long">طويل المدى</SelectItem>
            </SelectContent>
          </Select>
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
          <label className="mb-2 block text-sm font-semibold">اللون</label>
          <Select value={color} onValueChange={setColor}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="red">عنابي داكن</SelectItem>
              <SelectItem value="gold">ذهبي</SelectItem>
              <SelectItem value="charcoal">فحمي</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">التاريخ المستهدف</label>
          <Input
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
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
            حفظ التعديلات
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

type GoalStepDraft = { id: string; title: string; estimatedMinutes: number };

function GoalForm({
  onClose,
  onSubmit,
  loading,
}: {
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    title: string;
    description: string | null;
    kind: "short" | "long";
    category: string;
    color: string;
    targetDate: Date | null;
    initialSteps: { title: string; estimatedMinutes: number }[];
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<"short" | "long">("short");
  const [category, setCategory] = useState("شخصي");
  const [color, setColor] = useState("gold");
  const [date, setDate] = useState("");
  const [initialSteps, setInitialSteps] = useState<GoalStepDraft[]>([]);

  const addStep = () =>
    setInitialSteps(items => [
      ...items,
      {
        id: `goal-step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: "",
        estimatedMinutes: 25,
      },
    ]);

  const patchStep = (id: string, patch: Partial<GoalStepDraft>) =>
    setInitialSteps(items =>
      items.map(item => (item.id === id ? { ...item, ...patch } : item)),
    );

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= initialSteps.length) return;
    setInitialSteps(items => {
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان الهدف أولًا.");
    const steps = initialSteps
      .map(step => ({
        title: step.title.trim(),
        estimatedMinutes: step.estimatedMinutes,
      }))
      .filter(step => step.title.length > 0);
    onSubmit({
      title: title.trim(),
      description: description.trim() || null,
      kind,
      category,
      color,
      targetDate: date ? new Date(`${date}T12:00:00`) : null,
      initialSteps: steps,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">وجهة جديدة</p>
          <h2 className="mt-1 text-base font-bold">أنشئ هدفًا قابلًا للمتابعة</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            أضف الهدف وخطواته من شاشة واحدة، أو ابدأ بالهدف فقط.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl"
          onClick={onClose}
          aria-label="إغلاق"
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">عنوان الهدف</label>
          <Input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="مثال: إنهاء مقرر النحو قبل الامتحان"
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-2 block text-sm font-semibold">
            لماذا يهمك؟ <span className="font-normal text-muted-foreground">اختياري</span>
          </label>
          <Textarea
            value={description}
            onChange={event => setDescription(event.target.value)}
            placeholder="وصف موجز يذكّرك بالنتيجة التي تسعى إليها"
            className="min-h-20 rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">مدى الهدف</label>
          <Select value={kind} onValueChange={(value: "short" | "long") => setKind(value)}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="short">قصير المدى</SelectItem>
              <SelectItem value="long">طويل المدى</SelectItem>
            </SelectContent>
          </Select>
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
          <label className="mb-2 block text-sm font-semibold">اللون</label>
          <Select value={color} onValueChange={setColor}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="gold">ذهبي</SelectItem>
              <SelectItem value="red">عنابي داكن</SelectItem>
              <SelectItem value="charcoal">فحمي</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">تاريخ مستهدف</label>
          <Input
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:col-span-2 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">خطوات التنفيذ الأولية</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                كل خطوة تتحول إلى مهمة مرتبطة بالهدف ويُحسب التقدم من إنجازها الفعلي.
              </p>
            </div>
            <span className="sf-gold-pill num">{initialSteps.length} خطوة</span>
          </div>
          {initialSteps.length > 0 && (
            <div className="mb-3 space-y-2.5">
              {initialSteps.map((step, index) => (
                <div
                  key={step.id}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="num flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-xs font-bold text-[var(--sf-gold-bright)]">
                      {index + 1}
                    </span>
                    <Input
                      value={step.title}
                      onChange={event => patchStep(step.id, { title: event.target.value })}
                      placeholder="ما الخطوة التالية؟"
                      aria-label={`خطوة الهدف ${index + 1}`}
                      className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--sf-bg-base)] text-sm"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <label className="relative w-24">
                      <Input
                        type="number"
                        min={1}
                        max={300}
                        value={step.estimatedMinutes}
                        onChange={event =>
                          patchStep(step.id, {
                            estimatedMinutes: Math.min(
                              300,
                              Math.max(1, Number(event.target.value) || 25),
                            ),
                          })
                        }
                        aria-label={`مدة الخطوة ${index + 1}`}
                        className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] pl-6 text-center text-sm"
                      />
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        د
                      </span>
                    </label>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={index === 0}
                        onClick={() => moveStep(index, -1)}
                        className="size-11 rounded-xl"
                        aria-label="تحريك خطوة لأعلى"
                      >
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={index === initialSteps.length - 1}
                        onClick={() => moveStep(index, 1)}
                        className="size-11 rounded-xl"
                        aria-label="تحريك خطوة لأسفل"
                      >
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          setInitialSteps(items => items.filter(item => item.id !== step.id))
                        }
                        className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                        aria-label="حذف الخطوة"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={initialSteps.length >= 20}
            onClick={addStep}
            className="min-h-[44px] w-full rounded-xl border-dashed"
          >
            <Plus className="size-4" />
            إضافة خطوة إلى الهدف
          </Button>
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
            {loading ? "يُنشأ الهدف..." : "حفظ الهدف"}
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

function GoalSkeletons() {
  return (
    <div className="space-y-3">
      {[0, 1].map(i => (
        <div key={i} className="sf-skeleton-shimmer h-36 w-full" />
      ))}
    </div>
  );
}
