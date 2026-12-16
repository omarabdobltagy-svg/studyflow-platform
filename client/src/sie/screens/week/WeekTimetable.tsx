import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { formatArabicDateParts } from "../../copy/ar";
import styles from "./WeekTimetable.module.css";

type TimetableNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
};

type TimetableDay = {
  date: string;
  dayLabel: string;
  nodes: TimetableNode[];
};

const HOUR_H = 56;
const START_HOUR = 16;
const MIN_HOURS = 6;

function hourLabel(hour: number) {
  const h = hour % 24;
  const suffix = h >= 12 ? "م" : "ص";
  const display = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${display} ${suffix}`;
}

/**
 * The week as a real timetable: a time axis, one column per day, and a block
 * per piece of work placed by its place in the plan's sequence from the
 * preferred start time.
 */
export function WeekTimetable({
  days,
  onOpen,
  ariaLabel,
}: {
  days: TimetableDay[];
  onOpen: (id: string) => void;
  ariaLabel: string;
}) {
  const [selected, setSelected] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const laid = useMemo(() => {
    return days.map((day) => {
      let cursor = START_HOUR * 60;
      const blocks = day.nodes.map((node) => {
        const start = cursor;
        cursor += Math.max(15, node.estimateMin);
        return { node, start, end: cursor };
      });
      return { day, blocks, end: cursor };
    });
  }, [days]);

  const minHeight = MIN_HOURS * HOUR_H;
  const baseHours = Math.max(
    MIN_HOURS,
    Math.ceil((Math.max(...laid.map((row) => row.end), (START_HOUR + MIN_HOURS) * 60) - START_HOUR * 60) / 60),
  );
  // Extra labels so the axis still reads if a block grows past the plan's own span.
  const hours = Array.from({ length: baseHours + 8 }, (_, index) => START_HOUR + index);

  const pos = (minute: number) => ((minute - START_HOUR * 60) / 60) * HOUR_H;

  // Blocks hold their full title, so a block may need more room than its
  // minutes give it. Lay them out in order and push any block down instead of
  // letting one cover the next, then size every column to its own blocks.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const cols = Array.from(grid.querySelectorAll<HTMLElement>("[data-day]"));
    let tallest = 96;
    for (const col of cols) {
      if (!col.getClientRects().length) continue;
      let bottom = 0;
      for (const block of Array.from(col.querySelectorAll<HTMLElement>("[data-tt-block]"))) {
        const base = Number(block.dataset.baseTop || 0);
        const top = Math.max(base, bottom);
        block.style.top = `${Math.round(top)}px`;
        bottom = top + block.offsetHeight + 6;
      }
      // Size the column to its own blocks, with a small floor so an empty day
      // still reads as a day rather than a line.
      const colHeight = Math.max(bottom, 96);
      col.style.height = `${Math.round(colHeight)}px`;
      tallest = Math.max(tallest, colHeight);
    }
    grid.style.height = `${Math.round(tallest + 18)}px`;
  }, [days, selected, laid]);

  React.useEffect(() => {
    if (prefersReducedMotion()) return;
    const blocks = document.querySelectorAll<HTMLElement>("[data-tt-block]");
    if (!blocks.length) return;
    const tl = gsap.timeline();
    tl.fromTo(blocks, { y: 10, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.42, stagger: 0.03, ease: "power2.out" });
    return () => {
      tl.kill();
    };
  }, [days.length, selected]);

  const active = laid[selected] ?? laid[0];

  return (
    <section className={styles.wrap} aria-label={ariaLabel}>
      <div className={styles.dayChips} role="tablist" aria-label={ariaLabel}>
        {laid.map((row, index) => (
          <button
            key={row.day.date}
            type="button"
            role="tab"
            aria-selected={index === selected}
            className={[styles.chip, index === selected ? styles.chipOn : ""].filter(Boolean).join(" ")}
            onClick={() => setSelected(index)}
          >
            <span className={styles.chipDay}>{row.day.dayLabel}</span>
            <span className={styles.chipMeta}>
              <span className="num">{row.day.nodes.length}</span>
            </span>
          </button>
        ))}
      </div>

      <div className={styles.grid} ref={gridRef} style={{ height: minHeight + 22 }}>
        <div className={styles.axis} aria-hidden="true">
          {hours.map((hour) => (
            <span key={hour} className={styles.axisLabel} style={{ top: pos(hour * 60) }}>
              {hourLabel(hour)}
            </span>
          ))}
        </div>

        <div className={styles.columns}>
          {laid.map((row, index) => (
            <div
              key={row.day.date}
              className={[styles.col, index === selected ? styles.colActive : ""].filter(Boolean).join(" ")}
              data-day={index}
            >
              <span className={styles.colHead}>
                <span className={styles.colDay}>{row.day.dayLabel}</span>
                <span className={styles.colDate}>{formatArabicDateParts(row.day.date).dayMonth}</span>
              </span>
              {hours.map((hour) => (
                <span key={hour} className={styles.hourLine} style={{ top: pos(hour * 60) }} aria-hidden="true" />
              ))}
              {row.blocks.map(({ node, start, end }) => {
                const isDone = node.status === "done";
                return (
                  <button
                    key={node.id}
                    type="button"
                    data-tt-block
                    className={[styles.block, isDone ? styles.blockDone : ""].filter(Boolean).join(" ")}
                    style={{ top: pos(start) }}
                    data-base-top={pos(start)}
                    onClick={() => onOpen(node.id)}
                  >
                    <span className={styles.blockTitle}>{node.title}</span>
                    <span className={styles.blockFoot}>
                      <span className={styles.blockSubject}>{node.subjectName}</span>
                      <span className={styles.blockMeta}>
                        <span className="num">{node.estimateMin}</span>
                        <span className={styles.blockUnit}>د</span>
                        {isDone && <Check size={12} strokeWidth={2.6} aria-hidden="true" />}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className={styles.caption}>
        الترتيب من {hourLabel(START_HOUR)} حسب تسلسل الخطة — المدة لكل بلوك من تقدير الخطة.
      </p>
      <span className={styles.srOnly}>{active ? active.day.dayLabel : ""}</span>
    </section>
  );
}

export default WeekTimetable;
