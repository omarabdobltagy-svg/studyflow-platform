import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  getSIECheckpointBranches,
  getSIEStudentVisibleBranches,
  getSIESubject,
} from "@shared/sie-catalog";
import {
  BookMarked,
  BookOpenText,
  Check,
  CircleHelp,
  Eye,
  Mic2,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

const steps = [
  {
    id: "survey",
    title: "المسح",
    hint: "تصفّح عنوان الدرس وعناوينه الفرعية وأفكاره الرئيسية قبل القراءة.",
    icon: Eye,
  },
  {
    id: "question",
    title: "التساؤل",
    hint: "حوّل العناوين إلى أسئلة واضحة تريد الوصول إلى إجاباتها.",
    icon: CircleHelp,
  },
  {
    id: "read",
    title: "القراءة والفهم",
    hint: "اقرأ بتركيز، وابحث عن إجابات أسئلتك داخل المحتوى.",
    icon: BookOpenText,
  },
  {
    id: "recite",
    title: "التسميع",
    hint: "استرجع الأفكار من ذاكرتك دون النظر إلى المصدر.",
    icon: Mic2,
  },
  {
    id: "review",
    title: "المراجعة",
    hint: "راجع إجاباتك وثبّت النقاط التي تحتاج إلى تكرار لاحق.",
    icon: RefreshCcw,
  },
] as const;

type StepId = (typeof steps)[number]["id"];
type WorkspaceTab = "curriculum" | "books" | "notes";
type NoteTemplate = "free" | "lecture" | "sq3r" | "review";

type LessonProgress = {
  completedSteps?: StepId[];
  difficulty?: "unknown" | "easy" | "medium" | "hard";
  notes?: string;
  updatedAt?: string;
};
type ChoiceOption = { value: string; label: string; description?: string };

const TEMPLATE_LABELS: Record<NoteTemplate, string> = {
  free: "ملاحظة حرة",
  lecture: "تلخيص محاضرة",
  sq3r: "جلسة SQ3R",
  review: "نقاط مراجعة",
};

function normalizeSearch(value: string) {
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

function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Cairo",
  }).format(date);
}

function SearchableChoices({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ChoiceOption[];
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = normalizeSearch(query);
  const visibleOptions = normalizedQuery
    ? options.filter((option) =>
        normalizeSearch(option.label + " " + (option.description || "")).includes(
          normalizedQuery,
        ),
      )
    : options;

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--sf-ink-muted)]" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={"ابحث في " + label + "..."}
          aria-label={"البحث في " + label}
          className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] pr-9 pl-10"
        />
        {query && (
          <button
            type="button"
            aria-label="مسح البحث"
            onClick={() => setQuery("")}
            className="absolute left-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--sf-ink-muted)] hover:bg-[var(--sf-bg-surface)]"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <div className="grid max-h-[380px] gap-2 overflow-y-auto overscroll-contain pl-1 sm:grid-cols-2">
        {visibleOptions.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex min-h-[56px] min-w-0 items-center justify-between gap-3 rounded-xl border p-3 text-right transition",
                selected
                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] hover:border-[var(--sf-gold-border)]",
              )}
            >
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold leading-6 text-[var(--sf-ink-primary)]">
                  {option.label}
                </span>
                {option.description && (
                  <span className="mt-0.5 block text-[11px] leading-5 text-[var(--sf-ink-muted)]">
                    {option.description}
                  </span>
                )}
              </span>
              {selected && <Check className="size-4 shrink-0 text-[var(--sf-gold-bright)]" />}
            </button>
          );
        })}
      </div>
      {!visibleOptions.length && (
        <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] p-4 text-center text-xs text-[var(--sf-ink-muted)]">
          لا توجد نتيجة مطابقة.
        </p>
      )}
    </div>
  );
}

