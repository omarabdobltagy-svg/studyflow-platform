import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR, arDigits, formatArabicDateParts } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import styles from "./ProgressScreen.module.css";

type DailyProgress = { date: string; dayShort: string; estimatedMin: number; actualMin: number; isToday: boolean };

function finiteMinutes(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * التقدّم: how much was actually studied against what the plan asked for, the
 * last fourteen days as equal tracks whose fill is the real minutes, and one
 * thin line per subject. A single fill colour throughout.
 */
export function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  const metrics = snapshot?.progress.metrics ?? [];
  const daily14 = (snapshot?.progress.daily14 ?? []) as DailyProgress[];
  const bySubject = snapshot?.progress.bySubject ?? [];

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${daily14.length}`);

  const totals = useMemo(() => {
    let actual = 0;
    let estimated = 0;
    for (const day of daily14) {
      actual += finiteMinutes(day.actualMin);
      estimated += finiteMinutes(day.estimatedMin);
    }
    return { actual, estimated, pct: estimated > 0 ? Math.min(100, Math.round((actual / estimated) * 100)) : 0 };
  }, [daily14]);

  const chartMax = Math.max(30, ...daily14.map((day) => Math.max(finiteMinutes(day.actualMin), finiteMinutes(day.estimatedMin))));
  const rangeLabel =
    daily14.length > 1
      ? `${formatArabicDateParts(daily14[0].date).dayMonth} — ${formatArabicDateParts(daily14[daily14.length - 1].date).dayMonth}`
      : "";

  const compare = () => (
    <div className={styles.compare} role="img" aria-label={AR.progress.chartAria}>
      <div className={styles.compareRow}>
        <span className={styles.compareLabel}>الفعلي</span>
        <span className={styles.compareTrack}>
          <span className={styles.compareFill} style={{ width: `${totals.pct}%` }} />
        </span>
        <span className={styles.compareValue}>{arDigits(totals.actual)}</span>
      </div>
      <div className={styles.compareRow}>
        <span className={styles.compareLabel}>المتوقع</span>
        <span className={styles.compareTrack}>
          <span className={styles.comparePlan} style={{ width: "100%" }} />
        </span>
        <span className={styles.compareValue}>{arDigits(totals.estimated)}</span>
      </div>
    </div>
  );

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="chart" />;

    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }

    if (snapshot.plan.days.length === 0 && bySubject.length === 0 && metrics.length === 0) {
      return (
        <EmptyState body={AR.progress.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setLocation("/welcome")} />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <header className={styles.head}>
          <span className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>{rangeLabel}</span>
          </span>
          <button
            type="button"
            className={styles.expandBtn}
            aria-label="افتح العرض على الشاشة كاملة"
            onClick={() => setFull(true)}
          >
            <Maximize2 size={14} strokeWidth={1.9} />
          </button>
        </header>

        <section className={styles.hero}>
          <div className={styles.heroTop}>
            <span className={styles.heroBig}>{arDigits(totals.actual)}</span>
            <span className={styles.heroSmall}>
              دقيقة فعلي · {arDigits(totals.estimated)} متوقعة
            </span>
          </div>
          <span className={styles.heroTrack} aria-hidden="true">
            <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
          </span>
        </section>

        {daily14.length > 0 && compare()}

        <p className={styles.legendNote}>
          الدقايق في آخر ١٤ يوم: اللي اتعمل فعلاً مقابل اللي الخطة طلبته.
        </p>

        {metrics.length > 0 && (
          <div className={styles.metrics}>
            {metrics.slice(0, 3).map((metric) => (
              <button
                key={metric.metricId}
                type="button"
                className={styles.metricRow}
                onClick={() => sheets.openWhy(metric.reasonId)}
              >
                <span className={styles.metricText}>
                  <span className={styles.metricLabel}>{metric.label}</span>
                  <span className={styles.metricCaption}>{arDigits(metric.reasonText)}</span>
                </span>
                <span className={styles.metricValue}>
                  {metric.value.includes("/")
                    ? metric.value
                        .split("/")
                        .map((part) => arDigits(part))
                        .join(" من ")
                    : arDigits(metric.value)}{" "}
                  <span className={styles.metricUnit}>{metric.unit}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        <h2 className={styles.sectionTitle}>{AR.progress.bySubjectHeading}</h2>

        {bySubject.length > 0 ? (
          <div className={styles.rows}>
            {bySubject.map((subject) => {
              const total = Math.max(0, subject.totalLessons);
              const covered = Math.max(0, subject.coveredLessons);
              const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
              return (
                <button
                  key={subject.reasonId}
                  type="button"
                  className={styles.subjectRow}
                  onClick={() => sheets.openWhy(subject.reasonId)}
                >
                  <span className={styles.rowTop}>
                    <span className={styles.subjectName}>{subject.subjectName}</span>
                    <span className={styles.rowSmall}>
                      {arDigits(covered)} من {arDigits(total)}
                    </span>
                  </span>
                  <span className={styles.rowTrack} aria-hidden="true">
                    <span className={styles.rowFill} style={{ width: `${pct}%` }} />
                  </span>
                  <span className={styles.rowNote}>
                    {arDigits(finiteMinutes(subject.actualMin))} دقيقة فعلي · {arDigits(finiteMinutes(subject.estimatedMin))} متوقعة
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className={styles.legendNote}>{AR.progress.emptyBody}</p>
        )}

        {full &&
          createPortal(
            <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="التقدّم على الشاشة كاملة">
              <button type="button" className={styles.closeBtn} aria-label="اقفل" onClick={() => setFull(false)}>
                <X size={18} strokeWidth={1.9} />
              </button>
              <div className={styles.overlayBody}>
                <div className={styles.heroTop}>
                  <span className={styles.heroBig}>{arDigits(totals.actual)}</span>
                  <span className={styles.heroSmall}>دقيقة فعلي · {arDigits(totals.estimated)} متوقعة</span>
                </div>
                <span className={styles.heroTrack} aria-hidden="true">
                  <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
                </span>
                {daily14.length > 0 && compare()}
                <div className={styles.rows}>
                  {bySubject.map((subject) => {
                    const total = Math.max(0, subject.totalLessons);
                    const covered = Math.max(0, subject.coveredLessons);
                    const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
                    return (
                      <div key={`full_${subject.reasonId}`} className={styles.subjectRow}>
                        <span className={styles.rowTop}>
                          <span className={styles.subjectName}>{subject.subjectName}</span>
                          <span className={styles.rowSmall}>
                            {arDigits(covered)} من {arDigits(total)}
                          </span>
                        </span>
                        <span className={styles.rowTrack} aria-hidden="true">
                          <span className={styles.rowFill} style={{ width: `${pct}%` }} />
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>,
            document.body,
          )}
      </div>
    );
  };

  return (
    <AppShell title={AR.progress.screenTitle} accent="none" activeRoute="/progress" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default ProgressScreen;
