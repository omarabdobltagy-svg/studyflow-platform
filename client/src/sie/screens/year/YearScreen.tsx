import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR, AR_LESSON, arCount, arDigits, hoursAr } from "../../copy/ar";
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

const TASK_FORMS = { zero: "ولا مهمة", one: "مهمة واحدة", two: "مهمتين", few: "مهام", many: "مهمة" };

function dateInWords(iso: string): string {
  const [year, month, day] = iso.split("-");
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  if (!year || !monthNumber || !dayNumber) return iso;
  return `${arDigits(dayNumber)} ${MONTH_NAME[monthNumber] ?? month} ${arDigits(Number(year))}`;
}

/** «٢١ ديسمبر» — a day inside the year, without repeating the year on every line. */
function dayInWords(iso: string): string {
  const [, month, day] = iso.split("-");
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  if (!monthNumber || !dayNumber) return iso;
  return `${arDigits(dayNumber)} ${MONTH_NAME[monthNumber] ?? month}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86400000);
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

type MonthTask = {
  id: string;
  title: string;
  subjectName: string;
  date: string;
  estimateMin: number;
  status: string;
};

/**
 * The year in one look, answering the three questions a student actually asks
 * of a year page:
 *
 *   ١. أنا واقف فين في السنة دلوقتي؟
 *   ٢. السنة ماشية إزاي — الشهور، والمحطات، والامتحانات؟
 *   ٣. أعمل إيه الشهر ده؟
 *
 * Every number here is read from the plan and the curriculum the account
 * already has: nothing is typed in, and nothing is placed on the timeline that
 * the data does not carry a date for.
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

  /* ── أنا واقف فين ─────────────────────────────────────────────────────── */

  const schoolStartIso = useMemo(() => {
    const y = Number(todayIso.slice(0, 4));
    if (!y) return "";
    const start = todayMonthNumber >= 9 ? y : y - 1;
    return `${start}-09-01`;
  }, [todayIso, todayMonthNumber]);

  /* The end of the year is the exam date when the data carries one, otherwise
     the last month in the school plan. Either way it is a real date, and the
     bar says which one it is using. */
  const schoolEndIso = yearEnd?.dateIso ?? "";

  const yearPositionPct = useMemo(() => {
    if (!schoolStartIso || !schoolEndIso || !todayIso) return null;
    const span = daysBetween(schoolStartIso, schoolEndIso);
    if (span <= 0) return null;
    const passed = daysBetween(schoolStartIso, todayIso);
    return Math.min(100, Math.max(0, Math.round((passed / span) * 100)));
  }, [schoolStartIso, schoolEndIso, todayIso]);

  const monthsLeft = todayMonthIndex >= 0 ? Math.max(0, months.length - 1 - todayMonthIndex) : null;
  const daysToYearEnd = schoolEndIso && todayIso ? Math.max(0, daysBetween(todayIso, schoolEndIso)) : null;

  /* ── أعمل إيه الشهر ده ────────────────────────────────────────────────── */

  const monthTasks = useMemo<MonthTask[]>(() => {
    const out: MonthTask[] = [];
    for (const day of snapshot?.plan.days ?? []) {
      if (Number(day.date.slice(5, 7)) !== todayMonthNumber) continue;
      for (const node of day.nodes) {
        out.push({
          id: node.id,
          title: node.title,
          subjectName: node.subjectName,
          date: day.date,
          estimateMin: node.estimateMin ?? 0,
          status: node.status,
        });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }, [snapshot, todayMonthNumber]);

  const monthPlan = useMemo(() => {
    const done = monthTasks.filter((t) => t.status === "done").length;
    const open = monthTasks.filter((t) => t.status !== "done");
    /* A duration that covers one task out of forty-four is not the month's
       time: it would read «حوالي نص ساعة» for a month of work. The sum is only
       shown when every open task carries its own estimate. */
    const timed = open.filter((t) => t.estimateMin > 0);
    const minutes = timed.length === open.length ? timed.reduce((sum, t) => sum + t.estimateMin, 0) : 0;
    const bySubject = new Map<string, number>();
    for (const t of open) bySubject.set(t.subjectName, (bySubject.get(t.subjectName) ?? 0) + 1);
    return {
      total: monthTasks.length,
      done,
      open: open.length,
      minutes,
      bySubject: [...bySubject.entries()].sort((a, b) => b[1] - a[1]),
      next: open.slice(0, 3),
      firstOpen: open[0] ?? null,
    };
  }, [monthTasks]);

  /* Anything the plan schedules after this month, so a month with nothing in it
     still points somewhere real instead of saying «مفيش» and stopping. */
  const nextScheduled = useMemo(() => {
    for (const day of snapshot?.plan.days ?? []) {
      if (day.date <= todayIso) continue;
      const open = day.nodes.find((n) => n.status !== "done");
      if (open) return { date: day.date, title: open.title, subjectName: open.subjectName };
    }
    return null;
  }, [snapshot, todayIso]);

  const monthExams = useMemo(() => {
    return (snapshot?.exams ?? []).filter((exam) => {
      if (!exam.dateIso) return false;
      return Number(exam.dateIso.slice(5, 7)) === todayMonthNumber;
    });
  }, [snapshot, todayMonthNumber]);

  /* ── السنة ماشية إزاي: المحطات اللي ليها تاريخ فعلي ───────────────────── */

  const milestones = useMemo(() => {
    const out: { key: string; iso: string; title: string; meta: string; kind: "exam" | "end" }[] = [];
    for (const exam of snapshot?.exams ?? []) {
      if (!exam.dateIso) continue;
      out.push({
        key: `exam_${exam.id}`,
        iso: exam.dateIso,
        title: exam.subjectName,
        meta: `${exam.type === "final" ? "امتحان آخر السنة" : exam.type === "monthly" ? "امتحان شهري" : "امتحان"} · ${
          exam.confirmed ? "الميعاد متأكد" : "الميعاد مش مؤكد"
        }`,
        kind: "exam",
      });
    }
    if (yearEnd?.dateIso) {
      out.push({
        key: "year_end",
        iso: yearEnd.dateIso,
        title: "امتحان آخر السنة",
        meta: `${yearEnd.confirmed ? "الميعاد متأكد" : "الميعاد تقديري"}${
          yearEnd.papers.length > 0 ? ` · ${arDigits(yearEnd.papers.length)} مواد` : ""
        }`,
        kind: "end",
      });
    }
    return out.sort((a, b) => a.iso.localeCompare(b.iso));
  }, [snapshot, yearEnd]);

  const monthStrip = (size: "normal" | "full") => (
    <div className={styles.months} role="list" data-size={size}>
      {months.map((month, index) => {
        const count = monthLoads[index] ?? 0;
        const isNow = index === todayMonthIndex;
        const hasMilestone = milestones.some((m) => Number(m.iso.slice(5, 7)) === MONTH_NUMBER[month]);
        return (
          <div
            key={month}
            className={styles.monthCol}
            role="listitem"
            data-today={isNow ? "true" : "false"}
            data-milestone={hasMilestone ? "true" : "false"}
            aria-label={`${month}${isNow ? " — الشهر الحالي" : ""}${
              count > 0 ? ` — ${arCount(count, TASK_FORMS)}` : " — مفيش مهام"
            }${hasMilestone ? " — فيه محطة" : ""}`}
          >
            <span className={styles.monthTrack} style={{ height: `${TRACK_PX}px` }}>
              {count > 0 && (
                <span className={styles.monthFill} style={{ height: `${Math.round((count / monthMax) * 100)}%` }} />
              )}
            </span>
            <span className={styles.monthMark} aria-hidden="true" data-milestone={hasMilestone ? "true" : "false"} />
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

    const thisMonthName = months[todayMonthIndex] ?? "";

    return (
      <div ref={rootRef} className={[styles.stack].filter(Boolean).join(" ")}>
        <header className={styles.head}>
          <span className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            <span className={styles.dateText}>{schoolYear}</span>
          </span>
          <button type="button" className={styles.expandBtn} onClick={() => setFull(true)}>
            <Maximize2 size={13} strokeWidth={1.9} aria-hidden="true" />
            <span>السنة كاملة</span>
          </button>
        </header>

        {/* ── ١. أنا واقف فين ─────────────────────────────────────────── */}
        <section className={styles.nowCard} aria-labelledby="year-now-title">
          <span className={styles.sectionLabel} id="year-now-title">
            إنت هنا
          </span>
          <p className={styles.nowDate}>
            {dateInWords(todayIso)}
            {todayMonthIndex >= 0 ? ` · الشهر ${arDigits(todayMonthIndex + 1)} من ${arDigits(months.length)}` : ""}
          </p>

          {yearPositionPct !== null ? (
            <>
              <div className={styles.yearBar} aria-hidden="true">
                <span className={styles.yearBarFill} style={{ width: `${yearPositionPct}%` }} />
                {/* The year runs right-to-left like the language: the filled
                    part grows from the start edge, and the marker sits on the
                    day itself. */}
                <span className={styles.yearBarNow} style={{ right: `calc(${yearPositionPct}% - 1px)` }} />
              </div>
              <div className={styles.yearScale}>
                <span>{months[0]}</span>
                <span>{yearEnd?.dateIso ? dateInWords(yearEnd.dateIso) : months[months.length - 1]}</span>
              </div>
              <p className={styles.nowNote}>
                عدّى {arDigits(yearPositionPct)}% من السنة الدراسية
                {daysToYearEnd !== null ? ` · فاضل ${arDigits(daysToYearEnd)} يوم على آخر السنة` : ""}
                {monthsLeft !== null && monthsLeft > 0 ? ` (${arDigits(monthsLeft)} شهور بعد الشهر ده)` : ""}
              </p>
            </>
          ) : (
            <p className={styles.nowNote}>
              {monthsLeft !== null && monthsLeft > 0
                ? `فاضل ${arDigits(monthsLeft)} شهور بعد الشهر ده على آخر السنة`
                : "ميعاد آخر السنة لسه مش متسجل"}
            </p>
          )}

          <div className={styles.nowFigures}>
            <span className={styles.nowFigure}>
              <b>{arDigits(totals.covered)}</b>
              <i>من {arDigits(totals.total)} درس اتغطى</i>
            </span>
            <span className={styles.nowFigure}>
              <b>{arDigits(totals.pct)}%</b>
              <i>من المنهج</i>
            </span>
            <span className={styles.nowFigure}>
              <b>{arDigits(subjects.length)}</b>
              <i>{subjects.length === 1 ? "مادة" : "مواد"}</i>
            </span>
          </div>
        </section>

        {/* ── ٢. أعمل إيه الشهر ده ───────────────────────────────────── */}
        <section className={styles.monthCard} aria-labelledby="year-month-title">
          <span className={styles.sectionLabel} id="year-month-title">
            الشهر ده: {thisMonthName || "—"}
          </span>

          {monthPlan.total > 0 ? (
            <>
              <p className={styles.monthLead}>
                {monthPlan.open > 0 ? (
                  <>
                    عليك <b>{arCount(monthPlan.open, TASK_FORMS)}</b> لسه
                    {monthPlan.done > 0 ? ` · خلصت ${arDigits(monthPlan.done)}` : ""}
                    {monthPlan.minutes > 0 ? ` · حوالي ${hoursAr(monthPlan.minutes)}` : ""}
                  </>
                ) : (
                  <>كل مهام الشهر ده خلصت — {arCount(monthPlan.total, TASK_FORMS)}</>
                )}
              </p>

              {monthPlan.bySubject.length > 0 && (
                <ul className={styles.monthSubjects}>
                  {monthPlan.bySubject.map(([name, count]) => (
                    <li key={`m_${name}`} className={styles.monthChip}>
                      <span>{name}</span>
                      <b>{arDigits(count)}</b>
                    </li>
                  ))}
                </ul>
              )}

              {monthPlan.next.length > 0 && (
                <ol className={styles.monthNext}>
                  {monthPlan.next.map((task) => (
                    <li key={`next_${task.id}`}>
                      <span className={styles.nextDate}>{dayInWords(task.date)}</span>
                      <span className={styles.nextTitle}>{task.title}</span>
                      <span className={styles.nextMeta}>
                        {task.subjectName}
                        {task.estimateMin > 0 ? ` · ${arDigits(task.estimateMin)} دقيقة` : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              <button type="button" className={styles.monthCta} onClick={() => setLocation("/week")}>
                شوف الشهر في التقويم
              </button>
            </>
          ) : (
            <p className={styles.monthLead}>
              مفيش مهام متخططة في {thisMonthName || "الشهر ده"}.
              {nextScheduled
                ? ` أول حاجة جاية ${dayInWords(nextScheduled.date)}: ${nextScheduled.title} (${nextScheduled.subjectName}).`
                : " خطتك لسه مفيش فيها أيام جاية."}
            </p>
          )}

          {monthExams.map((exam) => (
            <div key={`me_${exam.id}`} className={styles.monthExam}>
              <span className={styles.monthExamLabel}>امتحان الشهر</span>
              <span className={styles.monthExamBody}>
                {exam.subjectName} · {exam.dateLabel}
                {exam.lessonsInScope.length > 0
                  ? ` · ${arCount(exam.lessonsInScope.length, AR_LESSON)} في النطاق`
                  : ""}
              </span>
            </div>
          ))}
        </section>

        {/* ── ٣. السنة ماشية إزاي ────────────────────────────────────── */}
        <section className={styles.yearCard} aria-labelledby="year-flow-title">
          <span className={styles.sectionLabel} id="year-flow-title">
            السنة ماشية إزاي
          </span>
          {monthStrip("normal")}
          <p className={styles.note}>
            كل عمود شهر، وطوله قد شغل الشهر ده في خطتك — الرقم فوقه عدد المهام.
            {todayMonthIndex >= 0 ? " والشهر اللي إنت فيه ملوّن." : ""}
          </p>

          {milestones.length > 0 && (
            <ul className={styles.milestones}>
              {milestones.map((m) => (
                <li key={m.key} className={styles.milestone} data-kind={m.kind}>
                  <span className={styles.milestoneDot} aria-hidden="true" />
                  <span className={styles.milestoneDate}>{dateInWords(m.iso)}</span>
                  <span className={styles.milestoneTitle}>{m.title}</span>
                  <span className={styles.milestoneMeta}>{m.meta}</span>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.note}>
            {milestones.length > 0
              ? "دي المحطات اللي ليها تاريخ في بياناتك. أي امتحان من غير تاريخ مش بيتحط على الخط."
              : "مفيش محطة بتاريخ مسجل لحد دلوقتي."}
          </p>
        </section>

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
