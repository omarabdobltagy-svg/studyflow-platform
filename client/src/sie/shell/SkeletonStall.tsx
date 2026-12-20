import React, { useEffect, useState } from "react";
import styles from "./SkeletonStall.module.css";

/**
 * The one place that speaks while a screen is still empty. A skeleton with no
 * clock can hang for forty seconds and never say a word, so this renders
 * nothing for six seconds, says it is still working until twelve, and after
 * that says it could not reach the server and offers a retry.
 */
export function SkeletonStall() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (elapsed < 6000) return null;
  const failed = elapsed >= 12000;
  return (
    <div
      className={styles.stall + (failed ? " " + styles.fail : "")}
      role={failed ? "alert" : "status"}
      data-skeleton-stall={failed ? "failed" : "slow"}
    >
      <span>
        {failed
          ? "مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني بعد شوية"
          : "بنجهّز خطتك… لسه شغالين"}
      </span>
      {failed && (
        <button type="button" className={styles.btn} onClick={() => window.location.reload()}>
          جرّب تاني
        </button>
      )}
    </div>
  );
}
