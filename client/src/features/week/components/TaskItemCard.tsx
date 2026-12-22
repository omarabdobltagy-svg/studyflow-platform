import React, { useState } from "react";
import { Check, ChevronLeft, Lock } from "lucide-react";
import { num } from "@/sie/copy/format";
import { subjectShortName } from "@/sie/copy/subjects";
import { subjectToken } from "@/sie/design/subjectTone";
import { getStudyPlatform } from "@shared/platforms";
import type { TaskItem } from "../domain/types";
import styles from "./TaskItemCard.module.css";

export interface TaskItemCardProps {
  task: TaskItem;
  selected?: boolean;
  onComplete: (nodeId: string, actualMin: number) => void;
  onReopen?: (nodeId: string) => void;
  onOpen: (task: TaskItem) => void;
  onSelectPin?: (task: TaskItem) => void;
}

function resolveSourceKindLabel(task: TaskItem): string {
  const platform = getStudyPlatform(task.platform);
  if (platform) return platform.nameAr;
  if (task.platform === "youtube") return "يوتيوب";
  if (task.kind === "practice") return "تدريب";
  if (task.kind === "review") return "مراجعة";
  if (task.kind === "exam") return "امتحان";
  if (task.sourceLabel) return "محاضرة";
  return "كتاب الوزارة";
}

function formatShortDuration(task: TaskItem): string | null {
  if (task.knownMinutes > 0 && task.knownMinutes < 60) {
    return `${num(Math.round(task.knownMinutes))} د`;
  }
  return task.formattedDuration;
}

function buildLockMessage(task: TaskItem): string {
  if (task.prerequisiteLessonTitle) {
    return `المهمة دي مرتبطة بـ «${task.prerequisiteLessonTitle}» — خلّصه الأول عشان تتفتح.`;
  }
  return task.reasonText ?? "المهمة دي مرتبطة بخطوة سابقة — خلّصها الأول عشان تتفتح.";
}

export function TaskItemCard({
  task,
  selected = false,
  onComplete,
  onReopen,
  onOpen,
  onSelectPin,
}: TaskItemCardProps) {
  const [lockOpen, setLockOpen] = useState(false);

  const isDone = task.status === "done";
  const isLocked = task.status === "locked";
  const durationLabel = formatShortDuration(task);
  const lockMessage = isLocked ? buildLockMessage(task) : undefined;

  const metaParts: string[] = [subjectShortName(task.subjectName)];
  if (task.teacherName) metaParts.push(task.teacherName);
  metaParts.push(resolveSourceKindLabel(task));

  const handleStatusClick = () => {
    if (isLocked) {
      setLockOpen((prev) => !prev);
      onSelectPin?.(task);
      return;
    }
    if (isDone) {
      if (onReopen) onReopen(task.id);
      else onOpen(task);
      return;
    }
    onComplete(task.id, task.knownMinutes);
  };

  const handleBodyClick = () => {
    if (isLocked) {
      setLockOpen((prev) => !prev);
      onSelectPin?.(task);
      return;
    }
    onOpen(task);
  };

  const statusAriaLabel = isLocked
    ? `مقفولة: ${task.title} — اعرف السبب`
    : isDone
      ? onReopen
        ? `إلغاء إتمام: ${task.title}`
        : `مكتملة: ${task.title}`
      : `علّم كمكتملة: ${task.title}`;

  return (
    <article
      className={styles.card}
      data-task-card="true"
      data-task-id={task.id}
      data-status={task.status}
      data-selected={selected ? "true" : undefined}
    >
      <button
        type="button"
        className={styles.statusBtn}
        onClick={handleStatusClick}
        aria-label={statusAriaLabel}
        aria-expanded={isLocked ? lockOpen : undefined}
        title={lockMessage}
      >
        <span className={styles.statusCircle} data-status={task.status} aria-hidden="true">
          {isDone ? (
            <Check size={13} strokeWidth={2.6} />
          ) : isLocked ? (
            <Lock size={12} strokeWidth={2} />
          ) : null}
        </span>
      </button>

      <button
        type="button"
        className={styles.bodyBtn}
        onClick={handleBodyClick}
        title={lockMessage}
        aria-expanded={isLocked ? lockOpen : undefined}
      >
        <span className={styles.mainCopy}>
          <span className={styles.title} dir="auto">
            {task.title}
          </span>
          <span className={styles.metaRow}>
            <span
              className={styles.subjectDot}
              style={{ background: subjectToken(task.subjectName) }}
              aria-hidden="true"
            />
            <span className={styles.metaText}>{metaParts.join(" · ")}</span>
          </span>
        </span>

        <span className={styles.endMeta}>
          {durationLabel ? <span className={styles.duration}>{durationLabel}</span> : null}
          <ChevronLeft
            size={16}
            strokeWidth={2}
            className={styles.chevron}
            data-open={isLocked && lockOpen ? "true" : undefined}
            aria-hidden="true"
          />
        </span>
      </button>

      {isLocked && lockOpen ? (
        <div className={styles.lockNote} role="status" data-lock-note="true">
          <p className={styles.lockNoteText}>{lockMessage}</p>
          <button
            type="button"
            className={styles.lockDetailsBtn}
            onClick={() => onOpen(task)}
          >
            التفاصيل
          </button>
        </div>
      ) : null}
    </article>
  );
}

export default TaskItemCard;
