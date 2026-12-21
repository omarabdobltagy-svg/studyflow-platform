import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { tasksAr, num } from "../../copy/format";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { cascadeIn } from "../../motion/folderMorph";
import { subjectToken } from "../../design/subjectTone";
import { hoursAr } from "../../copy/ar";
import { SubjectMark } from "../../design/SubjectMark";
import { Check } from "lucide-react";
import { useSieMetric } from "../../design/metric";
import { durationLabel, showsClock } from "./planClock";
import { AR_WEEKDAY_SHORT, addDays, addMonths, isoOf, monthMatrix, weekOf } from "./calendarGrid";
import styles from "./MonthCalendar.module.css";
import { knownMinutesOf } from "../../core/estimate";

export type CalendarNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  kind?: string;
  lessonLabels?: string[];
  source?: { label: string; teacherName?: string; platform?: string } | null;
  reasonText?: string;
};

export type CalendarDay = {
  date: string;
  dayLabel: string;
  capMin: number;
  loadMin: number;
  isBuffer: boolean;
  examIds: string[];
  nodes: CalendarNode[];
};

function kindLabel(kind: string | undefined): string {
  if (kind === "review") return "مراجعة";
  if (kind === "exam") return "امتحان";
  if (kind === "lecture") return "محاضرة";
  return "درس";
}

