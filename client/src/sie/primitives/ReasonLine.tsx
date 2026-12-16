import React from "react";
import { ChevronLeft } from "lucide-react";
import { AR, arDigits } from "../copy/ar";
import styles from "./ReasonLine.module.css";

export function ReasonLine({
  reason,
  onClick,
  expanded = false,
  clock = true,
}: {
  reason: string;
  onClick?: () => void;
  expanded?: boolean;
  /** Task mode carries no clock: the minutes stay out of the sentence. */
  clock?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.trigger}
      onClick={onClick}
      aria-label={`${AR.workflow.whyPrefix} ${clock ? arDigits(reason) : AR.workflow.railTaskNote}`}
    >
      <span className={styles.content}>
        <span className={styles.badge}>{AR.workflow.whyPrefix}</span>
        <span className={[styles.text, expanded ? styles.textExpanded : ""].filter(Boolean).join(" ")}>
          {clock ? arDigits(reason) : AR.workflow.railTaskNote}
        </span>
      </span>
      <ChevronLeft size={16} strokeWidth={1.5} className={styles.arrow} aria-hidden="true" />
    </button>
  );
}
