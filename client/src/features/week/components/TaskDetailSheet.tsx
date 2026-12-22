import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Lock, RotateCcw, X } from "lucide-react";
import { durationAr, num } from "@/sie/copy/format";
import { isolateLatin } from "@/sie/copy/bidi";
import { subjectToken } from "@/sie/design/subjectTone";
import { useStudySteps } from "@/sie/core/studySteps";
import { getStudyPlatform } from "@shared/platforms";
import type { TaskItem } from "../domain/types";
import styles from "./TaskDetailSheet.module.css";

export interface TaskDetailSheetProps {
  task: TaskItem | null;
  mode: "sheet" | "inline";
  open: boolean;
  onClose: () => void;
  onComplete: (task: TaskItem) => void;
  onReopen: (task: TaskItem) => void;
  onToggleStep?: (nodeId: string, stepId: string, done: boolean) => void;
  onGoToPrerequisite?: (task: TaskItem) => void;
}

function resolveSourceName(task: TaskItem): string {
  const platform = getStudyPlatform(task.platform);
  if (platform) return platform.nameAr;
  if (task.platform === "youtube") return "يوتيوب";
  if (task.sourceLabel) return task.sourceLabel;
  return "كتاب الوزارة";
}

function buildLockedPreviewText(task: TaskItem): string {
  if (task.prerequisiteLessonTitle) {
    return `المهمة دي مرتبطة بـ «${task.prerequisiteLessonTitle}» — خلّصه الأول عشان تتفتح.`;
  }
  return task.reasonText ?? "المهمة دي مرتبطة بدرس سابق — خلّصه الأول عشان تتفتح.";
}

