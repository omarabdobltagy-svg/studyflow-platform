import React, { useRef } from "react";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./BoardScreen.module.css";

/** One day forward or back, on the ISO date string the plan already uses. */
function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function BoardScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { reschedule } = useCoreActions();
  const rootRef = useRef<HTMLDivElement>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}`);

  const clock = snapshot?.plan.mode === "time";
  const days = snapshot?.plan.days ?? [];

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.board}>
        {days.map((day) => (
          <section key={day.date} className={styles.day} data-day={day.date}>
            <header className={styles.dayHead}>
              <span className={styles.dayLabel}>{day.dayLabel}</span>
              <span className={styles.dayMeta}>{arDigits(day.nodes.length)} كارت</span>
            </header>

            <div className={styles.cards}>
              {day.nodes.map((node) => (
                <article key={node.id} className={styles.card} data-node={node.id}>
                  <p className={styles.cardSubject}>{arDigits(node.subjectName)}</p>
                  <h2 className={styles.cardTitle}>{arDigits(node.title)}</h2>
                  <p className={styles.cardMeta}>
                    {clock ? `${arDigits(node.estimateMin)} دقيقة` : "بدون وقت"}
                    {node.status === "done" ? " · خلصت" : ""}
                  </p>
                  <div className={styles.cardMove}>
                    <button
                      type="button"
                      className={styles.moveBtn}
                      disabled={reschedule.isPending}
                      onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(day.date, 1) })}
                    >
                      انقل لبكرة
                    </button>
                    <button
                      type="button"
                      className={styles.moveBtn}
                      disabled={reschedule.isPending}
                      onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(day.date, -1) })}
                    >
                      انقل لأمبارح
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  };

  return (
    <AppShell title="الخطة" accent="none" activeRoute="/board" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}

export default BoardScreen;
