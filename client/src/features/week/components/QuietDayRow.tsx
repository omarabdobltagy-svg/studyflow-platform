import React from "react";
import type { DayBucket } from "../domain/types";
import styles from "./QuietDayRow.module.css";

export interface QuietDayRowProps {
  day: DayBucket;
  carriedToWeekday?: string | null;
}

export function QuietDayRow({ day, carriedToWeekday }: QuietDayRowProps) {
  const quietLabel = carriedToWeekday
    ? `يوم هادي · اتنقل ل${carriedToWeekday.replace(/^ال/, "")}`
    : "يوم هادي";

  return (
    <div
      className={styles.row}
      data-day={day.date}
      data-quiet-day="true"
      data-empty-day="true"
      data-today={day.isToday ? "true" : undefined}
    >
      <span className={styles.dayLead}>
        <span className={styles.dayLabel}>
          {day.weekday} {day.dayMonth}
        </span>
        {day.isToday ? <span className={styles.todayTag}>النهاردة</span> : null}
      </span>

      <span className={styles.divider} aria-hidden="true" />

      {day.exams.length > 0 ? (
        <span className={styles.examBadges}>
          {day.exams.map((exam) => (
            <span
              key={exam.id}
              className={styles.examBadge}
              data-status={exam.status}
            >
              امتحان {exam.subjectName}
            </span>
          ))}
        </span>
      ) : (
        <span className={styles.quietText}>{quietLabel}</span>
      )}
    </div>
  );
}

export default QuietDayRow;