export default function SQ3R() {
  const utils = trpc.useUtils();
  const profile = trpc.studentProfile.get.useQuery();
  const booksQuery = trpc.books.list.useQuery();
  const activeSessionQuery = trpc.study.activeSession.useQuery();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("curriculum");

  // Curriculum SQ3R state
  const selection = (profile.data?.selection || {}) as Record<string, any>;
  const subjects = profile.data?.subjectIds || [];
  const sq3rMap = (selection.sq3rProgress ??
    selection.subjectLessonProgress ??
    {}) as Record<string, Record<string, LessonProgress>>;

  const initialParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [subjectId, setSubjectId] = useState(initialParams?.get("subject") || "");
  const [branchId, setBranchId] = useState(initialParams?.get("branch") || "");
  const [lessonId, setLessonId] = useState(initialParams?.get("lesson") || "");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [completedSteps, setCompletedSteps] = useState<StepId[]>([]);
  const [difficulty, setDifficulty] = useState<"unknown" | "easy" | "medium" | "hard">("unknown");
  const [notes, setNotes] = useState("");

  // Book SQ3R reading session state
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [sessionStep, setSessionStep] = useState<StepId>("survey");
  const [sessionNotes, setSessionNotes] = useState("");

  // Structured Notes CRUD state
  const [noteTemplateFilter, setNoteTemplateFilter] = useState<NoteTemplate | "all">("all");
  const [noteSearch, setNoteSearch] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteTemplate, setNoteTemplate] = useState<NoteTemplate>("sq3r");
  const [noteTags, setNoteTags] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [notePinned, setNotePinned] = useState(false);
  const [noteBookId, setNoteBookId] = useState<number | null>(null);

  const notesQuery = trpc.notes.list.useQuery({
    template: noteTemplateFilter === "all" ? undefined : noteTemplateFilter,
    search: noteSearch.trim() || undefined,
    limit: 100,
  });

  const allBranches = useMemo(() => getSIECheckpointBranches(subjectId), [subjectId]);
  const branches = useMemo(() => getSIEStudentVisibleBranches(subjectId), [subjectId]);
  const currentBranch = allBranches.find((b) => b.branchId === branchId) ?? branches[0];
  const branchChoices = currentBranch?.choices ?? [];
  const currentBranchId = currentBranch?.branchId ?? "";
  const subjectRecords = sq3rMap[subjectId] || {};
  const currentProgress = subjectRecords[lessonId];
  const selectedLesson = branchChoices.find((item) => item.nodeId === lessonId);
  const subjectName = getSIESubject(subjectId)?.nameAr || subjectId;
  const visibleSubjects = subjects.filter((id) =>
    normalizeSearch(getSIESubject(id)?.nameAr || id).includes(normalizeSearch(subjectSearch)),
  );
  const lessonOptions = branchChoices.map((lesson, index) => ({
    value: lesson.nodeId,
    label: lesson.title,
    description: lesson.lessonNumber
      ? (lesson.unitTitle ? lesson.unitTitle + " · " : "") + "الدرس " + lesson.lessonNumber
      : lesson.unitTitle || "درس " + (index + 1),
  }));

  useEffect(() => {
    if (!subjectId && subjects.length) setSubjectId(subjects[0]);
  }, [subjectId, subjects]);

  useEffect(() => {
    if (!branches.length) {
      setBranchId("");
      return;
    }
    if (!allBranches.some((b) => b.branchId === branchId)) {
      setBranchId(branches[0].branchId);
    }
  }, [subjectId, branches, allBranches, branchId]);

  useEffect(() => {
    if (!branchChoices.length) {
      setLessonId("");
      return;
    }
    if (!branchChoices.some((lesson) => lesson.nodeId === lessonId)) {
      setLessonId("");
    }
  }, [subjectId, currentBranchId, branchChoices, lessonId]);

  useEffect(() => {
    setCompletedSteps(currentProgress?.completedSteps || []);
    setDifficulty(currentProgress?.difficulty || "unknown");
    setNotes(currentProgress?.notes || "");
  }, [subjectId, lessonId, currentProgress?.updatedAt]);

  useEffect(() => {
    const books = booksQuery.data ?? [];
    if (!selectedBookId && books.length > 0) {
      setSelectedBookId(books[0].id);
    }
  }, [booksQuery.data, selectedBookId]);

  const saveSQ3R = trpc.study.saveSubjectLessonProgress.useMutation({
    onSuccess: async () => {
      await utils.studentProfile.get.invalidate();
      toast.success("تم حفظ تقدم جلسة SQ3R.");
    },
    onError: (error) => toast.error(error.message || "تعذّر حفظ جلسة SQ3R."),
  });

  const startBookSession = trpc.study.startSession.useMutation({
    onSuccess: async () => {
      await utils.study.activeSession.invalidate();
      toast.success("بدأت جلسة قراءة SQ3R للكتاب.");
    },
    onError: (error) => toast.error(error.message || "تعذّر بدء الجلسة."),
  });

  const finishBookSession = trpc.study.finishSession.useMutation({
    onSuccess: async (res) => {
      await Promise.all([
        utils.study.activeSession.invalidate(),
        utils.books.list.invalidate(),
      ]);
      setSessionNotes("");
      const mins = Math.max(1, Math.round((res?.durationSeconds ?? 0) / 60));
      toast.success(`أُنهيت الجلسة (${mins} دقيقة تقريبًا).`);
    },
    onError: (error) => toast.error(error.message || "تعذّر إنهاء الجلسة."),
  });

  const completeBookStep = trpc.study.completeStep.useMutation({
    onSuccess: async () => {
      await utils.books.list.invalidate();
      toast.success("تم تسجيل خطوة SQ3R للكتاب.");
    },
    onError: (error) => toast.error(error.message || "تعذّر تسجيل الخطوة."),
  });

  const createNote = trpc.notes.create.useMutation({
    onSuccess: async () => {
      await utils.notes.list.invalidate();
      resetNoteForm();
      toast.success("تم حفظ الملاحظة الدراسية.");
    },
    onError: (error) => toast.error(error.message || "تعذّر حفظ الملاحظة."),
  });

  const updateNote = trpc.notes.update.useMutation({
    onSuccess: async () => {
      await utils.notes.list.invalidate();
      resetNoteForm();
      toast.success("تم تحديث الملاحظة.");
    },
    onError: (error) => toast.error(error.message || "تعذّر تحديث الملاحظة."),
  });

  const deleteNote = trpc.notes.delete.useMutation({
    onSuccess: async () => {
      await utils.notes.list.invalidate();
      toast.success("تم حذف الملاحظة.");
    },
    onError: (error) => toast.error(error.message || "تعذّر حذف الملاحظة."),
  });

  const togglePinNote = trpc.notes.togglePin.useMutation({
    onSuccess: async () => {
      await utils.notes.list.invalidate();
    },
    onError: (error) => toast.error(error.message || "تعذّر تغيير التثبيت."),
  });

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteTitle("");
    setNoteTemplate("sq3r");
    setNoteTags("");
    setNoteContent("");
    setNotePinned(false);
    setNoteBookId(null);
  };

  const handleNoteSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!noteTitle.trim()) {
      toast.error("اكتب عنوان الملاحظة.");
      return;
    }
    if (editingNoteId) {
      updateNote.mutate({
        noteId: editingNoteId,
        title: noteTitle.trim(),
        content: noteContent,
        template: noteTemplate,
        tags: noteTags.trim(),
        isPinned: notePinned,
        bookId: noteBookId,
      });
    } else {
      createNote.mutate({
        title: noteTitle.trim(),
        content: noteContent,
        template: noteTemplate,
        tags: noteTags.trim(),
        isPinned: notePinned,
        bookId: noteBookId,
      });
    }
  };

  const updateProgress = (
    nextSteps: StepId[],
    nextDifficulty = difficulty,
    nextNotes = notes,
  ) => {
    if (!subjectId || !lessonId) return;
    setCompletedSteps(nextSteps);
    setDifficulty(nextDifficulty);
    setNotes(nextNotes);
    saveSQ3R.mutate({
      subjectId,
      lessonId,
      completedSteps: nextSteps,
      difficulty: nextDifficulty,
      notes: nextNotes,
    });
  };

  const completion = Math.round((completedSteps.length / steps.length) * 100);
  const activeSession = activeSessionQuery.data;
  const books = booksQuery.data ?? [];
  const studyNotes = notesQuery.data ?? [];

  return (
    <DashboardLayout
      title="جلسات SQ3R ودفتر الملاحظات"
      description="تدرّب على فهم الدروس والكتب بمنهجية المسح والتساؤل والقراءة والتسميع والمراجعة، مع دفتر ملاحظات منظّم ومفهرس."
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-8">
        {/* Top Metrics + Tab Switch */}
        <GlassPanel intensity="strong" accent="gold" padding="md" className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MetricTile
              label="تقدم الدرس المختار"
              value={`${completion}%`}
              hint={`${completedSteps.length} من 5 خطوات`}
              icon={<Sparkles className="size-4" />}
              tone="gold"
            />
            <MetricTile
              label="جلسة قراءة الكتب"
              value={activeSession ? "نشطة" : "جاهزة"}
              hint={
                activeSession
                  ? `خطوة: ${steps.find((s) => s.id === activeSession.step)?.title ?? activeSession.step}`
                  : "ابدأ جلسة موقوتة لأي كتاب"
              }
              icon={<BookMarked className="size-4" />}
              tone={activeSession ? "completed" : "default"}
            />
            <MetricTile
              label="الملاحظات المنظّمة"
              value={studyNotes.length}
              hint={`${studyNotes.filter((n) => n.isPinned).length} مثبتة`}
              icon={<NotebookPen className="size-4" />}
              tone="wine"
            />
          </div>

          <div role="tablist" aria-label="أقسام SQ3R" className="flex flex-wrap gap-2">
            {(
              [
                ["curriculum", "منهجية SQ3R على الدروس"],
                ["books", "جلسات القراءة للكتب"],
                ["notes", `دفتر الملاحظات (${studyNotes.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={cn(
                  "min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold transition",
                  activeTab === key
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </GlassPanel>

        {/* Tab 1: Curriculum Lesson SQ3R */}
        {activeTab === "curriculum" && (
          <div className="space-y-5">
            <SurfaceCard variant="default" padding="lg" className="space-y-5">
              <SectionHeader
                eyebrow="اختيار الدرس"
                title="المادة الدراسية والدرس"
                description="حدد المادة والفرع والدرس لتطبيق خطوات SQ3R الخمس بشكل مستقل دون تعديل حالة المنهج الرئيسية."
              />

              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--sf-ink-secondary)]">المادة</p>
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--sf-ink-muted)]" />
                  <Input
                    value={subjectSearch}
                    onChange={(event) => setSubjectSearch(event.target.value)}
                    placeholder="ابحث عن مادة..."
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] pr-9 pl-10"
                  />
                  {subjectSearch && (
                    <button
                      type="button"
                      aria-label="مسح البحث"
                      onClick={() => setSubjectSearch("")}
                      className="absolute left-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--sf-ink-muted)]"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {visibleSubjects.map((id) => {
                    const active = id === subjectId;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSubjectId(id);
                          setBranchId("");
                          setLessonId("");
                        }}
                        className={cn(
                          "min-h-[48px] rounded-xl border px-3 py-2.5 text-xs font-bold transition sm:text-sm",
                          active
                            ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                            : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)] hover:border-[var(--sf-gold-border)]",
                        )}
                      >
                        {getSIESubject(id)?.nameAr || id}
                      </button>
                    );
                  })}
                </div>
                {!visibleSubjects.length && (
                  <p className="text-xs text-[var(--sf-ink-muted)]">لا توجد مادة مطابقة.</p>
                )}
              </div>

              {branches.length > 1 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--sf-ink-secondary)]">فرع المنهج</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {branches.map((branch) => {
                      const active = branch.branchId === currentBranchId;
                      return (
                        <button
                          key={branch.branchId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setBranchId(branch.branchId);
                            setLessonId("");
                          }}
                          className={cn(
                            "min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition",
                            active
                              ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                              : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                          )}
                        >
                          {branch.branchTitle}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {branchChoices.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--sf-ink-secondary)]">الدرس</p>
                  <SearchableChoices
                    label="الدروس"
                    value={lessonId}
                    onChange={setLessonId}
                    options={lessonOptions}
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] p-4 text-xs text-[var(--sf-ink-muted)]">
                  فهرس الدروس غير متاح لهذا الفرع حاليًا.
                </p>
              )}
            </SurfaceCard>

            {selectedLesson ? (
              <>
                <GlassPanel accent="gold" padding="lg" className="space-y-3">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--sf-gold)]">
                        {subjectName} · {selectedLesson.unitTitle}
                      </p>
                      <h2 className="mt-1 text-xl font-extrabold text-[var(--sf-ink-primary)]">
                        {selectedLesson.title}
                      </h2>
                      <p className="mt-1 text-xs text-[var(--sf-ink-secondary)]">
                        تقدمك الشخصي في خطوات SQ3R لهذا الدرس.
                      </p>
                    </div>
                    <div className="shrink-0 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] px-4 py-3 text-center">
                      <p className="num text-2xl font-bold text-[var(--sf-gold-bright)]">
                        {completion}%
                      </p>
                      <p className="text-[11px] text-[var(--sf-ink-muted)]">
                        {completedSteps.length} من 5 خطوات
                      </p>
                    </div>
                  </div>
                  <Progress value={completion} className="h-2 bg-[var(--sf-bg-base)]" />
                </GlassPanel>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                  <div className="space-y-3">
                    {steps.map((step, index) => {
                      const Icon = step.icon;
                      const done = completedSteps.includes(step.id);
                      return (
                        <button
                          type="button"
                          key={step.id}
                          aria-pressed={done}
                          onClick={() =>
                            updateProgress(
                              done
                                ? completedSteps.filter((item) => item !== step.id)
                                : [...completedSteps, step.id],
                            )
                          }
                          disabled={saveSQ3R.isPending}
                          className={cn(
                            "sf-card flex min-h-[72px] w-full items-center gap-3.5 p-4 text-right transition",
                            done
                              ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)]"
                              : "hover:border-[var(--sf-gold-border)]",
                          )}
                        >
                          <span
                            className={cn(
                              "num flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold",
                              done
                                ? "bg-[var(--sf-state-completed)] text-[#0B0B0D]"
                                : "bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]",
                            )}
                          >
                            {done ? <Check className="size-4" /> : index + 1}
                          </span>
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                            <Icon className="size-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-[var(--sf-ink-primary)]">
                              {step.title}
                            </span>
                            <span className="mt-0.5 block text-xs leading-6 text-[var(--sf-ink-secondary)]">
                              {step.hint}
                            </span>
                          </span>
                          <StatusBadge
                            status={done ? "completed" : "queued"}
                            size="sm"
                            label={done ? "تمت" : "تسجيل"}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <SurfaceCard as="aside" variant="elevated" padding="lg" className="h-fit space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                        تقييم صعوبة الدرس
                      </h3>
                      <p className="mt-1 text-xs leading-5 text-[var(--sf-ink-muted)]">
                        يساعدك على تذكّر مقدار الجهد المطلوب عند المراجعة.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {(
                          [
                            { value: "unknown", label: "لم أحدد" },
                            { value: "easy", label: "سهل" },
                            { value: "medium", label: "متوسط" },
                            { value: "hard", label: "صعب" },
                          ] as const
                        ).map((option) => {
                          const active = difficulty === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                updateProgress(completedSteps, option.value)
                              }
                              disabled={saveSQ3R.isPending}
                              className={cn(
                                "min-h-[44px] rounded-xl border px-2 py-2 text-xs font-semibold transition",
                                active
                                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="sq3r-lesson-notes" className="block text-sm font-bold">
                        ملاحظات الدرس
                      </label>
                      <Textarea
                        id="sq3r-lesson-notes"
                        value={notes}
                        onChange={(event) => setNotes(event.target.value)}
                        placeholder="سجّل سؤالًا أو فكرة تريد الرجوع إليها..."
                        className="min-h-28 rounded-xl bg-[var(--sf-bg-base)] leading-7"
                        maxLength={2000}
                      />
                      <Button
                        type="button"
                        onClick={() => updateProgress(completedSteps, difficulty, notes)}
                        disabled={saveSQ3R.isPending}
                        className="sf-btn-gold min-h-[44px] w-full rounded-xl text-xs font-bold"
                      >
                        {saveSQ3R.isPending ? "جارٍ الحفظ…" : "حفظ الملاحظة والتقدم"}
                      </Button>
                      <p className="text-[11px] leading-5 text-[var(--sf-ink-muted)]">
                        {currentProgress?.updatedAt
                          ? `آخر حفظ: ${formatDateTime(currentProgress.updatedAt)}`
                          : "لم يُسجّل تقدم لهذه الجلسة بعد."}
                      </p>
                    </div>
                  </SurfaceCard>
                </div>
              </>
            ) : (
              <EmptyStateCard
                tone="gold"
                icon={<Sparkles className="size-5" />}
                title="اختر درسًا لبدء جلسة SQ3R"
                description="اختر المادة والفرع والدرس أعلاه لتطبيق خطوات المسح والتساؤل والقراءة والتسميع والمراجعة."
              />
            )}
          </div>
        )}

        {/* Tab 2: Book Reading Sessions (trpc.study.*) */}
        {activeTab === "books" && (
          <SurfaceCard variant="default" padding="lg" className="space-y-5">
            <SectionHeader
              eyebrow="جلسات القراءة الموقوتة"
              title="تطبيق SQ3R على كتب المكتبة"
              description="ابدأ جلسة قراءة مرتبطة بأحد كتبك أو سجّل إتمام خطوة مباشرة."
              badge={
                activeSession ? (
                  <StatusBadge status="running" label="جلسة نشطة الآن" />
                ) : (
                  <StatusBadge status="ready" label="جاهز للبدء" />
                )
              }
            />

            {booksQuery.isError && (
              <QueryErrorNotice
                onRetry={() => void booksQuery.refetch()}
                label="تعذّر تحميل الكتب."
              />
            )}

            {activeSession ? (
              <SurfaceCard variant="gold" padding="md" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--sf-gold)]">جلسة قيد التشغيل</p>
                    <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                      {books.find((b) => b.id === activeSession.bookId)?.title ??
                        `كتاب #${activeSession.bookId}`}{" "}
                      — {steps.find((s) => s.id === activeSession.step)?.title ?? activeSession.step}
                    </h3>
                    <p className="text-xs text-[var(--sf-ink-secondary)]">
                      بدأت في: {formatDateTime(activeSession.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status="running" />
                </div>

                <Textarea
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  placeholder="ملاحظات ختامية للجلسة (اختياري)..."
                  className="min-h-24 rounded-xl bg-[var(--sf-bg-base)]"
                />

                <Button
                  type="button"
                  disabled={finishBookSession.isPending}
                  onClick={() =>
                    finishBookSession.mutate({
                      sessionId: activeSession.id,
                      notes: sessionNotes.trim() || null,
                    })
                  }
                  className="sf-btn-wine min-h-[44px] rounded-xl px-5 text-xs font-bold"
                >
                  <Square className="size-4" />
                  إنهاء الجلسة وتسجيل الوقت
                </Button>
              </SurfaceCard>
            ) : books.length === 0 ? (
              <EmptyStateCard
                compact
                icon={<BookOpenText className="size-5" />}
                title="لا توجد كتب في مكتبتك بعد"
                description="أضف كتابًا في صفحة المكتبة أولًا لتتمكن من ربط جلسات SQ3R الموقوتة به."
              />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="sq3r-book-select" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      اختر الكتاب
                    </label>
                    <select
                      id="sq3r-book-select"
                      value={selectedBookId ?? ""}
                      onChange={(e) => setSelectedBookId(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm"
                    >
                      {books.map((book) => (
                        <option key={book.id} value={book.id}>
                          {book.title} ({book.subject})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sq3r-step-select" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      خطوة SQ3R
                    </label>
                    <select
                      id="sq3r-step-select"
                      value={sessionStep}
                      onChange={(e) => setSessionStep(e.target.value as StepId)}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm"
                    >
                      {steps.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <Textarea
                  value={sessionNotes}
                  onChange={(e) => setSessionNotes(e.target.value)}
                  placeholder="ملاحظة سريعة للخطوة (اختياري)..."
                  className="min-h-20 rounded-xl bg-[var(--sf-bg-base)]"
                />

                <div className="flex flex-wrap gap-2.5">
                  <Button
                    type="button"
                    disabled={!selectedBookId || startBookSession.isPending}
                    onClick={() => {
                      if (!selectedBookId) return;
                      startBookSession.mutate({
                        bookId: selectedBookId,
                        chapterId: null,
                        step: sessionStep,
                      });
                    }}
                    className="sf-btn-gold min-h-[44px] rounded-xl px-5 text-xs font-bold"
                  >
                    <Play className="size-4" />
                    بدء جلسة موقوتة
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={!selectedBookId || completeBookStep.isPending}
                    onClick={() => {
                      if (!selectedBookId) return;
                      completeBookStep.mutate({
                        bookId: selectedBookId,
                        chapterId: null,
                        step: sessionStep,
                        notes: sessionNotes.trim() || null,
                      });
                    }}
                    className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] px-4 text-xs"
                  >
                    <Check className="size-4" />
                    تسجيل إتمام الخطوة فورًا
                  </Button>
                </div>
              </div>
            )}
          </SurfaceCard>
        )}

        {/* Tab 3: Structured Notes CRUD (trpc.notes.*) */}
        {activeTab === "notes" && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.95fr_1.05fr]">
            {/* Create / Edit Note Form */}
            <SurfaceCard variant="elevated" padding="lg" className="h-fit space-y-4">
              <SectionHeader
                eyebrow={editingNoteId ? "تعديل ملاحظة" : "دفتر الملاحظات المنظّمة"}
                title={editingNoteId ? "تحديث الملاحظة الدراسية" : "إضافة ملاحظة جديدة"}
                description="ملاحظاتك الخاصة محفوظة في مساحتك ولا تظهر في بوابة ولي الأمر."
                action={
                  editingNoteId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={resetNoteForm}
                      className="min-h-[44px] rounded-xl text-xs"
                    >
                      <X className="size-4" />
                      إلغاء التعديل
                    </Button>
                  ) : null
                }
              />

              <form onSubmit={handleNoteSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label htmlFor="sn-title" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                    عنوان الملاحظة
                  </label>
                  <Input
                    id="sn-title"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="مثال: أسئلة الفصل الثاني — الفيزياء"
                    maxLength={180}
                    required
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="sn-template" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      القالب
                    </label>
                    <select
                      id="sn-template"
                      value={noteTemplate}
                      onChange={(e) => setNoteTemplate(e.target.value as NoteTemplate)}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm"
                    >
                      {(Object.entries(TEMPLATE_LABELS) as Array<[NoteTemplate, string]>).map(
                        ([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sn-book" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      ربط بكتاب (اختياري)
                    </label>
                    <select
                      id="sn-book"
                      value={noteBookId ?? ""}
                      onChange={(e) =>
                        setNoteBookId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm"
                    >
                      <option value="">بدون كتاب</option>
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sn-tags" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                    الوسوم (اختياري)
                  </label>
                  <Input
                    id="sn-tags"
                    value={noteTags}
                    onChange={(e) => setNoteTags(e.target.value)}
                    placeholder="مثال: مراجعة، قوانين، مهم"
                    maxLength={320}
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sn-content" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                    المحتوى
                  </label>
                  <Textarea
                    id="sn-content"
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="اكتب تلخيصك، الأسئلة المفتوحة، أو النقاط التي تحتاج لتثبيت..."
                    maxLength={40000}
                    className="min-h-36 rounded-xl bg-[var(--sf-bg-base)] leading-7"
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-xs font-semibold text-[var(--sf-ink-primary)]">
                  <input
                    type="checkbox"
                    checked={notePinned}
                    onChange={(e) => setNotePinned(e.target.checked)}
                    className="size-4 accent-[var(--sf-gold)]"
                  />
                  تثبيت هذه الملاحظة في أعلى الدفتر
                </label>

                <Button
                  type="submit"
                  disabled={createNote.isPending || updateNote.isPending}
                  className="sf-btn-gold min-h-[44px] w-full rounded-xl text-xs font-bold"
                >
                  {editingNoteId ? (
                    <>
                      <Save className="size-4" />
                      حفظ التعديلات
                    </>
                  ) : (
                    <>
                      <Plus className="size-4" />
                      إضافة الملاحظة
                    </>
                  )}
                </Button>
              </form>
            </SurfaceCard>

            {/* Notes List */}
            <SurfaceCard variant="default" padding="lg" className="space-y-4">
              <SectionHeader
                eyebrow="سجل الملاحظات"
                title="ملاحظاتك المحفوظة"
                badge={<span className="sf-gold-pill num">{studyNotes.length}</span>}
              />

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--sf-ink-muted)]" />
                  <Input
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    placeholder="ابحث في الملاحظات أو الوسوم..."
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] pr-9"
                  />
                </div>
                <select
                  value={noteTemplateFilter}
                  onChange={(e) =>
                    setNoteTemplateFilter(e.target.value as NoteTemplate | "all")
                  }
                  aria-label="تصفية حسب القالب"
                  className="min-h-[44px] rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-xs"
                >
                  <option value="all">كل القوالب</option>
                  {(Object.entries(TEMPLATE_LABELS) as Array<[NoteTemplate, string]>).map(
                    ([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </div>

              {notesQuery.isError && (
                <QueryErrorNotice
                  onRetry={() => void notesQuery.refetch()}
                  label="تعذّر تحميل الملاحظات."
                />
              )}

              {notesQuery.isLoading ? (
                <RouteSkeleton variant="list" cards={3} />
              ) : studyNotes.length === 0 ? (
                <EmptyStateCard
                  compact
                  icon={<NotebookPen className="size-5" />}
                  title="لا توجد ملاحظات مطابقة"
                  description="ابدأ بكتابة أول ملاحظة منظمة من النموذج المجاور."
                />
              ) : (
                <div className="space-y-3">
                  {studyNotes.map((note) => (
                    <article
                      key={note.id}
                      className={cn(
                        "rounded-2xl border p-4 space-y-2.5",
                        note.isPinned
                          ? "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="sf-gold-pill text-[10px]">
                              {TEMPLATE_LABELS[note.template as NoteTemplate] ?? note.template}
                            </span>
                            {note.isPinned && (
                              <StatusBadge status="in_progress" size="sm" label="مثبتة" />
                            )}
                            <span className="text-[11px] text-[var(--sf-ink-muted)]">
                              {formatDateTime(note.updatedAt)}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                            {note.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={note.isPinned ? "إلغاء التثبيت" : "تثبيت الملاحظة"}
                            onClick={() =>
                              togglePinNote.mutate({
                                noteId: note.id,
                                isPinned: !note.isPinned,
                              })
                            }
                            className="min-h-[44px] min-w-[44px] rounded-xl text-[var(--sf-gold-bright)]"
                          >
                            {note.isPinned ? (
                              <PinOff className="size-4" />
                            ) : (
                              <Pin className="size-4" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`تعديل ${note.title}`}
                            onClick={() => {
                              setEditingNoteId(note.id);
                              setNoteTitle(note.title);
                              setNoteTemplate(
                                (note.template as NoteTemplate) || "free",
                              );
                              setNoteTags(note.tags || "");
                              setNoteContent(note.content || "");
                              setNotePinned(Boolean(note.isPinned));
                              setNoteBookId(note.bookId ?? null);
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-xl"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`حذف ${note.title}`}
                            onClick={() => {
                              if (window.confirm(`حذف ملاحظة «${note.title}»؟`)) {
                                deleteNote.mutate({ noteId: note.id });
                              }
                            }}
                            className="min-h-[44px] min-w-[44px] rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>

                      {note.content && (
                        <p className="whitespace-pre-wrap break-words text-xs leading-6 text-[var(--sf-ink-secondary)]">
                          {note.content}
                        </p>
                      )}

                      {note.tags && (
                        <p className="text-[11px] text-[var(--sf-gold)]">
                          الوسوم: {note.tags}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </SurfaceCard>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
