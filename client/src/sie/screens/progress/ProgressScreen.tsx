import React, { useMemo } from "react";
import { AppShell } from "../../shell/AppShell";
import { ErrorState, Skeleton } from "../../primitives";
import { useBootstrap } from "../../core/hooks";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, num } from "../../copy/format";
import { hoursAr } from "../../copy/ar";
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
/**
 * The exam card's second line names the exam and its day. The card's own label
 * above it says «أقرب امتحان», so the plan node's leading «امتحان شهري:» is
 * dropped here instead of repeating the word on two lines.
 */
function examSubjectLine(title: string): string {
  const cut = title.indexOf(":");
  if (cut > 0 && title.slice(0, cut).includes("امتحان")) return title.slice(cut + 1).trim();
  return title;
}

export default function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();

  /* التقدّم sits on the same near-black ground as the plan: one app, one
     ground. The palette is handed back when he leaves the screen. */
  React.useEffect(() => {
    const root = document.documentElement;
    const before = { palette: root.dataset.palette, theme: root.dataset.theme };
    root.dataset.palette = "instrument";
    root.dataset.theme = "dark";
    return () => {
      if (before.palette) root.dataset.palette = before.palette;
      else delete root.dataset.palette;
      if (before.theme) root.dataset.theme = before.theme;
      else delete root.dataset.theme;
    };
  }, []);

  const streak = snapshot?.followThrough.streak ?? 0;
  const subjects = snapshot?.progress.bySubject ?? [];

  /* The subject with the most of the syllabus still ahead: one fact about where
     he stands, from the same rows under it. */
  const lagging = useMemo(() => {
    let best: { subjectName: string; remaining: number } | null = null;
    for (const row of snapshot?.progress.bySubject ?? []) {
      if (!row.totalLessons) continue;
      const remaining = Math.max(0, row.totalLessons - row.coveredLessons);
      if (!best || remaining > best.remaining) best = { subjectName: row.subjectName, remaining };
    }
    return best && best.remaining > 0 ? best : null;
  }, [snapshot]);

  /* The hero is the sum of the rows under it, from the same field: the screen
     used to count plan steps at the top and covered lectures below, so it said
     «0 من 75» and «35 من 137» in the same breath. */
  const subjectTotals = useMemo(() => {
    let covered = 0;
    let total = 0;
    let doneMin = 0;
    let planMin = 0;
    for (const row of snapshot?.progress.bySubject ?? []) {
      covered += row.coveredLessons ?? 0;
      total += row.totalLessons ?? 0;
      doneMin += row.actualMin ?? 0;
      planMin += row.estimatedMin ?? 0;
    }
    /* The time has to come from the count above it: seven covered lectures out
       of 137 is 7/137 of the plan's minutes. A recorded-timer figure was the
       third time this card said two things that could not both be true. */
    const equivalent = total > 0 ? Math.round((covered * planMin) / total) : 0;
    return { covered, total, doneMin, planMin, equivalent };
  }, [snapshot]);

  /* The nearest exam the plan itself holds, and any step the plan already
     marked as missed. Nothing is invented when both are empty. */
  /* The next step he has not finished, from the same plan the day screen
     shows: a small line under the exam card instead of air. */
  const nextStep = useMemo(() => {
    const today = snapshot?.todayIso ?? "";
    for (const day of snapshot?.plan.days ?? []) {
      if (day.date < today) continue;
      for (const node of day.nodes) {
        if (node.kind === "exam" || node.kind === "buffer") continue;
        if (node.status === "done") continue;
        return { title: node.title, date: day.date };
      }
    }
    return null;
  }, [snapshot]);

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
              <bdi dir="ltr">{num(subjectTotals.covered)}</bdi>
              <span className={styles.p2of}>من {num(subjectTotals.total)}</span>
            </span>
            <span className={styles.p2heroLabel}>محاضرات متغطية</span>
            {/* The time is the same coverage, said in minutes: «مسجّلة» promised
                a timer that produced the number, and the timer is not what did. */}
            <span className={styles.p2heroMeta}>
              {/* نفس الرقم بكلمة تقول مصدره: ده المنجز، مش المخطط. */}
              {hoursAr(subjectTotals.equivalent)} منجزة من {hoursAr(subjectTotals.planMin)} في المنهج كله
            </span>
            {/* The same 5 of 137 the number says, as a bar that uses the card's
                width instead of leaving 900px of white beside a word. */}
            <span className={`${styles.p2bar} ${styles.p2heroBar}`} aria-hidden="true">
              <span
                className={styles.p2fill}
                style={{
                  width: `${Math.max(2, Math.round((subjectTotals.covered / Math.max(1, subjectTotals.total)) * 100))}%`,
                }}
              />
            </span>
          </section>

          <section className={styles.p2streak} aria-label="سلسلة الأيام">
            {/* A lone «1» in front of an Arabic sentence reads as a list item,
                not a count: one day is said in words and carries no numeral. */}
            {streak === 1 ? null : <span className={styles.p2streakNum}>{arDigits(streak)}</span>}
            <span className={styles.p2streakText}>
              {streak === 0
                ? "يوم متواصل — أول خطوة تبدأها"
                : streak === 1
                  ? "يوم واحد فيه شغل خلص، والسلسلة بدأت"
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

          {/* The two quiet facts share a row on anything wider than a phone, so
              the screen's cards stop stacking into the dock. */}
          <div className={styles.p2notes}>
          {lagging ? (
            <section className={styles.p2note} data-quiet="true" aria-label="أكتر مادة متأخرة">
              <span className={styles.p2noteLabel}>أكتر مادة عليها تأخير</span>
              <span className={styles.p2noteValue}>
                {lagging.subjectName} · فاضل {num(lagging.remaining)} محاضرة
              </span>
            </section>
          ) : null}

          {exam ? (
            <section className={styles.p2note} aria-label="أقرب امتحان">
              <span className={styles.p2noteLabel}>أقرب امتحان</span>
              {/* The label above already says «امتحان»: the node's own
                  «امتحان شهري:» prefix made the card say it twice. */}
              <span className={styles.p2noteValue}>
                {examSubjectLine(exam.title)} · {arDigits(formatArabicDateParts(exam.date).dayMonth)}
              </span>
            </section>
          ) : null}

          {nextStep ? (
            <section className={styles.p2note} data-soft="true" aria-label="الخطوة الجاية">
              <span className={styles.p2noteLabel}>الخطوة الجاية</span>
              <span className={styles.p2noteValue}>{nextStep.title}</span>
            </section>
          ) : null}
          </div>
        </div>
      )}
    </AppShell>
  );
}
