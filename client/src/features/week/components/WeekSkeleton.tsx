import React from "react";
import type { WeekViewMode } from "../domain/types";
import styles from "./WeekSkeleton.module.css";

const SEVEN_DAYS = [0, 1, 2, 3, 4, 5, 6];
const THREE_DAYS = [0, 1, 2];
const SIX_ROWS = [0, 1, 2, 3, 4, 5];

export function WeekMobileHeroSkeleton({ view }: { view: WeekViewMode }) {
  return (
    <div
      className={styles.heroStack}
      aria-hidden="true"
      data-week-skeleton="mobile-hero"
    >
      <div className={styles.pulseBox}>
        <span className={`${styles.bar} ${styles.barWide}`} />
        <span className={`${styles.bar} ${styles.barPill}`} />
      </div>

      {view === "week" ? (
        <div className={styles.rhythmGrid}>
          {SEVEN_DAYS.map((idx) => (
            <div key={idx} className={styles.rhythmCell} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function WeekPrimarySkeleton({
  view,
  isWide,
}: {
  view: WeekViewMode;
  isWide: boolean;
}) {
  return (
    <div
      className={styles.primaryStack}
      role="status"
      aria-busy="true"
      aria-label="بنحمّل جدول الأسبوع"
      data-week-skeleton="primary"
    >
      {isWide && view === "week" ? (
        <div className={styles.rhythmGrid} aria-hidden="true">
          {SEVEN_DAYS.map((idx) => (
            <div key={idx} className={styles.rhythmCell} />
          ))}
        </div>
      ) : null}

      {view === "week" ? (
        THREE_DAYS.map((idx) => (
          <div key={idx} className={styles.dayCard} aria-hidden="true">
            <div className={styles.dayHeader}>
              <span className={`${styles.bar} ${styles.barTitle}`} />
              <span className={`${styles.bar} ${styles.barMeta}`} />
            </div>
            <div className={styles.taskPlaceholder}>
              <span className={`${styles.bar} ${styles.barWide}`} />
              <span className={`${styles.bar} ${styles.barTitle}`} />
            </div>
            <div className={styles.taskPlaceholder}>
              <span className={`${styles.bar} ${styles.barWide}`} />
              <span className={`${styles.bar} ${styles.barMeta}`} />
            </div>
          </div>
        ))
      ) : (
        <>
          <div className={styles.monthGridCard} aria-hidden="true">
            {SIX_ROWS.map((rowIdx) => (
              <div key={rowIdx} className={styles.monthRow}>
                {SEVEN_DAYS.map((colIdx) => (
                  <div key={colIdx} className={styles.monthCell} />
                ))}
              </div>
            ))}
          </div>
          <div className={styles.dayCard} aria-hidden="true">
            <div className={styles.dayHeader}>
              <span className={`${styles.bar} ${styles.barTitle}`} />
              <span className={`${styles.bar} ${styles.barMeta}`} />
            </div>
            <div className={styles.taskPlaceholder}>
              <span className={`${styles.bar} ${styles.barWide}`} />
              <span className={`${styles.bar} ${styles.barTitle}`} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function WeekAsideSkeleton() {
  return (
    <div
      className={styles.asideStack}
      aria-hidden="true"
      data-week-skeleton="aside"
    >
      <div className={styles.asidePulse}>
        <span className={`${styles.bar} ${styles.barWide}`} />
        <span className={`${styles.bar} ${styles.barPill}`} />
      </div>
      <div className={styles.asideExams}>
        <span className={`${styles.bar} ${styles.barTitle}`} />
        <span className={`${styles.bar} ${styles.barWide}`} />
        <span className={`${styles.bar} ${styles.barWide}`} />
      </div>
      <div className={styles.asideDrawer}>
        <span className={`${styles.bar} ${styles.barTitle}`} />
        <span className={`${styles.bar} ${styles.barWide}`} />
        <span className={`${styles.bar} ${styles.barPill}`} />
      </div>
    </div>
  );
}

export default WeekPrimarySkeleton;
