import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import styles from "./ProgressScreen.module.css";

/**
 * التقدّم counts lessons, never minutes. The hero is how many lessons are
 * covered out of the ones the plan enrolled, and each subject repeats the same
 * fraction. Nothing on this screen is measured in time.
 */
export function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  const bySubject = snapshot?.progress.bySubject ?? [];
  const programLectures = snapshot?.progress.programLectures ?? null;
  const metrics = (snapshot?.progress.metrics ?? []).filter((metric) => metric.metricId === "m_coverage");

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${bySubject.length}`);

  const totals = useMemo(() => {
    let covered = 0;
    let total = 0;
    for (const subject of bySubject) {
      covered += Math.max(0, subject.coveredLessons);
      total += Math.max(0, subject.totalLessons);
    }
    return { covered, total, pct: total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0 };
  }, [bySubject]);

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

    if (bySubject.length === 0 && metrics.length === 0) {
      return (
        <EmptyState body={AR.progress.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setLocation("/welcome")} />
      );
    }

    const subjectRows = (forOverlay: boolean) =>
      bySubject.map((subject) => {
        const total = Math.max(0, subject.totalLessons);
        const covered = Math.max(0, subject.coveredLessons);
        const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
        const content = (
          <>
            <span className={styles.rowTop}>
              <span className={styles.subjectName}>{subject.subjectName}</span>
              <span className={styles.rowSmall}>
                {arDigits(covered)} من {arDigits(total)}
              </span>
            </span>
            <span className={styles.rowTrack} aria-hidden="true">
              <span className={styles.rowFill} style={{ width: `${pct}%` }} />
            </span>
          </>
        );
        if (forOverlay) {
          return (
            <div key={`full_${subject.reasonId}`} className={styles.subjectRow}>
              {content}
            </div>
          );
        }
        return (
          <button
            key={subject.reasonId}
            type="button"
            className={styles.subjectRow}
            onClick={() => sheets.openWhy(subject.reasonId)}
          >
            {content}
          </button>
        );
      });

    return (
      <div ref={rootRef} className={styles.stack}>
        <header className={styles.head}>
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
            <span className={styles.heroBig}>{arDigits(totals.covered)}</span>
            <span className={styles.heroSmall}>
              من {arDigits(totals.total)} درس مقرر · {arDigits(totals.pct)}٪
            </span>
          </div>
          <span className={styles.heroTrack} aria-hidden="true">
            <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
          </span>
        </section>

        {metrics.length > 0 && (
          <div className={styles.metrics}>
            {metrics.map((metric) => (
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
                  {arDigits(metric.value)} <span className={styles.metricUnit}>{metric.unit}</span>
                </span>
              </button>
            ))}
          </div>
        )}

        {programLectures && programLectures.total > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>محاضرات البرمجة</h2>
            {programLectures.units.map((unit) => {
              const doneInUnit = unit.lectures.filter((lecture) => lecture.state === "done").length;
              return (
                <div key={unit.name} className={styles.unitBlock}>
                  <div className={styles.unitHead}>
                    <span className={styles.unitName}>{unit.name}</span>
                    <span className={styles.unitCount}>
                      {arDigits(doneInUnit)} من {arDigits(unit.lectures.length)}
                    </span>
                  </div>
                  <ul className={styles.unitItems}>
                    {unit.lectures.map((lecture) => (
                      <li key={lecture.id} className={styles.unitItem} data-state={lecture.state}>
                        <div className={styles.lectureHead}>
                          <span className={styles.itemText}>
                            <span className={styles.itemTitle}>
                              المحاضرة {arDigits(lecture.order)}
                              {lecture.title ? ` — ${lecture.title}` : " — العنوان مش مكتوب على المنصة"}
                            </span>
                            {lecture.state === "locked" && lecture.after !== null ? (
                              <span className={styles.itemNote}>
                                بيتفتح بعد المحاضرة {arDigits(lecture.after)}
                              </span>
                            ) : null}
                          </span>
                          <span className={styles.itemState}>
                            {lecture.state === "done" ? "خلص" : lecture.state === "open" ? "متاح" : "مقفول"}
                          </span>
                        </div>
                        {lecture.children.length > 0 && (
                          <ul className={styles.childItems}>
                            {lecture.children.map((child) => (
                              <li key={child.id} className={styles.childItem}>
                                <span className={styles.childTitle}>{arDigits(child.title)}</span>
                                <span className={styles.childState}>
                                  {child.grade !== null ? `${arDigits(child.grade)} درجة` : child.done ? "خلص" : "لسه"}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            <p className={styles.legendNote}>
              المحاضرات دي عناصر شغل على المنصة مش دروس من فهرس المنهج، عشان كده مش داخلة في نسبة التغطية فوق.
            </p>
          </section>
        )}

        <h2 className={styles.sectionTitle}>{AR.progress.bySubjectHeading}</h2>

        {bySubject.length > 0 ? (
          <div className={styles.rows}>{subjectRows(false)}</div>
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
                  <span className={styles.heroBig}>{arDigits(totals.covered)}</span>
                  <span className={styles.heroSmall}>
                    من {arDigits(totals.total)} درس مقرر · {arDigits(totals.pct)}٪
                  </span>
                </div>
                <span className={styles.heroTrack} aria-hidden="true">
                  <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
                </span>
                <div className={styles.rows}>{subjectRows(true)}</div>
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
