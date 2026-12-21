import React from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "./planClock";
import styles from "./WeekColumns.module.css";
import { knownMinutesOf } from "../../core/estimate";

export type WeekColumnDay = {
  date: string;
  nodes: { id: string; status: string; estimateMin: number }[];
  examIds: string[];
};

const TASK_PX = 34;
const MINUTE_PX = 13;
const BAR_MIN_PX = 12;
const EMPTY_TICK_PX = 6;

/**
 * The week as one column per day, and each column measures the day in the
 * student's own unit: in task mode its full height is how many steps the day
 * carries, in time mode how many minutes. The solid part is what is done, the
 * faint part is what is left. An empty day is a thin line.
 */
export function WeekColumns({
  days,
  todayIso,
  onSelect,
}: {
  days: WeekColumnDay[];
  todayIso: string;
  onSelect: (iso: string) => void;
}) {
  const { metric } = useSieMetric();
  const clock = showsClock(metric);

  return (
    <div className={styles.cols} role="list">
      {days.map((day) => {
        const total = day.nodes.length;
        const done = day.nodes.filter((node) => node.status === "done").length;
        const totalMin = day.nodes.reduce((sum, node) => sum + knownMinutesOf(node), 0);
        const doneMin = day.nodes.reduce(
          (sum, node) => (node.status === "done" ? sum + knownMinutesOf(node) : sum),
          0,
        );
        const measured = clock ? doneMin : done;
        const of = clock ? totalMin : total;
        const dayNum = Number(day.date.slice(8, 10));
        const height =
          total === 0
            ? EMPTY_TICK_PX
            : BAR_MIN_PX + (clock ? Math.round(totalMin / 15) * MINUTE_PX : total * TASK_PX);
        const donePct = of > 0 ? Math.round((measured / of) * 100) : 0;
        const label = clock
          ? `${arDigits(doneMin)} من ${arDigits(totalMin)} دقيقة`
          : `${arCount(done, AR_LESSON)} من ${arCount(total, AR_LESSON)}`;
        return (
          <button
            key={day.date}
            type="button"
            role="listitem"
            className={styles.col}
            data-today={day.date === todayIso ? "true" : "false"}
            onClick={() => onSelect(day.date)}
            aria-label={`${formatArabicDateParts(day.date).full} — ${label}`}
          >
            <span
              className={styles.track}
              data-empty={total === 0 ? "true" : "false"}
              style={{ height: `${height}px` }}
            >
              {total > 0 && (
                <>
                  <span className={styles.remaining} />
                  {measured > 0 && <span className={styles.done} style={{ height: `${donePct}%` }} />}
                </>
              )}
            </span>
            {day.examIds.length > 0 ? <span className={styles.exam} aria-hidden="true" /> : <span className={styles.examGap} />}
            <span className={styles.dayNum}>{arDigits(dayNum)}</span>
            <span className={styles.count}>
              {total > 0 ? (clock ? `${arDigits(doneMin)} من ${arDigits(totalMin)}` : `${arDigits(done)} من ${arDigits(total)}`) : "\u00A0"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default WeekColumns;
