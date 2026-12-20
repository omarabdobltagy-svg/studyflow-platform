import React from "react";
import { Link } from "wouter";
import { Button } from "../primitives";
import styles from "./ConnectionError.module.css";

/**
 * A failed request is not a signed-out visitor. The session stays valid and the
 * screen says only what happened, with one way forward.
 */
function BrandRow() {
  return (
    <header className={styles.brandRow}>
      <Link to="/horizon" className={styles.brand} aria-label="مِحور — الصفحة الرئيسية">
        <span className={styles.brandAr}>مِحور</span>
        <span className={styles.brandSign}>MEHWAR</span>
      </Link>
    </header>
  );
}

export function ConnectionError({ onRetry, detail }: { onRetry: () => void; detail?: string | null }) {
  return (
    <div className={styles.wrap}>
      <BrandRow />
      <div className={styles.center}>
        <section className={styles.card}>
          <p className={styles.line}>مش قادر أوصل دلوقتي</p>
          <Button variant="primary" onClick={onRetry}>
            جرّب تاني
          </Button>
          <p className={styles.note}>الشغل بتاعك محفوظ</p>
          {detail ? <p className={styles.detail} data-conn-detail>{detail}</p> : null}
        </section>
      </div>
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
      <BrandRow />
      <div className={styles.skCard}>
        <span className={styles.skLine} data-sk="ask" />
        <span className={styles.skLine} data-sk="subject" />
        <span className={styles.skLine} data-sk="title" />
        <span className={styles.skLine} data-sk="time" />
        <span className={styles.skLine} data-sk="meta" />
        <span className={styles.skBlock} data-sk="folder" />
        <span className={styles.skBlock} data-sk="action" />
      </div>
      <span className={styles.skLine} data-sk="status" />
    </div>
  );
}
