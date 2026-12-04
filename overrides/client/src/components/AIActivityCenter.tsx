import { useAuthSession } from "@/contexts/AuthSessionContext";
import { trpc } from "@/lib/trpc";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Loader2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toSafeDisplayText } from "@shared/safe-display";

type ActivityEvent = {
  stage: string;
  detail: string;
  status: "active" | "complete" | "failed";
  updatedAt: number;
};

type Activity = {
  id: string;
  kind: "assistant" | "planner" | "daily_plan" | "teacher_monitor";
  title: string;
  status: "running" | "complete" | "failed";
  stage: string;
  detail: string;
  events: ActivityEvent[];
  startedAt: number;
  updatedAt: number;
  completedAt: number | null;
  error?: string;
};

const kindLabel: Record<Activity["kind"], string> = {
  assistant: "المساعد الدراسي",
  planner: "مخطط المذاكرة",
  daily_plan: "خطة اليوم",
  teacher_monitor: "متابعة المدرسين",
};

function eventIcon(status: ActivityEvent["status"]) {
  if (status === "complete") return <CheckCircle2 className="size-3.5 text-emerald-600" />;
  if (status === "failed") return <AlertCircle className="size-3.5 text-destructive" />;
  return <Loader2 className="size-3.5 animate-spin text-primary" />;
}

