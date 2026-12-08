import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  ConfirmationBadge,
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useShell } from "@/contexts/ShellContext";
import { useIsMobile } from "@/hooks/useMobile";
import {
  buildCairoCalendarDateKeys,
  cairoDateKeyToDate,
  getCairoDateKey,
  groupItemsByCairoDate,
  shiftCairoCalendarCursor,
  type CairoCalendarMode,
} from "@/lib/cairo-calendar-utils";
import { useServerClock } from "@/lib/server-clock";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { getCairoSecondYearBaccalaureateExams } from "@shared/cairo-baccalaureate-exam-calendar";
import { buildMonthlyExamCoveredScope } from "@shared/monthly-exam-scope";
import { getSIESubject, getSIETeacher } from "@shared/sie-catalog";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldOff,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const typeMeta = {
  event: { label: "موعد", badgeClass: "sf-wine-badge" },
  study: { label: "مذاكرة", badgeClass: "sf-gold-pill" },
  goal: { label: "هدف", badgeClass: "sf-gold-pill" },
  task: { label: "مهمة", badgeClass: "sf-wine-badge" },
};
const weekdays = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];

function formatScheduleTimeAr(hhmm: string) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h < 12 ? "ص" : "م";
  const h12 = h % 12 || 12;
  return `${h12.toLocaleString("ar-EG")}:${String(m).padStart(2, "0")} ${period}`;
}

