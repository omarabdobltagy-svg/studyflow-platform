import {
  ConfirmationBadge,
  StatusBadge,
  SurfaceCard,
  type CanonicalLessonProgressStatus,
} from "@/components/design-system";
import TaskReviewResourcePanel from "@/components/TaskReviewResourcePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useShell } from "@/contexts/ShellContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  CANONICAL_LESSON_PROGRESS_STATES,
  getCanonicalLessonProgressLabel,
  type CanonicalLessonProgressState,
} from "@shared/sie-lesson-state";
import {
  AlertTriangle,
  BookOpenText,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Circle,
  Clock3,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  MessageCircle,
  Save,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type IncompleteReason =
  | "low_time"
  | "not_understood"
  | "too_much"
  | "other_commitment"
  | "forgot"
  | "other";

const INCOMPLETE_REASON_OPTIONS: Array<{ value: IncompleteReason; label: string }> = [
  { value: "low_time", label: "الوقت المتاح كان قليلًا" },
  { value: "not_understood", label: "المحتوى يحتاج توضيحًا أو مراجعة" },
  { value: "too_much", label: "المهمة كانت أكبر من المتوقع" },
  { value: "other_commitment", label: "ظرف أو التزام آخر" },
  { value: "forgot", label: "فاتني موعدها" },
  { value: "other", label: "سبب آخر" },
];

const NOTE_TEMPLATES: Array<{ value: "review" | "lecture" | "sq3r" | "free"; label: string }> = [
  { value: "review", label: "مراجعة" },
  { value: "lecture", label: "ملخص حصة" },
  { value: "sq3r", label: "SQ3R" },
  { value: "free", label: "ملاحظة عامة" },
];

function formatDateLabel(value?: string | Date | null): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(parsed);
}

