import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useSearch } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Segmented, Skeleton } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { MonthCalendar, type CalendarDay } from "./MonthCalendar";

import { AR_CARD, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { weekOf } from "./calendarGrid";
import { DayView } from "./DayView";
import { WeekAgenda } from "./WeekAgenda";
import { WeekColumns } from "./WeekColumns";
import { CalendarDays, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { addDays } from "./calendarGrid";
import styles from "./WeekScreen.module.css";

/**
 * الأسبوع as a calendar: a month grid that owns the screen, a week strip for
 * the week you are standing in, and the selected day's plan underneath it.
 * The selected date lives in the URL, so a reload returns to the same day.
 */
type CalendarView = "day" | "week" | "month";

const VIEW_OPTIONS = [
  { value: "day" as const, label: "يوم" },
  { value: "week" as const, label: "أسبوع" },
  { value: "month" as const, label: "شهر" },
];

export function WeekScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const sheets = useSheetParams();
  const [dayFull, setDayFull] = useState(false);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const rootRef = useRef<HTMLDivElement>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${snapshot?.plan.days.length ?? 0}`);

  const days = snapshot?.plan.days ?? [];
  const todayIso = days[0]?.date ?? "";
  const fromUrl = new URLSearchParams(search).get("date");
  const selectedIso = fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : todayIso;

  const rawView = new URLSearchParams(search).get("view");
  const view: CalendarView = rawView === "day" || rawView === "week" || rawView === "month" ? rawView : "week";
  const select = (iso: string) => setLocation(`/week?date=${iso}&view=${view}`);
  const setView = (next: CalendarView) => setLocation(`/week?date=${selectedIso}&view=${next}`);

  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const dayNodes = useMemo(
    () =>
      (byDate.get(selectedIso)?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
      })),
    [byDate, selectedIso],
  );
  const weekDays = useMemo(
    () =>
      weekOf(selectedIso).map((iso) => {
        const day = byDate.get(iso);
        return {
          date: iso,
          dayLabel: formatArabicDateParts(iso).full,
          examIds: byDate.get(iso)?.examIds ?? [],
          nodes: (day?.nodes ?? []).map((node) => ({
            id: node.id,
            title: node.title,
            subjectName: node.subjectName,
            estimateMin: node.estimateMin,
            status: node.status,
          })),
        };
      }),
    [byDate, selectedIso],
  );

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }
    if (days.length === 0) {
      return (
        <EmptyState
          body={AR.week.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    const calendarDays: CalendarDay[] = days.map((day) => ({
      date: day.date,
      dayLabel: day.dayLabel,
      capMin: day.capMin,
      loadMin: day.loadMin,
      isBuffer: day.isBuffer,
      examIds: day.examIds,
      nodes: day.nodes.map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        lessonLabels: node.lessonLabels,
        source: node.source
          ? { label: node.source.label, teacherName: node.source.teacherName, platform: node.source.platform }
          : null,
        reasonText: node.reason?.text,
      })),
    }));

    let weekLessons = 0;
    let weekMinutes = 0;
    let weekDoneMinutes = 0;
    for (const day of weekDays) {
      for (const node of day.nodes) {
        const min = Math.max(15, node.estimateMin);
        weekLessons += 1;
        weekMinutes += min;
        if (node.status === "done") weekDoneMinutes += min;
      }
    }
    const weekPct = weekMinutes > 0 ? Math.round((weekDoneMinutes / weekMinutes) * 100) : 0;

    const weekHero = (
      <section className={styles.wkHero} aria-label="مجموع الأسبوع">
        <div className={styles.wkTop}>
          <span className={styles.wkBig}>{arDigits(weekLessons)}</span>
          <span className={styles.wkSmall}>
            {weekLessons === 1 ? "درس" : weekLessons === 2 ? "درسان" : "دروس"} · {arDigits(weekMinutes)} دقيقة
          </span>
        </div>
        <span className={styles.wkTrack} aria-hidden="true">
          <span className={styles.wkFill} style={{ width: `${weekPct}%` }} />
        </span>
      </section>
    );

    const shift = (delta: number) => {
      if (view === "month") {
        const [y, m] = selectedIso.split("-").map(Number);
        const nextMonth = m + delta;
        const year = nextMonth < 1 ? y - 1 : nextMonth > 12 ? y + 1 : y;
        const month = nextMonth < 1 ? 12 : nextMonth > 12 ? 1 : nextMonth;
        const day = Math.min(Number(selectedIso.slice(8, 10)) || 1, 28);
        select(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        return;
      }
      select(addDays(selectedIso, (view === "day" ? 1 : 7) * delta));
    };
    const headText =
      view === "month"
        ? `${formatArabicDateParts(`${selectedIso.slice(0, 7)}-01`).dayMonth} ${selectedIso.slice(0, 4)}`
        : view === "week"
          ? `${formatArabicDateParts(weekDays[0]?.date ?? selectedIso).dayMonth} — ${formatArabicDateParts(weekDays[6]?.date ?? selectedIso).dayMonth}`
          : formatArabicDateParts(selectedIso).full;

    return (
      <div className={styles.weekWrap} ref={rootRef}>
        <header className={styles.calHead}>
          <button type="button" className={styles.navBtn} aria-label="السابق" onClick={() => shift(-1)}>
            <ChevronRight size={18} strokeWidth={1.8} />
          </button>

          <label className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            <span className={styles.dateText}>{arDigits(headText)}</span>
            <input
              type="date"
              className={styles.dateInput}
              value={selectedIso}
              aria-label="اختار يوم"
              onChange={(event) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) select(event.target.value);
              }}
            />
          </label>

          <button type="button" className={styles.navBtn} aria-label="التالي" onClick={() => shift(1)}>
            <ChevronLeft size={18} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            className={styles.expandBtn}
            aria-label="افتح العرض على الشاشة كاملة"
            onClick={() => setDayFull(true)}
          >
            <Maximize2 size={14} strokeWidth={1.9} />
          </button>
        </header>

        <Segmented<CalendarView>
          value={view}
          onValueChange={setView}
          options={VIEW_OPTIONS}
          ariaLabel="عرض التقويم"
        />

        {view === "week" ? (
          <>
            {weekHero}
            <WeekColumns days={weekDays} todayIso={todayIso} onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)} />
            <WeekAgenda
              days={weekDays.map((day) => ({ date: day.date, nodes: day.nodes }))}
              todayIso={todayIso}
              onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)}
            />
          </>
        ) : view === "day" ? (
          <DayView iso={selectedIso} nodes={dayNodes} />
        ) : (
          <MonthCalendar
            days={calendarDays}
            todayIso={todayIso}
            mode={snapshot.plan.mode}
            selectedIso={selectedIso}
            onSelect={select}
            view="month"
            hideHead
          />
        )}

        {dayFull && createPortal(
          <div className={styles.dayFull} role="dialog" aria-modal="true" aria-label="العرض على الشاشة كاملة">
            <button type="button" className={styles.dayFullClose} onClick={() => setDayFull(false)}>
              اقفل
            </button>
            {view === "week" ? (
              <>
                {weekHero}
                <WeekColumns days={weekDays} todayIso={todayIso} onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)} />
                <WeekAgenda
                  days={weekDays.map((day) => ({ date: day.date, nodes: day.nodes }))}
                  todayIso={todayIso}
                  onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)}
                />
              </>
            ) : view === "day" ? (
              <DayView iso={selectedIso} nodes={dayNodes} />
            ) : (
              <MonthCalendar
                days={calendarDays}
                todayIso={todayIso}
                mode={snapshot.plan.mode}
                selectedIso={selectedIso}
                onSelect={select}
                view="month"
                hideHead
              />
            )}
          </div>,
          document.body,
        )}
      </div>
    );
  };

  return (
    <AppShell
      title={view === "day" ? "اليوم" : view === "week" ? "الأسبوع" : "الشهر"}
      accent="none"
      activeRoute="/week"
      snapshot={snapshot}
    >
      {renderBody()}
    </AppShell>
  );
}
export default WeekScreen;
