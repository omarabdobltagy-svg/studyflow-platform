import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR, AR_LESSON, arCount, arDigits } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { DUR, EASE, gsap } from "../../motion/motion";
import { EmptyState, ErrorState, Sheet, Skeleton} from "../../primitives";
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

const TRACK_PX = 96;

/** «2027-06-07» is a machine date. A person reads «7 يونيو 2027». */
const MONTH_NAME: Record<number, string> = {
  1: "يناير", 2: "فبراير", 3: "مارس", 4: "أبريل", 5: "مايو", 6: "يونيو",
  7: "يوليو", 8: "أغسطس", 9: "سبتمبر", 10: "أكتوبر", 11: "نوفمبر", 12: "ديسمبر",
};

function dateInWords(iso: string): string {
  const [year, month, day] = iso.split("-");
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  if (!year || !monthNumber || !dayNumber) return iso;
  return `${arDigits(dayNumber)} ${MONTH_NAME[monthNumber] ?? month} ${arDigits(Number(year))}`;
}

type YearSubject = {
  subjectName: string;
  months: string[];
  studentAt: number;
  expected: { min: number; max: number } | null;
  teachersAt: { value: number; sourceLabel: string } | null;
  lessonTotal: number;
  chaptersSummary: { title: string; covered: number; total: number }[];
};

/**
 * The year in one look: how much of the index is done, the ten months as
 * equal tracks whose fill is the lessons the plan actually schedules, and one
 * line per subject with its progress and where it stands in the school year.
 */
