import React, { useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useLocation } from "wouter";
import { AR, formatLessonsCount } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FolderCard,
  Pill,
  RangeBar,
  Sheet,
  Skeleton,
} from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./YearScreen.module.css";

export function YearScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const subjects = snapshot?.yearMap.subjects ?? [];
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${subjects.length}`);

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
        <EmptyState
          body={AR.year.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <Card className={styles.introCard} data-entrance="true">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--s-2)", flexWrap: "wrap" }}>
            <h2 className="t-h2">{snapshot.yearMap.monthRole}</h2>
            {snapshot.yearMap.examDateApprox && <Pill marker="accent">{AR.confidence.probable}</Pill>}
          </div>
          {snapshot.yearMap.examDateApprox && (
            <p className="t-small" style={{ color: "var(--text-muted)" }}>
              {AR.year.approxNote}
            </p>
          )}
        </Card>

        <div className={styles.subjectsGrid}>
          {subjects.map((sub) => {
            const isAhead = Boolean(sub.expected && sub.studentAt > sub.expected.max);
            return (
              <div key={sub.subjectName} data-entrance="true">
                <FolderCard
                  tabLabel={<span className="num">{formatLessonsCount(sub.lessonTotal)}</span>}
                  className={styles.cardInner}
                >
                  <div className={styles.cardHead}>
                    <div style={{ minWidth: 0 }}>
                      <h3 className="t-h3">{sub.subjectName}</h3>
                      <span className="t-meta num" data-meta="true" style={{ color: "var(--text-muted)" }}>
                        {AR.year.totalLessonsLabel(sub.lessonTotal)}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      aria-label={AR.year.subjectTapAria(sub.subjectName)}
                      onClick={() => setSelectedSubject(sub.subjectName)}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--s-1)" }}>
                        <span>{AR.year.unitsBtn}</span>
                        <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                    </Button>
                  </div>

                  <RangeBar
                    studentAt={sub.studentAt}
                    expected={sub.expected}
                    teachersAt={sub.teachersAt}
                    total={sub.lessonTotal}
                    months={sub.months}
                  />

                  {isAhead && <p className={`t-small ${styles.aheadNote}`}>{AR.year.aheadNote}</p>}
                </FolderCard>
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
          accent="amber"
        >
          {activeSubject && (
            <Card>
              <div className={styles.chaptersList}>
                {activeSubject.chaptersSummary.map((ch) => (
                  <div key={ch.title} className={styles.chapterRow}>
                    <span className="t-body">{ch.title}</span>
                    <Pill>
                      <span className="num">{AR.year.chapterProgress(ch.covered, ch.total)}</span>
                    </Pill>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title={AR.year.screenTitle} accent="amber" activeRoute="/year" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default YearScreen;
