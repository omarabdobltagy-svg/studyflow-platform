import React, { useRef } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import {
  Card,
  ConfidenceLabel,
  EmptyState,
  ErrorState,
  Pill,
  Skeleton,
} from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./ExamsScreen.module.css";

function ExamCardItem({
  exam,
}: {
  exam: CoreBootstrapSnapshot["exams"][number];
}) {
  return (
    <Card
      dashed={!exam.confirmed}
      className={styles.examCard}
    >
      <div className={styles.examTopline}>
        <Pill variant={exam.confirmed ? "strong" : "dashed"}>
          {AR.exams.typeLabels[exam.type]}
        </Pill>
        <ConfidenceLabel confidence={exam.confidence} />
      </div>

      <div className={styles.examIdentity}>
        <h3 className="t-h3">{exam.subjectName}</h3>
        <div className={styles.dateBlock}>
          <span className={styles.metaTick} aria-hidden="true" />
          <div className={styles.metaBody}>
            <p className={`t-body num ${styles.examDate}`}>
              {exam.dateLabel}
              {!exam.confirmed &&
              !exam.dateLabel.includes("تقريب")
                ? ` (${AR.exams.approxDate})`
                : ""}
            </p>
            <p
              className="t-meta"
              data-meta="true"
              style={{ color: "var(--text-muted)" }}
            >
              {AR.exams.sourceLabel}: {exam.dateSourceLabel}
            </p>
          </div>
        </div>
      </div>

      <div className={styles.scopeBlock}>
        <div className={styles.scopeHeading}>
          <span
            className="t-meta"
            data-meta="true"
            style={{ color: "var(--text-muted)" }}
          >
            {AR.exams.scopeCountLabel(exam.lessonsInScope.length)}
          </span>
        </div>

        {exam.lessonsInScope.length > 0 ? (
          <div className={styles.scopeList}>
            {exam.lessonsInScope.map((lesson) => (
              <Pill key={lesson}>{lesson}</Pill>
            ))}
          </div>
          ) : (
          <p
            className="t-small"
            style={{ color: "var(--text-muted)" }}
          >
            —
          </p>
        )}
      </div>
    </Card>
  );
}

export function ExamsScreen() {
  const {
    data: snapshot,
    isLoading,
    isError,
    error,
    refetch,
  } = useBootstrap();

  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);

  const exams = snapshot?.exams ?? [];
  const confirmedExams = exams.filter((exam) => exam.confirmed);
  const expectedExams = exams.filter((exam) => !exam.confirmed);

  useScreenEntrance(
    rootRef,
    `${snapshot?.plan.version ?? 0}-${exams.length}`,
  );

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;

    if (isError || !snapshot) {
      return (
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : AR.states.errorTitle
          }
          onRetry={() => void refetch()}
        />
      );
    }

    if (exams.length === 0) {
      return (
        <EmptyState
          body={AR.exams.emptyBody}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <section
          className={styles.groupSection}
          data-entrance="true"
          aria-label={AR.exams.confirmedGroup}
        >
          <div className={styles.groupHeading}>
            <div className={styles.groupTitleBlock}>
              <span className={styles.groupSignal} aria-hidden="true" />
              <h2 className="t-h2">
                {AR.exams.confirmedGroup}
              </h2>
            </div>

            <Pill variant="strong">
              <span className="num">
                {confirmedExams.length}
              </span>
            </Pill>
          </div>

          {confirmedExams.length === 0 ? (
            <Card className={styles.emptyGroup}>
              <p
                className="t-small"
                style={{ color: "var(--text-muted)" }}
              >
                {AR.exams.emptyGroupConfirmed}
              </p>
            </Card>
          ) : (
            <div className={styles.grid}>
              {confirmedExams.map((exam) => (
                <ExamCardItem
                  key={exam.id}
                  exam={exam}
                />
              ))}
            </div>
          )}
        </section>

        <section
          className={styles.groupSection}
          data-entrance="true"
          aria-label={AR.exams.expectedGroup}
        >
          <div className={styles.groupHeading}>
            <div className={styles.groupTitleBlock}>
              <span
                className={`${styles.groupSignal} ${styles.groupSignalMuted}`}
                aria-hidden="true"
              />
              <h2 className="t-h2">
                {AR.exams.expectedGroup}
              </h2>
            </div>

            <Pill variant="dashed">
              <span className="num">
                {expectedExams.length}
              </span>
            </Pill>
          </div>

          {expectedExams.length === 0 ? (
            <Card className={styles.emptyGroup}>
              <p
                className="t-small"
                style={{ color: "var(--text-muted)" }}
              >
                {AR.exams.emptyGroupExpected}
              </p>
            </Card>
          ) : (
            <div className={styles.grid}>
              {expectedExams.map((exam) => (
                <ExamCardItem
                  key={exam.id}
                  exam={exam}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <AppShell
      title={AR.exams.screenTitle}
      accent="signal"
      activeRoute="/exams"
      snapshot={snapshot}
    >
      {renderBody()}
    </AppShell>
  );
}

export default ExamsScreen;