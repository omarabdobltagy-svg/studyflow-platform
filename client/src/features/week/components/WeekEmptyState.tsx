import React from "react";
import { ArrowLeft, CalendarPlus, Check } from "lucide-react";
import { tasksAr } from "@/sie/copy/format";
import styles from "./WeekEmptyState.module.css";

export type WeekEmptyStateProps =
  | {
      variant: "empty";
      actionLabel?: string;
      onAction: () => void;
      secondaryLabel?: string;
      onSecondaryAction?: () => void;
    }
  | {
      variant: "allDone";
      doneTasks: number;
      formattedDuration?: string | null;
      onNextWeek: () => void;
    };

export function WeekEmptyState(props: WeekEmptyStateProps) {
  if (props.variant === "allDone") {
    const summaryText = `أنجزت ${tasksAr(props.doneTasks)}${props.formattedDuration ? ` · ${props.formattedDuration}` : ""}`;
    return (
      <section
        className={styles.card}
        data-week-empty="all-done"
        aria-label="قفّلت مهام الأسبوع كله"
      >
        <span className={styles.badge} data-variant="all-done">
          <Check size={13} strokeWidth={2.6} aria-hidden="true" />
          <span>أسبوع مكتمل</span>
        </span>
        <h2 className={styles.title}>قفّلت مهام الأسبوع كله</h2>
        <p className={styles.body}>{summaryText}</p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={props.onNextWeek}
            data-next-week-btn="true"
          >
            <span>شوف الأسبوع الجاي</span>
            <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className={styles.card}
      data-week-empty="empty"
      aria-label="أسبوع فاضي"
    >
      <span className={styles.badge} data-variant="empty">
        <CalendarPlus size={13} strokeWidth={2} aria-hidden="true" />
        <span>الأسبوع فاضي</span>
      </span>
      <h2 className={styles.title}>
        أسبوعك فاضي لسه — تحب نوزّعلك مهام من المنهج؟
      </h2>
      <p className={styles.body}>
        اختار دروسك اللي واقف عندها وهنرتّبلك جدول أسبوع متوازن على وقتك.
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={props.onAction}
          data-empty-action-btn="true"
        >
          <span>{props.actionLabel ?? "وزّع مهام من المنهج"}</span>
        </button>
        {props.secondaryLabel && props.onSecondaryAction ? (
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={props.onSecondaryAction}
          >
            {props.secondaryLabel}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export default WeekEmptyState;
