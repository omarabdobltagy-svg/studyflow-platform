import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AR, arDigits, formatArabicDateParts } from "../../copy/ar";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { cascadeIn } from "../../motion/folderMorph";
import { subjectToken } from "../../design/subjectTone";
import { showsClock } from "./planClock";
import { AR_WEEKDAY_SHORT, addDays, addMonths, isoOf, monthMatrix, weekOf } from "./calendarGrid";
import styles from "./MonthCalendar.module.css";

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
  return "خطوة";
}

export function MonthCalendar({
  days,
  todayIso,
  mode,
  selectedIso,
  onSelect,
  view = "month",
  hideHead = false,
}: {
  days: CalendarDay[];
  todayIso: string;
  mode?: string;
  selectedIso: string;
  onSelect: (iso: string) => void;
  /** Which calendar view owns the screen: a single day, the week, or the month. */
  view?: "day" | "week" | "month";
  /** The day view draws its own date header, so the calendar one stays off. */
  hideHead?: boolean;
}) {
  const clock = showsClock(mode as never);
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

      {view === "week" && (
      <div className={styles.strip} role="group" aria-label="أسبوع اليوم المختار" data-entrance="true">
        {week.map((iso) => {
          const day = byDate.get(iso);
          const parts = formatArabicDateParts(iso);
          const isSelected = iso === selectedIso;
          const isToday = iso === todayIso;
          return (
            <button
              key={`strip_${iso}`}
              type="button"
              className={[styles.stripDay, isSelected ? styles.stripDayOn : "", isToday ? styles.stripDayToday : ""].filter(Boolean).join(" ")}
              onClick={() => onSelect(iso)}
              aria-pressed={isSelected}
            >
              <span className={styles.stripWeekday}>{parts.weekday}</span>
              <span className={styles.stripNum}>{arDigits(Number(iso.slice(8, 10)))}</span>
              <span className={styles.stripDots} aria-hidden="true">
                {(day?.nodes ?? []).slice(0, 3).map((node) => (
                  <span key={node.id} className={styles.dot} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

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
                  aria-label={`${formatArabicDateParts(cell.iso).full}${nodes.length ? ` — ${arDigits(nodes.length)} ${nodes.length === 1 ? "خطوة" : "خطوات"}` : ""}`}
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
                  <span className={styles.cellNum}>{arDigits(cell.day)}</span>
                  <span className={styles.cellMarks} aria-hidden="true">
                    {Array.from(new Set(nodes.map((n) => n.subjectName)))
                      .slice(0, 3)
                      .map((subject) => (
                        <span key={subject} className={styles.cellDot} />
                      ))}
                    {nodes.length > 3 && <span className={styles.cellCount}>{arDigits(nodes.length)}</span>}
                  </span>
                  {day?.examIds?.length ? <span className={styles.cellExam} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      )}

      <section className={styles.agenda} aria-label="خطة اليوم المختار" ref={agendaRef} data-entrance="true">
        <div className={styles.agendaHead}>
          <h3 className={styles.agendaTitle}>{formatArabicDateParts(selectedIso).full}</h3>
          <span className={styles.agendaMeta}>
            {!selectedDay || selectedDay.nodes.length === 0
              ? "مفيش خطوات في اليوم ده"
              : `${arDigits(selectedDay.nodes.length)} ${selectedDay.nodes.length === 1 ? "خطوة" : "خطوات"}${clock ? ` · ${arDigits(selectedDay.loadMin)} من ${arDigits(selectedDay.capMin)} دقيقة` : ""}`}
          </span>
        </div>

        {!selectedDay || selectedDay.nodes.length === 0 ? (
          <p className={styles.agendaEmpty}>اليوم فاضي في الخطة. مفيش حاجة متسجّلة عليه.</p>
        ) : (
          <ul className={styles.agendaList}>
            {selectedDay.nodes.map((node) => {
              const isOpen = openNodeId === node.id;
              return (
                <li key={node.id} data-row="true">
                  <button
                    type="button"
                    className={[styles.agendaRow, isOpen ? styles.agendaRowOpen : ""].filter(Boolean).join(" ")}
                    aria-expanded={isOpen}
                    onClick={() => setOpenNodeId(isOpen ? null : node.id)}
                  >
                    <span className={styles.rowDot} aria-hidden="true" />
                    <span className={styles.rowText}>
                      <span className={styles.rowTitle}>{node.title}</span>
                      <span className={styles.rowSub}>
                        {node.subjectName} · {kindLabel(node.kind)}
                        {clock ? ` · ${arDigits(node.estimateMin)} دقيقة` : ""}
                      </span>
                    </span>
                    <span className={styles.rowState}>{node.status === "done" ? "خلصت" : node.status === "active" ? "متاح دلوقتي" : "لسه"}</span>
                  </button>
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
    </div>
  );
}

export default MonthCalendar;
