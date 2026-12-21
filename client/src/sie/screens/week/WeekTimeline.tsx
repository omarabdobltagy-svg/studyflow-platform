import React, { useMemo } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { durationAr, num, pct } from "../../copy/format";
import { useSieMetric } from "../../design/metric";
import { durationLabel, nodeStateLabel, showsClock } from "./planClock";
import styles from "./WeekTimeline.module.css";
import { knownMinutesOf } from "../../core/estimate";

/**
 * The week, rebuilt around what a student actually has.
 *
 * The old week laid seven equal columns across the page and filled them with
 * nothing: most days carry one lesson, so it read as a grid of holes and the
 * bar chart above it was measuring absence. This is a list of the week's real
 * work instead. Days with lessons are rows you can act on; days with nothing
 * are one quiet line, not three empty columns. The measure at the top answers
 * "how much of this week is done" in the student's own unit — tasks by
 * default, minutes when they switch — and every number is Latin.
 */

export type WeekTimelineNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
};

export type WeekTimelineDay = {
  date: string;
  nodes: WeekTimelineNode[];
  examIds: string[];
};

export function WeekTimeline({
  days,
  todayIso,
  onComplete,
}: {
  days: WeekTimelineDay[];
  todayIso: string;
  onComplete: (nodeId: string, actualMin: number) => void;
}) {
  const { metric } = useSieMetric();
  const clock = showsClock(metric);

  const totals = useMemo(() => {
    let planned = 0;
    let done = 0;
    let minutes = 0;
    let doneMinutes = 0;
    for (const day of days) {
      for (const node of day.nodes) {
        const min = knownMinutesOf(node);
        planned += 1;
        minutes += min;
        if (node.status === "done") {
          done += 1;
          doneMinutes += min;
        }
      }
    }
    const measured = clock ? doneMinutes : done;
    const of = clock ? minutes : planned;
    return { planned, done, minutes, doneMinutes, measured, of, pct: of > 0 ? Math.round((measured / of) * 100) : 0 };
  }, [days, clock]);

  const loaded = days.filter((day) => day.nodes.length > 0);
  const empty = days.filter((day) => day.nodes.length === 0);

  return (
    <div className={styles.wrap}>
      <section className={styles.head} aria-label="مجموع الأسبوع">
        {totals.planned > 0 && totals.measured === 0 ? (
          <p className={styles.headNote} data-empty="true">
            لسه مبدأتش الأسبوع ده. عندك{" "}
            {totals.planned === 1
              ? "درس واحد"
              : totals.planned === 2
                ? "درسين"
                : totals.planned <= 10
                  ? `${num(totals.planned)} دروس`
                  : `${num(totals.planned)} درس`}{" "}
            مستنيينك، وأول ما تخلص واحد هتلاقي التقدّم هنا.
          </p>
        ) : (
        <>
        <div className={styles.headTop}>
          <span className={styles.headBig}>{num(totals.measured)}</span>
          <span className={styles.headOf}>
            {clock
              ? `من أصل ${num(totals.of)} دقيقة`
              : totals.of === 1
                ? "من أصل درس واحد"
                : totals.of === 2
                  ? "من أصل درسين"
                  : totals.of <= 10
                    ? `من أصل ${num(totals.of)} دروس`
                    : `من أصل ${num(totals.of)} درس`}
          </span>
        </div>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.trackDone} style={{ width: `${totals.pct}%` }} />
        </span>
        <p className={styles.headNote}>
          {totals.planned === 0
            ? "مفيش دروس متخططة في الأسبوع ده."
            : totals.done === totals.planned
              ? "خلّصت كل اللي في الأسبوع."
              : `${pct(totals.pct)} خلصت · فاضل ${clock ? durationAr(totals.minutes - totals.doneMinutes) : arCount(totals.planned - totals.done, AR_LESSON)}`}
        </p>
        </>
        )}
      </section>

      <div className={styles.list}>
        {loaded.map((day) => {
          const isToday = day.date === todayIso;
          const dayDone = day.nodes.filter((node) => node.status === "done").length;
          const parts = formatArabicDateParts(day.date);
          return (
            <section key={day.date} className={styles.day} data-today={isToday ? "true" : "false"}>
              <header className={styles.dayHead}>
                <span className={styles.dayName}>
                  {isToday ? <span className={styles.todayDot} aria-hidden="true" /> : null}
                  {parts.weekday}
                </span>
                <span className={styles.dayDate}>{num(parts.dayMonth)}</span>
                <span className={styles.daySum}>
                  {dayDone > 0 ? `${num(dayDone)} من ${num(day.nodes.length)}` : arCount(day.nodes.length, AR_LESSON)}
                </span>
              </header>
              {day.examIds.length > 0 ? (
                <p className={styles.examLine}>
                  <span className={styles.examDot} aria-hidden="true" />
                  امتحان في اليوم ده
                </p>
              ) : null}
              <ul className={styles.rows}>
                {day.nodes.map((node) => {
                  const minutes = knownMinutesOf(node);
                  const duration = durationLabel(metric, minutes);
                  return (
                    <li key={node.id} className={styles.row} data-status={node.status}>
                      <span className={styles.rowText}>
                        <span className={styles.rowTitle}>{arDigits(node.title)}</span>
                        <span className={styles.rowMeta}>
                          {arDigits(node.subjectName)}
                          {duration ? <span className={styles.rowDur}> · {duration}</span> : null}
                        </span>
                      </span>
                      {node.status === "done" ? (
                        <span className={styles.rowState} data-state="done">
                          {nodeStateLabel(node.status)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={styles.rowDone}
                          onClick={() => onComplete(node.id, minutes)}
                          aria-label={`تم: ${arTitle(node.title)}`}
                        >
                          تم
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {empty.length > 0 ? (
          <p className={styles.emptyLine}>
            <span className={styles.emptyDash} aria-hidden="true" />
            {empty.length === 1
              ? `${formatArabicDateParts(empty[0].date).weekday} فاضي، مفيش حاجة متخططة`
              : `${num(empty.length)} أيام فاضية: ${empty
                  .map((day) => formatArabicDateParts(day.date).weekday)
                  .join(" · ")}`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default WeekTimeline;