function FallbackStudySteps({ task }: { task: TaskItem }) {
  const state = useStudySteps(
    {
      id: task.id,
      kind: task.kind,
      estimateMin: task.estimateMin,
      estimateStatus: task.estimateStatus,
    },
    true,
  );
  const steps = state.steps ?? [];

  if (state.generating && steps.length === 0) {
    return <p className={styles.stepFallbackNote}>بنجهّز خطوات الدرس…</p>;
  }
  if (steps.length === 0) {
    return state.fallbackReason ? (
      <p className={styles.stepFallbackNote}>{state.fallbackReason}</p>
    ) : null;
  }

  return (
    <div className={styles.sectionBlock}>
      <h3 className={styles.sectionTitle}>خطوات المذاكرة · {num(steps.length)}</h3>
      <ol className={styles.stepList} data-sheet-steps="true">
        {steps.slice(0, 5).map((step, idx) => (
          <li key={step.id} className={styles.stepReadOnly}>
            <span className={styles.stepCheck} aria-hidden="true">
              {num(step.order ?? idx + 1)}
            </span>
            <span className={styles.stepCopy}>
              <span className={styles.stepLabel}>{isolateLatin(step.label)}</span>
              {step.hint ? <span className={styles.stepHint}>{isolateLatin(step.hint)}</span> : null}
            </span>
            {step.minutes > 0 ? (
              <span className={styles.stepMin}>{durationAr(step.minutes)}</span>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TaskDetailSheet({
  task,
  mode,
  open,
  onClose,
  onComplete,
  onReopen,
  onToggleStep,
  onGoToPrerequisite,
}: TaskDetailSheetProps) {
  const titleId = useId();
  const [dragOffset, setDragOffset] = useState(0);
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    setDragOffset(0);
    dragStartYRef.current = null;
  }, [open, task?.id]);

  useEffect(() => {
    if (mode !== "sheet" || !open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, open, onClose]);

  if (!task) return null;
  if (mode === "sheet" && !open) return null;

  const isDone = task.status === "done";
  const isLocked = task.status === "locked";
  const platform = getStudyPlatform(task.platform);
  const sourceName = resolveSourceName(task);
  const unitText = task.unitName ?? task.lessonLabels[0] ?? null;
  const methodSteps = task.method?.steps ?? [];

  const statusLabel = isDone ? "خلصت" : isLocked ? "معاينة · مقفولة" : "مفتوحة";

  const content = (
    <>
      <div className={styles.badgeRow}>
        <span className={styles.subjectPill}>
          <span
            className={styles.subjectDot}
            style={{ background: subjectToken(task.subjectName) }}
            aria-hidden="true"
          />
          <span>{task.subjectName}</span>
        </span>
        {task.formattedDuration ? (
          <span className={styles.durationPill}>{task.formattedDuration}</span>
        ) : null}
        <span className={styles.statusPill} data-status={task.status}>
          {isDone ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : null}
          {isLocked ? <Lock size={11} strokeWidth={2} aria-hidden="true" /> : null}
          <span>{statusLabel}</span>
        </span>
      </div>

      <h2 id={titleId} className={styles.title} dir="auto">
        {task.title}
      </h2>

      <div className={styles.metaCard}>
        {task.teacherName ? (
          <p className={styles.metaLine}>
            <strong>المدرس:</strong> {task.teacherName}
          </p>
        ) : null}
        <p className={styles.metaLine}>
          <strong>المصدر:</strong> {sourceName}
        </p>
        {unitText ? (
          <p className={styles.metaLine}>
            <strong>الوحدة:</strong> {unitText}
          </p>
        ) : null}
        {task.reasonText && !isLocked ? (
          <p className={styles.metaLine}>{task.reasonText}</p>
        ) : null}
      </div>

      {platform?.siteUrl ? (
        <a
          className={styles.platformLink}
          href={platform.siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`افتح ${platform.nameAr} في تاب جديد`}
        >
          <span>افتح {platform.nameAr}</span>
          <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
        </a>
      ) : null}

      {isLocked ? (
        <div className={styles.lockedPreview} role="status" data-locked-preview="true">
          <Lock size={15} strokeWidth={2} className={styles.lockedIcon} aria-hidden="true" />
          <p className={styles.lockedText}>{buildLockedPreviewText(task)}</p>
        </div>
      ) : null}

      {task.resources.length > 0 ? (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>المحاضرات المرفقة</h3>
          <ul className={styles.resourceList}>
            {task.resources.map((res) => (
              <li key={res.title} className={styles.resourceItem}>
                <span dir="auto">{res.title}</span>
                {res.teacherName ? ` · ${res.teacherName}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {methodSteps.length > 0 ? (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>
            خطوات المذاكرة · {num(methodSteps.length)}
          </h3>
          <ol className={styles.stepList} data-sheet-steps="true">
            {methodSteps.map((step, idx) =>
              !isLocked && onToggleStep ? (
                <li key={step.id}>
                  <button
                    type="button"
                    className={styles.stepBtn}
                    aria-pressed={step.done}
                    onClick={() => onToggleStep(task.id, step.id, !step.done)}
                  >
                    <span
                      className={styles.stepCheck}
                      data-done={step.done ? "true" : undefined}
                      aria-hidden="true"
                    >
                      {step.done ? (
                        <Check size={13} strokeWidth={2.6} />
                      ) : (
                        num(step.order || idx + 1)
                      )}
                    </span>
                    <span className={styles.stepCopy}>
                      <span className={styles.stepLabel}>{isolateLatin(step.label)}</span>
                      {step.hint ? (
                        <span className={styles.stepHint}>{isolateLatin(step.hint)}</span>
                      ) : null}
                    </span>
                    {step.minutes > 0 ? (
                      <span className={styles.stepMin}>{durationAr(step.minutes)}</span>
                    ) : null}
                  </button>
                </li>
              ) : (
                <li key={step.id} className={styles.stepReadOnly}>
                  <span
                    className={styles.stepCheck}
                    data-done={step.done ? "true" : undefined}
                    aria-hidden="true"
                  >
                    {step.done ? (
                      <Check size={13} strokeWidth={2.6} />
                    ) : (
                      num(step.order || idx + 1)
                    )}
                  </span>
                  <span className={styles.stepCopy}>
                    <span className={styles.stepLabel}>{isolateLatin(step.label)}</span>
                    {step.hint ? (
                      <span className={styles.stepHint}>{isolateLatin(step.hint)}</span>
                    ) : null}
                  </span>
                  {step.minutes > 0 ? (
                    <span className={styles.stepMin}>{durationAr(step.minutes)}</span>
                  ) : null}
                </li>
              ),
            )}
          </ol>
        </div>
      ) : (
        <FallbackStudySteps task={task} />
      )}
    </>
  );

  const footerActions = isLocked ? (
    <button
      type="button"
      className={styles.prereqBtn}
      data-goto-prereq="true"
      onClick={() => onGoToPrerequisite?.(task)}
    >
      <span>
        {task.prerequisiteLessonTitle
          ? `اروح لـ «${task.prerequisiteLessonTitle}»`
          : "افتح الدرس السابق"}
      </span>
      <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
    </button>
  ) : isDone ? (
    <>
      <span className={styles.doneStatus} data-task-done-indicator="true">
        <Check size={15} strokeWidth={2.6} aria-hidden="true" />
        <span>خلصت المهمة</span>
      </span>
      <button
        type="button"
        className={styles.reopenBtn}
        data-reopen-task-btn="true"
        onClick={() => onReopen(task)}
      >
        <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
        <span>تراجع</span>
      </button>
    </>
  ) : (
    <button
      type="button"
      className={styles.completeBtn}
      data-complete-task-btn="true"
      onClick={() => onComplete(task)}
    >
      <Check size={16} strokeWidth={2.6} aria-hidden="true" />
      <span>خلصت</span>
    </button>
  );

  if (mode === "inline") {
    return (
      <section
        className={styles.inlineDrawer}
        data-task-detail-sheet="desktop"
        data-aside-task="true"
        aria-label="تفاصيل المهمة المفتوحة"
      >
        <div className={styles.inlineBody}>{content}</div>
        <div className={styles.inlineFooter}>{footerActions}</div>
      </section>
    );
  }

  return (
    <>
      <div
        className={styles.backdrop}
        data-sheet-backdrop="true"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles.bottomSheet}
        data-task-detail-sheet="mobile"
        style={dragOffset > 0 ? { transform: `translateY(${dragOffset}px)` } : undefined}
      >
        <div className={styles.sheetTop}>
          <div
            className={styles.dragZone}
            data-drag-handle="true"
            onPointerDown={(event) => {
              dragStartYRef.current = event.clientY;
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (dragStartYRef.current === null) return;
              const delta = Math.max(0, event.clientY - dragStartYRef.current);
              setDragOffset(delta);
            }}
            onPointerUp={() => {
              const offset = dragOffset;
              dragStartYRef.current = null;
              if (offset > 72) {
                setDragOffset(0);
                onClose();
              } else {
                setDragOffset(0);
              }
            }}
            onPointerCancel={() => {
              dragStartYRef.current = null;
              setDragOffset(0);
            }}
          >
            <span className={styles.dragPill} aria-hidden="true" />
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="إغلاق تفاصيل المهمة"
          >
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.scrollBody}>{content}</div>

        <div className={styles.footer}>{footerActions}</div>
      </section>
    </>
  );
}

export default TaskDetailSheet;
