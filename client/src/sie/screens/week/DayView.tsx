import React, { useMemo } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import styles from "./DayView.module.css";

export type DayViewNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
};

function durationLabel(minutes: number): string {
  return `${arDigits(minutes)} د`;
}

function stateLabel(status: string): string {
  if (status === "done") return "خلصت";
  if (status === "active") return "متاح دلوقتي";
  return "لسه";
}

/**
 * The day as a list of thin rows, the way the reference reads a day: time,
 * what it is, how long, and a small state. No coloured timeline.
 */
export function DayView({ iso, nodes }: { iso: string; nodes: DayViewNode[] }) {
  const rows = useMemo(
    () => nodes.map((node) => ({ node, minutes: Math.max(15, node.estimateMin) })),
    [nodes],
  );

  const totalMin = rows.reduce((sum, row) => sum + Math.max(15, row.node.estimateMin), 0);

  return (
    <section className={styles.wrap} aria-label={`خطة ${formatArabicDateParts(iso).full}`}>
      {rows.length === 0 ? (
        <p className={styles.empty}>مفيش حاجة متسجّلة على اليوم ده.</p>
      ) : (
        <ul className={styles.rows}>
          {rows.map(({ node, minutes }) => (
            <li key={node.id} className={styles.row} data-status={node.status}>
              <span className={styles.time}>{durationLabel(minutes)}</span>
              <span className={styles.text}>
                <span className={styles.title}>{arDigits(node.title)}</span>
                <span className={styles.meta}>
                  {arDigits(node.subjectName)}
                </span>
              </span>
              <span className={styles.state}>{stateLabel(node.status)}</span>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.foot}>
        {arCount(rows.length, AR_LESSON)} · {arDigits(totalMin)} دقيقة
      </p>
    </section>
  );
}

export default DayView;
