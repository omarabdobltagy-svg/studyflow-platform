import React from "react";
import { Button } from "../primitives";
import styles from "./ConnectionError.module.css";

/**
 * A failed request is not a signed-out visitor. The session stays valid and the
 * screen says only what happened, with one way forward.
 */
export function ConnectionError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.wrap}>
      <section className={styles.card}>
        <p className={styles.line}>مش قادر أوصل دلوقتي</p>
        <Button variant="primary" onClick={onRetry}>
          جرّب تاني
        </Button>
        <p className={styles.note}>الشغل بتاعك محفوظ</p>
      </section>
    </div>
  );
}

/**
 * The loading shape is the card that is coming, so the layout never jumps when
 * the data lands.
 */
export function HomeSkeleton() {
  return (
    <div className={styles.skWrap} aria-busy="true">
      <div className={styles.skCard}>
        <span className={styles.skLine} data-sk="ask" />
        <span className={styles.skLine} data-sk="subject" />
        <span className={styles.skLine} data-sk="title" />
        <span className={styles.skLine} data-sk="meta" />
        <span className={styles.skBlock} data-sk="folder" />
        <span className={styles.skBlock} data-sk="action" />
      </div>
      <span className={styles.skLine} data-sk="status" />
    </div>
  );
}
