import React, { useEffect, useRef } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR, arDigits, formatArabicTimestamp } from "../copy/ar";
import { DUR, EASE, gsap, TRAVEL } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import { Button } from "./Button";
import { Pill } from "./Pill";
import styles from "./ChangeCard.module.css";

export function ChangeCard({
  change,
  onAcknowledge,
  onUndo,
  undoLoading = false,
  clock = true,
}: {
  change: CoreBootstrapSnapshot["changes"][number];
  onAcknowledge?: (id: string) => void;
  onUndo?: (id: string) => void;
  undoLoading?: boolean;
  /** Task mode carries no clock, so the minutes in the reason stay off the page. */
  clock?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const canUndo = Boolean(
    onUndo && change.undoUntil && Date.parse(change.undoUntil) > Date.now(),
  );

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
        return;
      }
      gsap.fromTo(
        el,
        { opacity: 0, y: TRAVEL.micro },
        { opacity: 1, y: 0, duration: DUR.state, ease: EASE.enter, clearProps: "transform" },
      );
    });
    return () => ctx.revert();
  }, [change.id]);

  return (
    <div ref={ref} className={styles.card} role="region" aria-label={change.summary}>
      <div className={styles.header}>
        <Pill>{change.autonomous ? AR.changes.autonomousTag : AR.changes.manualTag}</Pill>
        <span className="t-meta num" data-meta="true" style={{ color: "var(--text-muted)" }}>
          {formatArabicTimestamp(change.at)}
        </span>
      </div>
      <p className={`t-body ${styles.summary}`}>{arDigits(change.summary)}</p>
      {clock && <p className={`t-small ${styles.reason}`}>{arDigits(change.reason)}</p>}
      {(onAcknowledge || (canUndo && onUndo)) && (
        <div className={styles.actions}>
          {onAcknowledge && (
            <Button variant="secondary" onClick={() => onAcknowledge(change.id)}>
              {AR.changes.ackBtn}
            </Button>
          )}
          {canUndo && onUndo && (
            <>
              <Button variant={onAcknowledge ? "quiet" : "secondary"} loading={undoLoading} onClick={() => onUndo(change.id)}>
                {AR.changes.undoBtn}
              </Button>
              <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                {AR.changes.undoWindowHint}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
