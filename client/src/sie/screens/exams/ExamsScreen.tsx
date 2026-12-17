import React, { useRef } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { useLocation } from "wouter";
import { AR, formatArabicDateParts } from "../../copy/ar";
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
        <Pill variant={exam.origin === "official" ? "strong" : "dashed"}>
          {AR.exams.typeLabels[exam.type]}
        </Pill>
        {/* An expected exam already sits under the «متوقع» heading: repeating
            it here printed the same word twice on one card, beside a confidence
            pill that says the same thing a third time. */}
        {exam.origin !== "expected" ? (
          <span className={styles.originTag} data-origin={exam.origin}>
            {exam.origin === "official" ? AR.exams.originOfficial : AR.exams.originPlatform}
          </span>
        ) : null}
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
            {exam.hasExactDate || exam.origin !== "expected" ? (
              <p
                className="t-meta"
                data-meta="true"
                style={{ color: "var(--text-muted)" }}
              >
                {AR.exams.sourceLabel}: {exam.dateSourceLabel}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {exam.origin === "expected" ? (
        <p className="t-small" style={{ color: "var(--text-muted)" }}>
          {AR.exams.expectedNoWeight}
        </p>
      ) : null}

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
          <p className="t-small" style={{ color: "var(--text-muted)" }}>
            {AR.exams.scopeEmpty}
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
  const officialExams = exams.filter((exam) => exam.origin === "official");
  const platformExams = exams.filter((exam) => exam.origin === "platform");
  const expectedExams = exams.filter((exam) => exam.origin === "expected");
  const yearEnd = snapshot?.yearEnd ?? null;

  useScreenEntrance(
    rootRef,
    `${snapshot?.plan.version ?? 0}-${exams.length}`,
  );

  const renderGroup = (
    key: string,
    label: string,
    list: CoreBootstrapSnapshot["exams"],
    emptyText: string,
    muted: boolean,
  ) => {
    // An empty section is not shown at all: no heading, no "0", no placeholder card.
    if (list.length === 0) return null;
    return (
    <section className={styles.groupSection} data-entrance="true" aria-label={label} key={key}>
      <div className={styles.groupHeading}>
        <div className={styles.groupTitleBlock}>
          <span className={`${styles.groupSignal}${muted ? ` ${styles.groupSignalMuted}` : ""}`} aria-hidden="true" />
          <h2 className="t-h2">{label}</h2>
        </div>
        <Pill variant={muted ? "dashed" : "strong"}>{AR.exams.groupCount(list.length)}</Pill>
      </div>

      <div className={styles.grid}>
        {list.map((exam) => (
          <ExamCardItem key={exam.id} exam={exam} />
        ))}
      </div>
    </section>
    );
  };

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
          title={AR.exams.emptyTitle}
          body={AR.exams.emptyBody}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        {renderGroup("official", AR.exams.originOfficial, officialExams, AR.exams.emptyOriginOfficial, false)}
        {renderGroup("platform", AR.exams.originPlatform, platformExams, AR.exams.emptyOriginPlatform, false)}
        {renderGroup("expected", AR.exams.originExpected, expectedExams, AR.exams.emptyOriginExpected, true)}

        {yearEnd ? (
          <section className={styles.groupSection} data-entrance="true" aria-label={AR.exams.yearEndGroup}>
            <div className={styles.groupHeading}>
              <div className={styles.groupTitleBlock}>
                <span className={`${styles.groupSignal} ${styles.groupSignalMuted}`} aria-hidden="true" />
                <h2 className="t-h2">{AR.exams.yearEndGroup}</h2>
              </div>
              <Pill variant="dashed">{yearEnd.dateIso ? formatArabicDateParts(yearEnd.dateIso).dayMonth : "—"}</Pill>
            </div>

            <Card className={styles.examCard}>
              <p className="t-small" style={{ color: "var(--text-muted)" }}>
                {AR.exams.yearEndNote}
              </p>
              <p className="t-body" style={{ marginTop: 8 }}>
                <span style={{ color: "var(--text-muted)" }}>{AR.exams.yearEndWindow}: </span>
                {yearEnd.dateIso ? formatArabicDateParts(yearEnd.dateIso).full : "—"}
                {!yearEnd.confirmed ? ` · ${AR.exams.yearEndNotConfirmed}` : ""}
              </p>
              <div className={styles.scopeList} style={{ marginTop: 12 }}>
                {yearEnd.papers.map((paper) => (
                  <div key={paper.subjectName} className={styles.paperRow}>
                    <span>{paper.subjectName}</span>
                    <span className="num" style={{ color: "var(--text-muted)" }}>
                      {paper.dateLabel ?? AR.exams.paperDateUnknown}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </section>
        ) : null}
      </div>
    );
  };

  return (
    <AppShell
      title={AR.exams.screenTitle}
      accent="none"
      activeRoute="/exams"
      snapshot={snapshot}
    >
      {renderBody()}
    </AppShell>
  );
}

export default ExamsScreen;