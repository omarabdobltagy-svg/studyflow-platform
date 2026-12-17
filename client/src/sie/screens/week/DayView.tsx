import React, { useMemo } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { durationLabel, nodeStateLabel, showsClock } from "./planClock";
import styles from "./DayView.module.css";

export type DayViewNode = {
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

/**
 * The day as a list of thin rows, the way the reference reads a day: time,
 * what it is, how long, and a small state. No coloured timeline.
 *
 * A lesson is finished from here, exactly as it is from the week agenda: the
 * day view is not a read-only copy of the week.
 */
export function DayView({
  iso,
  nodes,
  onComplete,
}: {
  iso: string;
  nodes: DayViewNode[];
  onComplete?: (nodeId: string, actualMin: number) => void;
}) {
  const { metric } = useSieMetric();
  const clock = showsClock(metric);

  const rows = useMemo(
    () => nodes.map((node) => ({ node, minutes: Math.max(15, node.estimateMin) })),
    [nodes],
  );

  const totalMin = rows.reduce((sum, row) => sum + row.minutes, 0);
  const doneMin = rows.reduce((sum, row) => (row.node.status === "done" ? sum + row.minutes : sum), 0);

  return (
    <section className={styles.wrap} aria-label={`خطة ${formatArabicDateParts(iso).full}`}>
      {rows.length === 0 ? (
        <p className={styles.empty}>مفيش حاجة متسجّلة على اليوم ده.</p>
      ) : (
        <ul className={styles.rows}>
          {rows.map(({ node, minutes }) => {
            const duration = durationLabel(metric, minutes);
            const done = node.status === "done";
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
                  {!done && onComplete && (
                    <button
                      type="button"
                      className={styles.doneBtn}
                      onClick={() => onComplete(node.id, minutes)}
                      aria-label={`تم: ${node.title}`}
                    >
                      تم
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className={styles.foot}>
        {arCount(rows.length, AR_LESSON)}
        {clock && rows.length > 0
          ? ` · ${arDigits(doneMin)} من ${arDigits(totalMin)} د`
          : ""}
      </p>
    </section>
  );
}

export default DayView;
