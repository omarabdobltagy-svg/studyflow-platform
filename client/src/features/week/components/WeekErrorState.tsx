import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import styles from "./WeekErrorState.module.css";

export interface WeekErrorStateProps {
  variant: "banner" | "full";
  onRetry: () => void;
  retrying?: boolean;
}

export function WeekErrorState({
  variant,
  onRetry,
  retrying = false,
}: WeekErrorStateProps) {
  if (variant === "banner") {
    return (
      <div
        className={styles.banner}
        role="alert"
        data-week-error="banner"
      >
        <span className={styles.bannerLead}>
          <AlertCircle size={16} strokeWidth={2} className={styles.bannerIcon} aria-hidden="true" />
          <p className={styles.bannerText}>حصلت مشكلة في التحديث</p>
        </span>
        <button
          type="button"
          className={styles.bannerRetry}
          onClick={onRetry}
          disabled={retrying}
          data-week-retry-btn="true"
        >
          <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
          <span>{retrying ? "بنحاول…" : "إعادة المحاولة"}</span>
        </button>
      </div>
    );
  }

  return (
    <section
      className={styles.fullCard}
      role="alert"
      data-week-error="full"
      aria-label="حصلت مشكلة في تحميل الأسبوع"
    >
      <span className={styles.fullIconWrap} aria-hidden="true">
        <AlertCircle size={20} strokeWidth={2} />
      </span>
      <h2 className={styles.fullTitle}>حصلت مشكلة في تحميل الأسبوع</h2>
      <p className={styles.fullBody}>
        اتأكد من اتصالك بالشبكة وجرّب تحدّث الصفحة تاني.
      </p>
      <button
        type="button"
        className={styles.fullRetry}
        onClick={onRetry}
        disabled={retrying}
        data-week-retry-btn="true"
      >
        <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
        <span>{retrying ? "بنحاول…" : "إعادة المحاولة"}</span>
      </button>
    </section>
  );
}

export default WeekErrorState;
