import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Sheet, Skeleton } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import styles from "./ProgressScreen.module.css";

type PriorityLevel = "high" | "medium" | "low" | "unknown";

type ProgramChild = {
  id: string;
  kind: "quiz" | "homework" | "video" | "file";
  title: string;
  durationSec: number | null;
  grade: number | null;
  done: boolean;
};

type ProgramLecture = {
  id: string;
  order: number;
  title: string | null;
  state: "locked" | "open" | "done";
  after: number | null;
  next: number | null;
  priority: { level: PriorityLevel; label: string; reason: string };
  children: ProgramChild[];
};

/** Latin digits everywhere on this screen — one numbering system, no mixing. */
const num = (value: number): string => String(Math.round(value));

/** «52%» stays one token so it can never break across lines. */
function Percent({ value }: { value: number }) {
  return (
    <span className={styles.percent} dir="ltr">
      {num(value)}%
    </span>
  );
}

/** One duration format: 13:44, or 1:02:30 once it passes an hour. */
function clock(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${two(minutes)}:${two(secs)}` : `${minutes}:${two(secs)}`;
}

const KIND_WORD: Record<ProgramChild["kind"], string> = {
  quiz: "كويز",
  homework: "واجب",
  video: "فيديو",
  file: "ملف",
};

const STATE_WORD: Record<ProgramLecture["state"], string> = {
  open: "متاح",
  locked: "مقفول",
  done: "خلصت",
};

const PRIORITY_RANK: Record<PriorityLevel, number> = { high: 0, medium: 1, low: 2, unknown: 3 };

export function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [openLecture, setOpenLecture] = useState<ProgramLecture | null>(null);

  const bySubject = snapshot?.progress.bySubject ?? [];
  const metrics = (snapshot?.progress.metrics ?? []).filter((metric) => metric.metricId === "m_coverage");
  const programLectures = snapshot?.progress.programLectures ?? null;
  const programTeacher =
    snapshot?.settings.teachers.find((teacher) => teacher.subjectId === "PROG_AI_G2_BAC")?.teacherName ?? null;

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${bySubject.length}`);

  const totals = useMemo(() => {
    let covered = 0;
    let total = 0;
    for (const subject of bySubject) {
      covered += Math.max(0, subject.coveredLessons);
      total += Math.max(0, subject.totalLessons);
    }
    return { covered, total, pct: total > 0 ? Math.round((covered / total) * 100) : 0 };
  }, [bySubject]);

  const orderedLectures = useMemo(() => {
    const unit = programLectures?.units[0];
    if (!unit) return [] as ProgramLecture[];
    return [...unit.lectures].sort((a, b) => {
      const rank = PRIORITY_RANK[a.priority.level] - PRIORITY_RANK[b.priority.level];
      return rank !== 0 ? rank : a.order - b.order;
    });
  }, [programLectures]);

  const heroCaption = (
    <span className={styles.heroCaption}>
      <span>من {num(totals.total)} درس مقرر</span>
      <Percent value={totals.pct} />
    </span>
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
                {num(covered)} من {num(total)}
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
            <span className={styles.heroBig}>{num(totals.covered)}</span>
            {heroCaption}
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
                  <span className={styles.metricCaption}>{metric.reasonText.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))}</span>
                </span>
                <span className={styles.metricValue} dir="ltr">
                  {num(Number(metric.value) || 0)}
                  {metric.unit === "%" ? "%" : ` ${metric.unit}`}
                </span>
              </button>
            ))}
          </div>
        )}

        {programLectures && programLectures.total > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>محاضرات البرمجة</h2>
            <div className={styles.lectureList}>
              {orderedLectures.map((lecture) => (
                <button
                  key={lecture.id}
                  type="button"
                  className={styles.lectureCard}
                  data-priority={lecture.priority.level}
                  onClick={() => setOpenLecture(lecture)}
                >
                  <span className={styles.lectureTop}>
                    <span className={styles.lectureText}>
                      <span className={styles.lectureTitle}>المحاضرة {num(lecture.order)}</span>
                      {lecture.title ? (
                        <span className={styles.lectureName}>{lecture.title}</span>
                      ) : (
                        <span className={styles.lectureNoTitle}>مفيش عنوان على المنصة</span>
                      )}
                    </span>
                    <span className={styles.stateBadge} data-state={lecture.state}>
                      {STATE_WORD[lecture.state]}
                    </span>
                  </span>
                  <span className={styles.lectureMeta}>
                    <span className={styles.priorityChip} data-priority={lecture.priority.level}>
                      <span className={styles.priorityDot} aria-hidden="true" />
                      {lecture.priority.label}
                    </span>
                    <span className={styles.lectureCount}>
                      {num(lecture.children.length)} عناصر
                    </span>
                    {lecture.state === "locked" && lecture.after !== null ? (
                      <span className={styles.lockNote}>بيتفتح بعد المحاضرة {num(lecture.after)}</span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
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
                  <span className={styles.heroBig}>{num(totals.covered)}</span>
                  {heroCaption}
                </div>
                <span className={styles.heroTrack} aria-hidden="true">
                  <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
                </span>
                <div className={styles.rows}>{subjectRows(true)}</div>
              </div>
            </div>,
            document.body,
          )}

        <Sheet
          open={Boolean(openLecture)}
          onOpenChange={(open) => {
            if (!open) setOpenLecture(null);
          }}
          title={openLecture ? `المحاضرة ${num(openLecture.order)}` : ""}
          description={openLecture?.title ?? "مفيش عنوان على المنصة"}
          accent="none"
        >
          {openLecture && (
            <div className={styles.detailBody}>
              <dl className={styles.detailList}>
                <div className={styles.detailRow}>
                  <dt>الحالة</dt>
                  <dd>{STATE_WORD[openLecture.state]}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>المدرس</dt>
                  <dd>{programTeacher ?? "مش معروف"}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>شرط الفتح</dt>
                  <dd>
                    {openLecture.after !== null
                      ? `لازم تخلص المحاضرة ${num(openLecture.after)}`
                      : "مفتوحة — مفيش شرط قبلها"}
                  </dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>الأهمية</dt>
                  <dd>
                    <span className={styles.priorityChip} data-priority={openLecture.priority.level}>
                      <span className={styles.priorityDot} aria-hidden="true" />
                      {openLecture.priority.label}
                    </span>
                    <span className={styles.detailReason}>{openLecture.priority.reason}</span>
                  </dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>بيتفتح بعده</dt>
                  <dd>{openLecture.next !== null ? `المحاضرة ${num(openLecture.next)}` : "مفيش بعدها حاجة"}</dd>
                </div>
              </dl>

              <p className={styles.detailHeading}>اللي جواها</p>
              <ul className={styles.detailChildren}>
                {openLecture.children.map((child) => (
                  <li key={child.id} className={styles.detailChild}>
                    <span className={styles.childKind}>{KIND_WORD[child.kind]}</span>
                    <span className={styles.childTitle}>{child.title}</span>
                    <span className={styles.childNumbers}>
                      {child.durationSec !== null ? <span dir="ltr">{clock(child.durationSec)}</span> : null}
                      {child.grade !== null ? (
                        <span dir="ltr" className={styles.childGrade}>
                          {num(child.grade)} درجة
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Sheet>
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
