import React from "react";
import styles from "./PlanSkeleton.module.css";
import { SkeletonStall } from "./SkeletonStall";

/**
 * شكل الخطة وهي بتتحمّل: نفس الأعمدة ونفس ارتفاعات الكروت، بلا نص ولا
 * برتقالي ولا دوران. بيستخدمه مسار الحساب (قبل ما نعرف الطالب) وشاشة الخطة
 * نفسها (بعد ما نعرفه وقبل ما توصل البيانات)، فالانتقال بينهم مش بيقفز.
 */
export function PlanSkeleton() {
  return (
    <div aria-busy="true" data-skeleton className={styles.screen + " bs-skeleton"}>
      <span className={styles.head} />
      <div className={styles.col}>
        <span className={styles.card} />
        <span className={styles.row} />
        <span className={styles.row} />
        <span className={styles.row} />
      </div>
      <div className={styles.col}>
        <span className={styles.big} />
        <span className={styles.card} />
        <span className={styles.card} />
        <span className={styles.card} />
      </div>
      <div className={styles.col}>
        <span className={styles.card} />
        <span className={styles.row} />
        <span className={styles.row} />
      </div>
      <SkeletonStall />
    </div>
  );
}
