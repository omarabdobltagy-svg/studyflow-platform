import React, { useEffect, useState } from "react";
import styles from "./PlanSkeleton.module.css";

/**
 * شكل الخطة وهي بتتحمّل: نفس الأعمدة ونفس ارتفاعات الكروت، بلا نص ولا
 * برتقالي ولا دوران. بيستخدمه مسار الحساب (قبل ما نعرف الطالب) وشاشة الخطة
 * نفسها (بعد ما نعرفه وقبل ما توصل البيانات)، فالانتقال بينهم مش بيقفز.
 */
export function PlanSkeleton() {
  /* The screen used to sit silent for as long as the request took. Two states,
     both true: at six seconds it is still fetching, at twelve it failed. */
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => window.clearInterval(id);
  }, []);
  const slow = elapsed >= 6000;
  const failed = elapsed >= 12000;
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
      {slow && (
        <div
          className={styles.stall + (failed ? " " + styles.stallFail : "")}
          role={failed ? "alert" : "status"}
          data-skeleton-stall={failed ? "failed" : "slow"}
        >
          <span>
            {failed
              ? "مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني بعد شوية"
              : "بنجهّز خطتك… لسه شغالين"}
          </span>
          {failed && (
            <button
              type="button"
              className={styles.stallBtn}
              onClick={() => window.location.reload()}
            >
              جرّب تاني
            </button>
          )}
        </div>
      )}
    </div>
  );
}
