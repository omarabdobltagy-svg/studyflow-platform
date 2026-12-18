import React from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { Check } from "lucide-react";
import styles from "./WeekBoard.module.css";

/**
 * الأسبوع as a picture of the week: seven rows, one per day, each drawn to
 * scale against the heaviest day in the week. A lesson is a bar whose length is
 * its own minutes, so the shape of the week is read at a glance instead of
 * counted in sentences; a day with nothing is a dashed line, not a footnote.
 * Every row opens its day.
 */
export type WeekBoardNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  started?: boolean;
  startedPercent?: number | null;
};

export type WeekBoardDay = {
  date: string;
  nodes: WeekBoardNode[];
  examIds: string[];
};

export function WeekBoard({
  days,
  todayIso,
  onSelect,
  onComplete,
}: {
  days: WeekBoardDay[];
  todayIso: string;
  onSelect?: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
}) {
  const heaviest = days.reduce(
    (max, day) => Math.max(max, day.nodes.reduce((sum, node) => sum + Math.max(1, node.estimateMin), 0)),
    0,
  );
  const scale = heaviest > 0 ? heaviest : 1;

  return (
    <div className={styles.board}>
      {days.map((day) => {
        const parts = formatArabicDateParts(day.date);
        const isToday = day.date === todayIso;
        const isBare = day.nodes.length === 0;
        const done = day.nodes.filter((node) => node.status === "done").length;
        return (
          <section key={day.date} className={styles.row} data-today={isToday || undefined} data-bare={isBare || undefined}>
            <button type="button" className={styles.dayCell} onClick={() => onSelect?.(day.date)} aria-label={`افتح ${parts.full}`}>
              <span className={styles.dayName}>{parts.weekday}</span>
              <span className={styles.dayDate}>{arDigits(day.date.slice(8, 10))}</span>
            </button>

            <button
              type="button"
              className={styles.track}
              onClick={() => onSelect?.(day.date)}
              aria-label={`${parts.full} — ${arDigits(day.nodes.length)} دروس`}
            >
              {isBare ? (
                <span className={styles.emptyLine} aria-hidden="true" />
              ) : (
                day.nodes.map((node) => (
                  <span
                    key={node.id}
                    className={styles.seg}
                    data-done={node.status === "done" || undefined}
                    data-started={node.started && node.status !== "done" ? "1" : undefined}
                    style={{ width: `${Math.max(3, (Math.max(1, node.estimateMin) / scale) * 100)}%` }}
                  />
                ))
              )}
            </button>

            <div className={styles.pips}>
              {isBare ? (
                <span className={styles.pipEmpty}>—</span>
              ) : (
                day.nodes.map((node) => (
                  <span
                    key={node.id}
                    className={styles.pip}
                    data-done={node.status === "done" || undefined}
                    onClick={() => {
                      if (node.status !== "done") onComplete(node.id, node.estimateMin);
                    }}
                  />
                ))
              )}
            </div>

            {day.examIds.length > 0 ? <span className={styles.examFlag}>امتحان</span> : null}
            {!isBare && done === day.nodes.length ? (
              <span className={styles.doneFlag}>
                <Check size={12} strokeWidth={2.6} aria-hidden="true" />
              </span>
            ) : null}
          </section>
        );
      })}
      <span className={styles.srOnly}>{arDigits(days.length)} أيام</span>
    </div>
  );
}
