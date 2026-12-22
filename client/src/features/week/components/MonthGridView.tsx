import React from "react";
import { num } from "@/sie/copy/format";
import { AR_WEEKDAY_SHORT } from "@/sie/screens/week/calendarGrid";
import type { MonthViewModel } from "../domain/types";
import styles from "./MonthGridView.module.css";

export interface MonthGridViewProps {
  viewModel: MonthViewModel;
  onSelectDay: (iso: string) => void;
}

export function MonthGridView({ viewModel, onSelectDay }: MonthGridViewProps) {
  const { matrix, selectedIso, periodLabelAr } = viewModel;

  return (
    <section
      className={styles.card}
      data-month-grid="true"
      data-month-calendar="true"
      aria-label={`تقويم ${periodLabelAr}`}
    >
      <div className={styles.headRow} role="row">
        {AR_WEEKDAY_SHORT.map((weekdayName) => (
          <span key={weekdayName} role="columnheader" className={styles.headCell}>
            {weekdayName}
          </span>
        ))}
      </div>

      <div className={styles.grid} role="grid" aria-label={`تقويم ${periodLabelAr}`}>
        {matrix.map((row, rowIdx) => (
          <div key={`row-${rowIdx}`} className={styles.weekRow} role="row">
            {row.map((cell) => {
              const isSelected = cell.date === selectedIso;
              const visibleTasks = cell.tasks.slice(0, 3);
              const extraCount = Math.max(0, cell.tasks.length - 3);
              const firstExam = cell.exams[0] ?? null;
              const labelParts = [cell.fullLabel];
              labelParts.push(cell.tasks.length > 0 ? cell.summary.text : "يوم هادي");
              if (firstExam) labelParts.push(`امتحان ${firstExam.subjectName}`);

              return (
                <button
                  key={cell.date}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  data-month-cell={cell.date}
                  data-in-month={cell.inMonth ? "true" : "false"}
                  data-today={cell.isToday ? "true" : undefined}
                  data-selected={isSelected ? "true" : undefined}
                  data-has-exam={firstExam ? firstExam.status : undefined}
                  className={styles.cell}
                  onClick={() => onSelectDay(cell.date)}
                  aria-label={labelParts.join(" — ")}
                >
                  <span className={styles.topMarks} aria-hidden="true">
                    {firstExam ? (
                      <span className={styles.examDot} data-status={firstExam.status} />
                    ) : null}
                  </span>

                  <span className={styles.dayNum}>{cell.dayNumberAr}</span>

                  <span className={styles.dotsRow} aria-hidden="true">
                    {visibleTasks.map((task) => {
                      const dotState =
                        task.status === "done"
                          ? "done"
                          : cell.isToday && task.status === "upcoming"
                            ? "active"
                            : "upcoming";
                      return (
                        <span
                          key={task.id}
                          className={styles.dot}
                          data-state={dotState}
                        />
                      );
                    })}
                    {extraCount > 0 ? (
                      <span className={styles.morePlus} data-more-tasks="true">
                        <bdi dir="ltr">+{num(extraCount)}</bdi>
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

export default MonthGridView;
