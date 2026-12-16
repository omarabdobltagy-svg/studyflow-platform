import React, { useMemo, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useLocation } from "wouter";
import { SIE_CHECKPOINT_CHOICES, SIE_SUBJECTS, canonicalBranchTitle, subjectBranchCount } from "@shared/sie-catalog";
import { AR, arDigits, formatLessonsCount } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Card, EmptyState, ErrorState, Pill, Sheet, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./YearScreen.module.css";

const MONTH_NUMBER: Record<string, number> = {
  سبتمبر: 9,
  أكتوبر: 10,
  نوفمبر: 11,
  ديسمبر: 12,
  يناير: 1,
  فبراير: 2,
  مارس: 3,
  أبريل: 4,
  مايو: 5,
  يونيو: 6,
};

function subjectIdFor(nameAr: string): string | null {
  const hit = SIE_SUBJECTS.find((subject) => subject.nameAr === nameAr);
  return hit ? hit.subjectId : null;
}

function arPlural(count: number, one: string, two: string, many: string) {
  if (count === 1) return one;
  if (count === 2) return two;
  return `${count} ${many}`;
}

/**
 * The year, on the curriculum's own numbers. The catalog owns how many lessons
 * a subject has; the year map owns where the student stands in the teacher's
 * monthly plan, and each one is labelled with the source it came from.
 */
