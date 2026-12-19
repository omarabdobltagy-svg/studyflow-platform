import React, { useRef } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { useLocation } from "wouter";
import { AR, formatArabicDateParts } from "../../copy/ar";
import { isDemoMode } from "../../core/demo";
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
import { useCoreActions } from "../../core/hooks";
import styles from "./ExamsScreen.module.css";

function ExamCardItem({
  exam,
  onSetDate,
}: {
  exam: CoreBootstrapSnapshot["exams"][number];
  onSetDate?: (examId: string, date: string | null) => void;
}) {
  return (
    <Card
      dashed={!exam.confirmed}
      className={styles.examCard}
    >
      <div className={styles.examHead}>
      <div className={styles.examIdentity}>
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
      </div>

        <h3 className="t-h3">{exam.subjectName}</h3>
      </div>

      <div className={styles.examDateCol}>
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
            {/* The type is the pill; the state is this line. Two pills plus the
                group heading said the same thing three times. */}
            <span className={styles.confidenceLine}>
              <ConfidenceLabel confidence={exam.confidence} />
            </span>
          </div>
        </div>

      {/* His own date, optional, and never invented here: an empty field means
          the exam has no date, not a guess. */}
      {onSetDate && isDemoMode() ? (
        <p className="t-small" style={{ color: "var(--text-muted)" }}>
          الإجراءات مقفولة في الحساب التجريبي — سجّل حسابك عشان تحفظ تاريخك.
        </p>
      ) : onSetDate ? (
        <div className={styles.dateEdit}>
          <label className={styles.dateEditLabel} htmlFor={`exam-date-${exam.id}`}>
            تاريخ امتحانك (لو عارفه)
          </label>
          {/* A native date field prints its format in the browser's own
              locale, so an Arabic screen showed «mm/dd/yyyy». The hint below
              says the same thing in Arabic and the native text stays hidden
              until a date is picked. */}
          <span className={styles.dateField}>
            <input
              id={`exam-date-${exam.id}`}
              type="date"
              className={styles.dateInput}
              data-empty={exam.dateIso ? undefined : "true"}
              defaultValue={exam.dateIso ?? ""}
              onChange={(event) => onSetDate(exam.id, event.target.value || null)}
            />
            {exam.dateIso ? null : (
              <span className={styles.dateHint} aria-hidden="true">
                يوم/شهر/سنة
              </span>
            )}
          </span>
        </div>
      ) : null}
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
  const { setExamDate } = useCoreActions();
  const rootRef = useRef<HTMLDivElement>(null);

  const exams = snapshot?.exams ?? [];
  const officialExams = exams.filter((exam) => exam.origin === "official");
  const platformExams = exams.filter((exam) => exam.origin === "platform");
  const expectedExams = exams.filter((exam) => exam.origin === "expected");
  const studentExams = exams.filter((exam) => exam.origin === "student");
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
    countExtra = 0,
  ) => {
    // An empty section is not shown at all: no heading, no "0", no placeholder card.
    if (list.length === 0) return null;
    return (
    <section className={styles.groupSection} data-entrance="true" aria-label={label} key={key}>
      <div className={styles.groupHeading}>
        <div className={styles.groupTitleBlock}>
          <h2 className="t-h2">{label}</h2>
        </div>
        <Pill variant={muted ? "dashed" : "strong"}>
          {AR.exams.groupCount(list.length + countExtra)}
        </Pill>
      </div>

      <div className={styles.grid}>
        {list.map((exam) => (
          <ExamCardItem
            key={exam.id}
            exam={exam}
            onSetDate={(examId, date) => setExamDate.mutate({ examId, date })}
          />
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
        {renderGroup("student", "من إدخالك", studentExams, "لسه مفيش امتحان كتبت تاريخه.", false)}
        {renderGroup("official", AR.exams.originOfficial, officialExams, AR.exams.emptyOriginOfficial, false)}
        {renderGroup("platform", AR.exams.originPlatform, platformExams, AR.exams.emptyOriginPlatform, false)}
        {renderGroup("expected", AR.exams.originExpected, expectedExams, AR.exams.emptyOriginExpected, true, yearEnd ? 1 : 0)}

        {yearEnd ? (
          <section className={styles.groupSection} data-entrance="true" aria-label={AR.exams.yearEndGroup}>
            <div className={styles.groupHeading}>
              <div className={styles.groupTitleBlock}>
                <h2 className="t-h2">{AR.exams.yearEndGroup}</h2>
              </div>
              <Pill variant="dashed">
                {yearEnd.dateIso
                  ? `${formatArabicDateParts(yearEnd.dateIso).dayMonth} ${yearEnd.dateIso.slice(0, 4)}`
                  : "—"}
              </Pill>
            </div>

            <Card className={styles.examCard}>
              <p className="t-small" style={{ color: "var(--text-muted)" }}>
                {AR.exams.yearEndNote}
              </p>
              <p className="t-body" style={{ marginTop: 8 }}>
                <span style={{ color: "var(--text-muted)" }}>{AR.exams.yearEndWindow}: </span>
                {yearEnd.dateIso
                  ? `${formatArabicDateParts(yearEnd.dateIso).full} ${yearEnd.dateIso.slice(0, 4)}`
                  : "—"}
                {!yearEnd.confirmed ? ` · ${AR.exams.yearEndNotConfirmed}` : ""}
              </p>
              <div className={styles.paperList} style={{ marginTop: 12 }}>
                {yearEnd.papers.map((paper) => (
                  <div key={paper.subjectName} className={styles.paperRow}>
                    <span>{paper.subjectName}</span>
                    {/* The date wraps instead of running past the card: `.num`
                        keeps it on one line, and one paper's label is wider
                        than the card at 360. */}
                    <span
                      className="num"
                      style={{ color: "var(--text-muted)", whiteSpace: "normal", minWidth: 0 }}
                    >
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