export default function AIActivityCenter() {
  const { user, loading } = useAuthSession();
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const activityQuery = trpc.ai.activity.useQuery(undefined, {
    enabled: Boolean(user) && !loading,
    staleTime: 1_000,
    refetchOnWindowFocus: false,
    refetchInterval: query => query.state.data?.active?.length ? 1_500 : 10_000,
  });

  const active = activityQuery.data?.active ?? [];
  const recent = activityQuery.data?.recent ?? [];
  const current = active[0] ?? recent[0] ?? null;
  const showRecentFailure = current?.status === "failed"
    && current?.completedAt !== null
    && current?.completedAt !== undefined
    && now - current.completedAt < 15_000;
  const visible = Boolean(current && (current.status === "running" || showRecentFailure));

  useEffect(() => {
    if (!active.length && !showRecentFailure) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active.length, showRecentFailure]);

  useEffect(() => {
    if (current?.status === "running") setExpanded(false);
  }, [current?.id, current?.status]);

  const orderedEvents = useMemo(
    () => current?.events.slice(-8) ?? [],
    [current?.events],
  );

  if (!user || !visible || !current) return null;

  const isRunning = current.status === "running";
  const isFailed = current.status === "failed";
  const elapsedSeconds = Math.max(0, Math.floor(((current.completedAt ?? now) - current.startedAt) / 1_000));
  const elapsedLabel = elapsedSeconds >= 60
    ? Math.floor(elapsedSeconds / 60).toLocaleString("ar-EG") + " د " + (elapsedSeconds % 60).toLocaleString("ar-EG") + " ث"
    : elapsedSeconds.toLocaleString("ar-EG") + " ث";
  const completedEventCount = current.events.filter(event => event.status === "complete").length;
  const eventCount = current.events.length;
  const stageLabel = isRunning
    ? toSafeDisplayText(current.stage, "قيد التنفيذ")
    : isFailed ? "تعذّر إكمال العملية" : "اكتملت العملية";

  return (
    <AnimatePresence>
      <motion.aside
        key={current.id}
        dir="rtl"
        role="status"
        aria-live="polite"
        aria-label="حالة عمل الذكاء الاصطناعي"
        initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        className="fixed bottom-[calc(88px+env(safe-area-inset-bottom))] left-3 z-[120] w-[min(320px,calc(100vw-24px))] md:bottom-5 md:left-5"
      >
        <section className="sf-ai-activity-glass overflow-hidden rounded-[20px] border border-border/80 shadow-[0_18px_55px_-24px_rgba(0,0,0,.48)]">
          <header className="flex items-center gap-2.5 p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
              {isRunning ? <Sparkles className="size-4" /> : isFailed ? <AlertCircle className="size-4 text-destructive" /> : <CheckCircle2 className="size-4 text-emerald-600" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10px] font-semibold tracking-wide text-muted-foreground">{kindLabel[current.kind]}</p>
              <p className="mt-0.5 truncate text-xs font-bold text-foreground">{toSafeDisplayText(current.title, "نشاط في StudyFlow")}</p>
              <p className="mt-1 flex items-center gap-1.5 truncate text-[10px] text-muted-foreground">
                <span className={"size-1.5 shrink-0 rounded-full " + (isRunning ? "animate-pulse bg-primary" : isFailed ? "bg-destructive" : "bg-emerald-500")} />
                <span className="truncate">{stageLabel}</span>
              </p>
            </div>
            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">{elapsedLabel}</span>
            <button
              type="button"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={() => setExpanded(value => !value)}
              aria-label={expanded ? "طي تفاصيل نشاط الذكاء الاصطناعي" : "عرض تفاصيل نشاط الذكاء الاصطناعي"}
              aria-expanded={expanded}
            >
              {expanded ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
            </button>
          </header>

          {isRunning && (
            <div className="h-0.5 w-full overflow-hidden bg-muted/60" role="progressbar" aria-label="جاري تنفيذ الطلب" aria-valuetext="مؤشر انتظار غير محدد؛ لا توجد نسبة إنجاز دقيقة">
              <motion.div
                className="h-full w-1/3 rounded-full bg-primary"
                initial={{ x: "120%" }}
                animate={{ x: ["120%", "-120%"] }}
                transition={{ duration: 1.35, repeat: Infinity, ease: "linear" }}
              />
            </div>
          )}

          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.18 }}
                className="overflow-hidden"
              >
                <div className="border-t border-border/70 bg-muted/20 px-3.5 py-3">
                  <p className="mb-3 text-[11px] leading-5 text-muted-foreground">{toSafeDisplayText(current.detail, "التفاصيل غير متاحة حاليًا.")}</p>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-foreground">مراحل التنفيذ</span>
                    <span className="text-[10px] text-muted-foreground">{completedEventCount.toLocaleString("ar-EG")} من {eventCount.toLocaleString("ar-EG")} مكتملة</span>
                  </div>
                  <ol className="max-h-52 space-y-2 overflow-y-auto">
                    {orderedEvents.map(event => (
                      <li key={event.stage + "-" + event.updatedAt} className="flex items-start gap-2.5">
                        <span className="mt-0.5 shrink-0">{eventIcon(event.status)}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={"text-xs font-semibold " + (event.status === "active" ? "text-foreground" : "text-muted-foreground")}>{toSafeDisplayText(event.stage, "مرحلة تنفيذ")}</span>
                            {event.status === "active" && <span className="text-[10px] font-medium text-primary">جارٍ الآن</span>}
                            {event.status === "failed" && <span className="text-[10px] font-medium text-destructive">توقفت</span>}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{toSafeDisplayText(event.detail, "لا توجد تفاصيل إضافية لهذه المرحلة.")}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {isFailed && (
                    <p className="mt-3 rounded-xl border border-destructive/15 bg-destructive/5 px-3 py-2 text-[11px] leading-5 text-destructive">
                      تعذّر إكمال العملية. تفاصيل التشخيص متاحة للفريق التقني، ويمكنك مراجعة سجل النشاط.
                    </p>
                  )}
                  {!isRunning && !isFailed && (
                    <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="size-3.5" /> اكتملت العملية
                    </p>
                  )}
                  <a href="/ai-activity" className="mt-3 inline-flex text-xs font-semibold text-primary underline-offset-4 hover:underline">
                    فتح سجل أنشطة الذكاء الاصطناعي
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </motion.aside>
    </AnimatePresence>
  );
}
