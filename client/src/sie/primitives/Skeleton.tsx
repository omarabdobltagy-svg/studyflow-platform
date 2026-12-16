import React, { useEffect, useRef } from "react";
import { AR } from "../copy/ar";
import { DUR, EASE, gsap } from "../motion/motion";
import styles from "./Skeleton.module.css";

export function Skeleton({ variant = "workflow" }: { variant?: "workflow" | "list" | "chart" }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(ref.current, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
    });
    return () => ctx.revert();
  }, []);

  if (variant === "chart") {
    return (
      <div ref={ref} className={styles.stack} aria-label={AR.states.loadingLabel} role="status">
        <div className={`${styles.block} ${styles.chartShape}`} />
        <div className={`${styles.block} ${styles.nodeShape}`} />
      </div>
    );
  }

  return (
    <div ref={ref} className={styles.stack} aria-label={AR.states.loadingLabel} role="status">
      <div className={styles.rowGroup}>
        <div className={`${styles.block} ${styles.lineShort}`} />
        <div className={`${styles.block} ${styles.lineLong}`} />
        <div className={`${styles.block} ${styles.nodeShape}`} />
      </div>
      <div className={styles.rowGroup}>
        <div className={`${styles.block} ${styles.lineShort}`} />
        <div className={`${styles.block} ${styles.lineLong}`} />
      </div>
    </div>
  );
}
