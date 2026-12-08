import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock3,
  ListChecks,
  MoonStar,
  Pencil,
  Plus,
  Sparkles,
  SunMedium,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

type RoutineStepDraft = { key: string; title: string; durationMinutes: number };
type RoutinePeriod = "morning" | "evening" | "custom";

const periodInfo = {
  morning: {
    label: "روتين صباحي",
    icon: SunMedium,
    badgeClass: "sf-gold-pill",
  },
  evening: {
    label: "روتين مسائي",
    icon: MoonStar,
    badgeClass: "sf-wine-badge",
  },
  custom: {
    label: "روتين مرن",
    icon: Sparkles,
    badgeClass: "sf-gold-pill",
  },
};

export default function Routines() {
  const utils = trpc.useUtils();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Cairo";
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<{
    id: number;
    name: string;
    period: RoutinePeriod;
    accent: string;
    isActive: boolean;
    items: { title: string; durationMinutes: number }[];
  } | null>(null);

  const routinesQuery = trpc.routines.list.useQuery({ timeZone });

  const createRoutine = trpc.routines.create.useMutation({
    onSuccess: () => {
      void utils.routines.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setFormOpen(false);
      toast.success("تم إنشاء روتينك.");
    },
    onError: error => toast.error(error.message),
  });

  const toggleItem = trpc.routines.toggleItem.useMutation({
    onSuccess: () => {
      void utils.routines.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const updateRoutine = trpc.routines.update.useMutation({
    onSuccess: () => {
      void utils.routines.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setEditingRoutine(null);
      toast.success("تم تحديث الروتين.");
    },
    onError: error => toast.error(error.message),
  });

  const deleteRoutine = trpc.routines.delete.useMutation({
    onSuccess: () => {
      void utils.routines.list.invalidate();
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      toast.success("تم حذف الروتين.");
    },
    onError: error => toast.error(error.message),
  });

  const allRoutines = routinesQuery.data || [];
  const activeRoutines = allRoutines.filter(routine => routine.isActive);
  const allItems = activeRoutines.flatMap(routine =>
    routine.items.filter(item => item.isActive),
  );
  const completed = allItems.filter(item => item.completedToday).length;
  const rate = allItems.length ? Math.round((completed / allItems.length) * 100) : 0;

  return (
    <DashboardLayout
      title="الروتين اليومي"
      description="صمّم طقوسًا صغيرة قابلة للتكرار لبداية المذاكرة ونهاية اليوم، بإيقاع ثابت دون ضغط."
      action={
        <Button
          onClick={() => setFormOpen(true)}
          className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
        >
          <Plus className="size-4" />
          روتين جديد
        </Button>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-6">
        {routinesQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void routinesQuery.refetch()}
            label="تعذّر تحميل روتينك اليومي."
          />
        )}

        {formOpen && (
          <RoutineForm
            onClose={() => setFormOpen(false)}
            loading={createRoutine.isPending}
            onSubmit={data => createRoutine.mutate(data)}
          />
        )}

        {editingRoutine && (
          <RoutineEditForm
            routine={editingRoutine}
            onClose={() => setEditingRoutine(null)}
            loading={updateRoutine.isPending}
            onSubmit={data => updateRoutine.mutate(data)}
          />
        )}

        {/* Daily Commitment Overview */}
        <GlassPanel intensity="strong" accent="gold" padding="lg">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="eyebrow">التزام اليوم الفعلي</p>
              <h2 className="mt-1.5 text-2xl font-extrabold text-foreground sm:text-3xl">
                <span className="num text-[var(--sf-gold-bright)]">{rate}%</span>{" "}
                <span className="text-base font-semibold text-muted-foreground sm:text-lg">
                  بهدوء وثبات
                </span>
              </h2>
              <p className="mt-2 text-xs leading-6 text-muted-foreground sm:text-sm">
                أكملت {completed.toLocaleString("ar-EG")} من{" "}
                {allItems.length.toLocaleString("ar-EG")} خطوة نشطة اليوم.
              </p>
            </div>
            <div className="w-full sm:max-w-xs">
              <div className="mb-2 flex justify-between text-xs text-muted-foreground">
                <span>تقدم اليوم</span>
                <span className="num font-bold text-foreground">
                  {completed}/{allItems.length}
                </span>
              </div>
              <Progress value={rate} className="h-2.5 bg-[var(--sf-bg-base)]" />
            </div>
          </div>
        </GlassPanel>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <MetricTile
            label="روتينات نشطة"
            value={activeRoutines.length}
            tone="gold"
            icon={<Sparkles className="size-4" />}
            loading={routinesQuery.isLoading}
          />
          <MetricTile
            label="خطوات منجزة اليوم"
            value={completed}
            tone="completed"
            icon={<CheckCircle2 className="size-4" />}
            loading={routinesQuery.isLoading}
          />
          <MetricTile
            label="إجمالي الخطوات النشطة"
            value={allItems.length}
            tone="wine"
            icon={<ListChecks className="size-4" />}
            loading={routinesQuery.isLoading}
            className="col-span-2 sm:col-span-1"
          />
        </section>

        {/* Routine Cards */}
        <section className="grid gap-5 xl:grid-cols-2">
          {routinesQuery.isLoading ? (
            [0, 1].map(item => <div key={item} className="sf-skeleton-shimmer h-64 w-full" />)
          ) : allRoutines.length ? (
            allRoutines.map(routine => {
              const info = periodInfo[routine.period];
              const Icon = info.icon;
              const activeItems = routine.items.filter(item => item.isActive);
              const total = activeItems.length;
              const done = activeItems.filter(item => item.completedToday).length;
              const progressPct = total ? Math.round((done / total) * 100) : 0;

              return (
                <SurfaceCard
                  key={routine.id}
                  as="article"
                  variant="elevated"
                  padding="none"
                  className={cn("overflow-hidden", !routine.isActive && "opacity-75")}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--sf-border-subtle)] p-4 sm:p-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-base font-bold text-foreground">
                            {routine.name}
                          </h2>
                          <StatusBadge
                            status={routine.isActive ? "active" : "paused"}
                            size="sm"
                          />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {info.label} · {total.toLocaleString("ar-EG")} خطوات نشطة
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="sf-gold-pill num ml-1">
                        {done}/{total}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setEditingRoutine({
                            id: routine.id,
                            name: routine.name,
                            period: routine.period,
                            accent: routine.accent,
                            isActive: routine.isActive,
                            items: activeItems.map(item => ({
                              title: item.title,
                              durationMinutes: item.durationMinutes,
                            })),
                          })
                        }
                        className="size-11 rounded-xl"
                        aria-label={`تعديل ${routine.name}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (window.confirm(`حذف روتين «${routine.name}»؟`)) {
                            deleteRoutine.mutate({ id: routine.id });
                          }
                        }}
                        className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                        aria-label={`حذف ${routine.name}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    <Progress value={progressPct} className="h-1.5 bg-[var(--sf-bg-base)]" />
                    <div className="space-y-2">
                      {activeItems.map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            toggleItem.mutate({
                              id: item.id,
                              done: !item.completedToday,
                              timeZone,
                            })
                          }
                          disabled={toggleItem.isPending || !routine.isActive}
                          aria-pressed={item.completedToday}
                          className={cn(
                            "flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-right transition",
                            item.completedToday
                              ? "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)]"
                              : "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] hover:border-[var(--sf-gold-border)]",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-lg border",
                              item.completedToday
                                ? "border-[var(--sf-state-completed)] bg-[var(--sf-state-completed)] text-[#0B0B0D]"
                                : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]",
                            )}
                          >
                            {item.completedToday && <Check className="size-3.5" />}
                          </span>
                          <span
                            className={cn(
                              "min-w-0 flex-1 text-sm font-semibold text-foreground",
                              item.completedToday && "text-muted-foreground line-through",
                            )}
                          >
                            {item.title}
                          </span>
                          <span className="num inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock3 className="size-3.5 text-[var(--sf-gold)]" />
                            {item.durationMinutes}د
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </SurfaceCard>
              );
            })
          ) : (
            <div className="col-span-full">
              <EmptyStateCard
                title="امنح يومك بداية ونهاية مريحتين"
                description="أنشئ روتينًا صباحيًا أو مسائيًا من خطوات صغيرة تساعدك على الاستمرار."
                icon={<Sparkles className="size-6" />}
                action={
                  <Button
                    onClick={() => setFormOpen(true)}
                    className="sf-btn-gold min-h-[44px] rounded-xl"
                  >
                    <Plus className="size-4" />
                    أنشئ روتينك الأول
                  </Button>
                }
              />
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

function makeRoutineStep(title = "", durationMinutes = 10): RoutineStepDraft {
  return {
    key: `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    durationMinutes,
  };
}

const routineTemplates = [
  {
    label: "بداية اليوم",
    name: "بداية اليوم",
    period: "morning" as const,
    items: [
      { title: "ترتيب مساحة العمل", durationMinutes: 5 },
      { title: "مراجعة أولويات اليوم", durationMinutes: 10 },
      { title: "بدء أول مهمة", durationMinutes: 25 },
    ],
  },
  {
    label: "جلسة تركيز",
    name: "جلسة تركيز",
    period: "custom" as const,
    items: [
      { title: "تحديد هدف الجلسة", durationMinutes: 5 },
      { title: "عمل مركز دون مقاطعة", durationMinutes: 25 },
      { title: "استراحة قصيرة", durationMinutes: 5 },
      { title: "مراجعة ما تم إنجازه", durationMinutes: 5 },
    ],
  },
  {
    label: "نهاية اليوم",
    name: "نهاية اليوم",
    period: "evening" as const,
    items: [
      { title: "مراجعة إنجازات اليوم", durationMinutes: 10 },
      { title: "تجهيز مهام الغد", durationMinutes: 10 },
      { title: "إغلاق مساحة العمل", durationMinutes: 5 },
    ],
  },
];

function PeriodPicker({
  value,
  onChange,
}: {
  value: RoutinePeriod;
  onChange: (value: RoutinePeriod) => void;
}) {
  const options: Array<{ value: RoutinePeriod; label: string }> = [
    { value: "morning", label: "صباحي" },
    { value: "evening", label: "مسائي" },
    { value: "custom", label: "اليوم كامل" },
  ];
  return (
    <div
      className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1.5"
      role="group"
      aria-label="فترة الروتين"
    >
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-[44px] rounded-xl px-2 py-2 text-xs font-bold transition sm:text-sm",
            value === option.value
              ? "bg-[var(--sf-gold)] text-[#0B0B0D]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function RoutineStepBuilder({
  items,
  onChange,
}: {
  items: RoutineStepDraft[];
  onChange: (items: RoutineStepDraft[]) => void;
}) {
  const patchStep = (key: string, patch: Partial<RoutineStepDraft>) =>
    onChange(items.map(item => (item.key === key ? { ...item, ...patch } : item)));

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-4 py-6 text-center">
          <ListChecks className="mx-auto mb-2 size-6 text-[var(--sf-gold)]" />
          <p className="text-sm font-bold">ابدأ بإضافة أول خطوة</p>
          <p className="mt-1 text-xs text-muted-foreground">
            كل خطوة لها اسم ومدة تقديرية، ويمكنك ترتيبها لاحقًا.
          </p>
        </div>
      )}
      {items.map((item, index) => (
        <div
          key={item.key}
          className="flex flex-col gap-2.5 rounded-2xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="num flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-xs font-bold text-[var(--sf-gold-bright)]">
              {index + 1}
            </span>
            <Input
              value={item.title}
              onChange={event => patchStep(item.key, { title: event.target.value })}
              placeholder={index === 0 ? "مثال: مراجعة أولويات اليوم" : "اسم الخطوة"}
              aria-label={`اسم الخطوة ${index + 1}`}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-[var(--sf-bg-base)] text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <label className="relative w-24">
              <Input
                type="number"
                min={1}
                max={300}
                value={item.durationMinutes}
                onChange={event => {
                  const value = Number(event.target.value);
                  patchStep(item.key, {
                    durationMinutes: Number.isFinite(value)
                      ? Math.min(300, Math.max(1, value))
                      : 10,
                  });
                }}
                aria-label={`مدة الخطوة ${index + 1} بالدقائق`}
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
                aria-label="تحريك الخطوة لأعلى"
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={index === items.length - 1}
                onClick={() => moveStep(index, 1)}
                className="size-11 rounded-xl"
                aria-label="تحريك الخطوة لأسفل"
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onChange(items.filter(step => step.key !== item.key))}
                className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                aria-label="حذف الخطوة"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={items.length >= 20}
        onClick={() => onChange([...items, makeRoutineStep()])}
        className="min-h-[44px] w-full rounded-xl border-dashed"
      >
        <Plus className="size-4" />
        {items.length >= 20 ? "وصلت للحد الأقصى من الخطوات" : "إضافة خطوة"}
      </Button>
    </div>
  );
}

function RoutineForm({
  onClose,
  onSubmit,
  loading,
}: {
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    name: string;
    period: RoutinePeriod;
    accent: string;
    items: { title: string; durationMinutes: number }[];
  }) => void;
}) {
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<RoutinePeriod>("morning");
  const [items, setItems] = useState<RoutineStepDraft[]>([]);

  const applyTemplate = (template: (typeof routineTemplates)[number]) => {
    setName(current => current || template.name);
    setPeriod(template.period);
    setItems(template.items.map(item => makeRoutineStep(item.title, item.durationMinutes)));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return toast.error("اكتب اسم الروتين.");
    const normalized = items
      .map(item => ({
        title: item.title.trim(),
        durationMinutes: item.durationMinutes,
      }))
      .filter(item => item.title.length > 0);
    if (!normalized.length) return toast.error("أضف خطوة واحدة على الأقل.");
    onSubmit({
      name: name.trim(),
      period,
      accent: period === "morning" ? "amber" : period === "evening" ? "rose" : "gold",
      items: normalized,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">إيقاع جديد</p>
          <h2 className="mt-1 text-base font-bold">صمّم روتينك</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            اختَر قالبًا جاهزًا أو أنشئ خطواتك بترتيبك.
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
      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold">اسم الروتين</label>
            <Input
              autoFocus
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="مثال: بداية يوم الدراسة"
              className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold">موعد الروتين</label>
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {routineTemplates.map(template => (
            <button
              key={template.label}
              type="button"
              onClick={() => applyTemplate(template)}
              className="min-h-[44px] rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] px-3.5 py-2 text-xs font-bold text-foreground transition hover:bg-[var(--sf-gold-subtle)]"
            >
              قالب: {template.label}
            </button>
          ))}
        </div>
        <section className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">خطوات الروتين</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                رتّب الخطوات وحدد زمنًا تقريبيًا لكل واحدة.
              </p>
            </div>
            <span className="sf-gold-pill num">{items.length} خطوة</span>
          </div>
          <RoutineStepBuilder items={items} onChange={setItems} />
        </section>
        <div className="flex justify-end gap-2">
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
            {loading ? "يُحفظ الروتين..." : "حفظ الروتين"}
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

function RoutineEditForm({
  routine,
  onClose,
  onSubmit,
  loading,
}: {
  routine: {
    id: number;
    name: string;
    period: RoutinePeriod;
    accent: string;
    isActive: boolean;
    items: { title: string; durationMinutes: number }[];
  };
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    id: number;
    name: string;
    period: RoutinePeriod;
    accent: string;
    isActive: boolean;
    items: { title: string; durationMinutes: number }[];
  }) => void;
}) {
  const [name, setName] = useState(routine.name);
  const [period, setPeriod] = useState(routine.period);
  const [isActive, setIsActive] = useState(routine.isActive);
  const [items, setItems] = useState<RoutineStepDraft[]>(
    routine.items.map(item => makeRoutineStep(item.title, item.durationMinutes)),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return toast.error("اكتب اسم الروتين.");
    const normalized = items
      .map(item => ({
        title: item.title.trim(),
        durationMinutes: item.durationMinutes,
      }))
      .filter(item => item.title.length > 0);
    if (!normalized.length) return toast.error("أضف خطوة واحدة على الأقل.");
    onSubmit({
      id: routine.id,
      name: name.trim(),
      period,
      accent: period === "morning" ? "amber" : period === "evening" ? "rose" : "gold",
      isActive,
      items: normalized,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">تعديل الروتين</p>
          <h2 className="mt-1 text-base font-bold">حدّث روتينك</h2>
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
      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold">اسم الروتين</label>
            <Input
              value={name}
              onChange={event => setName(event.target.value)}
              className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-semibold">موعد الروتين</label>
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
        </div>
        <div className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">خطوات الروتين</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                يمكنك تغيير ترتيبها أو مدتها أو حذفها.
              </p>
            </div>
            <span className="sf-gold-pill num">{items.length} خطوة</span>
          </div>
          <RoutineStepBuilder items={items} onChange={setItems} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3.5">
          <div>
            <p className="text-sm font-semibold">تفعيل الروتين</p>
            <p className="mt-1 text-xs text-muted-foreground">
              عند الإيقاف لن يدخل في حساب التقدم اليومي.
            </p>
          </div>
          <Switch
            checked={isActive}
            onCheckedChange={setIsActive}
            aria-label="تفعيل الروتين"
          />
        </div>
        <div className="flex justify-end gap-2">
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
            {loading ? "يُحفظ التعديل..." : "حفظ التعديل"}
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}
