import React, { useMemo } from "react";
import { useLocation, useSearch } from "wouter";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { tasksAr, num } from "../../copy/format";
import { AppShell } from "../../shell/AppShell";
import { ErrorState, Skeleton } from "../../primitives";
import { DayView } from "./DayView";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { addDays } from "./calendarGrid";
import styles from "./PlanScreen.module.css";

/**
 * «شوف الخطة كلها» — the same day, on its own page.
 *
 * It used to be a dark canvas with its own counters, and the counters disagreed
 * with the plan they were counting (ten steps where the day had five). One plan
 * screen means one source: the day's nodes, the day's cards, and three numbers
 * taken from those same nodes.
 */
export default function PlanScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();

  /* The plan is today by default; a date from the calendar opens that day on
     the same screen instead of a second day view. */
  const search = useSearch();
  const wanted = new URLSearchParams(search).get("date");
  const days = snapshot?.plan.days ?? [];
  const today =
    (wanted && days.find((day) => day.date === wanted)) || days[0];
  const nodes = useMemo(
    () =>
      (today?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        started: node.started,
        startedPercent: node.startedPercent,
      })),
    [today],
  );

  /* Tomorrow, as a preview and not as a second plan: three lines at most, and
     one line for the rest. Today's card is the one that asks for something. */
  const tomorrow = useMemo(() => {
    const nextIso = addDays(today?.date ?? "", 1);
    const day = days.find((candidate) => candidate.date === nextIso);
    const list = day?.nodes ?? [];
    return {
      iso: nextIso,
      total: list.length,
      shown: list.slice(0, 3).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
      })),
    };
  }, [days, today]);

  const numbers = useMemo(() => {
    const done = nodes.filter((node) => node.status === "done");
    const left = nodes.filter((node) => node.status !== "done");
    return {
      done: done.length,
      left: left.length,
      leftMin: left.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0),
      total: nodes.length,
    };
  }, [nodes]);

  return (
    <AppShell title="المحور" accent="none" activeRoute="/week" snapshot={snapshot}>
      {isLoading ? (
        <Skeleton variant="list" />
      ) : isError || !snapshot || !today ? (
        <ErrorState message={error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"} onRetry={() => void refetch()} />
      ) : (
        <div className={styles.wrap}>
          {/* The date strip: one plan screen still has to be able to move. */}
          <header className={styles.strip}>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="اليوم الجاي"
              onClick={() => setLocation(`/horizon?date=${addDays(today.date, 1)}`)}
            >
              <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <label className={styles.datePill}>
              <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className={styles.dateText}>{arDigits(formatArabicDateParts(today.date).full)}</span>
              <input
                type="date"
                className={styles.dateInput}
                value={today.date}
                aria-label="اختار يوم"
                onChange={(event) => {
                  if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) {
                    setLocation(`/horizon?date=${event.target.value}`);
                  }
                }}
              />
            </label>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="اليوم اللي فات"
              onClick={() => setLocation(`/horizon?date=${addDays(today.date, -1)}`)}
            >
              <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </header>
          {/* Three numbers, all from the same list under them. */}
          <div className={styles.numbers}>
            <span className={styles.number}>
              <b>{`${num(numbers.done)} من ${num(numbers.total)}`}</b>
              <span>خلصت</span>
            </span>
            <span className={styles.number}>
              <b>{tasksAr(numbers.left)}</b>
              <span>فاضلة</span>
            </span>
            <span className={styles.number}>
              {/* A count beside a spelled-out duration read as two kinds of
                  number. Both are numerals, each with its unit. */}
              <b>
                <bdi dir="ltr">{num(numbers.leftMin)}</bdi> دقيقة
              </b>
              <span>قادمة</span>
            </span>
          </div>
          <DayView
            iso={today.date}
            hideSummary
            flushBottom
            nodes={nodes}
            onNotUnderstood={(nodeId) => actions.markMissed.mutate({ nodeId, cause: "not_understood" })}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
            onReopen={(nodeId) => actions.reopenNode.mutate({ nodeId })}
          />
          <section className={styles.tomorrow} aria-label="بكرة">
            <div className={styles.tomorrowHead}>
              <span className={styles.tomorrowTitle}>
                بكرة · {formatArabicDateParts(tomorrow.iso).weekday}
              </span>
              <span className={styles.tomorrowCount}>
                {tomorrow.total === 0 ? "" : `${tasksAr(tomorrow.total)}`}
              </span>
            </div>
            {tomorrow.total === 0 ? (
              <p className={styles.tomorrowEmpty}>بكرة فاضي — تحب تحط فيه حاجة؟</p>
            ) : (
              <ul className={styles.tomorrowList}>
                {tomorrow.shown.map((node) => (
                  <li key={node.id} className={styles.tomorrowRow} data-done={node.status === "done" || undefined}>
                    <span className={styles.tomorrowName}>{node.title}</span>
                    <span className={styles.tomorrowMeta}>
                      {arDigits(node.estimateMin)} د
                    </span>
                  </li>
                ))}
                {tomorrow.total > tomorrow.shown.length ? (
                  <li className={styles.tomorrowMore}>
                    {`و${tasksAr(tomorrow.total - tomorrow.shown.length)} كمان`}
                  </li>
                ) : null}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
