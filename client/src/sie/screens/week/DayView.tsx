import React, { useMemo } from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import styles from "./DayView.module.css";

export type DayViewNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
};

const START_HOUR = 15;

function timeLabel(minutesFromMidnight: number): string {
  const hour = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  const suffix = hour >= 12 ? "م" : "ص";
  const display = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  return `${arDigits(display)}:${arDigits(String(minutes).padStart(2, "0"))} ${suffix}`;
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
  const rows = useMemo(() => {
    let cursor = START_HOUR * 60;
    return nodes.map((node) => {
      const at = cursor;
      cursor += Math.max(15, node.estimateMin);
      return { node, at };
    });
  }, [nodes]);

  const totalMin = rows.reduce((sum, row) => sum + Math.max(15, row.node.estimateMin), 0);

  return (
    <section className={styles.wrap} aria-label={`خطة ${formatArabicDateParts(iso).full}`}>
      {rows.length === 0 ? (
        <p className={styles.empty}>مفيش حاجة متسجّلة على اليوم ده.</p>
      ) : (
        <ul className={styles.rows}>
          {rows.map(({ node, at }) => (
            <li key={node.id} className={styles.row} data-status={node.status}>
              <span className={styles.time}>{timeLabel(at)}</span>
              <span className={styles.text}>
                <span className={styles.title}>{arDigits(node.title)}</span>
                <span className={styles.meta}>
                  {arDigits(node.subjectName)} · {arDigits(Math.max(15, node.estimateMin))} دقيقة
                </span>
              </span>
              <span className={styles.state}>{stateLabel(node.status)}</span>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.foot}>
        {arDigits(rows.length)} {rows.length === 1 ? "درس" : "دروس"} · {arDigits(totalMin)} دقيقة
      </p>
    </section>
  );
}

export default DayView;
