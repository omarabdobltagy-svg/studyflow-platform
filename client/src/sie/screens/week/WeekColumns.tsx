import React from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import styles from "./WeekColumns.module.css";

export type WeekColumnDay = {
  date: string;
  nodes: { estimateMin: number }[];
  examIds: string[];
};

/**
 * The week as thin columns: one grey column per day, its white extension is
 * that day's share of the busiest day, and an exam day carries a mark.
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
  const loads = days.map((day) => day.nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0));
  const max = Math.max(1, ...loads);

  return (
    <div className={styles.cols} role="list">
      {days.map((day, index) => {
        const pct = Math.round((loads[index] / max) * 100);
        const dayNum = Number(day.date.slice(8, 10));
        return (
          <button
            key={day.date}
            type="button"
            role="listitem"
            className={styles.col}
            data-today={day.date === todayIso ? "true" : "false"}
            onClick={() => onSelect(day.date)}
            aria-label={`${formatArabicDateParts(day.date).full} — ${arDigits(day.nodes.length)} دروس`}
          >
            <span className={styles.track}>
              <span className={styles.fill} style={{ height: `${pct}%` }} />
            </span>
            {day.examIds.length > 0 ? <span className={styles.exam} aria-hidden="true" /> : <span className={styles.examGap} />}
            <span className={styles.dayNum}>{arDigits(dayNum)}</span>
            <span className={styles.count}>{arDigits(day.nodes.length)}</span>
          </button>
        );
      })}
    </div>
  );
}

export default WeekColumns;
