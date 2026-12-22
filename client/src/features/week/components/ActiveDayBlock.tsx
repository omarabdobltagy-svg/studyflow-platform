import React from "react";
import { Check, ChevronDown } from "lucide-react";
import { num } from "@/sie/copy/format";
import { addDays } from "@/sie/screens/week/calendarGrid";
import type { DayBucket, TaskItem } from "../domain/types";
import { TaskItemCard } from "./TaskItemCard";
import styles from "./ActiveDayBlock.module.css";

export interface ActiveDayBlockProps {
  day: DayBucket;
  todayIso: string;
  collapsed: boolean;
  canCollapse: boolean;
  selectedTaskId?: string | null;
  onToggleCollapse: () => void;
  onCompleteTask: (nodeId: string, actualMin: number) => void;
  onReopenTask?: (nodeId: string) => void;
  onOpenTask: (task: TaskItem) => void;
  onSelectPinTask?: (task: TaskItem) => void;
}

export function ActiveDayBlock({
  day,
  todayIso,
  collapsed,
  canCollapse,
  selectedTaskId,
  onToggleCollapse,
  onCompleteTask,
  onReopenTask,
  onOpenTask,
  onSelectPinTask,
}: ActiveDayBlockProps) {
  const isTomorrow = !day.isToday && day.date === addDays(todayIso, 1);
  const allDone =
    day.summary.totalTasks > 0 && day.summary.doneTasks === day.summary.totalTasks;
  const partialDone =
    day.summary.doneTasks > 0 && day.summary.doneTasks < day.summary.totalTasks;
  const firstExam = day.exams[0] ?? null;

  return (
    <section
      className={styles.block}
      data-day={day.date}
      data-active-day="true"
      data-today={day.isToday ? "true" : undefined}
      data-collapsed={collapsed ? "true" : undefined}
      aria-label={day.fullLabel}
    >
      <header className={styles.header}>
        <div className={styles.lead}>
          <h3 className={styles.dayName}>{day.weekday}</h3>
          <span className={styles.dayDate}>{day.dayMonth}</span>
          {day.isToday ? <span className={styles.todayBadge}>النهاردة</span> : null}
          {isTomorrow ? <span className={styles.tomorrowBadge}>بكرة</span> : null}
          {firstExam ? (
            <span className={styles.examBadge} data-status={firstExam.status}>
              امتحان {firstExam.subjectName}
            </span>
          ) : null}
        </div>

        <div className={styles.end}>
          <span className={styles.summary}>
            {day.summary.text}
            {partialDone ? ` · خلصت ${num(day.summary.doneTasks)}` : ""}
          </span>

          {allDone ? (
            <span className={styles.donePill} aria-label="اليوم مكتمل">
              <Check size={12} strokeWidth={2.6} aria-hidden="true" />
            </span>
          ) : null}

          {canCollapse ? (
            <button
              type="button"
              className={styles.toggleBtn}
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? "افتح" : "اطوي"} مهام ${day.fullLabel}`}
            >
              <ChevronDown
                size={16}
                strokeWidth={2}
                className={styles.toggleIcon}
                data-open={!collapsed ? "true" : undefined}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>
      </header>

      {!collapsed ? (
        <div className={styles.taskList} data-day-tasks={day.date}>
          {day.tasks.map((task) => (
            <TaskItemCard
              key={task.id}
              task={task}
              selected={selectedTaskId === task.id}
              onComplete={onCompleteTask}
              onReopen={onReopenTask}
              onOpen={onOpenTask}
              onSelectPin={onSelectPinTask}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

export default ActiveDayBlock;
