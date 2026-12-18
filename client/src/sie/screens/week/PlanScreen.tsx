import React, { useMemo } from "react";
import { useLocation } from "wouter";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { durationAr, tasksAr, num } from "../../copy/format";
import { AppShell } from "../../shell/AppShell";
import { ErrorState, Skeleton } from "../../primitives";
import { DayView } from "./DayView";
import { formatArabicDateParts } from "../../copy/ar";
import styles from "./PlanScreen.module.css";

/**
 * «شوف الخطة كلها» — the same day, on its own page.
 *
 * It used to be a dark canvas with its own counters, and the counters disagreed
 * with the plan they were counting (ten steps where the day had five). One plan
 * screen means one source: the day's nodes, the day's cards, and three numbers
 * taken from those same nodes.
 */
export default function PlanScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();

  const today = snapshot?.plan.days[0];
  const nodes = useMemo(
    () =>
      (today?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        started: node.started,
        startedPercent: node.startedPercent,
      })),
    [today],
  );

  const numbers = useMemo(() => {
    const done = nodes.filter((node) => node.status === "done");
    const left = nodes.filter((node) => node.status !== "done");
    return {
      done: done.length,
      left: left.length,
      leftMin: left.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0),
      total: nodes.length,
    };
  }, [nodes]);

  return (
    <AppShell title="الخطة" accent="none" activeRoute="/week" snapshot={snapshot}>
      {isLoading ? (
        <Skeleton variant="list" />
      ) : isError || !snapshot || !today ? (
        <ErrorState message={error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"} onRetry={() => void refetch()} />
      ) : (
        <div className={styles.wrap}>
          <p className={styles.when}>{formatArabicDateParts(today.date).full}</p>
          {/* Three numbers, all from the same list under them. */}
          <div className={styles.numbers}>
            <span className={styles.number}>
              <b>{`${num(numbers.done)} من ${num(numbers.total)}`}</b>
              <span>خلصت</span>
            </span>
            <span className={styles.number}>
              <b>{tasksAr(numbers.left)}</b>
              <span>فاضلة</span>
            </span>
            <span className={styles.number}>
              <b>{durationAr(numbers.leftMin)}</b>
              <span>قادمة</span>
            </span>
          </div>
          <DayView
            iso={today.date}
            hideSummary
            nodes={nodes}
            onNotUnderstood={(nodeId) => actions.markMissed.mutate({ nodeId, cause: "not_understood" })}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
          />
        </div>
      )}
    </AppShell>
  );
}