export function MonthCalendar({
  days,
  todayIso,
  selectedIso,
  onSelect,
  onComplete,
  view = "month",
  hideHead = false,
}: {
  days: CalendarDay[];
  todayIso: string;
  selectedIso: string;
  onSelect: (iso: string) => void;
  onComplete?: (nodeId: string, actualMin: number) => void;
  /** Which calendar view owns the screen: a single day, the week, or the month. */
  view?: "day" | "week" | "month";
  /** The day view draws its own date header, so the calendar one stays off. */
  hideHead?: boolean;
}) {
  // The measure comes from the one switch the student set, not from a prop a
  // caller may forget to pass.
  const { metric } = useSieMetric();
  const clock = showsClock(metric);
  // the month on screen is always the month of the selected date, so the URL
  // is the only state and a reload lands exactly where you were
  const cursor = useMemo(
    () => ({ year: Number(selectedIso.slice(0, 4)) || Number(todayIso.slice(0, 4)), month: Number(selectedIso.slice(5, 7)) || Number(todayIso.slice(5, 7)) }),
    [selectedIso, todayIso],
  );
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const matrix = useMemo(() => monthMatrix(cursor.year, cursor.month), [cursor.year, cursor.month]);
  const week = useMemo(() => weekOf(selectedIso), [selectedIso]);
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);
  // only reachable on a screen too short for a month grid: the day leads, the
  // month opens on a tap
  const [monthOpen, setMonthOpen] = useState(false);
  const selectedDay = byDate.get(selectedIso);

  /* The next three days after the selected one that carry work. */
  const nextBusy = useMemo(
    () =>
      days
        .filter((day) => day.date > selectedIso && day.nodes.length > 0)
        .slice(0, 3),
    [days, selectedIso],
  );
  const gridRef = useRef<HTMLDivElement>(null);
  const agendaRef = useRef<HTMLDivElement>(null);
  const monthKey = `${cursor.year}-${cursor.month}`;

  // Turning the month flips the cells in, like pages of the same block. Only
  // after the first paint, and never under reduced motion.
  const firstMonthRef = useRef(true);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    if (firstMonthRef.current) {
      firstMonthRef.current = false;
      return;
    }
    if (prefersReducedMotion()) return;
    const cells = grid.querySelectorAll<HTMLElement>("[role=gridcell]");
    if (!cells.length) return;
    const tween = gsap.fromTo(
      cells,
      { opacity: 0, y: 10, scale: 0.97 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.34,
        stagger: 0.006,
        ease: "power3.out",
        clearProps: "opacity,transform",
        overwrite: true,
      },
    );
    return () => {
      tween.kill();
      gsap.set(cells, { clearProps: "opacity,transform" });
    };
  }, [monthKey]);

  // Picking a day opens that day: its rows come out of the head one after another.
  useEffect(() => {
    cascadeIn(agendaRef.current, "[data-row]");
  }, [selectedIso]);

  const monthName = formatArabicDateParts(isoOf(cursor.year, cursor.month, 1)).dayMonth.split(" ").slice(1).join(" ");

  /* What the month costs, counted from the same cells the grid draws. */
  const monthTotals = useMemo(() => {
    let count = 0;
    let minutes = 0;
    let allKnown = true;
    for (const row of matrix) {
      for (const cell of row) {
        if (!cell.inMonth) continue;
        const day = byDate.get(cell.iso);
        if (!day) continue;
        count += day.nodes.length;
        for (const node of day.nodes) {
          if (node.estimateMin > 0) minutes += node.estimateMin;
          else allKnown = false;
        }
      }
    }
    return { count, hours: allKnown && count > 0 ? hoursAr(minutes) : null };
  }, [matrix, byDate]);

  const move = (delta: number) => {
    if (view === "day") {
      onSelect(addDays(selectedIso, delta));
      return;
    }
    if (view === "week") {
      onSelect(addDays(selectedIso, delta * 7));
      return;
    }
    const next = addMonths(cursor.year, cursor.month, delta);
    // keep the same day of the month where it exists, so the agenda follows you
    const wanted = Number(selectedIso.slice(8, 10)) || 1;
    const last = new Date(Date.UTC(next.year, next.month, 0)).getUTCDate();
    onSelect(isoOf(next.year, next.month, Math.min(wanted, last)));
  };

  return (
    <div className={styles.wrap}>
      {!hideHead && (
      <header className={styles.head} data-entrance="true">
        <div className={styles.headTitle}>
          <h2 className={styles.month}>
            {view === "month"
              ? monthName
              : view === "week"
                ? formatArabicDateParts(selectedIso).dayMonth
                : formatArabicDateParts(selectedIso).full}
          </h2>
          <span className={styles.year}>
            {view === "month" ? arDigits(cursor.year) : view === "week" ? "أسبوع" : "يوم"}
          </span>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.todayBtn} onClick={() => onSelect(todayIso)}>
            النهاردة
          </button>
          <button type="button" className={styles.navBtn} aria-label="الشهر اللي فات" title="الشهر اللي فات" onClick={() => move(-1)}>
            <ChevronRight size={18} strokeWidth={1.8} />
          </button>
          <button type="button" className={styles.navBtn} aria-label="الشهر اللي جاي" title="الشهر اللي جاي" onClick={() => move(1)}>
            <ChevronLeft size={18} strokeWidth={1.8} />
          </button>
        </div>
      </header>

      )}

      {view === "month" && (
        <button
          type="button"
          className={styles.monthToggle}
          aria-expanded={monthOpen}
          onClick={() => setMonthOpen((open) => !open)}
        >
          {monthOpen ? "اقفل الشهر" : "الشهر كامل"}
        </button>
      )}

      {view === "month" && (
        <p className={styles.monthTotal}>
          <strong>{arDigits(monthTotals.count)} مهمة</strong>
          {monthTotals.hours ? <span>·</span> : null}
          {monthTotals.hours ? <span>{monthTotals.hours}</span> : null}
        </p>
      )}

      {view === "month" && (
      <div className={[styles.grid, monthOpen ? styles.gridOpen : ""].filter(Boolean).join(" ")} role="grid" aria-label={`تقويم ${monthName} ${cursor.year}`} ref={gridRef} data-entrance="true">
        <div className={styles.gridHead} role="row">
          {AR_WEEKDAY_SHORT.map((name) => (
            <span key={name} role="columnheader" className={styles.gridHeadCell}>
              {name}
            </span>
          ))}
        </div>
        {matrix.map((row, r) => (
          <div key={`row_${r}`} className={styles.gridRow} role="row">
            {row.map((cell) => {
              const day = byDate.get(cell.iso);
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const nodes = day?.nodes ?? [];
              return (
                <button
                  key={cell.iso}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`${formatArabicDateParts(cell.iso).full}${nodes.length ? ` — ${tasksAr(nodes.length)}` : ""}`}
                  data-density={nodes.length === 0 ? "0" : nodes.length === 1 ? "1" : nodes.length <= 3 ? "2" : "3"}
                  className={[
                    styles.cell,
                    cell.inMonth ? "" : styles.cellOutside,
                    isToday ? styles.cellToday : "",
                    isSelected ? styles.cellOn : "",
                    nodes.length ? styles.cellBusy : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => onSelect(cell.iso)}
                >
                  <span className={styles.cellNum}>
                    {arDigits(cell.day)}
                    {nodes.length > 0 &&
                    nodes.every((n) => n.status === "done" || n.status === "تم") ? (
                      <span className={styles.cellDone} aria-label="اليوم ده كله تم">
                        ✓
                      </span>
                    ) : null}
                  </span>
                  {/* One dot per item, in its subject's colour: three items
                      look like three, and a day carrying more says so instead
                      of pretending to be the same as every other day. */}
                  <span className={styles.cellMarks} aria-hidden="true">
                    {nodes.slice(0, 3).map((node, index) => (
                      <span
                        key={node.id ?? index}
                        className={styles.cellDot}
                        style={{ background: subjectToken(node.subjectName) }}
                      />
                    ))}
                    {nodes.length > 3 ? (
                      <span className={styles.cellMore}>
                        <bdi dir="ltr">{`+${arDigits(nodes.length - 3)}`}</bdi>
                      </span>
                    ) : null}
                  </span>
                  {/* No unlabelled diamond: an exam day reads as a day with
                      work, and the agenda under the grid names the exam. */}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      )}

      {/* «+2» was a number with no key: it means two more items than the three
          dots the cell has room for. */}
      <p className={styles.gridKey}>
        كل نقطة مهمة · <bdi dir="ltr">+2</bdi> يعني فيه مهمتين كمان في اليوم
      </p>

      <section className={styles.agenda} aria-label="خطة اليوم المختار" ref={agendaRef} data-entrance="true">
        <div className={styles.agendaHead}>
          <h3 className={styles.agendaTitle}>{formatArabicDateParts(selectedIso).full}</h3>
          <span className={styles.agendaMeta}>
            {!selectedDay || selectedDay.nodes.length === 0
              ? "مفيش خطوات في اليوم ده"
              : `${tasksAr(selectedDay.nodes.length)} · ${hoursAr(
                  selectedDay.nodes.reduce((sum, node) => sum + knownMinutesOf(node), 0),
                )}`}
          </span>
        </div>

        {!selectedDay || selectedDay.nodes.length === 0 ? (
          <p className={styles.agendaEmpty}>اليوم فاضي في الخطة. مفيش حاجة متسجّلة عليه.</p>
        ) : (
          <ul className={styles.agendaList}>
            {selectedDay.nodes.map((node) => {
              const isOpen = openNodeId === node.id;
              const duration = durationLabel(metric, knownMinutesOf(node));
              return (
                <li key={node.id} data-row="true">
                  <div
                    className={[styles.agendaRow, isOpen ? styles.agendaRowOpen : ""].filter(Boolean).join(" ")}
                    data-done={node.status === "done" || undefined}
                  >
                    <button
                      type="button"
                      className={styles.rowOpen}
                      aria-expanded={isOpen}
                      onClick={() => setOpenNodeId(isOpen ? null : node.id)}
                    >
                      <span className={styles.rowText}>
                        <span className={styles.rowTitle}>{arTitle(node.title)}</span>
                        <span className={styles.rowSub}>
                          <SubjectMark name={node.subjectName} size={13} />
                          {" "}
                          {node.subjectName}
                          {duration ? ` · ${duration}` : ""}
                        </span>
                      </span>
                    </button>
                    {/* The same tick the day view carries, on the same side. */}
                    {node.status === "done" ? (
                      <span className={styles.tickOn} aria-hidden="true">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    ) : onComplete ? (
                      <button
                        type="button"
                        className={styles.tickBtn}
                        onClick={() => onComplete(node.id, knownMinutesOf(node))}
                        aria-label={`تم: ${arTitle(node.title)}`}
                      />
                    ) : null}
                  </div>
                  {isOpen && (
                    <div className={styles.rowDetail}>
                      {node.lessonLabels && node.lessonLabels.length > 0 && (
                        <span className={styles.rowLine}>{node.lessonLabels.join(" · ")}</span>
                      )}
                      <span className={styles.rowLine}>
                        المصدر: {node.source?.label ?? "مفيش مصدر مسجّل للخطوة دي"}
                        {node.source?.teacherName ? ` · ${node.source.teacherName}` : ""}
                      </span>
                      {node.reasonText && <span className={styles.rowLine}>{node.reasonText}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* The next three days with work: the month becomes a way into the week
          ahead instead of a grid you have to press cell by cell. */}
      {nextBusy.length > 0 ? (
        <section className={styles.nextUp} aria-label="أقرب أيام فيها شغل">
          <h3 className={styles.nextUpTitle}>الجاي</h3>
          <ul className={styles.nextUpList}>
            {nextBusy.map((day) => (
              <li key={day.date}>
                <button type="button" className={styles.nextUpRow} onClick={() => onSelect(day.date)}>
                  <span className={styles.nextUpDay}>{formatArabicDateParts(day.date).weekday}</span>
                  <span className={styles.nextUpNum}>{arDigits(day.date.slice(8, 10))}</span>
                  <span className={styles.nextUpCount}>{tasksAr(day.nodes.length)}</span>
                  <span className={styles.nextUpOpen}>افتح</span>
                  <span className={styles.nextUpLesson}>{day.nodes[0]?.title ?? ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default MonthCalendar;
