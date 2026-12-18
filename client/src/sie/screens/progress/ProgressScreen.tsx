import React, { useMemo } from "react";
import { AppShell } from "../../shell/AppShell";
import { ErrorState, Skeleton } from "../../primitives";
import { useBootstrap } from "../../core/hooks";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, num, tasksAr } from "../../copy/format";
import styles from "./ProgressScreen.module.css";

/**
 * التقدّم, read from the plan and the day records only.
 *
 * Every number on this screen is a count of something that exists in the
 * snapshot: steps finished out of the steps in the plan, days in a row with
 * something finished (from the daily log the engine keeps), the covered share
 * of each subject, the nearest exam the plan already holds, and the minutes
 * that were actually recorded. A subject with no platform behind it says
 * «بانتظار المنصة» instead of 0%, and an account with no recorded time says so
 * in one block with nothing under it.
 */
export default function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();

  const totals = useMemo(() => {
    let steps = 0;
    let done = 0;
    let minutes = 0;
    let doneMinutes = 0;
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes) {
        if (node.kind === "exam" || node.kind === "buffer") continue;
        steps += 1;
        minutes += Math.max(15, node.estimateMin ?? 0);
        if (node.status === "done") {
          done += 1;
          doneMinutes += Math.max(15, node.estimateMin ?? 0);
        }
      }
    }
    return { steps, done, minutes, doneMinutes };
  }, [snapshot]);

  const streak = snapshot?.followThrough.streak ?? 0;
  const recordedMin = (snapshot?.progress.bySubject ?? []).reduce(
    (sum, row) => sum + (row.actualMin ?? 0),
    0,
  );
  const subjects = snapshot?.progress.bySubject ?? [];

  /* The nearest exam the plan itself holds, and any step the plan already
     marked as missed. Nothing is invented when both are empty. */
  const exam = useMemo(() => {
    const today = snapshot?.todayIso ?? "";
    for (const day of snapshot?.plan.days ?? []) {
      if (day.date < today) continue;
      for (const node of day.nodes) {
        if (node.kind === "exam") return { date: day.date, title: node.title };
      }
    }
    return null;
  }, [snapshot]);

  return (
    <AppShell title="التقدّم" accent="none" activeRoute="/progress" snapshot={snapshot}>
      {isLoading ? (
        <Skeleton variant="list" />
      ) : isError || !snapshot ? (
        <ErrorState
          message={error instanceof Error ? error.message : "ما قدرناش نقرا التقدّم دلوقتي"}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className={styles.p2wrap}>
          {/* One number carries the screen; the rest are details under it. */}
          <section className={styles.p2hero} aria-label="المنجز من الخطة">
            <span className={styles.p2num}>
              <bdi dir="ltr">{num(totals.done)}</bdi>
              <span className={styles.p2of}>من {num(totals.steps)}</span>
            </span>
            <span className={styles.p2heroLabel}>خطوة خلصت من خطتك</span>
            <span className={styles.p2heroMeta}>
              {totals.doneMinutes < 1
                ? `مفيش دقايق مسجّلة من ${durationAr(totals.minutes)}`
                : `${durationAr(totals.doneMinutes)} من ${durationAr(totals.minutes)}`}
            </span>
          </section>

          <section className={styles.p2streak} aria-label="سلسلة الأيام">
            <span className={styles.p2streakNum}>{arDigits(streak)}</span>
            <span className={styles.p2streakText}>
              {streak === 0
                ? "مفيش يوم ورا يوم لسه — أول خطوة تبدأ السلسلة"
                : streak === 1
                  ? "يوم فيه شغل خلص، والسلسلة بدأت"
                  : "يوم ورا بعض فيهم شغل خلص"}
            </span>
          </section>

          {subjects.length > 0 ? (
            <section className={styles.p2block} aria-label="كل مادة">
              <h3 className={styles.p2title}>كل مادة</h3>
              <ul className={styles.p2rows}>
                {subjects.map((row) => {
                  const waiting = row.totalLessons === 0;
                  const share = waiting ? 0 : Math.round((row.coveredLessons / row.totalLessons) * 100);
                  return (
                    <li key={row.subjectName} className={styles.p2row}>
                      <div className={styles.p2rowHead}>
                        <span className={styles.p2rowName}>{row.subjectName}</span>
                        {waiting ? (
                          <span className={styles.p2waiting}>بانتظار المنصة</span>
                        ) : (
                          <span className={styles.p2rowNum}>
                            {num(row.coveredLessons)} من {num(row.totalLessons)}
                          </span>
                        )}
                      </div>
                      {waiting ? null : (
                        <span className={styles.p2bar} aria-hidden="true">
                          <span
                            className={styles.p2fill}
                            style={{ width: share === 0 ? "0%" : `${Math.max(2, share)}%` }}
                          />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {exam ? (
            <section className={styles.p2note} aria-label="أقرب امتحان">
              <span className={styles.p2noteLabel}>أقرب امتحان</span>
              <span className={styles.p2noteValue}>
                {exam.title} · {arDigits(formatArabicDateParts(exam.date).dayMonth)}
              </span>
            </section>
          ) : null}

          {/* Recorded time comes from the time records only. No records, one
              sentence and nothing under it. */}
          <section className={styles.p2block} aria-label="الوقت المسجّل">
            <h3 className={styles.p2title}>الوقت المسجّل</h3>
            {recordedMin === 0 ? (
              <p className={styles.p2empty}>لسه مسجلتش وقت. أول ما تخلّص خطوة، وقتها هيتسجل هنا.</p>
            ) : (
              <p className={styles.p2recorded}>
                {durationAr(recordedMin)} مسجّلة من {durationAr(totals.minutes)} في الخطة
              </p>
            )}
          </section>

          <p className={styles.p2foot}>{`${tasksAr(totals.done)} خلصوا من ${tasksAr(totals.steps)} في خطتك.`}</p>
        </div>
      )}
    </AppShell>
  );
}
