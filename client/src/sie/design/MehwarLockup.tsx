import React from "react";
import styles from "./MehwarLockup.module.css";

export interface MehwarLockupProps {
  size?: "sm" | "md" | "lg";
  showSubline?: boolean;
  compactMobile?: boolean;
  className?: string;
}

/**
 * MEHWAR lockup. The mark is the supplied vector file, used exactly as delivered
 * (no redraw, no recolor): it sits on a light tile so the dark strokes stay legible
 * on the product's dark surfaces.
 */
export function MehwarLockup({ size = "sm", showSubline = false, compactMobile = false, className = "" }: MehwarLockupProps) {
  return (
    <span className={[styles.lockup, styles[size], compactMobile ? styles.compactMobile : "", className].filter(Boolean).join(" ")} dir="rtl">
      <span className={styles.tile} aria-hidden="true">
        <img src="/brand/mehwar-mark.svg" alt="" className={styles.mark} width={40} height={40} />
      </span>
      <span className={styles.text}>
        <span className={styles.wordmark} dir="ltr">
          MEHWAR
        </span>
        {showSubline && <span className={styles.subline}>نظام تشغيل المذاكرة</span>}
      </span>
      <span className={styles.srOnly}>مِحور — نظام تشغيل المذاكرة</span>
    </span>
  );
}

export default MehwarLockup;
