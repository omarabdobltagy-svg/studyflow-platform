import React, { useEffect, useMemo, useRef, useState } from "react";
import { arDigits } from "../../copy/ar";
import styles from "./FocusPanel.module.css";

type System = {
  id: string;
  nameAr: string;
  workMin: number | null;
  breakMin: number | null;
};

type Recommendation = {
  system: System;
  whyAr: string;
  breakAr: string;
  firstMoveAr: string;
};

type Phase = "idle" | "work" | "break";

/**
 * The focus strip under the item he is on now.
 *
 * The recommendation comes from the server, which decides it from facts (length,
 * kind, how the last days went) and sends the sentence that says why. This
 * component only runs the clock: a timer that runs in the browser and claims
 * nothing about progress, so a phone that sleeps cannot fake a finished session.
 */
export function FocusPanel({ nodeId }: { nodeId: string }) {
  const [rec, setRec] = useState<Recommendation | null>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [left, setLeft] = useState(0);
  const [running, setRunning] = useState(false);
  const tick = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/core/focus?nodeId=${encodeURIComponent(nodeId)}`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data?.recommendation) setRec(data.recommendation);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [nodeId]);

  useEffect(() => {
    if (!running) {
      if (tick.current) window.clearInterval(tick.current);
      tick.current = null;
      return;
    }
    tick.current = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          window.clearInterval(tick.current ?? undefined);
          tick.current = null;
          setRunning(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => {
      if (tick.current) window.clearInterval(tick.current);
      tick.current = null;
    };
  }, [running]);

  const clock = useMemo(() => {
    const minutes = Math.floor(left / 60);
    const seconds = left % 60;
    return `${arDigits(String(minutes).padStart(2, "0"))}:${arDigits(String(seconds).padStart(2, "0"))}`;
  }, [left]);

  if (!rec) return null;

  const start = () => {
    if (rec.system.workMin === null) {
      // Flowtime has no fixed length: it counts up instead of down.
      setPhase("work");
      setLeft(0);
      setRunning(true);
      return;
    }
    setPhase("work");
    setLeft(rec.system.workMin * 60);
    setRunning(true);
    setOpen(true);
  };

  const toBreak = () => {
    setPhase("break");
    setLeft((rec.system.breakMin ?? 5) * 60);
    setRunning(true);
  };

  const stop = () => {
    setRunning(false);
    setPhase("idle");
    setLeft(0);
  };

  return (
    <div className={styles.wrap}>
      {phase === "idle" ? (
        <button type="button" className={styles.start} onClick={start}>
          {/* One number, and it is the length of the session: the old line
              printed «90/20» beside it, a ratio nobody can read. */}
          ابدأ جلسة{rec.system.workMin ? ` ${arDigits(rec.system.workMin)} دقيقة` : ` ${rec.system.nameAr}`}
        </button>
      ) : (
        <div className={styles.running}>
          <span className={styles.clock} data-phase={phase}>
            {phase === "work" && rec.system.workMin === null
              ? `${arDigits(Math.floor(left / 60))} دقيقة`
              : clock}
          </span>
          <span className={styles.phase}>{phase === "work" ? "شغل" : "راحة"}</span>
          <button type="button" className={styles.small} onClick={() => setRunning((value) => !value)}>
            {running ? "وقّف مؤقتًا" : "كمّل"}
          </button>
          {phase === "work" ? (
            <button type="button" className={styles.small} onClick={toBreak}>
              خلصت الجلسة
            </button>
          ) : (
            <button type="button" className={styles.small} onClick={start}>
              جلسة تانية
            </button>
          )}
          <button type="button" className={styles.small} onClick={stop}>
            إلغاء
          </button>
        </div>
      )}

      {open || phase !== "idle" ? (
        <div className={styles.detail}>
          <p className={styles.why}>{rec.whyAr}</p>
          <p className={styles.break}>{phase === "break" ? rec.breakAr : rec.firstMoveAr}</p>
        </div>
      ) : null}
    </div>
  );
}

export default FocusPanel;
