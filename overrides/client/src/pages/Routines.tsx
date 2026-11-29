import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, Check, Clock3, ListChecks, MoonStar, Pencil, Plus, Search, Sparkles, SunMedium, Trash2, X } from "lucide-react";
import { FormEvent, useState } from "react";
import { toast } from "sonner";

const periodInfo = { morning: { label: "روتين صباحي", icon: SunMedium, tone: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200", line: "bg-amber-500" }, evening: { label: "روتين مسائي", icon: MoonStar, tone: "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200", line: "bg-rose-500" }, custom: { label: "روتين طوال اليوم", icon: SunMedium, tone: "bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-amber-200", line: "bg-amber-500" } };

export default function Routines() {
  const utils = trpc.useUtils(); const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; const [formOpen, setFormOpen] = useState(false); const [editingRoutine, setEditingRoutine] = useState<{ id: number; name: string; period: "morning" | "evening" | "custom"; accent: string; isActive: boolean; items: { title: string; durationMinutes: number }[] } | null>(null); const routinesQuery = trpc.routines.list.useQuery({ timeZone });
  const createRoutine = trpc.routines.create.useMutation({ onSuccess: () => { void utils.routines.list.invalidate(); void utils.calendar.list.invalidate(); void utils.dashboard.summary.invalidate(); setFormOpen(false); toast.success("تم إنشاء روتينك."); }, onError: error => toast.error(error.message) });
  const toggleItem = trpc.routines.toggleItem.useMutation({ onSuccess: () => { void utils.routines.list.invalidate(); void utils.calendar.list.invalidate(); void utils.dashboard.summary.invalidate(); }, onError: error => toast.error(error.message) });
  const updateRoutine = trpc.routines.update.useMutation({ onSuccess: () => { void utils.routines.list.invalidate(); void utils.calendar.list.invalidate(); void utils.dashboard.summary.invalidate(); setEditingRoutine(null); toast.success("تم تحديث الروتين."); }, onError: error => toast.error(error.message) });
  const deleteRoutine = trpc.routines.delete.useMutation({ onSuccess: () => { void utils.routines.list.invalidate(); void utils.calendar.list.invalidate(); void utils.dashboard.summary.invalidate(); toast.success("تم حذف الروتين."); }, onError: error => toast.error(error.message) });
  const [selectedRoutineId, setSelectedRoutineId] = useState<number | null>(null);
  const [routineFilter, setRoutineFilter] = useState<"all" | "active" | "paused">("all");
  const [routineSearch, setRoutineSearch] = useState("");
  const routines = routinesQuery.data ?? [];
  const visibleRoutines = routines.filter(routine => {
    if (routineFilter === "active" && !routine.isActive) return false;
    if (routineFilter === "paused" && routine.isActive) return false;
    return !routineSearch.trim() || routine.name.toLocaleLowerCase("ar").includes(routineSearch.trim().toLocaleLowerCase("ar"));
  });
  const selectedRoutine = visibleRoutines.find(routine => routine.id === selectedRoutineId) ?? visibleRoutines[0] ?? null;
  const allItems = routines.filter(routine => routine.isActive).flatMap(routine => routine.items.filter(item => item.isActive));
  const completed = allItems.filter(item => item.completedToday).length;
  const rate = allItems.length ? Math.round((completed / allItems.length) * 100) : 0;
  const selectedItems = selectedRoutine?.items.filter(item => item.isActive) ?? [];
  const selectedDone = selectedItems.filter(item => item.completedToday).length;
  const selectedMinutes = selectedItems.reduce((total, item) => total + item.durationMinutes, 0);
  return (
    <DashboardLayout
      title="روتيني"
      description="مساحة تنفيذ مرنة تجمع روتيناتك وخطواتها، مع ترتيب واضح وتقدم يومي قابل للمتابعة."
      action={
        <Button onClick={() => setFormOpen(true)} className="pressable rounded-2xl bg-primary">
          <Plus className="size-4" /> روتين جديد
        </Button>
      }
    >
      {routinesQuery.isError && <QueryErrorNotice onRetry={() => void routinesQuery.refetch()} label="تعذّر تحميل روتينك اليومي." />}
      {formOpen && <RoutineForm onClose={() => setFormOpen(false)} loading={createRoutine.isPending} onSubmit={data => createRoutine.mutate(data)} />}
      {editingRoutine && <RoutineEditForm routine={editingRoutine} onClose={() => setEditingRoutine(null)} loading={updateRoutine.isPending} onSubmit={data => updateRoutine.mutate(data)} />}

      <section className="sf-routines-hero">
        <div className="sf-routines-hero-copy">
          <span>مساحة العادات والتنفيذ</span>
          <h2>إيقاعك اليومي، بخطوات واضحة.</h2>
          <p>قسّم ما تريد تكراره إلى قوائم صغيرة. رتّب الخطوات، حدّث حالتها، وارجع إليها وقتما تحتاج.</p>
        </div>
        <div className="sf-routines-hero-progress">
          <div>
            <span>إنجاز اليوم</span>
            <strong>{rate.toLocaleString("ar-EG")}%</strong>
          </div>
          <div className="sf-routines-progress-track"><i style={{ width: rate + "%" }} /></div>
          <small>{completed.toLocaleString("ar-EG")} من {allItems.length.toLocaleString("ar-EG")} خطوة نشطة</small>
        </div>
        <div className="sf-routines-hero-stats">
          <article><span>الروتينات</span><strong>{routines.length.toLocaleString("ar-EG")}</strong></article>
          <article><span>قيد التشغيل</span><strong>{routines.filter(routine => routine.isActive).length.toLocaleString("ar-EG")}</strong></article>
          <article><span>الخطوات المنفذة</span><strong>{completed.toLocaleString("ar-EG")}</strong></article>
        </div>
      </section>

      <section className="sf-routines-workspace">
        <aside className="sf-routines-index">
          <header className="sf-routines-index-heading">
            <div><span>YOUR ROUTINES</span><h3>قوائم الروتين</h3></div>
            <strong>{routines.length.toLocaleString("ar-EG")}</strong>
          </header>
          <label className="sf-routines-search">
            <Search className="size-4" />
            <Input value={routineSearch} onChange={event => setRoutineSearch(event.target.value)} placeholder="ابحث عن روتين..." />
          </label>
          <div className="sf-routines-filters" role="tablist" aria-label="تصفية الروتينات">
            {([
              ["all", "الكل"],
              ["active", "نشط"],
              ["paused", "متوقف"],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={routineFilter === value}
                className={routineFilter === value ? "is-active" : ""}
                onClick={() => setRoutineFilter(value)}>{label}</button>
            ))}
          </div>

          {routinesQuery.isLoading ? (
            <div className="sf-routines-index-loading"><span /><span /><span /></div>
          ) : visibleRoutines.length ? (
            <div className="sf-routines-index-list">
              {visibleRoutines.map(routine => {
                const info = periodInfo[routine.period];
                const Icon = info.icon;
                const items = routine.items.filter(item => item.isActive);
                const done = items.filter(item => item.completedToday).length;
                const progress = items.length ? Math.round(done / items.length * 100) : 0;
                const selected = selectedRoutine?.id === routine.id;
                return (
                  <button key={routine.id} type="button"
                    className={cn("sf-routines-index-item", selected && "is-selected", !routine.isActive && "is-paused")}
                    onClick={() => setSelectedRoutineId(routine.id)} aria-pressed={selected}>
                    <span className="sf-routines-index-icon"><Icon className="size-4" /></span>
                    <span className="sf-routines-index-copy">
                      <strong>{routine.name}</strong>
                      <small>{info.label} · {items.length.toLocaleString("ar-EG")} خطوات</small>
                      <i><b style={{ width: progress + "%" }} /></i>
                    </span>
                    <span className="sf-routines-index-count">{done}/{items.length}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="sf-routines-index-empty">
              <ListChecks className="size-6" />
              <p>{routines.length ? "لا توجد نتائج لهذا البحث أو الفلتر." : "لم تنشئ أي روتين بعد."}</p>
              {routines.length === 0 && <Button type="button" size="sm" onClick={() => setFormOpen(true)}><Plus className="size-4" /> إنشاء روتين</Button>}
            </div>
          )}
        </aside>

        <section className="sf-routine-detail">
          {selectedRoutine ? (
            <>
              <header className="sf-routine-detail-header">
                <div className="sf-routine-detail-title">
                  <span className="sf-routine-detail-icon">{(() => { const Icon = periodInfo[selectedRoutine.period].icon; return <Icon className="size-5" />; })()}</span>
                  <div>
                    <span>{periodInfo[selectedRoutine.period].label}</span>
                    <h3>{selectedRoutine.name}</h3>
                    <p>{selectedRoutine.isActive ? "هذا الروتين يدخل في حساب إنجاز اليوم." : "هذا الروتين متوقف مؤقتًا ولا يدخل في حساب الإنجاز."}</p>
                  </div>
                </div>
                <div className="sf-routine-detail-actions">
                  <Button type="button" variant="outline" size="sm"
                    onClick={() => setEditingRoutine({
                      id: selectedRoutine.id,
                      name: selectedRoutine.name,
                      period: selectedRoutine.period,
                      accent: selectedRoutine.accent,
                      isActive: selectedRoutine.isActive,
                      items: selectedItems.map(item => ({ title: item.title, durationMinutes: item.durationMinutes })),
                    })}>
                    <Pencil className="size-3.5" /> تعديل
                  </Button>
                  <Button type="button" variant="ghost" size="icon"
                    className="text-destructive hover:text-destructive"
                    aria-label={`حذف ${selectedRoutine.name}`}
                    onClick={() => {
                      if (window.confirm(`حذف روتين «${selectedRoutine.name}»؟`)) {
                        deleteRoutine.mutate({ id: selectedRoutine.id });
                        setSelectedRoutineId(null);
                      }
                    }}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </header>

              <div className="sf-routine-detail-summary">
                <article><span>الخطوات المكتملة</span><strong>{selectedDone.toLocaleString("ar-EG")} / {selectedItems.length.toLocaleString("ar-EG")}</strong></article>
                <article><span>الزمن التقديري</span><strong>{selectedMinutes.toLocaleString("ar-EG")} دقيقة</strong></article>
                <article><span>حالة القائمة</span><strong>{selectedRoutine.isActive ? "نشطة" : "متوقفة"}</strong></article>
              </div>

              <div className="sf-routine-detail-progress">
                <div><span>التقدم في هذا الروتين</span><strong>{(selectedItems.length ? Math.round(selectedDone / selectedItems.length * 100) : 0).toLocaleString("ar-EG")}%</strong></div>
                <div className="sf-routines-progress-track"><i style={{ width: (selectedItems.length ? selectedDone / selectedItems.length * 100 : 0) + "%" }} /></div>
              </div>

              <div className="sf-routine-steps-heading">
                <div><span>EXECUTION LIST</span><h4>خطوات التنفيذ</h4></div>
                <span>{selectedItems.length.toLocaleString("ar-EG")} خطوة</span>
              </div>
              {selectedItems.length ? (
                <ol className="sf-routine-steps-list">
                  {selectedItems.map((item, index) => (
                    <li key={item.id} className={item.completedToday ? "is-done" : ""}>
                      <button type="button" className="sf-routine-step-toggle"
                        onClick={() => toggleItem.mutate({ id: item.id, done: !item.completedToday, timeZone })}
                        disabled={toggleItem.isPending || !selectedRoutine.isActive}
                        aria-pressed={item.completedToday}
                        aria-label={item.completedToday ? `إلغاء إكمال ${item.title}` : `إكمال ${item.title}`}>
                        {item.completedToday ? <Check className="size-4" /> : <span>{(index + 1).toLocaleString("ar-EG")}</span>}
                      </button>
                      <div className="sf-routine-step-copy">
                        <strong>{item.title}</strong>
                        <small>{item.completedToday ? "اكتملت اليوم" : "بانتظار التنفيذ"}</small>
                      </div>
                      <span className="sf-routine-step-duration"><Clock3 className="size-3.5" /> {item.durationMinutes.toLocaleString("ar-EG")} د</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="sf-routine-index-empty-state">
                  <ListChecks className="size-6" />
                  <strong>لا توجد خطوات نشطة في هذا الروتين</strong>
                  <p>عدّل الروتين وأضف الخطوات التي تريد تكرارها.</p>
                </div>
              )}
            </>
          ) : (
            <div className="sf-routine-detail-empty">
              <Sparkles className="size-8" />
              <h3>أنشئ أول قائمة تنفيذ</h3>
              <p>ابدأ بروتين صباحي أو جلسة تركيز أو روتين خاص بك، ثم أضف الخطوات ورتّبها.</p>
              <Button type="button" onClick={() => setFormOpen(true)}><Plus className="size-4" /> روتين جديد</Button>
            </div>
          )}
        </section>
      </section>
    </DashboardLayout>
  );
}


type RoutineStepDraft = { key: string; title: string; durationMinutes: number };
type RoutinePeriod = "morning" | "evening" | "custom";

function makeRoutineStep(title = "", durationMinutes = 10): RoutineStepDraft {
  return { key: `step-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title, durationMinutes };
}

const routineTemplates = [
  { label: "بداية اليوم", name: "بداية اليوم", period: "morning" as const, items: [
    { title: "ترتيب مساحة العمل", durationMinutes: 5 },
    { title: "مراجعة أولويات اليوم", durationMinutes: 10 },
    { title: "بدء أول مهمة", durationMinutes: 25 },
  ] },
  { label: "جلسة تركيز", name: "جلسة تركيز", period: "custom" as const, items: [
    { title: "تحديد هدف الجلسة", durationMinutes: 5 },
    { title: "عمل مركز دون مقاطعة", durationMinutes: 25 },
    { title: "استراحة قصيرة", durationMinutes: 5 },
    { title: "مراجعة ما تم إنجازه", durationMinutes: 5 },
  ] },
  { label: "نهاية اليوم", name: "نهاية اليوم", period: "evening" as const, items: [
    { title: "مراجعة إنجازات اليوم", durationMinutes: 10 },
    { title: "تجهيز مهام الغد", durationMinutes: 10 },
    { title: "إغلاق مساحة العمل", durationMinutes: 5 },
  ] },
];

function PeriodPicker({ value, onChange }: { value: RoutinePeriod; onChange: (value: RoutinePeriod) => void }) {
  const options: Array<{ value: RoutinePeriod; label: string }> = [
    { value: "morning", label: "صباحي" },
    { value: "evening", label: "مسائي" },
    { value: "custom", label: "اليوم كامل" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-muted/55 p-1.5" role="group" aria-label="فترة الروتين">
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
          className={cn("rounded-xl px-3 py-2.5 text-sm font-semibold transition", value === option.value
            ? "bg-card text-primary shadow-sm ring-1 ring-border/70"
            : "text-muted-foreground hover:bg-card/60 hover:text-foreground")}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function RoutineStepBuilder({ items, onChange }: { items: RoutineStepDraft[]; onChange: (items: RoutineStepDraft[]) => void }) {
  const patchStep = (key: string, patch: Partial<RoutineStepDraft>) => onChange(items.map(item => item.key === key ? { ...item, ...patch } : item));
  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center">
        <ListChecks className="mx-auto mb-2 size-6 text-muted-foreground/65" />
        <p className="text-sm font-semibold">ابدأ بإضافة أول خطوة</p>
        <p className="mt-1 text-xs text-muted-foreground">كل خطوة لها اسم ومدة تقديرية، ويمكنك ترتيبها لاحقًا.</p>
      </div>}
      {items.map((item, index) => (
        <div key={item.key} className="routine-step-card grid grid-cols-[30px_minmax(0,1fr)_76px_64px] items-center gap-2 rounded-2xl border border-border/75 bg-card p-3">
          <span className="flex size-8 items-center justify-center rounded-xl bg-secondary text-xs font-bold text-primary">{index + 1}</span>
          <Input value={item.title} onChange={event => patchStep(item.key, { title: event.target.value })}
            placeholder={index === 0 ? "مثال: مراجعة أولويات اليوم" : "اسم الخطوة"} aria-label={`اسم الخطوة ${index + 1}`}
            className="h-10 min-w-0 rounded-xl bg-background text-sm" />
          <label className="relative">
            <Input type="number" min={1} max={300} value={item.durationMinutes}
              onChange={event => { const value = Number(event.target.value); patchStep(item.key, { durationMinutes: Number.isFinite(value) ? Math.min(300, Math.max(1, value)) : 10 }); }}
              aria-label={`مدة الخطوة ${index + 1} بالدقائق`} className="h-10 rounded-xl bg-background pl-1 text-center text-sm" />
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">د</span>
          </label>
          <div className="flex items-center justify-end gap-0.5">
            <Button type="button" size="icon" variant="ghost" disabled={index === 0} onClick={() => moveStep(index, -1)} className="size-7 rounded-lg" aria-label="تحريك الخطوة لأعلى"><ArrowUp className="size-3.5" /></Button>
            <Button type="button" size="icon" variant="ghost" disabled={index === items.length - 1} onClick={() => moveStep(index, 1)} className="size-7 rounded-lg" aria-label="تحريك الخطوة لأسفل"><ArrowDown className="size-3.5" /></Button>
            <Button type="button" size="icon" variant="ghost" onClick={() => onChange(items.filter(step => step.key !== item.key))} className="size-7 rounded-lg text-destructive hover:text-destructive" aria-label="حذف الخطوة"><Trash2 className="size-3.5" /></Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" disabled={items.length >= 20} onClick={() => onChange([...items, makeRoutineStep()])} className="w-full rounded-xl border-dashed">
        <Plus className="size-4" /> {items.length >= 20 ? "وصلت للحد الأقصى من الخطوات" : "إضافة خطوة"}
      </Button>
    </div>
  );
}

function RoutineForm({ onClose, onSubmit, loading }: {
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: { name: string; period: RoutinePeriod; accent: string; items: { title: string; durationMinutes: number }[] }) => void;
}) {
  const [name, setName] = useState("");
  const [period, setPeriod] = useState<RoutinePeriod>("morning");
  const [items, setItems] = useState<RoutineStepDraft[]>([]);
  const applyTemplate = (template: typeof routineTemplates[number]) => {
    setName(current => current || template.name);
    setPeriod(template.period);
    setItems(template.items.map(item => makeRoutineStep(item.title, item.durationMinutes)));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return toast.error("اكتب اسم الروتين.");
    const normalized = items.map(item => ({ title: item.title.trim(), durationMinutes: item.durationMinutes })).filter(item => item.title.length > 0);
    if (!normalized.length) return toast.error("أضف خطوة واحدة على الأقل.");
    onSubmit({ name: name.trim(), period, accent: period === "morning" ? "amber" : period === "evening" ? "sky" : "teal", items: normalized });
  };
  return (
    <section className="enter app-card mb-6 overflow-hidden border-primary/15">
      <div className="flex items-center justify-between border-b border-border/65 px-5 py-4">
        <div><p className="eyebrow">إيقاع جديد</p><h2 className="mt-1 font-bold">صمّم روتينك</h2><p className="mt-1 text-xs text-muted-foreground">اختَر قالبًا جاهزًا أو أنشئ خطواتك بترتيبك.</p></div>
        <Button variant="ghost" size="icon" className="rounded-xl" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div><label className="mb-2 block text-sm font-semibold">اسم الروتين</label><Input autoFocus value={name} onChange={event => setName(event.target.value)} placeholder="مثال: بداية يوم الدراسة" className="h-11 rounded-xl bg-background" /></div>
          <div><label className="mb-2 block text-sm font-semibold">موعد الروتين</label><PeriodPicker value={period} onChange={setPeriod} /></div>
        </div>
        <div className="flex flex-wrap gap-2">{routineTemplates.map(template => (
          <button key={template.label} type="button" onClick={() => applyTemplate(template)} className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-xs font-semibold transition hover:border-primary/40 hover:bg-secondary/60">{template.label}</button>
        ))}</div>
        <section className="space-y-3 rounded-2xl border border-border/70 bg-muted/15 p-4">
          <div className="flex items-center justify-between gap-2"><div><h3 className="font-bold">خطوات الروتين</h3><p className="mt-1 text-xs text-muted-foreground">رتّب الخطوات وحدد زمنًا تقريبيًا لكل واحدة.</p></div><span className="rounded-lg bg-secondary px-2 py-1 text-xs font-semibold text-primary">{items.length} خطوة</span></div>
          <RoutineStepBuilder items={items} onChange={setItems} />
        </section>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose} className="rounded-xl">إلغاء</Button><Button type="submit" disabled={loading} className="pressable rounded-xl bg-primary">{loading ? "يُحفظ الروتين..." : "حفظ الروتين"}</Button></div>
      </form>
    </section>
  );
}

function RoutineEditForm({ routine, onClose, onSubmit, loading }: {
  routine: { id: number; name: string; period: RoutinePeriod; accent: string; isActive: boolean; items: { title: string; durationMinutes: number }[] };
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: { id: number; name: string; period: RoutinePeriod; accent: string; isActive: boolean; items: { title: string; durationMinutes: number }[] }) => void;
}) {
  const [name, setName] = useState(routine.name);
  const [period, setPeriod] = useState(routine.period);
  const [isActive, setIsActive] = useState(routine.isActive);
  const [items, setItems] = useState<RoutineStepDraft[]>(routine.items.map(item => makeRoutineStep(item.title, item.durationMinutes)));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return toast.error("اكتب اسم الروتين.");
    const normalized = items.map(item => ({ title: item.title.trim(), durationMinutes: item.durationMinutes })).filter(item => item.title.length > 0);
    if (!normalized.length) return toast.error("أضف خطوة واحدة على الأقل.");
    onSubmit({ id: routine.id, name: name.trim(), period, accent: period === "morning" ? "amber" : period === "evening" ? "sky" : "teal", isActive, items: normalized });
  };
  return (
    <section className="enter app-card mb-6 overflow-hidden border-primary/15">
      <div className="flex items-center justify-between border-b border-border/65 px-5 py-4"><div><p className="eyebrow">تعديل الروتين</p><h2 className="mt-1 font-bold">حدّث روتينك</h2></div><Button variant="ghost" size="icon" onClick={onClose} className="rounded-xl"><X className="size-4" /></Button></div>
      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div><label className="mb-2 block text-sm font-semibold">اسم الروتين</label><Input value={name} onChange={event => setName(event.target.value)} className="h-11 rounded-xl bg-background" /></div>
          <div><label className="mb-2 block text-sm font-semibold">موعد الروتين</label><PeriodPicker value={period} onChange={setPeriod} /></div>
        </div>
        <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/15 p-4"><div className="flex items-center justify-between"><div><h3 className="font-bold">خطوات الروتين</h3><p className="mt-1 text-xs text-muted-foreground">يمكنك تغيير ترتيبها أو مدتها أو حذفها.</p></div><span className="rounded-lg bg-secondary px-2 py-1 text-xs font-semibold text-primary">{items.length} خطوة</span></div><RoutineStepBuilder items={items} onChange={setItems} /></div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 p-3"><div><p className="text-sm font-semibold">تفعيل الروتين</p><p className="mt-1 text-xs text-muted-foreground">عند الإيقاف لن يدخل في حساب التقدم اليومي.</p></div><Switch checked={isActive} onCheckedChange={setIsActive} aria-label="تفعيل الروتين" /></div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose} className="rounded-xl">إلغاء</Button><Button type="submit" disabled={loading} className="pressable rounded-xl bg-primary">{loading ? "يُحفظ التعديل..." : "حفظ التعديل"}</Button></div>
      </form>
    </section>
  );
}
