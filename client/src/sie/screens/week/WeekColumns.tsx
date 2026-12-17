import React from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import styles from "./WeekColumns.module.css";

export type WeekColumnDay = {
  date: string;
  nodes: { id: string; status: string }[];
  examIds: string[];
};

const TASK_PX = 26;

/**
 * The week as one column per day, and each column measures the day's tasks:
 * its full height is how many tasks the day carries, the solid part is what is
 * done, the faint part is what is left. An empty day is a thin line.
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
  return (
    <div className={styles.cols} role="list">
      {days.map((day) => {
        const total = day.nodes.length;
        const done = day.nodes.filter((node) => node.status === "done").length;
        const dayNum = Number(day.date.slice(8, 10));
        const height = total === 0 ? 8 : 8 + total * TASK_PX;
        const donePct = total > 0 ? Math.round((done / total) * 100) : 0;
        return (
          <button
            key={day.date}
            type="button"
            role="listitem"
            className={styles.col}
            data-today={day.date === todayIso ? "true" : "false"}
            onClick={() => onSelect(day.date)}
            aria-label={`${formatArabicDateParts(day.date).full} — ${arCount(done, AR_LESSON)} من ${arCount(total, AR_LESSON)}`}
          >
            <span className={styles.track} style={{ height: `${height}px` }}>
              {total > 0 && (
                <>
                  <span className={styles.remaining} />
                  {done > 0 && <span className={styles.done} style={{ height: `${donePct}%` }} />}
                </>
              )}
            </span>
            {day.examIds.length > 0 ? <span className={styles.exam} aria-hidden="true" /> : <span className={styles.examGap} />}
            <span className={styles.dayNum}>{arDigits(dayNum)}</span>
            <span className={styles.count}>
              {total > 0 ? `${arDigits(done)} من ${arDigits(total)}` : "\u00A0"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default WeekColumns;
