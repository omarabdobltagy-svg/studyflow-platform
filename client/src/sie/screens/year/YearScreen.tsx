import React, { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { SIE_CHECKPOINT_CHOICES, SIE_SUBJECTS } from "@shared/sie-catalog";
import { AR, AR_LESSON, arCount, arDigits } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Sheet, Skeleton } from "../../primitives";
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

function subjectIdFor(nameAr: string): string | null {
  const hit = SIE_SUBJECTS.find((subject) => subject.nameAr === nameAr);
  return hit ? hit.subjectId : null;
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
  const rootRef = useRef<HTMLDivElement>(null);

  const subjects = (snapshot?.yearMap.subjects ?? []) as YearSubject[];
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
    let done = 0;
    let total = 0;
    for (const sub of subjects) {
      const id = subjectIdFor(sub.subjectName);
      const lessons = id ? SIE_CHECKPOINT_CHOICES[id] ?? [] : [];
      if (lessons.length === 0) continue;
      total += lessons.length;
      done += lessons.filter((lesson) => doneTitles.has(lesson.title.trim())).length;
    }
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [subjects, doneTitles]);

  const doneThisMonth = useMemo(() => {
    let count = 0;
    for (const day of snapshot?.plan.days ?? []) {
      if (Number(day.date.slice(5, 7)) !== todayMonthNumber) continue;
      count += day.nodes.filter((node) => node.status === "done").length;
    }
    return count;
  }, [snapshot, todayMonthNumber]);

  const activeSubject = selectedSubject
    ? subjects.find((s) => s.subjectName === selectedSubject) ?? null
    : null;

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
            <span className={styles.monthNum}>{count > 0 ? arDigits(count) : "—"}</span>
            <span className={styles.monthName}>{month}</span>
          </div>
        );
      })}
    </div>
  );

  // The same content renders in the page and in the full-screen view.
  const subjectContent = (sub: YearSubject) => {
    const id = subjectIdFor(sub.subjectName);
    const lessons = id ? SIE_CHECKPOINT_CHOICES[id] ?? [] : [];
    const indexed = lessons.length > 0;
    const done = lessons.filter((lesson) => doneTitles.has(lesson.title.trim())).length;
    const total = lessons.length;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const isAhead = Boolean(sub.expected && sub.studentAt > sub.expected.max);
    return (
      <>
        <span className={styles.rowTop}>
          <span className={styles.subjectName}>{sub.subjectName}</span>
          <span className={styles.rowFigure}>
            {indexed ? (
              done > 0 ? (
                <>
                  <span className={styles.rowBig}>{arDigits(done)}</span>
                  <span className={styles.rowSmall}>من {arDigits(total)}</span>
                </>
              ) : (
                <span className={styles.rowSmall}>{arDigits(total)} درس في الفهرس · لسه</span>
              )
            ) : (
              <span className={styles.rowSmall}>الفهرس مش محمّل</span>
            )}
          </span>
        </span>
        <span className={styles.rowTrack} aria-hidden="true">
          <span className={styles.rowFill} style={{ width: `${indexed ? pct : 0}%` }} />
        </span>
        <span
          className={styles.yearLine}
          aria-label={`${AR.year.planPositionLabel}: ${months[sub.studentAt] ?? "—"}${
            sub.expected
              ? ` — ${AR.year.expectedRangeLabel}: ${months[sub.expected.min] ?? "—"} – ${months[sub.expected.max] ?? "—"}`
              : ` — ${AR.year.unknownExpected}`
          }`}
        >
          {sub.expected && (
            <span
              className={styles.yearBand}
              style={{
                insetInlineStart: `${(Math.min(sub.expected.min, sub.expected.max) / Math.max(1, months.length - 1)) * 100}%`,
                width: `${(Math.abs(sub.expected.max - sub.expected.min) / Math.max(1, months.length - 1)) * 100}%`,
              }}
            />
          )}
          <span
            className={styles.yearDot}
            style={{ insetInlineStart: `${(Math.max(0, sub.studentAt) / Math.max(1, months.length - 1)) * 100}%` }}
          />
        </span>
        <span className={styles.rowMeta}>
          <span>إنت: {months[sub.studentAt] ?? "—"}</span>
          <span>
            المتوقع: {sub.expected ? `${months[sub.expected.min] ?? "—"} – ${months[sub.expected.max] ?? "—"}` : AR.year.unknownExpected}
          </span>
          {isAhead && <span className={styles.ahead}>{AR.year.aheadNote}</span>}
        </span>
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
      <div ref={rootRef} className={styles.stack}>
        <header className={styles.head}>
          <label className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            <span className={styles.dateText}>{schoolYear}</span>
          </label>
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
            <span className={styles.heroBig}>{arDigits(totals.done > 0 ? totals.done : totals.total)}</span>
            <span className={styles.heroDelta}>
              {totals.done > 0
                ? doneThisMonth > 0
                  ? `+${arDigits(doneThisMonth)} الشهر ده`
                  : "من غير جديد الشهر ده"
                : "درس في فهرس موادك، لسه مبدأتش"}
            </span>
          </div>
          <p className={styles.heroNote}>
            {totals.done > 0 ? `من ${arDigits(totals.total)} درس في الفهرس` : "أول درس تخلصه هيبدأ العد"}
          </p>
          <span className={styles.heroTrack} aria-hidden="true">
            <span className={styles.heroFill} style={{ width: `${totals.pct}%` }} />
          </span>
        </section>

        {monthStrip("normal")}

        <p className={styles.note}>{AR.year.planMonthsNote}</p>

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
                  <span className={styles.heroBig}>{arDigits(totals.done > 0 ? totals.done : totals.total)}</span>
                  <span className={styles.heroDelta}>
                    {totals.done > 0 ? `من ${arDigits(totals.total)} درس` : "درس في فهرس موادك"}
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
