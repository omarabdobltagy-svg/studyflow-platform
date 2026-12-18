import React from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { Check } from "lucide-react";
import styles from "./WeekBoard.module.css";

/**
 * الأسبوع, literal: seven days laid out, always seven.
 *
 * The old week hid the bare days behind a footnote and stacked the loaded ones
 * as rows, so the screen answered "what is left to do" but not "what is on each
 * day". This draws the week as it is: one column per day across the week, one
 * row per day on a phone, the lessons inside their own day, and a day with
 * nothing drawn as a day with nothing rather than summarised away.
 */
/*
 * This board prints no durations and no counts today, so it does not read the
 * task/time switch. If it ever shows a number of minutes, a cap or a step
 * count, it must go through showsClock(useSieMetric().metric) like BoardScreen,
 * CanvasScreen, WeekAgenda, DayView and NodeOpenSheet do, or it becomes the
 * exception that makes the switch look broken again.
 */
export type WeekBoardNode = {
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
  return (
    <div className={styles.board}>
      {days.map((day) => {
        const parts = formatArabicDateParts(day.date);
        const isToday = day.date === todayIso;
        const isBare = day.nodes.length === 0;
        return (
          <section
            key={day.date}
            className={styles.col}
            data-today={isToday || undefined}
            data-bare={isBare || undefined}
          >
            <button
              type="button"
              className={styles.dayHead}
              onClick={() => onSelect?.(day.date)}
              aria-label={`افتح ${parts.full}`}
            >
              <span className={styles.dayName}>{parts.weekday}</span>
              <span className={styles.dayDate}>{parts.dayMonth}</span>
              {!isBare ? (
                <span className={styles.dayCount}>{arDigits(day.nodes.length)} دروس</span>
              ) : null}
              {isToday && <span className={styles.todayDot} aria-hidden="true" />}
            </button>

            {isBare ? (
              <p className={styles.bare}>مفيش دروس</p>
            ) : (
              <ul className={styles.list}>
                {day.nodes.map((node) => (
                  <li key={node.id}>
                    <div
                      className={styles.lesson}
                      data-done={node.status === "done" || undefined}
                      /* The card looks pressable, so it is: the whole tile
                         finishes the lesson, not only the small «تم» inside it. */
                      role={node.status === "done" ? undefined : "button"}
                      tabIndex={node.status === "done" ? undefined : 0}
                      onClick={
                        node.status === "done"
                          ? undefined
                          : () => onComplete(node.id, node.estimateMin)
                      }
                      onKeyDown={
                        node.status === "done"
                          ? undefined
                          : (event) => {
                              if (event.key !== "Enter" && event.key !== " ") return;
                              event.preventDefault();
                              onComplete(node.id, node.estimateMin);
                            }
                      }
                    >
                      <span className={styles.subject}>{node.subjectName}</span>
                      <span className={styles.title}>{node.title}</span>
                      {node.started && node.status !== "done" ? (
                        <span className={styles.started}>
                          بدأت
                          {typeof node.startedPercent === "number" ? ` · ${arDigits(node.startedPercent)}%` : ""}
                        </span>
                      ) : null}
                      {node.status === "done" ? (
                        <span className={styles.doneFlag}>
                          <Check size={12} strokeWidth={2.4} aria-hidden="true" />
                          خلصت
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={styles.doneBtn}
                          onClick={() => onComplete(node.id, node.estimateMin)}
                        >
                          تم
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {day.examIds.length > 0 && <p className={styles.exam}>امتحان</p>}
          </section>
        );
      })}
      <span className={styles.srOnly}>{arDigits(days.length)} أيام</span>
    </div>
  );
}
