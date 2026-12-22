import React from "react";
import type { DayBucket } from "../domain/types";
import styles from "./SevenDayRhythmStrip.module.css";

type DotState = "done" | "active" | "upcoming";

function deriveDensityDots(day: DayBucket): DotState[] {
  if (day.tasks.length === 0) return [];
  const sample = day.tasks.slice(0, 3);
  return sample.map((task) => {
    if (task.status === "done") return "done";
    if (day.isToday || task.started || task.rawStatus === "active") return "active";
    return "upcoming";
  });
}

export function SevenDayRhythmStrip({
  days,
  selectedIso,
  onSelectDay,
}: {
  days: DayBucket[];
  selectedIso: string;
  onSelectDay: (iso: string) => void;
}) {
  return (
    <nav
      className={styles.strip}
      aria-label="إيقاع أيام الأسبوع السبعة"
      data-week-rhythm="true"
    >
      {days.map((day) => {
        const dots = deriveDensityDots(day);
        const isSelected = day.date === selectedIso;
        const examNote = day.exams.length > 0 ? " · فيه امتحان" : "";

        return (
          <button
            key={day.date}
            type="button"
            className={styles.dayBtn}
            data-day-pill={day.date}
            data-today={day.isToday ? "true" : "false"}
            data-selected={isSelected ? "true" : "false"}
            aria-pressed={isSelected}
            aria-label={`${day.fullLabel} — ${day.summary.text}${examNote}`}
            onClick={() => onSelectDay(day.date)}
          >
            <span className={styles.examSlot} aria-hidden="true">
              {day.exams.length > 0 ? <span className={styles.examDot} /> : null}
            </span>
            <span className={styles.weekday}>{day.weekdayShort}</span>
            <span className={styles.num}>{day.dayNumberAr}</span>
            <span className={styles.dots} aria-hidden="true">
              {dots.length > 0 ? (
                dots.map((state, idx) => (
                  <span key={`${day.date}_dot_${idx}`} className={styles.dot} data-state={state} />
                ))
              ) : (
                <span className={styles.dotQuiet} />
              )}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
