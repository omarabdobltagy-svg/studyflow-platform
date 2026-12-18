import React, { useMemo, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Segmented, Skeleton} from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { MonthCalendar, type CalendarDay } from "./MonthCalendar";

import { AR_CARD, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { weekOf } from "./calendarGrid";
import { DayView } from "./DayView";
import { WeekAgenda } from "./WeekAgenda";
import { WeekBoard } from "./WeekBoard";
import { WeekColumns } from "./WeekColumns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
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
  const actions = useCoreActions();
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
        started: node.started,
        startedPercent: node.startedPercent,
      })),
    [byDate, selectedIso],
  );
  // The week strip is the seven days around the selected day, not the calendar
  // week it happens to sit in. On the last day of a calendar week the strip was
  // six finished days and the student saw an empty week.
  const weekDates = useMemo(() => {
    const calendarWeek = weekOf(selectedIso);
    const index = calendarWeek.indexOf(selectedIso);
    const remaining = index >= 0 ? calendarWeek.length - 1 - index : 0;
    if (remaining >= 3) return calendarWeek;
    return Array.from({ length: 7 }, (_, i) => addDays(selectedIso, i));
  }, [selectedIso]);
  const weekDays = useMemo(
    () =>
      weekDates.map((iso) => {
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
            started: node.started,
            startedPercent: node.startedPercent,
            movedFrom: (node as unknown as { movedFrom?: string }).movedFrom,
          })),
        };
      }),
    [byDate, weekDates],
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

    const shift = (delta: number) => {
      if (view === "month") {
        const [y, m] = selectedIso.split("-").map(Number);
        const nextMonth = m + delta;
        const year = nextMonth < 1 ? y - 1 : nextMonth > 12 ? y + 1 : y;
        const month = nextMonth < 1 ? 12 : nextMonth > 12 ? 1 : nextMonth;
        // Keep the same day of the month when it exists there, and take the
        // month's last day when it does not. Never drift backwards to the 28th.
        const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const wanted = Number(selectedIso.slice(8, 10)) || 1;
        select(`${year}-${String(month).padStart(2, "0")}-${String(Math.min(wanted, lastDayOfMonth)).padStart(2, "0")}`);
        return;
      }
      select(addDays(selectedIso, (view === "day" ? 1 : 7) * delta));
    };
    const headText =
      view === "month"
        ? `${formatArabicDateParts(selectedIso).dayMonth} ${selectedIso.slice(0, 4)}`
        : view === "week"
          ? `${formatArabicDateParts(weekDays[0]?.date ?? selectedIso).dayMonth} — ${formatArabicDateParts(weekDays[6]?.date ?? selectedIso).dayMonth}`
          : formatArabicDateParts(selectedIso).full;

    return (
      <div className={styles.weekWrap} ref={rootRef}>
        <header className={styles.calHead}>
          {/* Two arrows move the whole window; the day strip below still jumps
              by day. */}
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shift(-1)}
            aria-label={view === "month" ? "الشهر اللي فات" : view === "week" ? "الأسبوع اللي فات" : "اليوم اللي فات"}
          >
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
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
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shift(1)}
            aria-label={view === "month" ? "الشهر الجاي" : view === "week" ? "الأسبوع الجاي" : "اليوم الجاي"}
          >
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </header>

        {/* The strip belongs to the day view: in the week and month views the
            days are already on screen, and a second row of the same dates
            pushed the week itself below the fold. */}
        {view === "day" ? (
        <div className={styles.dayStrip} role="group" aria-label="أيام الأسبوع">
          {weekDays.map((day) => (
            <button
              key={day.date}
              type="button"
              className={styles.dayPip}
              data-today={day.date === todayIso || undefined}
              data-selected={day.date === selectedIso || undefined}
              aria-label={formatArabicDateParts(day.date).full}
              aria-pressed={day.date === selectedIso}
              onClick={() => select(day.date)}
            >
              {arDigits(day.date.slice(8, 10))}
            </button>
          ))}
        </div>

        ) : null}

        {/* One clear way to the whole plan. The dock stays as it is: this is a
            link on the week, not a new tab. */}


        {/* The view switch and the one link to the whole plan share a row: the
            link used to sit on a line of its own, half a screen of nothing. */}
        <div className={styles.viewRow}>
          <Segmented<CalendarView>
            value={view}
            onValueChange={setView}
            options={VIEW_OPTIONS}
            ariaLabel="عرض التقويم"
          />
          {view === "day" ? (
            <button type="button" className={styles.horizonLink} onClick={() => setLocation("/horizon")}>
              شوف الخطة كلها
            </button>
          ) : null}
        </div>

        {view === "week" ? (
          <WeekBoard
            days={weekDays.map((day) => ({ date: day.date, nodes: day.nodes, examIds: day.examIds }))}
            todayIso={todayIso}
            onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
          />
        ) : view === "day" ? (
          <DayView
            iso={selectedIso}
            onNotUnderstood={(nodeId) => actions.markMissed.mutate({ nodeId, cause: "not_understood" })}
            nodes={dayNodes}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
          />
        ) : (
          <MonthCalendar
            days={calendarDays}
            todayIso={todayIso}
            selectedIso={selectedIso}
            /* A day pressed in the month opens that day itself: the grid is a
               map, and a map you cannot enter is a picture. */
            onSelect={(iso) => setLocation(`/week?date=${iso}&view=day`)}
            view="month"
            hideHead
          />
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
