import React, { useEffect, useMemo, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { useLocation } from "wouter";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Card, EmptyState, ErrorState, Skeleton, TapNumber } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import styles from "./ProgressScreen.module.css";

type DailyProgress = CoreBootstrapSnapshot["progress"]["daily14"][number];

function finiteMinutes(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function getDailyValues(day: DailyProgress) {
  return {
    actual: finiteMinutes(day.actualMin),
    estimated: finiteMinutes(day.estimatedMin),
  };
}

export function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const chartBarsRef = useRef<HTMLDivElement>(null);

  const metrics = snapshot?.progress.metrics ?? [];
  const daily14 = snapshot?.progress.daily14 ?? [];
  const bySubject = snapshot?.progress.bySubject ?? [];

  const chartData = useMemo(
    () => daily14.map((day) => ({ day, ...getDailyValues(day) })),
    [daily14],
  );

  const chartMax = Math.max(
    60,
    Math.ceil(
      Math.max(0, ...chartData.map((day) => Math.max(day.actual, day.estimated))) / 15,
    ) * 15,
  );

  const axisTicks = Array.from({ length: 5 }, (_, index) =>
    Math.round(chartMax - (chartMax / 4) * index),
  );

  const chartKey = chartData
    .map(({ day, actual, estimated }) => `${day.date}:${actual}:${estimated}`)
    .join("|");

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${daily14.length}`);

  useEffect(() => {
    const chart = chartBarsRef.current;
    if (!chart) return;

    const bars = Array.from(chart.querySelectorAll<HTMLElement>("[data-chart-bar]"));
    if (bars.length === 0) return;

    if (prefersReducedMotion()) {
      gsap.set(bars, { scaleY: 1 });
      return;
    }

    const context = gsap.context(() => {
      gsap.fromTo(
        bars,
        { scaleY: 0, transformOrigin: "center bottom" },
        {
          scaleY: 1,
          duration: 0.56,
          ease: "power2.out",
          stagger: { each: 0.018, from: "start" },
          clearProps: "transform",
          scrollTrigger: {
            trigger: chart,
            start: "top 88%",
            once: true,
          },
        },
      );
    }, chart);

    return () => context.revert();
  }, [chartKey]);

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

    if (
      snapshot.plan.days.length === 0 &&
      bySubject.length === 0 &&
      metrics.length === 0
    ) {
      return (
        <EmptyState
          body={AR.progress.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    const recentInteractive = daily14.slice(-7);

    return (
      <div ref={rootRef} className={styles.stack}>
        {metrics.length > 0 && (
          <section
            className={styles.metricsRow}
            aria-label={AR.progress.screenTitle}
          >
            {metrics.slice(0, 3).map((metric) => (
              <div
                key={metric.metricId}
                data-entrance="true"
                className={styles.metricCell}
              >
                <Card className={styles.metricCard}>
                  <div className={styles.metricLabelRow}>
                    <span className={styles.metricTick} aria-hidden="true" />
                    <p
                      className="t-small"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {metric.label}
                    </p>
                  </div>

                  <TapNumber
                    value={metric.value}
                    unit={metric.unit}
                    size="display"
                    stackUnit
                    animateValue
                    ariaLabel={`${metric.label}: ${metric.value} ${metric.unit}`}
                    onClick={() => sheets.openWhy(metric.reasonId)}
                  />
                </Card>
              </div>
            ))}
          </section>
        )}

        <div className={styles.mainGrid}>
          <div className={styles.chartCol} data-entrance="true">
            <Card className={styles.chartCard}>
              <div className={styles.chartHeader}>
                <h2 className="t-h3">{AR.progress.chartTitle}</h2>

                <div className={styles.legend}>
                  <span
                    className={`t-meta ${styles.legendItem}`}
                    data-meta="true"
                  >
                    <span
                      className={styles.swatchActual}
                      aria-hidden="true"
                    />
                    {AR.progress.actualLabel}
                  </span>

                  <span
                    className={`t-meta ${styles.legendItem}`}
                    data-meta="true"
                  >
                    <span
                      className={styles.swatchEst}
                      aria-hidden="true"
                    />
                    {AR.progress.estimatedLabel}
                  </span>
                </div>
              </div>

              {chartData.length > 0 ? (
                <div
                  className={styles.chartArea}
                  role="img"
                  aria-label={AR.progress.chartAria}
                >
                  <div className={styles.axis} aria-hidden="true">
                    {axisTicks.map((tick, index) => (
                      <span
                        key={`${tick}-${index}`}
                        className="t-meta num"
                        data-meta="true"
                      >
                        {tick}
                      </span>
                    ))}
                  </div>

                  <div className={styles.chartPlot}>
                    <div className={styles.gridLines} aria-hidden="true">
                      {axisTicks.map((tick, index) => (
                        <span key={`${tick}-${index}`} />
                      ))}
                    </div>

                    <div
                      className={styles.chartBars}
                      ref={chartBarsRef}
                    >
                      {chartData.map(({ day, actual, estimated }) => {
                        const actualHeight =
                          actual > 0
                            ? Math.max(1.5, (actual / chartMax) * 100)
                            : 0;

                        const estimatedHeight =
                          estimated > 0
                            ? Math.max(1.5, (estimated / chartMax) * 100)
                            : 0;

                        return (
                          <div key={day.date} className={styles.dayGroup}>
                            <div className={styles.barPair}>
                              <span
                                className={styles.barEstimated}
                                data-chart-bar="true"
                                style={{ height: `${estimatedHeight}%` }}
                              />

                              <span
                                className={styles.barActual}
                                data-chart-bar="true"
                                style={{ height: `${actualHeight}%` }}
                              />
                            </div>

                            <span
                              className={`t-meta num ${styles.chartDayLabel}`}
                              data-meta="true"
                            >
                              {day.dayShort}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className={styles.chartEmpty}>
                  <p
                    className="t-small"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {AR.progress.emptyBody}
                  </p>
                </div>
              )}

              {recentInteractive.length > 0 && (
                <div
                  className={styles.dayButtonsRow}
                  aria-label={AR.progress.dayDetailsHeading}
                >
                  {recentInteractive.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      className={styles.dayBtn}
                      aria-label={AR.progress.dayBarAria(
                        day.date,
                        finiteMinutes(day.actualMin),
                        finiteMinutes(day.estimatedMin),
                      )}
                      onClick={() => sheets.openWhy(`day14_${day.date}`)}
                    >
                      <span
                        className="t-meta num"
                        data-meta="true"
                        style={{ fontWeight: 600 }}
                      >
                        {day.dayShort}
                      </span>

                      <span
                        className="t-meta num"
                        data-meta="true"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {finiteMinutes(day.actualMin)}{" "}
                        {AR.workflow.minuteUnit}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className={styles.subjectsCol} data-entrance="true">
            <Card className={styles.subjectsCard}>
              <h2 className="t-h3">
                {AR.progress.bySubjectHeading}
              </h2>

              {bySubject.length > 0 ? (
                <div className={styles.subjectList}>
                  {bySubject.map((subject) => {
                    const total = Math.max(0, subject.totalLessons);
                    const covered = Math.max(0, subject.coveredLessons);

                    const filledTicks = Math.max(
                      0,
                      Math.min(
                        16,
                        Math.round(
                          (covered / Math.max(1, total)) * 16,
                        ),
                      ),
                    );

                    return (
                      <div
                        key={subject.reasonId}
                        className={styles.subjectRow}
                      >
                        <div className={styles.subjectRowTop}>
                          <span
                            className="t-body"
                            style={{ fontWeight: 500 }}
                          >
                            {subject.subjectName}
                          </span>

                          <span className={styles.subjectActionWrap}>
                            <TapNumber
                              value={AR.progress.subjectLessons(
                                covered,
                                total,
                              )}
                              ariaLabel={`${subject.subjectName}: ${AR.progress.subjectLessons(
                                covered,
                                total,
                              )}`}
                              onClick={() =>
                                sheets.openWhy(subject.reasonId)
                              }
                            />

                            <ChevronLeft
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              style={{ color: "var(--text-muted)" }}
                            />
                          </span>
                        </div>

                        <div
                          className={styles.subjectTicks}
                          aria-hidden="true"
                        >
                          {Array.from({ length: 16 }, (_, index) => (
                            <span
                              key={index}
                              className={[
                                styles.subjectTick,
                                index < filledTicks
                                  ? styles.subjectTickActive
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p
                  className="t-small"
                  style={{ color: "var(--text-muted)" }}
                >
                  {AR.progress.emptyBody}
                </p>
              )}
            </Card>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      title={AR.progress.screenTitle}
      accent="signal"
      activeRoute="/progress"
      snapshot={snapshot}
    >
      {renderBody()}
    </AppShell>
  );
}

export default ProgressScreen;