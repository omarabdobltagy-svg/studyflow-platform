import React, { useMemo } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { durationLabel, nodeStateLabel, showsClock } from "./planClock";
import styles from "./WeekAgenda.module.css";
import { knownMinutesOf } from "../../core/estimate";

export type WeekAgendaNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  /** He began this lesson and has not finished it. */
  started?: boolean;
  /** How far in, only when a source said a number. */
  startedPercent?: number | null;
};

export type WeekAgendaDay = {
  date: string;
  nodes: WeekAgendaNode[];
};

/**
 * The week underneath its columns: every day that carries lessons, as thin
 * rows, with the day's own total beside its date. Days with nothing are left
 * out on purpose — the columns already show they are empty.
 *
 * The week total reads in whichever measure the student picked: lessons done
 * in task mode, minutes done in time mode.
 */
export function WeekAgenda({
  days,
  todayIso,
  onSelect,
  onComplete,
}: {
  days: WeekAgendaDay[];
  todayIso: string;
  onSelect: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
}) {
  const { metric } = useSieMetric();
  const clock = showsClock(metric);
  const loaded = useMemo(() => days.filter((day) => day.nodes.length > 0), [days]);
  const weekTotals = useMemo(() => {
    let lessons = 0;
    let done = 0;
    let minutes = 0;
    let doneMinutes = 0;
    for (const day of days) {
      for (const node of day.nodes) {
        const min = knownMinutesOf(node);
        lessons += 1;
        minutes += min;
        if (node.status === "done") {
          done += 1;
          doneMinutes += min;
        }
      }
    }
    const measured = clock ? doneMinutes : done;
    const of = clock ? minutes : lessons;
    return { lessons, done, minutes, doneMinutes, measured, of, pct: of > 0 ? Math.round((measured / of) * 100) : 0 };
  }, [days, clock]);

  const hero = (
    <section className={styles.hero} aria-label="مجموع الأسبوع">
      <div className={styles.heroTop}>
        <span className={styles.heroBig}>{arDigits(weekTotals.measured)}</span>
        <span className={styles.heroSmall}>
          {clock
            ? `دقيقة من ${arDigits(weekTotals.of)}`
            : `${weekTotals.lessons === 1 ? "درس" : weekTotals.lessons === 2 ? "درسان" : "دروس"} · ${weekTotals.done === 0 ? "ولا واحد خلص" : `خلصت ${arDigits(weekTotals.done)}`}`}
        </span>
      </div>
      <span className={styles.heroTrack} aria-hidden="true">
        <span className={styles.heroFill} style={{ width: `${weekTotals.pct}%` }} />
      </span>
    </section>
  );

  if (loaded.length === 0) {
    return (
      <div className={styles.wrap}>
        {hero}
        <p className={styles.empty}>مفيش دروس متخططة في الأسبوع ده.</p>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      {hero}
      {loaded.map((day) => {
        return (
          <section key={day.date} className={styles.day} data-today={day.date === todayIso ? "true" : "false"}>
            <button type="button" className={styles.head} onClick={() => onSelect(day.date)}>
              <span className={styles.headDay}>{formatArabicDateParts(day.date).full}</span>
              <span className={styles.headSum}>
                {arCount(day.nodes.length, AR_LESSON)}
              </span>
            </button>
            <ul className={styles.rows}>
              {day.nodes.map((node) => {
                const minutes = knownMinutesOf(node);
                const duration = durationLabel(metric, minutes);
                return (
                  <li key={node.id} className={styles.row} data-status={node.status} data-clock={clock ? "true" : "false"}>
                    {duration && <span className={styles.time}>{duration}</span>}
                    <span className={styles.text}>
                      <span className={styles.title}>{arDigits(node.title)}</span>
                      <span className={styles.meta}>
                        {arDigits(node.subjectName)} ·{" "}
{node.started && node.status !== "done" ? (
                          <span className={styles.started} data-state="started">
                            بدأت
                            {typeof node.startedPercent === "number" ? ` · ${arDigits(node.startedPercent)}%` : ""}
                          </span>
                        ) : (
                          <span className={styles.state} data-state={node.status}>
                            {nodeStateLabel(node.status)}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className={styles.trail}>
                      {node.status !== "done" && (
                        <button
                          type="button"
                          className={styles.doneBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            onComplete(node.id, minutes);
                          }}
                          aria-label={`تم: ${arTitle(node.title)}`}
                        >
                          تم
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default WeekAgenda;
