import React, { useMemo, useState } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { durationLabel, nodeStateLabel, showsClock } from "./planClock";
import { FocusPanel } from "./FocusPanel";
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
  onNotUnderstood,
}: {
  iso: string;
  nodes: DayViewNode[];
  onComplete?: (nodeId: string, actualMin: number) => void;
  onNotUnderstood?: (nodeId: string) => void;
}) {
  const { metric } = useSieMetric();
  const clock = showsClock(metric);
  const [askedHere, setAskedHere] = useState<string | null>(null);

  const rows = useMemo(
    () => nodes.map((node) => ({ node, minutes: Math.max(15, node.estimateMin) })),
    [nodes],
  );

  /**
   * The plan is read in order, so only the first unfinished item of the day is
   * the one he is on now: that one carries the big «خلصت» and the quiet «مش
   * فاهم». Everything after it stays a small «تم», so the day never looks like
   * a list of equally urgent buttons.
   */
  const activeId = rows.find((row) => row.node.status !== "done")?.node.id ?? null;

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
              <li
                key={node.id}
                className={styles.row}
                data-status={node.status}
                data-clock={clock ? "true" : "false"}
                /* The row is the control: pressing anywhere on it finishes the
                   lesson, and the inner button stays for a clear target. */
                role={done || !onComplete ? undefined : "button"}
                tabIndex={done || !onComplete ? undefined : 0}
                onClick={
                  done || !onComplete
                    ? undefined
                    : (event) => {
                        const target = event.target as HTMLElement;
                        if (target.closest("button,a")) return;
                        onComplete(node.id, minutes);
                      }
                }
                onKeyDown={
                  done || !onComplete
                    ? undefined
                    : (event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        onComplete(node.id, minutes);
                      }
                }
              >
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
                  {!done && onComplete && node.id !== activeId && (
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
                {!done && node.id === activeId && onComplete ? (
                  <span className={styles.activeBlock}>
                    <button
                      type="button"
                      className={styles.primaryDone}
                      onClick={() => onComplete(node.id, minutes)}
                    >
                      خلصت
                    </button>
                    {onNotUnderstood ? (
                      <button
                        type="button"
                        className={styles.quietNotUnderstood}
                        onClick={() => {
                          onNotUnderstood(node.id);
                          setAskedHere(node.id);
                        }}
                      >
                        مش فاهم
                      </button>
                    ) : null}
                    {askedHere === node.id ? (
                      <p className={styles.askedNote} role="status">
                        سجّلناها. السؤال مستنيك على المحور — جاوبه وهنجهّز شرح تاني.
                      </p>
                    ) : null}
                    <FocusPanel nodeId={node.id} />
                  </span>
                ) : null}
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
