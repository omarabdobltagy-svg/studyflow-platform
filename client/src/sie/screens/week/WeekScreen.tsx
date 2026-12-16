import React, { useRef } from "react";
import { Check } from "lucide-react";
import { useLocation } from "wouter";
import { AR, formatArabicDateParts } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Card, EmptyState, ErrorState, Pill, Skeleton, TapNumber } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { WeekTimetable } from "./WeekTimetable";
import { showsClock } from "./planClock";
import styles from "./WeekScreen.module.css";

export function WeekScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);

  const days = snapshot?.plan.days.slice(0, 7) ?? [];
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${days.length}`);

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
    if (days.length === 0) {
      return (
        <EmptyState
          body={AR.week.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    const clock = showsClock(snapshot.settings.mode);
    const maxSteps = Math.max(1, ...days.map((d) => d.nodes.length));

    return (
      <div ref={rootRef} className={styles.weekWrap}>
        <div className={styles.overviewStrip} role="region" aria-label={AR.week.overviewAria} data-entrance="true">
          {days.map((day, idx) => {
            const parts = formatArabicDateParts(day.date);
            const pct = clock
              ? Math.max(12, Math.min(100, Math.round((day.loadMin / Math.max(1, day.capMin)) * 100)))
              : Math.max(12, Math.min(100, Math.round((day.nodes.length / maxSteps) * 100)));
            return (
              <div
                key={`ov_${day.date}`}
                className={[styles.overviewCell, idx === 0 ? styles.overviewCellToday : ""].filter(Boolean).join(" ")}
              >
                <span className="t-meta" data-meta="true" style={{ color: idx === 0 ? "var(--text)" : "var(--text-muted)", fontWeight: idx === 0 ? 600 : 500 }}>
                  {idx < 2 ? day.dayLabel : parts.weekday}
                </span>
                <div className={styles.miniMeter} aria-hidden="true">
                  <div className={styles.miniMeterFill} style={{ height: `${pct}%` }} />
                </div>
                <span className="t-meta num" data-meta="true" style={{ color: "var(--text-muted)" }}>
                  {clock ? day.loadMin : day.nodes.length}
                </span>
              </div>
            );
          })}
        </div>

        <WeekTimetable
          ariaLabel={AR.week.fullWeekHeading}
          days={days.map((day) => ({
            date: day.date,
            dayLabel: day.dayLabel,
            nodes: day.nodes.map((node) => ({
              id: node.id,
              title: node.title,
              subjectName: node.subjectName,
              estimateMin: node.estimateMin,
              status: node.status,
            })),
          }))}
          onOpen={(id) => sheets.openNode(id)}
        />

        <div className={styles.scroller} role="region" aria-label={AR.week.fullWeekHeading}>
          {days.map((day, idx) => {
            const isToday = idx === 0;
            const parts = formatArabicDateParts(day.date);
            const headTitle = idx < 2 ? day.dayLabel : parts.weekday;
            const headSub = idx < 2 ? `${parts.weekday} ${parts.dayMonth}` : parts.dayMonth;
            const isOverCap = day.loadMin > day.capMin;
            const basePct = isOverCap
              ? Math.round((day.capMin / day.loadMin) * 100)
              : Math.min(100, Math.round((day.loadMin / Math.max(1, day.capMin)) * 100));
            const flexPct = isOverCap ? Math.max(0, 100 - basePct) : 0;
            return (
              <div key={day.date} className={styles.dayCol} data-entrance="true">
                <Card lifted={isToday} className={[styles.dayCard, isToday ? styles.dayCardToday : ""].filter(Boolean).join(" ")}>
                  <div className={styles.dayHead}>
                    <div className={styles.dayHeadTop}>
                      <div className={styles.dayTitleBlock}>
                        <div className={styles.dayTitleRow}>
                          {isToday && <span className={styles.todayDot} aria-hidden="true" />}
                          <h2 className="t-h3">{headTitle}</h2>
                        </div>
                        <span className={`t-meta ${styles.dayDateSub}`} data-meta="true">
                          {headSub}
                        </span>
                      </div>
                      {clock ? (
                        <TapNumber
                          value={`${day.loadMin}/${day.capMin}`}
                          unit={AR.workflow.minuteUnit}
                          ariaLabel={AR.week.dayLoadAria(day.loadMin, day.capMin)}
                          onClick={() => sheets.openWhy(`day_${day.date}`)}
                        />
                      ) : (
                        <TapNumber
                          value={day.nodes.length === 1 ? "خطوة" : `${day.nodes.length} خطوات`}
                          unit=""
                          ariaLabel={AR.week.dayLoadAria(day.nodes.length, day.nodes.length)}
                          onClick={() => sheets.openWhy(`day_${day.date}`)}
                        />
                      )}
                    </div>
                    {clock && (
                      <div className={styles.loadBarTrack} aria-hidden="true">
                        <div
                          className={[styles.loadBarFill, isToday ? styles.loadBarFillToday : ""].filter(Boolean).join(" ")}
                          style={{ width: `${basePct}%` }}
                        />
                        {isOverCap && (
                          <div className={styles.loadBarFlex} style={{ width: `${flexPct}%` }} />
                        )}
                      </div>
                    )}
                    <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                      {!clock
                        ? day.nodes.length === 0
                          ? AR.week.noItemsInDay
                          : day.nodes.length === 1
                            ? "خطوة واحدة في اليوم ده"
                            : `${day.nodes.length} خطوات في اليوم ده`
                        : day.loadMin === 0
                          ? AR.week.noItemsInDay
                          : isOverCap
                            ? AR.week.withinFlexAllowance
                            : AR.week.onTargetBudget}
                    </span>
                  </div>

                  {(day.isBuffer || day.examIds.length > 0) && (
                    <div className={styles.badgesRow}>
                      {day.isBuffer && <Pill>{AR.week.bufferLabel}</Pill>}
                      {day.examIds.length > 0 && <Pill variant="strong">{AR.week.examRowLabel}</Pill>}
                    </div>
                  )}

                  {day.nodes.length === 0 ? (
                    <p className={`t-small ${styles.emptyDay}`}>{AR.week.noItemsInDay}</p>
                  ) : (
                    <div className={styles.nodesList}>
                      {day.nodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          className={[styles.nodeBtn, isToday ? styles.nodeBtnOnToday : ""].filter(Boolean).join(" ")}
                          onClick={() => sheets.openNode(node.id)}
                        >
                          <div className={styles.nodeTop}>
                            <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                              {node.subjectName}
                            </span>
                            <span className="t-meta num" data-meta="true" style={{ color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: "var(--s-1)", whiteSpace: "nowrap", flexShrink: 0 }}>
                              {node.status === "done" && <Check size={14} strokeWidth={1.75} aria-hidden="true" />}
                              {clock ? `${node.estimateMin} ${AR.workflow.minuteUnit}` : node.status === "done" ? "خلصت" : "لسه"}
                            </span>
                          </div>
                          <span className="t-small" style={{ fontWeight: 600, color: "var(--text)" }}>
                            {node.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <AppShell title={AR.week.screenTitle} accent="none" activeRoute="/week" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default WeekScreen;