export function YearScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const subjects = snapshot?.yearMap.subjects ?? [];
  const months = subjects[0]?.months ?? [];
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${subjects.length}`);

  const doneTitles = useMemo(() => {
    const set = new Set<string>();
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes) {
        if (node.status === "done") set.add(node.title.trim());
      }
    }
    return set;
  }, [snapshot]);

  const todayMonthIndex = useMemo(() => {
    const iso = snapshot?.todayIso;
    if (!iso) return -1;
    const monthNumber = Number(iso.slice(5, 7));
    return months.findIndex((name) => MONTH_NUMBER[name] === monthNumber);
  }, [snapshot, months]);

  const activeSubject = selectedSubject
    ? subjects.find((s) => s.subjectName === selectedSubject) ?? null
    : null;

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
    if (subjects.length === 0) {
      return (
        <EmptyState body={AR.year.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setLocation("/welcome")} />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <Card className={styles.introCard} data-entrance="true">
          <h2 className="t-h2">{snapshot.yearMap.monthRole}</h2>
          {snapshot.yearMap.examDateApprox && (
            <p className="t-small" style={{ color: "var(--text-muted)", margin: 0 }}>
              {AR.year.approxNote}
            </p>
          )}
          <div className={styles.track} aria-hidden="true">
            <span className={styles.trackLine} />
            {months.map((month, index) => {
              const isNow = index === todayMonthIndex;
              const isExam = index === months.length - 1;
              return (
                <span key={month} className={styles.trackStop} data-now={isNow ? "true" : "false"} data-exam={isExam ? "true" : "false"}>
                  <span className={styles.trackDot} />
                  <span className={styles.trackLabel}>{month}</span>
                </span>
              );
            })}
          </div>
          {todayMonthIndex >= 0 && (
            <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)", margin: 0 }}>
              {AR.year.todayOnTrack(months[todayMonthIndex], months.length - 1 - todayMonthIndex)}
            </p>
          )}
        </Card>

        <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)", margin: 0 }}>
          {AR.year.planMonthsNote}
        </p>

        <div className={styles.subjectsGrid}>
          {subjects.map((sub) => {
            const id = subjectIdFor(sub.subjectName);
            const lessons = id ? SIE_CHECKPOINT_CHOICES[id] ?? [] : [];
            const indexed = lessons.length > 0;
            const done = lessons.filter((lesson) => doneTitles.has(lesson.title.trim())).length;
            const total = lessons.length;
            const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
            const branchCount = id ? subjectBranchCount(id) : 0;
            const isAhead = Boolean(sub.expected && sub.studentAt > sub.expected.max);
            return (
              <div key={sub.subjectName} data-entrance="true">
                <Card className={styles.subjectCard}>
                  <div className={styles.cardHead}>
                    <div style={{ minWidth: 0 }}>
                      <h3 className="t-h3">{sub.subjectName}</h3>
                      <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                        {indexed ? (
                          <>
                            {arPlural(branchCount, "فرع واحد", "فرعان", "فروع")}
                            <span className={styles.dot} aria-hidden="true" />
                            <span className="num">{formatLessonsCount(total)}</span> درس في الفهرس
                          </>
                        ) : (
                          "الفهرس مش محمّل، فعدد الدروس مش معروف"
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={styles.unitsBtn}
                      aria-label={AR.year.subjectTapAria(sub.subjectName)}
                      onClick={() => setSelectedSubject(sub.subjectName)}
                    >
                      {AR.year.unitsBtn}
                      <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>

                  {indexed && (
                    <div className={styles.figureRow}>
                      <span className={styles.figure}>
                        <span className="num">{done}</span>
                        <span className={styles.figureUnit}>من {formatLessonsCount(total)}</span>
                      </span>
                      <span className={styles.figurePct}>
                        <span className="num">{pct}%</span>
                      </span>
                    </div>
                  )}

                  {indexed && (
                    <span className={styles.bar}>
                      <span className={styles.barFill} style={{ width: `${pct}%` }} />
                    </span>
                  )}

                  <div className={styles.paceRow}>
                    <span className={styles.paceItem}>
                      <span className={styles.paceLabel}>{AR.year.planPositionLabel}</span>
                      <span className={styles.paceValue}>{months[sub.studentAt] ?? "—"}</span>
                    </span>
                    <span className={styles.paceItem}>
                      <span className={styles.paceLabel}>{AR.year.expectedRangeLabel}</span>
                      <span className={styles.paceValue}>
                        {sub.expected ? `${months[sub.expected.min] ?? "—"} – ${months[sub.expected.max] ?? "—"}` : AR.year.unknownExpected}
                      </span>
                    </span>
                    <span className={styles.paceItem}>
                      <span className={styles.paceLabel}>{AR.year.teachersPrefix}</span>
                      <span className={styles.paceValue}>
                        {sub.teachersAt ? `${arDigits(sub.teachersAt.value)} دروس` : "—"}
                      </span>
                    </span>
                  </div>

                  {sub.teachersAt?.sourceLabel && (
                    <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)", margin: 0 }}>
                      {AR.year.sourcePrefix}: {sub.teachersAt.sourceLabel}
                    </p>
                  )}
                  {isAhead && <p className={`t-small ${styles.aheadNote}`}>{AR.year.aheadNote}</p>}
                </Card>
              </div>
            );
          })}
        </div>

        <Sheet
          open={Boolean(activeSubject)}
          onOpenChange={(o) => {
            if (!o) setSelectedSubject(null);
          }}
          title={activeSubject ? activeSubject.subjectName : AR.year.detailTitle}
          description={AR.year.detailTitle}
          accent="none"
        >
          {activeSubject && (
            <div className={styles.levelEnter}>
              {activeSubject.chaptersSummary.length === 0 ? (
                <p className="t-small" style={{ color: "var(--text-muted)" }}>
                  المصدر غير متاح: مفيش تفصيل وحدات للسنة في البيانات.
                </p>
              ) : (
                activeSubject.chaptersSummary.map((ch) => (
                  <div key={ch.title} className={styles.chapterRow}>
                    <span className="t-body">{ch.title}</span>
                    <Pill>
                      <span className="num">{AR.year.chapterProgress(ch.covered, ch.total)}</span>
                    </Pill>
                  </div>
                ))
              )}
            </div>
          )}
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title={AR.year.screenTitle} accent="none" activeRoute="/year" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default YearScreen;
