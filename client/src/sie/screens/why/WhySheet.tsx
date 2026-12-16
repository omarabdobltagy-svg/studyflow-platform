import React from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR, formatArabicDateParts } from "../../copy/ar";
import { Card, EmptyState, Sheet } from "../../primitives";
import styles from "./WhySheet.module.css";

export function WhySheet({
  whyId,
  snapshot,
  onClose,
}: {
  whyId: string | null;
  snapshot: CoreBootstrapSnapshot | undefined;
  onClose: () => void;
}) {
  const comparison = whyId && snapshot ? snapshot.comparisons[whyId] : undefined;
  const metricReason = whyId && snapshot
    ? snapshot.progress.metrics.find((m) => m.reasonId === whyId || m.metricId === whyId)
    : undefined;
  const subjectProgress = whyId && snapshot
    ? snapshot.progress.bySubject.find((s) => s.reasonId === whyId)
    : undefined;
  const planDay = whyId && snapshot && whyId.startsWith("day_")
    ? snapshot.plan.days.find((d) => `day_${d.date}` === whyId)
    : undefined;
  const day14 = whyId && snapshot && whyId.startsWith("day14_")
    ? snapshot.progress.daily14.find((d) => `day14_${d.date}` === whyId)
    : undefined;
  const nodeFallback = whyId && snapshot
    ? snapshot.plan.days.flatMap((d) => d.nodes).find((n) => n.id === whyId)
    : undefined;

  const sheetDesc = comparison
    ? comparison.chosen.label
    : metricReason
      ? metricReason.label
      : subjectProgress
        ? subjectProgress.subjectName
        : planDay
          ? `${planDay.dayLabel} · ${formatArabicDateParts(planDay.date).dayMonth}`
          : day14
            ? formatArabicDateParts(day14.date).full
            : AR.whySheet.criteriaHeading;

  return (
    <Sheet
      open={Boolean(whyId)}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={AR.whySheet.title}
      description={sheetDesc}
      accent="signal"
    >
      {comparison ? (
        <>
          <Card lifted className={`${styles.scoreSummaryCard} ${styles.compactCard}`}>
            <div style={{ minWidth: 0 }}>
              <p className="t-body" style={{ fontWeight: 600 }}>
                {comparison.chosen.label}
              </p>
              <p className="t-small" style={{ color: "var(--text-muted)", marginTop: "2px" }}>
                {comparison.chosen.teacherName} · <span className="num">{comparison.chosen.minutes}</span> {AR.workflow.minutesFull}
              </p>
            </div>
            <div className={styles.scoreBadge}>
              <span className="num t-h1" style={{ color: "var(--accent)" }}>
                {comparison.chosenTotal}
              </span>
              <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                {AR.whySheet.scoreOutOf}
              </span>
            </div>
          </Card>

          <Card className={styles.compactCard}>
            <div className={styles.rowHeader} style={{ marginBottom: "var(--s-2)" }}>
              <h3 className="t-h3">{AR.whySheet.criteriaHeading}</h3>
              <div className={styles.legend}>
                <span className={`t-meta ${styles.legendItem}`} data-meta="true">
                  <span className={styles.swatchAccent} aria-hidden="true" />
                  {AR.whySheet.chosenLegend}
                </span>
                <span className={`t-meta ${styles.legendItem}`} data-meta="true">
                  <span className={styles.swatchAlt} aria-hidden="true" />
                  {AR.whySheet.altLegend}
                </span>
              </div>
            </div>
            <div className={styles.bars}>
              {comparison.criteria.map((c) => (
                <div key={c.criterion} className={styles.criterionRow}>
                  <div className={styles.rowHeader}>
                    <span className="t-small">{c.label}</span>
                    <span className={`t-meta num ${styles.scoreMetaPair}`} data-meta="true">
                      <span className={styles.scoreChosenText}>
                        {AR.whySheet.chosenShort}&nbsp;{c.chosenScore}/{c.maxScore}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {AR.whySheet.altShort}&nbsp;{c.bestAltScore}/{c.maxScore}
                      </span>
                    </span>
                  </div>
                  <div className={styles.trackPair} aria-hidden="true">
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barChosen}
                        style={{ width: `${Math.min(100, Math.round((c.chosenScore / Math.max(1, c.maxScore)) * 100))}%` }}
                      />
                    </div>
                    <div className={styles.barTrack}>
                      <div
                        className={styles.barAlt}
                        style={{ width: `${Math.min(100, Math.round((c.bestAltScore / Math.max(1, c.maxScore)) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className={styles.compactCard}>
            <h3 className="t-h3" style={{ marginBottom: "var(--s-2)" }}>
              {AR.whySheet.alternativesHeading}
            </h3>
            {comparison.alternatives.length === 0 ? (
              <p className="t-small" style={{ color: "var(--text-muted)" }}>
                {AR.whySheet.emptyAlt}
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
                {comparison.alternatives.map((alt) => (
                  <div
                    key={alt.source.id}
                    style={{
                      borderTop: "1px solid var(--line)",
                      paddingTop: "var(--s-2)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--s-1)",
                    }}
                  >
                    <p className="t-small" style={{ fontWeight: 600 }}>
                      {alt.source.label}
                    </p>
                    <p className="t-small" style={{ color: "var(--text-muted)" }}>
                      {alt.rejectedBecause}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : metricReason ? (
        <Card lifted>
          <p className="t-h3">{metricReason.label}</p>
          <p className="t-h1 num" style={{ color: "var(--text)", marginBlock: "var(--s-2)" }}>
            {metricReason.value} {metricReason.unit}
          </p>
          <p className="t-body" style={{ color: "var(--text-muted)" }}>
            {metricReason.reasonText}
          </p>
        </Card>
      ) : subjectProgress ? (
        <Card lifted>
          <p className="t-h3">{subjectProgress.subjectName}</p>
          <p className="t-h1 num" style={{ color: "var(--text)", marginBlock: "var(--s-2)" }}>
            {AR.progress.subjectLessons(subjectProgress.coveredLessons, subjectProgress.totalLessons)}
          </p>
          <p className="t-body" style={{ color: "var(--text-muted)" }}>
            {AR.whySheet.subjectCoverageSummary(
              subjectProgress.coveredLessons,
              subjectProgress.totalLessons,
              subjectProgress.actualMin,
            )}
          </p>
        </Card>
      ) : planDay ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-3)" }}>
          <Card lifted>
            <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
              {AR.whySheet.dayLoadHeading}
            </p>
            <p className="t-h3" style={{ marginTop: "var(--s-1)" }}>
              {planDay.dayLabel} · {formatArabicDateParts(planDay.date).dayMonth}
            </p>
            <p className="t-h1 num" style={{ color: "var(--text)", marginBlock: "var(--s-2)" }}>
              {planDay.loadMin}/{planDay.capMin} {AR.workflow.minuteUnit}
            </p>
            <p className="t-body" style={{ color: "var(--text-muted)" }}>
              {AR.whySheet.dayLoadSummary(planDay.loadMin, planDay.capMin)}
            </p>
          </Card>
          {planDay.nodes.map((n) => (
            <Card key={n.id}>
              <p className="t-body" style={{ fontWeight: 600 }}>
                {n.subjectName} · {n.title}
              </p>
              <p className="t-small" style={{ color: "var(--text-muted)", marginTop: "var(--s-1)" }}>
                {n.reason.text}
              </p>
            </Card>
          ))}
        </div>
      ) : day14 ? (
        <Card lifted>
          <p className="t-h3">{formatArabicDateParts(day14.date).full}</p>
          <p className="t-h1 num" style={{ color: "var(--text)", marginBlock: "var(--s-2)" }}>
            {day14.actualMin}/{day14.estimatedMin} {AR.workflow.minuteUnit}
          </p>
          <p className="t-body" style={{ color: "var(--text-muted)" }}>
            {AR.whySheet.day14Summary(day14.actualMin, day14.estimatedMin)}
          </p>
        </Card>
      ) : nodeFallback ? (
        <Card lifted>
          <p className="t-h3">{nodeFallback.title}</p>
          <p className="t-body" style={{ color: "var(--text-muted)", marginTop: "var(--s-2)" }}>
            {nodeFallback.reason.text}
          </p>
        </Card>
      ) : (
        <EmptyState body={AR.whySheet.emptyAlt} />
      )}
    </Sheet>
  );
}
