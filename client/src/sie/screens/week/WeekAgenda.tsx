import React, { useMemo } from "react";
import { arDigits } from "../../copy/ar";
import { nodeStateLabel } from "./planClock";
import type { DayBucket, TaskItem } from "@/features/week/domain/types";
import styles from "./WeekAgenda.module.css";

export type WeekAgendaNode = TaskItem;
export type WeekAgendaDay = DayBucket;

export function WeekAgenda({
  days,
  todayIso,
  pulseSentenceAr,
  onSelect,
  onComplete,
}: {
  days: DayBucket[];
  todayIso: string;
  pulseSentenceAr?: string;
  onSelect: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
}) {
  const loaded = useMemo(() => days.filter((day) => !day.isEmpty), [days]);

  if (loaded.length === 0) {
    return (
      <div className={styles.wrap}>
        {pulseSentenceAr ? <p className={styles.empty}>{pulseSentenceAr}</p> : null}
        <p className={styles.empty}>مفيش مهام متخططة في الأسبوع ده.</p>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      {pulseSentenceAr ? (
        <section className={styles.hero} aria-label="ملخص الأسبوع">
          <div className={styles.heroTop}>
            <span className={styles.heroSmall}>{pulseSentenceAr}</span>
          </div>
        </section>
      ) : null}
      {loaded.map((day) => (
        <section
          key={day.date}
          className={styles.day}
          data-today={day.date === todayIso ? "true" : "false"}
        >
          <button type="button" className={styles.head} onClick={() => onSelect(day.date)}>
            <span className={styles.headDay}>{day.fullLabel}</span>
            <span className={styles.headSum}>{day.summary.text}</span>
          </button>
          <ul className={styles.rows}>
            {day.tasks.map((task) => (
              <li key={task.id} className={styles.row} data-status={task.status}>
                {task.formattedDuration ? (
                  <span className={styles.time}>{task.formattedDuration}</span>
                ) : null}
                <span className={styles.text}>
                  <span className={styles.title}>{task.title}</span>
                  <span className={styles.meta}>
                    {task.subjectName} ·{" "}
                    {task.started && task.status !== "done" ? (
                      <span className={styles.started} data-state="started">
                        بدأت
                        {typeof task.startedPercent === "number"
                          ? ` · ${arDigits(task.startedPercent)}%`
                          : ""}
                      </span>
                    ) : (
                      <span className={styles.state} data-state={task.status}>
                        {nodeStateLabel(task.rawStatus)}
                      </span>
                    )}
                  </span>
                </span>
                <span className={styles.trail}>
                  {task.status === "upcoming" && (
                    <button
                      type="button"
                      className={styles.doneBtn}
                      onClick={(event) => {
                        event.stopPropagation();
                        onComplete(task.id, task.knownMinutes);
                      }}
                      aria-label={`تم: ${task.title}`}
                    >
                      تم
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default WeekAgenda;