export function YearScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [full, setFull] = useState(false);

  // The full-screen view already had a close button; Escape closes it too.
  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);
  const rootRef = useRef<HTMLDivElement>(null);

  const subjects = (snapshot?.yearMap.subjects ?? []) as YearSubject[];
  const months = subjects[0]?.months ?? [];
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${subjects.length}`);

  // Coverage comes from the same source as the progress screen: the lessons the
  // student's plan enrolled and whether each one is covered. One number, one place.
  const coveredBySubject = useMemo(() => {
    const map = new Map<string, { covered: number; total: number }>();
    for (const row of snapshot?.progress.bySubject ?? []) {
      map.set(row.subjectName, {
        covered: Math.max(0, row.coveredLessons),
        total: Math.max(0, row.totalLessons),
      });
    }
    return map;
  }, [snapshot]);

  const todayIso = snapshot?.todayIso ?? "";
  const todayMonthNumber = Number(todayIso.slice(5, 7));
  const todayMonthIndex = months.findIndex((name) => MONTH_NUMBER[name] === todayMonthNumber);
  const schoolYear = useMemo(() => {
    const y = Number(todayIso.slice(0, 4));
    if (!y) return "";
    const start = todayMonthNumber >= 9 ? y : y - 1;
    return `${arDigits(start)} / ${arDigits(start + 1)}`;
  }, [todayIso, todayMonthNumber]);

  const monthLoads = useMemo(() => {
    const counts = new Map<string, number>();
    for (const day of snapshot?.plan.days ?? []) {
      const monthNumber = Number(day.date.slice(5, 7));
      const name = months.find((m) => MONTH_NUMBER[m] === monthNumber);
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + day.nodes.length);
    }
    return months.map((name) => counts.get(name) ?? 0);
  }, [snapshot, months]);
  const monthMax = Math.max(1, ...monthLoads);

  const totals = useMemo(() => {
    let covered = 0;
    let total = 0;
    for (const sub of subjects) {
      const row = coveredBySubject.get(sub.subjectName);
      if (!row) continue;
      total += row.total;
      covered += row.covered;
    }
    return { covered, total, pct: total > 0 ? Math.round((covered / total) * 100) : 0 };
  }, [subjects, coveredBySubject]);

  const activeSubject = selectedSubject
    ? subjects.find((s) => s.subjectName === selectedSubject) ?? null
    : null;

  /**
   * The folders lift into place the way the approved reference moves: they come
   * up out of the page with a slight tilt and settle flat, one after another.
   * Transform only, and nothing at all under reduced motion, so the content is
   * always painted.
   */
  const foldersRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = foldersRef.current;
    if (!el) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>("[data-folder]"));
    if (cards.length === 0) return;
    const mm = gsap.matchMedia();
    mm.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        motion: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        if (context.conditions?.reduce) return;
        gsap.fromTo(
          cards,
          { y: 26, rotateX: 9, transformPerspective: 900, transformOrigin: "50% 100%" },
          {
            y: 0,
            rotateX: 0,
            duration: DUR.node + 0.14,
            ease: EASE.enter,
            stagger: 0.06,
            clearProps: "transform",
          },
        );
      },
    );
    return () => mm.revert();
  }, [subjects.length, snapshot?.plan.version]);

  const yearEnd = snapshot?.yearEnd ?? null;

  const monthStrip = (size: "normal" | "full") => (
    <div className={styles.months} role="list" data-size={size}>
      {months.map((month, index) => {
        const count = monthLoads[index] ?? 0;
        const isNow = index === todayMonthIndex;
        return (
          <div key={month} className={styles.monthCol} role="listitem" data-today={isNow ? "true" : "false"}>
            <span className={styles.monthTrack} style={{ height: `${TRACK_PX}px` }}>
              {count > 0 && (
                <span className={styles.monthFill} style={{ height: `${Math.round((count / monthMax) * 100)}%` }} />
              )}
            </span>
            <span className={styles.monthNum}>{count > 0 ? arDigits(count) : ""}</span>
            <span className={styles.monthName}>{month}</span>
          </div>
        );
      })}
    </div>
  );

  // The same content renders in the page and in the full-screen view.
  const subjectContent = (sub: YearSubject) => {
    const row = coveredBySubject.get(sub.subjectName);
    const indexed = Boolean(row && row.total > 0);
    const done = row?.covered ?? 0;
    const total = row?.total ?? 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const isAhead = Boolean(sub.expected && sub.studentAt > sub.expected.max);
    return (
      <>
        <span className={styles.rowTop}>
          <span className={styles.subjectName}>{sub.subjectName}</span>
          <span className={styles.rowFigure}>
            {indexed ? (
              <span className={styles.rowSmall}>
                {arDigits(done)} من {arDigits(total)}
              </span>
            ) : (
              <span className={styles.rowSmall}>مش متاح دلوقتي</span>
            )}
          </span>
        </span>
        <span className={styles.rowTrack} aria-hidden="true">
          <span className={styles.rowFill} style={{ width: `${indexed ? pct : 0}%` }} />
        </span>
        {sub.expected && (
          <span className={styles.rowNote}>
            {/* A dash is not information: the note says what is actually known,
                and says plainly when nothing is recorded. */}
            {(() => {
              const from = months[sub.expected.min];
              const to = months[sub.expected.max];
              if (from && to) return `خطة المدرسة: ${from} – ${to}`;
              if (from) return `خطة المدرسة: من ${from}`;
              if (to) return `خطة المدرسة: لحد ${to}`;
              return "مفيش خطة مدرسة متسجلة";
            })()}
            {isAhead ? ` · ${AR.year.aheadNote}` : ""}
          </span>
        )}
      </>
    );
  };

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
      <div ref={rootRef} className={[styles.stack].filter(Boolean).join(" ")}>
        <header className={styles.head}>
          <label className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            <span className={styles.dateText}>{schoolYear}</span>
          </label>
        </header>

        <section className={styles.hero}>
          <div className={styles.heroTop}>
            <span className={styles.heroBig}>{arDigits(totals.covered)}</span>
            <span className={styles.heroDelta}>
              {totals.covered > 0 ? `من ${arDigits(totals.total)} درس مقرر` : "لسه مبدأتش"}
            </span>
          </div>
          <p className={styles.heroNote}>
            {totals.covered > 0
              ? `${arDigits(totals.pct)}% من الدروس المقررة عليك اتغطت`
              : "أول درس تخلصه هيبدأ العد"}
          </p>
          <span className={styles.heroTrack} aria-hidden="true">
            <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
          </span>
        </section>

        {monthStrip("normal")}

        <p className={styles.note}>{AR.year.planMonthsNote}</p>

        <div className={styles.folders} ref={foldersRef}>
          {subjects.map((sub, index) => {
            const row = coveredBySubject.get(sub.subjectName);
            const done = row?.covered ?? 0;
            const total = row?.total ?? 0;
            const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
            const units = sub.chaptersSummary.length;
            return (
              <button
                key={`folder_${sub.subjectName}`}
                type="button"
                className={styles.folder}
                data-folder="1"
                data-lift={index % 2 === 0 ? "a" : "b"}
                onClick={() => setSelectedSubject(sub.subjectName)}
                aria-label={AR.year.subjectTapAria(sub.subjectName)}
              >
                {/* The folder tab and the two papers behind it drew as empty
                    grey bars above every subject: they carry no information and
                    read as a loading placeholder that never resolved. */}
                <span className={styles.folderBody}>
                  <span className={styles.folderName}>{sub.subjectName}</span>
                  <span className={styles.folderFigure}>
                    <span dir="ltr">
                      {arDigits(done)}/{arDigits(total)}
                    </span>
                    <span className={styles.folderPct}>{arDigits(pct)}%</span>
                  </span>
                  <span className={styles.folderTrack} aria-hidden="true">
                    <span className={styles.folderFill} style={{ width: `${pct}%` }} />
                  </span>
                  <span className={styles.folderMeta}>
                    {units > 0 ? `${arDigits(units)} ${units === 1 ? "وحدة" : "وحدات"}` : "مفيش تفصيل وحدات"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {yearEnd?.dateIso && (
          <div className={styles.examBand}>
            <span className={styles.examLabel}>امتحان آخر السنة</span>
            <span className={styles.examDate}>{dateInWords(yearEnd.dateIso)}</span>
            <span className={styles.examNote}>
              {yearEnd.confirmed ? "الميعاد متأكد" : "الميعاد تقديري، وبيتأكد قبل آخر السنة"}
              {yearEnd.papers.length > 0 ? ` · ${arDigits(yearEnd.papers.length)} مواد` : ""}
            </span>
          </div>
        )}

        <div className={styles.rows}>
          {subjects.map((sub) => (
            <button
              key={sub.subjectName}
              type="button"
              className={styles.subjectRow}
              onClick={() => setSelectedSubject(sub.subjectName)}
              aria-label={AR.year.subjectTapAria(sub.subjectName)}
            >
              {subjectContent(sub)}
            </button>
          ))}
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
              <p className={styles.sheetMeta}>
                {arCount(activeSubject.lessonTotal, AR_LESSON)} في الفهرس
                {activeSubject.teachersAt ? ` · المدرسين وصلوا ${arDigits(activeSubject.teachersAt.value)}` : ""}
              </p>
              {activeSubject.chaptersSummary.length === 0 ? (
                <p className={styles.sheetMeta}>المصدر غير متاح: مفيش تفصيل وحدات للسنة في البيانات.</p>
              ) : (
                activeSubject.chaptersSummary.map((ch) => (
                  <div key={ch.title} className={styles.chapterRow}>
                    <span className={styles.chapterTitle}>{ch.title}</span>
                    <span className={styles.chapterCount}>{AR.year.chapterProgress(ch.covered, ch.total)}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </Sheet>

        {full &&
          createPortal(
            <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="السنة على الشاشة كاملة">
              <button type="button" className={styles.closeBtn} aria-label="اقفل" onClick={() => setFull(false)}>
                <X size={18} strokeWidth={1.9} />
              </button>
              <div className={styles.overlayBody}>
                <div className={styles.heroTop}>
                  <span className={styles.heroBig}>{arDigits(totals.covered > 0 ? totals.covered : totals.total)}</span>
                  <span className={styles.heroDelta}>
                    {totals.covered > 0 ? `من ${arDigits(totals.total)} درس` : "درس في فهرس موادك"}
                  </span>
                </div>
                {monthStrip("full")}
                <div className={styles.rows}>
                  {subjects.map((sub) => (
                    <div key={`full_${sub.subjectName}`} className={styles.subjectRow}>
                      {subjectContent(sub)}
                    </div>
                  ))}
                </div>
              </div>
            </div>,
            document.body,
          )}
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
