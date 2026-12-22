import React from "react";
import type { DayBucket, TaskItem } from "../domain/types";
import { ActiveDayBlock } from "./ActiveDayBlock";
import styles from "./MonthSelectedDayPanel.module.css";

export interface MonthSelectedDayPanelProps {
  day: DayBucket;
  todayIso: string;
  selectedTaskId?: string | null;
  onCompleteTask: (nodeId: string, actualMin: number) => void;
  onReopenTask?: (nodeId: string) => void;
  onOpenTask: (task: TaskItem) => void;
  onSelectPinTask?: (task: TaskItem) => void;
}

export function MonthSelectedDayPanel({
  day,
  todayIso,
  selectedTaskId,
  onCompleteTask,
  onReopenTask,
  onOpenTask,
  onSelectPinTask,
}: MonthSelectedDayPanelProps) {
  const firstExam = day.exams[0] ?? null;

  return (
    <div className={styles.panel} data-month-selected-day={day.date}>
      {!day.isEmpty ? (
        <ActiveDayBlock
          day={day}
          todayIso={todayIso}
          collapsed={false}
          canCollapse={false}
          selectedTaskId={selectedTaskId}
          onToggleCollapse={() => {}}
          onCompleteTask={onCompleteTask}
          onReopenTask={onReopenTask}
          onOpenTask={onOpenTask}
          onSelectPinTask={onSelectPinTask}
        />
      ) : (
        <section
          className={styles.emptyCard}
          data-day={day.date}
          data-today={day.isToday ? "true" : undefined}
          aria-label={day.fullLabel}
        >
          <header className={styles.emptyHead}>
            <div className={styles.emptyLead}>
              <h3 className={styles.dayName}>{day.weekday}</h3>
              <span className={styles.dayDate}>{day.dayMonth}</span>
              {day.isToday ? <span className={styles.todayBadge}>النهاردة</span> : null}
              {firstExam ? (
                <span className={styles.examBadge} data-status={firstExam.status}>
                  امتحان {firstExam.subjectName}
                </span>
              ) : null}
            </div>
            <span className={styles.summary}>{day.summary.text}</span>
          </header>
          <p className={styles.emptyBody}>
            اليوم ده فاضي في الخطة — مفيش مهام مجدولة عليه.
          </p>
        </section>
      )}
    </div>
  );
}

export default MonthSelectedDayPanel;