export default function Calendar() {
  const utils = trpc.useUtils();
  const isMobile = useIsMobile();
  const { openTaskDetail } = useShell();
  const { now: serverNow, status: serverClockStatus, refresh: refreshServerClock } = useServerClock();
  const [mode, setMode] = useState<CairoCalendarMode>("month");
  const [cursorDateKey, setCursorDateKey] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<{
    id: number;
    title: string;
    type: "event" | "study" | "goal";
    startAt: Date | string;
    color: string;
  } | null>(null);

  const eventsQuery = trpc.calendar.list.useQuery();
  const profileQuery = trpc.studentProfile.get.useQuery();
  const feedQuery = trpc.integrations.calendarFeedUrl.useQuery();

  useEffect(() => setMode(isMobile ? "agenda" : "month"), [isMobile]);
  useEffect(() => {
    if (serverNow && !cursorDateKey) setCursorDateKey(getCairoDateKey(serverNow));
  }, [serverNow, cursorDateKey]);

  const createEvent = trpc.calendar.create.useMutation({
    onSuccess: () => {
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setFormOpen(false);
      toast.success("تمت إضافة الموعد إلى التقويم.");
    },
    onError: error => toast.error(error.message),
  });

  const updateEvent = trpc.calendar.update.useMutation({
    onSuccess: () => {
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setEditingEvent(null);
      toast.success("تم تحديث الموعد.");
    },
    onError: error => toast.error(error.message),
  });

  const deleteEvent = trpc.calendar.delete.useMutation({
    onSuccess: () => {
      void utils.calendar.list.invalidate();
      void utils.dashboard.summary.invalidate();
      toast.success("تم حذف الموعد.");
    },
    onError: error => toast.error(error.message),
  });

  const toggleIcsFeed = trpc.integrations.toggle.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.integrations.calendarFeedUrl.invalidate(),
        utils.integrations.list.invalidate(),
      ]);
      toast.success("تم تحديث حالة مزامنة التقويم الخارجي (.ics).");
    },
    onError: error => toast.error(error.message || "تعذّر تحديث حالة موجز التقويم."),
  });

  const revokeIcsFeed = trpc.integrations.revoke.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.integrations.calendarFeedUrl.invalidate(),
        utils.integrations.list.invalidate(),
      ]);
      toast.success("تم تدوير التوقيع وإلغاء الرابط السابق. فعّل الموجز للحصول على الرابط الجديد.");
    },
    onError: error => toast.error(error.message || "تعذّر تدوير رابط التقويم."),
  });

  const todayKey = serverNow ? getCairoDateKey(serverNow) : null;
  const activeCursorKey = cursorDateKey ?? todayKey;
  const days = useMemo(
    () => (activeCursorKey ? buildCairoCalendarDateKeys(activeCursorKey, mode) : []),
    [activeCursorKey, mode],
  );
  const events = eventsQuery.data || [];
  const eventsByDate = useMemo(() => groupItemsByCairoDate(events as any[]), [events]);

  // Derive teacher sessions & exam scopes across visible days
  const selection = (profileQuery.data?.selection ?? {}) as Record<string, any>;
  const teacherSchedules = (selection.teacherSchedules ?? {}) as Record<
    string,
    Array<{ dayOfWeek: number; startTime: string }>
  >;
  const teacherChoices = (selection.teacherChoices ?? profileQuery.data?.teacherSelections ?? {}) as Record<
    string,
    string
  >;
  const customTeacherNames = (selection.customTeacherNames ?? {}) as Record<string, string>;
  const monthlyExamScopes = (selection.monthlyExamScopes ?? {}) as Record<string, unknown>;

  const teacherSessionsByDate = useMemo(() => {
    const map: Record<
      string,
      Array<{ id: string; subjectId: string; subjectName: string; teacherName: string; startTime: string }>
    > = {};
    for (const dayKey of days) {
      const date = cairoDateKeyToDate(dayKey);
      const dayOfWeek = date.getUTCDay();
      const items: Array<{
        id: string;
        subjectId: string;
        subjectName: string;
        teacherName: string;
        startTime: string;
      }> = [];
      for (const [subjectId, slots] of Object.entries(teacherSchedules)) {
        const subjectName = getSIESubject(subjectId)?.nameAr ?? subjectId;
        const teacherId = teacherChoices[subjectId];
        const teacherName =
          customTeacherNames[subjectId]?.trim() ||
          (teacherId && teacherId !== "__SKIP__" ? getSIETeacher(teacherId)?.nameAr : undefined) ||
          "المدرس";
        for (const slot of slots ?? []) {
          if (slot.dayOfWeek === dayOfWeek) {
            items.push({
              id: `session-${subjectId}-${dayKey}-${slot.startTime}`,
              subjectId,
              subjectName,
              teacherName,
              startTime: slot.startTime,
            });
          }
        }
      }
      if (items.length) map[dayKey] = items;
    }
    return map;
  }, [days, teacherSchedules, teacherChoices, customTeacherNames]);

  const examsList = useMemo(
    () => getCairoSecondYearBaccalaureateExams(profileQuery.data),
    [profileQuery.data],
  );
  const examsByDate = useMemo(() => {
    const map: Record<string, typeof examsList> = {};
    for (const exam of examsList) {
      (map[exam.date] ??= []).push(exam);
    }
    return map;
  }, [examsList]);

  const upcomingEvents = useMemo(
    () =>
      serverNow
        ? events
            .filter(event => new Date(event.startAt).getTime() >= serverNow.getTime())
            .slice(0, 8)
        : [],
    [events, serverNow?.getTime()],
  );
  const upcomingCount = useMemo(
    () =>
      serverNow
        ? events.filter(event => new Date(event.startAt).getTime() >= serverNow.getTime()).length
        : 0,
    [events, serverNow?.getTime()],
  );

  const monthTitle = activeCursorKey
    ? new Intl.DateTimeFormat("ar-EG", {
        month: "long",
        year: "numeric",
        timeZone: "Africa/Cairo",
      }).format(cairoDateKeyToDate(activeCursorKey))
    : "جارٍ مزامنة الوقت";

  const rangeTitle =
    mode === "agenda" && days.length
      ? new Intl.DateTimeFormat("ar-EG", {
          day: "numeric",
          month: "short",
          timeZone: "Africa/Cairo",
        }).format(cairoDateKeyToDate(days[0])) +
        " – " +
        new Intl.DateTimeFormat("ar-EG", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Africa/Cairo",
        }).format(cairoDateKeyToDate(days[days.length - 1]))
      : monthTitle;

  const moveCursor = (direction: -1 | 1) => {
    if (activeCursorKey) {
      setCursorDateKey(shiftCairoCalendarCursor(activeCursorKey, mode, direction));
    }
  };
  const changeMode = (nextMode: CairoCalendarMode) => {
    setMode(nextMode);
    if (nextMode === "month" && activeCursorKey) {
      setCursorDateKey(activeCursorKey.slice(0, 8) + "01");
    }
  };

  type CalendarEventItem = NonNullable<typeof eventsQuery.data>[number];

  const getItemMeta = (item: CalendarEventItem) => {
    if (item.source === "routine") {
      return {
        label: "روتين",
        confirmation: "confirmed" as const,
        badgeStatus: item.completed ? ("done" as const) : ("active" as const),
      };
    }
    if (item.source === "task") {
      return {
        label: item.completed ? "مهمة مكتملة" : "مهمة مستحقة",
        confirmation: "confirmed" as const,
        badgeStatus: item.completed ? ("done" as const) : ("todo" as const),
      };
    }
    return {
      label: typeMeta[item.type].label,
      confirmation: "confirmed" as const,
      badgeStatus: "connected" as const,
    };
  };

  const getItemTitle = (item: CalendarEventItem) =>
    item.source === "routine"
      ? `${item.title} · ${item.completedCount ?? 0}/${item.itemCount ?? 0}`
      : item.title;

  const renderEventActions = (event: CalendarEventItem) =>
    event.source === "event" ? (
      <div className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl"
          aria-label={`تعديل ${event.title}`}
          onClick={() =>
            setEditingEvent({
              id: Number(event.id.replace("event-", "")),
              title: event.title,
              type: event.type as "event" | "study" | "goal",
              startAt: event.startAt,
              color: event.color,
            })
          }
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
          aria-label={`حذف ${event.title}`}
          onClick={() => {
            if (window.confirm(`حذف موعد «${event.title}»؟`)) {
              deleteEvent.mutate({ id: Number(event.id.replace("event-", "")) });
            }
          }}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    ) : null;

  const feedData = feedQuery.data;
  const fullFeedUrl =
    feedData?.feedPath && typeof window !== "undefined"
      ? `${window.location.origin}${feedData.feedPath}`
      : feedData?.feedPath ?? null;

  const copyFeedUrl = async () => {
    if (!fullFeedUrl) return;
    try {
      await navigator.clipboard.writeText(fullFeedUrl);
      toast.success("تم نسخ رابط الاشتراك في التقويم (.ics).");
    } catch {
      toast.error("تعذّر النسخ التلقائي؛ انسخ الرابط يدويًا.");
    }
  };

  return (
    <DashboardLayout
      title="التقويم الأكاديمي"
      description="المواعيد الشخصية، مواعيد تسليم المهام، حصص المدرسين، ونطاقات الامتحانات مع مزامنة (.ics)."
      action={
        <Button
          disabled={!todayKey}
          onClick={() => setFormOpen(true)}
          className="sf-btn-gold min-h-[44px] rounded-xl text-xs"
        >
          <Plus className="size-4" />
          موعد جديد
        </Button>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-6">
        {!serverNow && (
          <SurfaceCard padding="sm" role="status">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground sm:text-sm">
                {serverClockStatus === "unavailable"
                  ? "تعذرت مزامنة الوقت من الخادم. لن نستخدم ساعة جهازك لتحديد اليوم."
                  : "جارٍ مزامنة الوقت من خادم StudyFlow."}
              </p>
              {serverClockStatus === "unavailable" && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] rounded-xl text-xs"
                  onClick={() => void refreshServerClock()}
                >
                  إعادة المحاولة
                </Button>
              )}
            </div>
          </SurfaceCard>
        )}

        {eventsQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void eventsQuery.refetch()}
            label="تعذّر تحميل عناصر التقويم."
          />
        )}

        {/* Metrics Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <MetricTile
            label="عناصر قادمة"
            value={upcomingCount}
            tone="gold"
            icon={<CalendarDays className="size-4" />}
            loading={eventsQuery.isLoading}
          />
          <MetricTile
            label="مواعيد اختبارات مرصودة"
            value={examsList.length}
            tone="wine"
            icon={<GraduationCap className="size-4" />}
          />
          <MetricTile
            label="حالة موجز .ics"
            value={feedData?.enabled ? "مفعّل" : "متوقف"}
            tone={feedData?.enabled ? "completed" : "default"}
            icon={<RefreshCw className="size-4" />}
            loading={feedQuery.isLoading}
          />
        </section>

        {/* Dedicated External Calendar Sync (.ics) Card */}
        <GlassPanel
          intensity="soft"
          accent="gold"
          padding="lg"
          data-testid="calendar-ics-sync-card"
        >
          <SectionHeader
            eyebrow="مزامنة خارجية آمنة · HMAC"
            title="مزامنة التقويم الخارجي (.ics)"
            description="اشترك بهذا الرابط في تقويم Google أو Apple أو Outlook لمزامنة المواعيد والمهام تلقائيًا. يمكنك تعطيله أو تدوير التوقيع لإبطال أي رابط قديم."
            badge={
              feedQuery.isLoading ? null : (
                <StatusBadge
                  status={feedData?.enabled ? "connected" : "disconnected"}
                  label={feedData?.enabled ? "الموجز نشط" : "الموجز متوقف"}
                />
              )
            }
          />

          <div className="mt-4 space-y-3">
            {fullFeedUrl && feedData?.enabled ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  readOnly
                  dir="ltr"
                  value={fullFeedUrl}
                  aria-label="رابط موجز التقويم الخارجي ICS"
                  className="min-h-[44px] flex-1 rounded-xl bg-[var(--sf-bg-base)] font-mono text-xs"
                />
                <Button
                  type="button"
                  onClick={() => void copyFeedUrl()}
                  className="sf-btn-gold min-h-[44px] shrink-0 rounded-xl text-xs"
                >
                  <Copy className="size-4" />
                  نسخ الرابط
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 text-xs leading-6 text-muted-foreground">
                {feedData?.enabled
                  ? "رابط الاشتراك غير متاح حاليًا لأن مفتاح توقيع الجلسة غير مهيأ على الخادم."
                  : "الموجز الخارجي متوقف حاليًا. فعّله لتوليد رابط اشتراك موقّع (.ics)."}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>
                  إصدار التوقيع:{" "}
                  <strong className="num text-foreground">
                    v{feedData?.tokenVersion ?? 1}
                  </strong>
                </span>
                {feedData?.revokedAt && (
                  <span>
                    آخر إلغاء:{" "}
                    {new Intl.DateTimeFormat("ar-EG", {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "Africa/Cairo",
                    }).format(new Date(feedData.revokedAt))}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={toggleIcsFeed.isPending || feedQuery.isLoading}
                  onClick={() =>
                    toggleIcsFeed.mutate({
                      providerKey: "calendar_ics_feed",
                      enabled: !feedData?.enabled,
                    })
                  }
                  className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
                >
                  {toggleIcsFeed.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  {feedData?.enabled ? "تعطيل المزامنة" : "تفعيل المزامنة"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={revokeIcsFeed.isPending || feedQuery.isLoading}
                  onClick={() => {
                    if (
                      window.confirm(
                        "هل تريد تدوير التوقيع وإبطال رابط .ics الحالي؟ ستحتاج لإعادة إضافته في تطبيقات التقويم بعد التفعيل.",
                      )
                    ) {
                      revokeIcsFeed.mutate({ providerKey: "calendar_ics_feed" });
                    }
                  }}
                  className="min-h-[44px] rounded-xl border-[var(--sf-wine-border)] text-xs font-bold text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                >
                  {revokeIcsFeed.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ShieldOff className="size-4" />
                  )}
                  تدوير / إلغاء الرابط
                </Button>
              </div>
            </div>
          </div>
        </GlassPanel>

        {formOpen && todayKey && (
          <EventForm
            defaultDate={todayKey}
            onClose={() => setFormOpen(false)}
            onSubmit={data => createEvent.mutate(data)}
            loading={createEvent.isPending}
          />
        )}

        {editingEvent && (
          <EventEditForm
            event={editingEvent}
            onClose={() => setEditingEvent(null)}
            loading={updateEvent.isPending}
            onSubmit={data => updateEvent.mutate(data)}
          />
        )}

        {/* Main Calendar Surface */}
        <SurfaceCard variant="elevated" padding="none" className="overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-[var(--sf-border-subtle)] px-4 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11 rounded-xl"
                  onClick={() => moveCursor(1)}
                  aria-label="الفترة التالية"
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11 rounded-xl"
                  onClick={() => moveCursor(-1)}
                  aria-label="الفترة السابقة"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <h2 className="mr-1 truncate text-base font-extrabold sm:text-lg">
                  {rangeTitle}
                </h2>
              </div>
              <Button
                variant="outline"
                className="min-h-[44px] shrink-0 rounded-xl border-[var(--sf-gold-border)] text-xs font-bold text-[var(--sf-gold)]"
                disabled={!todayKey}
                onClick={() => todayKey && setCursorDateKey(todayKey)}
              >
                اليوم
              </Button>
            </div>
            <div
              className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1 text-xs font-bold"
              role="group"
              aria-label="طريقة عرض التقويم"
            >
              {(
                [
                  ["agenda", "قائمة"],
                  ["week", "أسبوعي"],
                  ["month", "شهري"],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => changeMode(m)}
                  aria-pressed={mode === m}
                  className={cn(
                    "min-h-[44px] rounded-xl px-2 py-2 transition",
                    mode === m
                      ? "bg-[var(--sf-gold)] text-[#0B0B0D]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {mode === "agenda" ? (
            <div className="divide-y divide-[var(--sf-border-subtle)]">
              {days.map(dayKey => {
                const day = cairoDateKeyToDate(dayKey);
                const dayEvents = eventsByDate[dayKey] || [];
                const daySessions = teacherSessionsByDate[dayKey] || [];
                const dayExams = examsByDate[dayKey] || [];
                const isToday = dayKey === todayKey;

                return (
                  <section key={dayKey} className="px-4 py-4 sm:px-6">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p
                          className={cn(
                            "text-sm font-bold",
                            isToday ? "text-[var(--sf-gold-bright)]" : "text-foreground",
                          )}
                        >
                          {new Intl.DateTimeFormat("ar-EG", {
                            weekday: "long",
                            timeZone: "Africa/Cairo",
                          }).format(day)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Intl.DateTimeFormat("ar-EG", {
                            day: "numeric",
                            month: "long",
                            timeZone: "Africa/Cairo",
                          }).format(day)}
                        </p>
                      </div>
                      {isToday && <StatusBadge status="active" label="اليوم" size="sm" />}
                    </div>

                    {dayEvents.length || daySessions.length || dayExams.length ? (
                      <div className="space-y-2">
                        {dayExams.map(exam => {
                          const scope = buildMonthlyExamCoveredScope(
                            [exam.subjectId],
                            monthlyExamScopes,
                            exam.date,
                          );
                          const hasScope = scope.length > 0;
                          return (
                            <article
                              key={`exam-${exam.subjectId}-${exam.date}`}
                              className="flex flex-col gap-2 rounded-xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] p-3 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="sf-wine-badge">اختبار: {exam.subjectName}</span>
                                  <ConfirmationBadge
                                    status={hasScope ? "confirmed" : "estimated"}
                                    label={hasScope ? "نطاق محدد" : "مقترح المديرية"}
                                    size="sm"
                                  />
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {hasScope
                                    ? `يغطي ${scope.reduce((t, b) => t + b.lessonTitles.length, 0)} درسًا محددًا`
                                    : "راجع إعلان مدرستك لتأكيد النطاق"}
                                </p>
                              </div>
                            </article>
                          );
                        })}

                        {daySessions.map(session => (
                          <article
                            key={session.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-foreground">
                                حصة {session.subjectName} · {session.teacherName}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                الموعد الأسبوعي: {formatScheduleTimeAr(session.startTime)}
                              </p>
                            </div>
                            <ConfirmationBadge status="confirmed" label="جدول حصصك" size="sm" />
                          </article>
                        ))}

                        {dayEvents.map(event => {
                          const meta = getItemMeta(event);
                          const isTask = event.source === "task";
                          const numericTaskId = isTask
                            ? Number(String(event.id).replace("task-", ""))
                            : undefined;
                          return (
                            <article
                              key={event.id}
                              className="flex items-center gap-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3"
                            >
                              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                                <CalendarDays className="size-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                {isTask && numericTaskId ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openTaskDetail({
                                        taskId: numericTaskId,
                                        title: event.title,
                                        status: event.completed ? "done" : "todo",
                                        dueDate: event.startAt,
                                        source: "calendar",
                                        confirmationStatus: "confirmed",
                                      })
                                    }
                                    className="min-h-[44px] w-full text-right"
                                  >
                                    <p className="truncate text-sm font-bold text-foreground hover:text-[var(--sf-gold-bright)]">
                                      {getItemTitle(event)}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      <StatusBadge status={meta.badgeStatus} label={meta.label} size="sm" />
                                      <ConfirmationBadge status={meta.confirmation} size="sm" />
                                    </div>
                                  </button>
                                ) : (
                                  <>
                                    <p className="truncate text-sm font-bold text-foreground">
                                      {getItemTitle(event)}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2">
                                      <StatusBadge status={meta.badgeStatus} label={meta.label} size="sm" />
                                      <ConfirmationBadge status={meta.confirmation} size="sm" />
                                    </div>
                                  </>
                                )}
                              </div>
                              {renderEventActions(event)}
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl bg-[var(--sf-bg-base)] px-3.5 py-2.5 text-xs text-muted-foreground">
                        لا توجد عناصر مجدولة لهذا اليوم.
                      </p>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-7 border-b border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)]">
                  {weekdays.map(day => (
                    <div
                      key={day}
                      className="px-3 py-3 text-center text-xs font-bold text-muted-foreground"
                    >
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {days.map((dayKey, index) => {
                    const cellEvents = eventsByDate[dayKey] || [];
                    const cellSessions = teacherSessionsByDate[dayKey] || [];
                    const cellExams = examsByDate[dayKey] || [];
                    const isCurrentMonth = Boolean(
                      activeCursorKey && dayKey.slice(0, 7) === activeCursorKey.slice(0, 7),
                    );
                    const isToday = dayKey === todayKey;
                    const combinedCount =
                      cellEvents.length + cellSessions.length + cellExams.length;

                    return (
                      <div
                        key={`${dayKey}-${index}`}
                        className={cn(
                          "min-h-28 border-b border-l border-[var(--sf-border-subtle)] p-2",
                          !isCurrentMonth &&
                            mode === "month" &&
                            "bg-[var(--sf-bg-canvas)] text-muted-foreground/50",
                        )}
                      >
                        <span
                          className={cn(
                            "num flex size-7 items-center justify-center rounded-full text-xs",
                            isToday && "bg-[var(--sf-gold)] font-bold text-[#0B0B0D]",
                          )}
                        >
                          {new Intl.NumberFormat("ar-EG").format(Number(dayKey.slice(8, 10)))}
                        </span>
                        <div className="mt-2 space-y-1">
                          {cellExams.slice(0, 1).map(exam => (
                            <div
                              key={exam.subjectId}
                              className="truncate rounded-md border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-foreground"
                            >
                              امتحان: {exam.subjectName}
                            </div>
                          ))}
                          {cellSessions.slice(0, 1).map(sess => (
                            <div
                              key={sess.id}
                              className="truncate rounded-md border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--sf-gold-bright)]"
                            >
                              حصة {sess.subjectName}
                            </div>
                          ))}
                          {cellEvents.slice(0, 2).map(event => (
                            <div
                              key={event.id}
                              className="truncate rounded-md bg-[var(--sf-bg-base)] px-1.5 py-0.5 text-[11px] font-medium text-foreground"
                            >
                              {event.title}
                            </div>
                          ))}
                          {combinedCount > 3 && (
                            <p className="px-1 text-[11px] text-muted-foreground">
                              +{(combinedCount - 3).toLocaleString("ar-EG")} أخرى
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </SurfaceCard>

        {/* Upcoming Events Section */}
        <section className="space-y-3">
          <SectionHeader
            eyebrow="القادم"
            title="المواعيد والمهام القادمة"
            badge={<span className="sf-gold-pill num">{upcomingCount} عنصر</span>}
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {eventsQuery.isLoading ? (
              [0, 1, 2].map(i => <div key={i} className="sf-skeleton-shimmer h-24 w-full" />)
            ) : upcomingEvents.length ? (
              upcomingEvents.map(event => {
                const meta = getItemMeta(event);
                return (
                  <SurfaceCard
                    key={event.id}
                    as="article"
                    padding="sm"
                    className="flex min-w-0 items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                        <CalendarDays className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-foreground">
                          {getItemTitle(event)}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>{meta.label}</span>
                          <span>
                            ·{" "}
                            {new Intl.DateTimeFormat("ar-EG", {
                              day: "numeric",
                              month: "short",
                              timeZone: "Africa/Cairo",
                            }).format(new Date(event.startAt))}
                          </span>
                        </div>
                        <div className="mt-1.5">
                          <ConfirmationBadge status={meta.confirmation} size="sm" />
                        </div>
                      </div>
                    </div>
                    {renderEventActions(event)}
                  </SurfaceCard>
                );
              })
            ) : (
              <div className="col-span-full">
                <EmptyStateCard
                  compact
                  title="لا توجد مواعيد قادمة بعد"
                  description="أضف موعدًا أو جلسة مذاكرة لتظهر في جدولك وموجز .ics."
                  icon={<CalendarDays className="size-5" />}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}

function EventForm({
  defaultDate,
  onClose,
  onSubmit,
  loading,
}: {
  defaultDate: string;
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    title: string;
    type: "event" | "study" | "goal";
    startAt: Date;
    color: string;
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"event" | "study" | "goal">("event");
  const [date, setDate] = useState(defaultDate);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان الموعد.");
    onSubmit({
      title: title.trim(),
      type,
      startAt: cairoDateKeyToDate(date),
      color: type === "study" ? "gold" : type === "goal" ? "emerald" : "wine",
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">موعد جديد</p>
          <h2 className="mt-1 text-base font-bold">أضفه إلى تقويمك</h2>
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
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <label className="mb-2 block text-sm font-semibold">عنوان الموعد</label>
          <Input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="مثال: جلسة مراجعة الفصل الثالث"
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">النوع</label>
          <Select
            value={type}
            onValueChange={(value: "event" | "study" | "goal") => setType(value)}
          >
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="event">موعد</SelectItem>
              <SelectItem value="study">مذاكرة</SelectItem>
              <SelectItem value="goal">هدف</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">التاريخ</label>
          <Input
            type="date"
            value={date}
            onChange={event => setDate(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="flex items-end justify-end gap-2">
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
            إضافة
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

function EventEditForm({
  event,
  onClose,
  onSubmit,
  loading,
}: {
  event: {
    id: number;
    title: string;
    type: "event" | "study" | "goal";
    startAt: Date | string;
    color: string;
  };
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    id: number;
    title: string;
    type: "event" | "study" | "goal";
    startAt: Date;
    allDay: boolean;
    color: string;
  }) => void;
}) {
  const [title, setTitle] = useState(event.title);
  const [type, setType] = useState(event.type);
  const [date, setDate] = useState(getCairoDateKey(new Date(event.startAt)));

  const submit = (form: FormEvent) => {
    form.preventDefault();
    if (!title.trim()) return toast.error("اكتب عنوان الموعد.");
    onSubmit({
      id: event.id,
      title: title.trim(),
      type,
      startAt: new Date(`${date}T12:00:00`),
      allDay: false,
      color: type === "study" ? "gold" : type === "goal" ? "emerald" : "wine",
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">تعديل الموعد</p>
          <h2 className="mt-1 text-base font-bold">حدّث تفاصيل الموعد</h2>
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
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-3">
        <div className="sm:col-span-3">
          <label className="mb-2 block text-sm font-semibold">عنوان الموعد</label>
          <Input
            autoFocus
            value={title}
            onChange={input => setTitle(input.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">النوع</label>
          <Select
            value={type}
            onValueChange={(value: "event" | "study" | "goal") => setType(value)}
          >
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="event">موعد</SelectItem>
              <SelectItem value="study">مذاكرة</SelectItem>
              <SelectItem value="goal">هدف</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">التاريخ</label>
          <Input
            type="date"
            value={date}
            onChange={input => setDate(input.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="flex items-end justify-end gap-2">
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
