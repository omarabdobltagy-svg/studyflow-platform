import React, { useEffect, useRef, useState } from "react";
import { formatArabicDateParts } from "@/sie/copy/ar";
import type { DayBucket, TaskItem } from "../domain/types";
import { ActiveDayBlock } from "./ActiveDayBlock";
import { QuietDayRow } from "./QuietDayRow";
import styles from "./WeekAgendaList.module.css";

export interface WeekAgendaListProps {
  days: DayBucket[];
  todayIso: string;
  focusedIso?: string | null;
  focusSeq?: number;
  selectedTaskId?: string | null;
  onCompleteTask: (nodeId: string, actualMin: number) => void;
  onReopenTask?: (nodeId: string) => void;
  onOpenTask: (task: TaskItem) => void;
  onSelectPinTask?: (task: TaskItem) => void;
}

function defaultDayCollapsed(day: DayBucket): boolean {
  return (
    day.isPast &&
    day.summary.totalTasks > 0 &&
    day.summary.doneTasks === day.summary.totalTasks
  );
}

export function WeekAgendaList({
  days,
  todayIso,
  focusedIso,
  focusSeq = 0,
  selectedTaskId,
  onCompleteTask,
  onReopenTask,
  onOpenTask,
  onSelectPinTask,
}: WeekAgendaListProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!focusedIso || focusSeq <= 0) return;
    setCollapsedMap((prev) =>
      prev[focusedIso] === false ? prev : { ...prev, [focusedIso]: false },
    );

    const target = rootRef.current?.querySelector<HTMLElement>(
      `[data-day="${focusedIso}"]`,
    );
    if (!target) return;

    const topBar = document.querySelector<HTMLElement>('[data-week-topbar="true"]');
    const offset = (topBar?.getBoundingClientRect().height ?? 0) + 8;
    const rect = target.getBoundingClientRect();
    const nextTop = Math.max(0, window.scrollY + rect.top - offset);
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    window.scrollTo({ top: nextTop, behavior: reduce ? "auto" : "smooth" });
  }, [focusedIso, focusSeq]);

  return (
    <div
      className={styles.list}
      ref={rootRef}
      data-week-board="true"
      data-week-agenda="true"
    >
      {days.map((day, idx) => {
        if (day.isEmpty) {
          const next = days[idx + 1];
          const carriedTo =
            next && next.tasks.some((task) => task.movedFrom === day.date)
              ? formatArabicDateParts(next.date).weekday
              : null;
          return (
            <QuietDayRow
              key={day.date}
              day={day}
              carriedToWeekday={carriedTo}
            />
          );
        }

        const allDone =
          day.summary.totalTasks > 0 &&
          day.summary.doneTasks === day.summary.totalTasks;
        const canCollapse = day.isPast || allDone;
        const isCollapsed =
          canCollapse && (collapsedMap[day.date] ?? defaultDayCollapsed(day));

        return (
          <ActiveDayBlock
            key={day.date}
            day={day}
            todayIso={todayIso}
            collapsed={isCollapsed}
            canCollapse={canCollapse}
            selectedTaskId={selectedTaskId}
            onToggleCollapse={() =>
              setCollapsedMap((prev) => ({
                ...prev,
                [day.date]: !(prev[day.date] ?? defaultDayCollapsed(day)),
              }))
            }
            onCompleteTask={onCompleteTask}
            onReopenTask={onReopenTask}
            onOpenTask={onOpenTask}
            onSelectPinTask={onSelectPinTask}
          />
        );
      })}
    </div>
  );
}

export default WeekAgendaList;