export default function CanonicalTaskDetailSheet() {
  const { activeDetail, closeDetail } = useShell();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const taskId = activeDetail
    ? activeDetail.kind === "task"
      ? activeDetail.data.taskId
      : activeDetail.data.linkedTaskId
    : undefined;

  const subjectId = activeDetail?.data.subjectId ?? undefined;
  const branchId = activeDetail?.data.branchId ?? undefined;
  const nodeId = activeDetail?.data.nodeId ?? undefined;
  const hasLessonCoordinates = Boolean(subjectId && branchId && nodeId);

  const tasksQuery = trpc.tasks.list.useQuery(undefined, {
    enabled: Boolean(activeDetail && taskId),
    staleTime: 15_000,
  });

  const progressQuery = trpc.progress.list.useQuery(
    { subjectId },
    {
      enabled: Boolean(activeDetail && hasLessonCoordinates && subjectId),
      staleTime: 15_000,
    },
  );

  const liveTask = useMemo(
    () => (taskId ? tasksQuery.data?.find((item) => item.id === taskId) ?? null : null),
    [tasksQuery.data, taskId],
  );

  const liveProgressRecord = useMemo(() => {
    if (!hasLessonCoordinates || !subjectId || !nodeId) return null;
    return (
      progressQuery.data?.records.find(
        (record) => record.subjectId === subjectId && record.nodeId === nodeId,
      ) ?? null
    );
  }, [hasLessonCoordinates, nodeId, progressQuery.data?.records, subjectId]);

  const initialLessonState: CanonicalLessonProgressState = useMemo(() => {
    if (liveProgressRecord?.state) return liveProgressRecord.state;
    if (activeDetail?.kind === "lesson" && activeDetail.data.state) return activeDetail.data.state;
    if (activeDetail?.kind === "task" && activeDetail.data.lessonState) return activeDetail.data.lessonState;
    return "not_started";
  }, [activeDetail, liveProgressRecord?.state]);

  const [lessonState, setLessonState] = useState<CanonicalLessonProgressState>(initialLessonState);
  const [blockerReason, setBlockerReason] = useState("");
  const [homeworkCompleted, setHomeworkCompleted] = useState(false);
  const [examPassed, setExamPassed] = useState(false);
  const [masteryConfirmed, setMasteryConfirmed] = useState(false);

  const [taskNotesDraft, setTaskNotesDraft] = useState("");
  const [taskPriorityDraft, setTaskPriorityDraft] = useState<"low" | "medium" | "high">("medium");
  const [showIncompleteForm, setShowIncompleteForm] = useState(false);
  const [incompleteReason, setIncompleteReason] = useState<IncompleteReason>("low_time");
  const [incompleteNote, setIncompleteNote] = useState("");

  const [quickNoteTitle, setQuickNoteTitle] = useState("");
  const [quickNoteBody, setQuickNoteBody] = useState("");
  const [quickNoteTemplate, setQuickNoteTemplate] = useState<"review" | "lecture" | "sq3r" | "free">("review");

  const detailIdentity = activeDetail
    ? activeDetail.kind === "task"
      ? `task:${activeDetail.data.taskId ?? activeDetail.data.planTaskId ?? activeDetail.data.title}`
      : `lesson:${activeDetail.data.subjectId}:${activeDetail.data.branchId}:${activeDetail.data.nodeId}`
    : "none";

  useEffect(() => {
    if (!activeDetail) return;
    setShowIncompleteForm(false);
    setIncompleteReason("low_time");
    setIncompleteNote("");

    const baseTitle = activeDetail.kind === "task"
      ? activeDetail.data.title
      : activeDetail.data.lessonTitle;
    setQuickNoteTitle(`ملاحظة: ${baseTitle}`.slice(0, 160));
    setQuickNoteBody("");
    setQuickNoteTemplate("review");

    if (activeDetail.kind === "task") {
      setTaskNotesDraft(activeDetail.data.notes ?? "");
      const p = activeDetail.data.priority;
      setTaskPriorityDraft(p === "high" || p === "low" || p === "medium" ? p : "medium");
    } else {
      setTaskNotesDraft("");
      setTaskPriorityDraft("medium");
    }
  }, [detailIdentity, activeDetail]);

  useEffect(() => {
    if (!liveTask) return;
    setTaskNotesDraft(liveTask.notes ?? "");
    const p = liveTask.priority;
    if (p === "high" || p === "low" || p === "medium") {
      setTaskPriorityDraft(p);
    }
  }, [liveTask?.id, liveTask?.notes, liveTask?.priority]);

  useEffect(() => {
    if (!activeDetail) return;
    setLessonState(initialLessonState);
    if (liveProgressRecord) {
      setBlockerReason(liveProgressRecord.blockerReason ?? "");
      setHomeworkCompleted(Boolean(liveProgressRecord.homeworkCompleted));
      setExamPassed(Boolean(liveProgressRecord.examPassed));
      setMasteryConfirmed(Boolean(liveProgressRecord.masteryConfirmed));
    } else if (activeDetail.kind === "lesson") {
      setBlockerReason(activeDetail.data.blockerReason ?? "");
      setHomeworkCompleted(Boolean(activeDetail.data.homeworkCompleted));
      setExamPassed(Boolean(activeDetail.data.examPassed));
      setMasteryConfirmed(Boolean(activeDetail.data.masteryConfirmed));
    } else {
      setBlockerReason("");
      setHomeworkCompleted(false);
      setExamPassed(false);
      setMasteryConfirmed(false);
    }
  }, [
    activeDetail,
    initialLessonState,
    liveProgressRecord,
  ]);

  const invalidateTaskQueries = async () => {
    await Promise.all([
      utils.tasks.list.invalidate(),
      utils.plans.currentDaily.invalidate(),
      utils.dashboard.summary.invalidate(),
    ]);
  };

  const invalidateLessonQueries = async () => {
    await Promise.all([
      utils.progress.list.invalidate(),
      utils.progress.summary.invalidate(),
      utils.learning.get.invalidate(),
      utils.plans.currentDaily.invalidate(),
      utils.tasks.list.invalidate(),
      utils.dashboard.summary.invalidate(),
    ]);
  };

  const toggleTaskMutation = trpc.tasks.toggle.useMutation({
    onSuccess: async (_res, vars) => {
      await invalidateTaskQueries();
      toast.success(vars.done ? "تم تعليم المهمة كمكتملة." : "تمت إعادة فتح المهمة.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر تحديث حالة المهمة.");
    },
  });

  const updateTaskMutation = trpc.tasks.update.useMutation({
    onSuccess: async () => {
      await invalidateTaskQueries();
      toast.success("تم حفظ تعديلات المهمة.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر حفظ تعديلات المهمة.");
    },
  });

  const reportIncompleteMutation = trpc.tasks.reportNotCompleted.useMutation({
    onSuccess: async () => {
      await invalidateTaskQueries();
      setShowIncompleteForm(false);
      setIncompleteNote("");
      toast.success("تم تسجيل السبب لإعادة جدولة المهمة بواقعية.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر تسجيل سبب عدم الاكتمال.");
    },
  });

  const updateLessonStateMutation = trpc.progress.updateLessonState.useMutation({
    onSuccess: async (updated) => {
      await invalidateLessonQueries();
      const label = updated?.state
        ? getCanonicalLessonProgressLabel(updated.state)
        : getCanonicalLessonProgressLabel(lessonState);
      toast.success(`تم تحديث حالة الدرس إلى «${label}».`);
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر تحديث حالة الدرس.");
    },
  });

  const createNoteMutation = trpc.notes.create.useMutation({
    onSuccess: async () => {
      await utils.notes.list.invalidate();
      setQuickNoteBody("");
      toast.success("تم حفظ الملاحظة في دفترك.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر حفظ الملاحظة.");
    },
  });

  const isTaskDone = useMemo(() => {
    if (liveTask) return liveTask.status === "done";
    if (activeDetail?.kind === "task") {
      return activeDetail.data.status === "done" || activeDetail.data.status === "completed";
    }
    return false;
  }, [activeDetail, liveTask]);

  const title = activeDetail
    ? activeDetail.kind === "task"
      ? liveTask?.title ?? activeDetail.data.title
      : activeDetail.data.lessonTitle
    : "";

  const subjectLabel = activeDetail?.data.subjectName || activeDetail?.data.subjectId || null;
  const branchLabel = activeDetail?.data.branchName || activeDetail?.data.branchId || null;
  const teacherLabel = activeDetail?.data.teacherName || null;
  const confirmationStatus = activeDetail?.data.confirmationStatus;
  const dueDateLabel = activeDetail?.kind === "task"
    ? formatDateLabel(liveTask?.dueAt ?? activeDetail.data.dueDate)
    : null;
  const estimatedMinutes = activeDetail?.kind === "task" ? activeDetail.data.estimatedMinutes : null;
  const description = activeDetail?.kind === "task" ? activeDetail.data.description : null;
  const reviewUrl = activeDetail?.kind === "task" ? activeDetail.data.reviewUrl : null;
  const teacherId = activeDetail?.kind === "lesson" ? activeDetail.data.teacherId ?? undefined : undefined;

  const handleSaveTaskEdits = () => {
    if (!taskId) return;
    const resolvedTitle = liveTask?.title ?? (activeDetail?.kind === "task" ? activeDetail.data.title : title);
    const resolvedCategory = liveTask?.category ?? subjectLabel ?? "دراسة";
    updateTaskMutation.mutate({
      id: taskId,
      title: resolvedTitle || "مهمة دراسية",
      notes: taskNotesDraft.trim() || null,
      category: resolvedCategory,
      priority: taskPriorityDraft,
      dueAt: liveTask?.dueAt ?? (activeDetail?.kind === "task" ? activeDetail.data.dueDate ?? null : null),
      goalId: liveTask?.goalId ?? null,
      bookId: liveTask?.bookId ?? null,
    });
  };

  const handleSaveLessonState = () => {
    if (!subjectId || !branchId || !nodeId) return;
    if (lessonState === "blocked" && !blockerReason.trim()) {
      toast.error("اكتب سبب التوقف أولًا لتظهر خطوة المعالجة بوضوح.");
      return;
    }
    updateLessonStateMutation.mutate({
      subjectId,
      branchId,
      nodeId,
      state: lessonState,
      homeworkCompleted,
      examPassed,
      masteryConfirmed,
      blocked: lessonState === "blocked",
      blockerReason: lessonState === "blocked" ? blockerReason.trim() : null,
      awaitingHomework: lessonState === "awaiting_homework",
      awaitingExam: lessonState === "awaiting_exam",
      source: "canonical_detail_sheet",
    });
  };

  const handleCreateNote = () => {
    const body = quickNoteBody.trim();
    if (!body) {
      toast.error("اكتب محتوى الملاحظة أولًا.");
      return;
    }
    const tags = [subjectLabel, branchLabel].filter(Boolean).join("، ");
    createNoteMutation.mutate({
      title: (quickNoteTitle.trim() || title || "ملاحظة دراسية").slice(0, 180),
      content: body,
      template: quickNoteTemplate,
      tags: tags.slice(0, 320),
      taskId: taskId ?? null,
    });
  };

  const navigateAndClose = (path: string) => {
    closeDetail();
    setLocation(path);
  };

  return (
    <DialogPrimitive.Root
      open={Boolean(activeDetail)}
      onOpenChange={(open) => {
        if (!open) closeDetail();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-[120] overflow-hidden bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          style={{ overscrollBehavior: "contain" }}
        />
        <DialogPrimitive.Content
          data-testid="canonical-task-detail-sheet"
          dir="rtl"
          style={{ overscrollBehavior: "contain" }}
          className={cn(
            "fixed z-[125] flex flex-col overflow-hidden border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-primary)] shadow-[var(--sf-shadow-raised)] outline-none",
            "inset-x-0 bottom-0 max-h-[90dvh] w-full rounded-t-3xl",
            "sm:inset-y-0 sm:left-0 sm:right-auto sm:bottom-auto sm:h-dvh sm:max-h-dvh sm:w-[min(100vw,540px)] sm:rounded-none sm:rounded-r-3xl sm:border-r sm:border-l-0",
          )}
        >
          {activeDetail ? (
            <>
              {/* Sticky Sheet Header */}
              <header className="flex items-start justify-between gap-3 border-b border-[var(--sf-border-subtle)] bg-[var(--sf-bg-glass-strong)] px-4 py-4 sm:px-6">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="sf-gold-pill">
                      {activeDetail.kind === "lesson" ? "تفاصيل الدرس" : "تفاصيل المهمة"}
                    </span>
                    {hasLessonCoordinates ? (
                      <StatusBadge
                        status={lessonState as CanonicalLessonProgressStatus}
                        size="sm"
                      />
                    ) : null}
                    {activeDetail.kind === "task" ? (
                      <StatusBadge status={isTaskDone ? "done" : "todo"} size="sm" />
                    ) : null}
                    {confirmationStatus ? (
                      <ConfirmationBadge status={confirmationStatus} size="sm" />
                    ) : null}
                  </div>

                  <DialogPrimitive.Title className="text-base font-extrabold leading-snug text-[var(--sf-ink-primary)] sm:text-lg">
                    {title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    لوحة موحدة لمتابعة حالة المهمة أو الدرس والملاحظات ومصادر المراجعة.
                  </DialogPrimitive.Description>

                  {/* Metadata Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--sf-ink-secondary)]">
                    {subjectLabel ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 py-1">
                        <BookOpenText className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                        <span>{subjectLabel}</span>
                      </span>
                    ) : null}
                    {branchLabel ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 py-1">
                        <Layers className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                        <span>{branchLabel}</span>
                      </span>
                    ) : null}
                    {teacherLabel ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] px-2.5 py-1 text-[var(--sf-ink-primary)]">
                        <UserCheck className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                        <span>{teacherLabel}</span>
                      </span>
                    ) : null}
                    {dueDateLabel ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 py-1">
                        <CalendarClock className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                        <span>{dueDateLabel}</span>
                      </span>
                    ) : null}
                    {typeof estimatedMinutes === "number" && estimatedMinutes > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 py-1">
                        <Clock3 className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                        <span className="num">{estimatedMinutes}</span>
                        <span>دقيقة</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={closeDetail}
                  aria-label="إغلاق التفاصيل"
                  className="min-h-11 min-w-11 shrink-0 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)] hover:border-[var(--sf-gold-border)]"
                >
                  <X className="size-4" />
                </Button>
              </header>

              {/* Scrollable Sheet Body */}
              <div
                className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6"
                style={{ overscrollBehavior: "contain" }}
              >
                {description ? (
                  <SurfaceCard variant="subtle" padding="sm">
                    <p className="text-xs font-bold text-[var(--sf-gold)]">تفاصيل الخطوة</p>
                    <p className="mt-1.5 text-sm leading-7 text-[var(--sf-ink-secondary)]">
                      {description}
                    </p>
                  </SurfaceCard>
                ) : null}

                {/* Task Actions */}
                {taskId ? (
                  <SurfaceCard variant="default" padding="md" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="eyebrow">إجراءات المهمة</p>
                        <h2 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                          التنفيذ والتعديل السريع
                        </h2>
                      </div>
                      <Button
                        type="button"
                        disabled={toggleTaskMutation.isPending}
                        onClick={() => toggleTaskMutation.mutate({ id: taskId, done: !isTaskDone })}
                        className={cn(
                          "min-h-11 gap-2 rounded-xl px-4 text-xs font-bold",
                          isTaskDone ? "sf-btn-wine" : "sf-btn-gold",
                        )}
                      >
                        {toggleTaskMutation.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : isTaskDone ? (
                          <CheckCircle2 className="size-4" />
                        ) : (
                          <Circle className="size-4" />
                        )}
                        <span>{isTaskDone ? "تمت — إعادة فتح" : "تعليم كمكتملة"}</span>
                      </Button>
                    </div>

                    <div className="grid gap-3 pt-1">
                      <div className="grid gap-1.5">
                        <Label htmlFor="canonical-task-priority" className="text-xs">
                          الأولوية
                        </Label>
                        <select
                          id="canonical-task-priority"
                          value={taskPriorityDraft}
                          onChange={(event) =>
                            setTaskPriorityDraft(event.target.value as "low" | "medium" | "high")
                          }
                          className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--sf-bg-base)] px-3 text-sm text-[var(--sf-ink-primary)]"
                        >
                          <option value="high">أولوية عالية</option>
                          <option value="medium">أولوية متوسطة</option>
                          <option value="low">أولوية منخفضة</option>
                        </select>
                      </div>

                      <div className="grid gap-1.5">
                        <Label htmlFor="canonical-task-notes" className="text-xs">
                          ملاحظات المهمة
                        </Label>
                        <Textarea
                          id="canonical-task-notes"
                          rows={3}
                          value={taskNotesDraft}
                          onChange={(event) => setTaskNotesDraft(event.target.value)}
                          placeholder="أضف رقم صفحة أو نقطة مهمة تذكرك عند المذاكرة..."
                          className="min-h-[84px] rounded-xl border-[var(--input)] bg-[var(--sf-bg-base)] text-sm text-[var(--sf-ink-primary)]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={updateTaskMutation.isPending}
                          onClick={handleSaveTaskEdits}
                          className="min-h-11 flex-1 gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] hover:bg-[var(--sf-gold-subtle)]"
                        >
                          {updateTaskMutation.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Save className="size-4" />
                          )}
                          <span>حفظ التعديل</span>
                        </Button>

                        {!isTaskDone ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowIncompleteForm((value) => !value)}
                            className="min-h-11 gap-2 rounded-xl border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)] text-[var(--sf-state-warning)]"
                          >
                            <AlertTriangle className="size-4" />
                            <span>لم تكتمل؟</span>
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {showIncompleteForm && !isTaskDone ? (
                      <div className="space-y-3 rounded-xl border border-[var(--sf-state-warning-border)] bg-[var(--sf-bg-base)] p-3">
                        <p className="text-xs font-bold text-[var(--sf-state-warning)]">
                          سجّل سبب عدم الاكتمال ليُراعي المخطط وقتك القادم
                        </p>
                        <div className="grid gap-1.5">
                          <Label htmlFor="canonical-incomplete-reason" className="text-xs">
                            السبب
                          </Label>
                          <select
                            id="canonical-incomplete-reason"
                            value={incompleteReason}
                            onChange={(event) =>
                              setIncompleteReason(event.target.value as IncompleteReason)
                            }
                            className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--sf-bg-elevated)] px-3 text-sm text-[var(--sf-ink-primary)]"
                          >
                            {INCOMPLETE_REASON_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid gap-1.5">
                          <Label htmlFor="canonical-incomplete-note" className="text-xs">
                            تفصيل إضافي (اختياري)
                          </Label>
                          <Input
                            id="canonical-incomplete-note"
                            value={incompleteNote}
                            onChange={(event) => setIncompleteNote(event.target.value)}
                            placeholder="مثلاً: توقفت عند التمرين الرابع"
                            maxLength={500}
                            className="min-h-11 rounded-xl border-[var(--input)] bg-[var(--sf-bg-elevated)] text-sm"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            disabled={reportIncompleteMutation.isPending}
                            onClick={() =>
                              reportIncompleteMutation.mutate({
                                id: taskId,
                                reason: incompleteReason,
                                note: incompleteNote.trim() || undefined,
                              })
                            }
                            className="sf-btn-wine min-h-11 flex-1 rounded-xl text-xs"
                          >
                            {reportIncompleteMutation.isPending ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              "تسجيل السبب"
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setShowIncompleteForm(false)}
                            className="min-h-11 rounded-xl text-xs"
                          >
                            إلغاء
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </SurfaceCard>
                ) : null}

                {/* 7-State Lesson Progress Section */}
                {hasLessonCoordinates ? (
                  <SurfaceCard variant="gold" padding="md" className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="eyebrow">نموذج التقدم السباعي</p>
                        <h2 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                          حالة الدرس في المنهج
                        </h2>
                      </div>
                      <StatusBadge
                        status={lessonState as CanonicalLessonProgressStatus}
                        size="sm"
                      />
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="حالة تقدم الدرس"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                    >
                      {CANONICAL_LESSON_PROGRESS_STATES.map((stateOption) => {
                        const selected = lessonState === stateOption;
                        return (
                          <button
                            key={stateOption}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => setLessonState(stateOption)}
                            className={cn(
                              "flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-bold transition-colors",
                              selected
                                ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                                : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)] hover:text-[var(--sf-ink-primary)]",
                            )}
                          >
                            <span className="truncate">
                              {getCanonicalLessonProgressLabel(stateOption)}
                            </span>
                            {selected ? (
                              <CheckCircle2 className="size-3.5 shrink-0 text-[var(--sf-gold)]" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    {lessonState === "blocked" ? (
                      <div className="grid gap-1.5">
                        <Label htmlFor="canonical-blocker-reason" className="text-xs text-[var(--sf-state-danger)]">
                          سبب التوقف أو العائق
                        </Label>
                        <Input
                          id="canonical-blocker-reason"
                          value={blockerReason}
                          onChange={(event) => setBlockerReason(event.target.value)}
                          placeholder="مثال: لم أفهم قاعدة الإعراب أو بانتظار حل الواجب"
                          maxLength={400}
                          className="min-h-11 rounded-xl border-[var(--sf-state-danger-border)] bg-[var(--sf-bg-base)] text-sm"
                        />
                      </div>
                    ) : null}

                    {/* Homework / Exam / Mastery Toggles */}
                    <div className="grid gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3">
                      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-3 text-xs font-semibold text-[var(--sf-ink-primary)]">
                        <span>تم حل الواجب المطلوب</span>
                        <Switch
                          checked={homeworkCompleted}
                          onCheckedChange={setHomeworkCompleted}
                          aria-label="تم حل الواجب المطلوب"
                        />
                      </label>
                      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-3 text-xs font-semibold text-[var(--sf-ink-primary)]">
                        <span>تم اجتياز اختبار الحصة / الدرس</span>
                        <Switch
                          checked={examPassed}
                          onCheckedChange={setExamPassed}
                          aria-label="تم اجتياز اختبار الحصة"
                        />
                      </label>
                      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-3 text-xs font-semibold text-[var(--sf-ink-primary)]">
                        <span>إتقان مؤكد بعد المراجعة والتطبيق</span>
                        <Switch
                          checked={masteryConfirmed}
                          onCheckedChange={setMasteryConfirmed}
                          aria-label="إتقان مؤكد"
                        />
                      </label>
                    </div>

                    <Button
                      type="button"
                      disabled={updateLessonStateMutation.isPending}
                      onClick={handleSaveLessonState}
                      className="sf-btn-gold min-h-11 w-full rounded-xl"
                    >
                      {updateLessonStateMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <GraduationCap className="size-4" />
                      )}
                      <span>حفظ حالة الدرس</span>
                    </Button>
                  </SurfaceCard>
                ) : null}

                {/* Embedded Teacher Review Resource Panel */}
                {(reviewUrl && reviewUrl.startsWith("https://")) || hasLessonCoordinates ? (
                  <SurfaceCard variant="subtle" padding="sm">
                    <TaskReviewResourcePanel
                      resource={
                        reviewUrl && reviewUrl.startsWith("https://")
                          ? {
                              title,
                              url: reviewUrl,
                              teacherName: teacherLabel ?? undefined,
                              reason: "مصدر مراجعة مرتبط بهذه المهمة",
                            }
                          : undefined
                      }
                      subjectId={subjectId}
                      branchId={branchId}
                      nodeId={nodeId}
                      teacherId={teacherId}
                    />
                  </SurfaceCard>
                ) : null}

                {/* Quick Structured Note */}
                <SurfaceCard variant="default" padding="md" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="eyebrow">دفتر الملاحظات</p>
                      <h2 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                        تدوين ملاحظة منظمة
                      </h2>
                    </div>
                    <FileText className="size-4 text-[var(--sf-gold)]" aria-hidden="true" />
                  </div>

                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="قالب الملاحظة">
                    {NOTE_TEMPLATES.map((tpl) => {
                      const active = quickNoteTemplate === tpl.value;
                      return (
                        <button
                          key={tpl.value}
                          type="button"
                          data-compact="true"
                          onClick={() => setQuickNoteTemplate(tpl.value)}
                          className={cn(
                            "min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                            active
                              ? "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                              : "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]",
                          )}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="canonical-note-title" className="text-xs">
                      عنوان الملاحظة
                    </Label>
                    <Input
                      id="canonical-note-title"
                      value={quickNoteTitle}
                      onChange={(event) => setQuickNoteTitle(event.target.value)}
                      maxLength={180}
                      className="min-h-11 rounded-xl border-[var(--input)] bg-[var(--sf-bg-base)] text-sm"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="canonical-note-body" className="text-xs">
                      الملخص أو النقاط المهمة
                    </Label>
                    <Textarea
                      id="canonical-note-body"
                      rows={3}
                      value={quickNoteBody}
                      onChange={(event) => setQuickNoteBody(event.target.value)}
                      placeholder="سجّل الفكرة الأساسية، القانون، أو الأسئلة التي تحتاج مراجعة..."
                      className="min-h-[84px] rounded-xl border-[var(--input)] bg-[var(--sf-bg-base)] text-sm"
                    />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={createNoteMutation.isPending || !quickNoteBody.trim()}
                    onClick={handleCreateNote}
                    className="min-h-11 w-full gap-2 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)] hover:border-[var(--sf-gold-border)]"
                  >
                    {createNoteMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Sparkles className="size-4 text-[var(--sf-gold)]" />
                    )}
                    <span>حفظ الملاحظة</span>
                  </Button>
                </SurfaceCard>

                {/* Deep Links */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigateAndClose("/study")}
                    className="min-h-11 justify-center gap-2 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-xs font-bold"
                  >
                    <BookOpenText className="size-4 text-[var(--sf-gold)]" />
                    <span>صفحة المذاكرة</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigateAndClose("/planner")}
                    className="min-h-11 justify-center gap-2 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-xs font-bold"
                  >
                    <CalendarRange className="size-4 text-[var(--sf-gold)]" />
                    <span>المخطط الذكي</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigateAndClose("/assistant")}
                    className="min-h-11 justify-center gap-2 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-xs font-bold"
                  >
                    <MessageCircle className="size-4 text-[var(--sf-gold)]" />
                    <span>اسأل المساعد</span>
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
