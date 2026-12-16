import React from "react";
import { ChevronLeft } from "lucide-react";
import { AR } from "../copy/ar";
import styles from "./ReasonLine.module.css";

export function ReasonLine({
  reason,
  onClick,
  expanded = false,
}: {
  reason: string;
  onClick?: () => void;
  expanded?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.trigger}
      onClick={onClick}
      aria-label={`${AR.workflow.whyPrefix} ${reason}`}
    >
      <span className={styles.content}>
        <span className={styles.badge}>{AR.workflow.whyPrefix}</span>
        <span className={[styles.text, expanded ? styles.textExpanded : ""].filter(Boolean).join(" ")}>
          {reason}
        </span>
      </span>
      <ChevronLeft size={16} strokeWidth={1.5} className={styles.arrow} aria-hidden="true" />
    </button>
  );
}
