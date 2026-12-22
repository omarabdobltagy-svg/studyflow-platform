import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { tasksAr } from "../../copy/format";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { cascadeIn } from "../../motion/folderMorph";
import { subjectToken } from "../../design/subjectTone";
import { SubjectMark } from "../../design/SubjectMark";
import { AR_WEEKDAY_SHORT, addMonths, isoOf } from "./calendarGrid";
import type { MonthViewModel, TaskItem } from "@/features/week/domain/types";
import styles from "./MonthCalendar.module.css";

export function MonthCalendar({
  viewModel,
  onSelect,
  onComplete,
  onOpenTask,
  hideHead = false,
}: {
  viewModel: MonthViewModel;
  onSelect: (iso: string) => void;
  onComplete?: (nodeId: string, actualMin: number) => void;
  onOpenTask?: (task: TaskItem) => void;
  hideHead?: boolean;
}) {
  const { year, month, matrix, selectedDay, selectedIso, todayIso, days } = viewModel;
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);
  const [monthOpen, setMonthOpen] = useState(false);

  const nextBusy = useMemo(
    () => days.filter((day) => day.date > selectedIso && !day.isEmpty).slice(0, 3),
    [days, selectedIso],
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const agendaRef = useRef<HTMLDivElement>(null);
  const monthKey = `${year}-${month}`;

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

  useEffect(() => {
    cascadeIn(agendaRef.current, "[data-row]");
  }, [selectedIso]);

  const monthName = formatArabicDateParts(isoOf(year, month, 1)).dayMonth.split(" ").slice(1).join(" ");

  const move = (delta: number) => {
    const next = addMonths(year, month, delta);
    const wanted = Number(selectedIso.slice(8, 10)) || 1;
    const last = new Date(Date.UTC(next.year, next.month, 0)).getUTCDate();
    onSelect(isoOf(next.year, next.month, Math.min(wanted, last)));
  };

  return (
    <div className={styles.wrap} data-month-calendar="true">
      {!hideHead && (
        <header className={styles.head} data-entrance="true">
          <div className={styles.headTitle}>
            <h2 className={styles.month}>{monthName}</h2>
            <span className={styles.year}>{arDigits(year)}</span>
          </div>
          <div className={styles.headActions}>
            <button type="button" className={styles.todayBtn} onClick={() => onSelect(todayIso)}>
              النهاردة
            </button>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="الشهر اللي فات"
              title="الشهر اللي فات"
              onClick={() => move(-1)}
            >
              <ChevronRight size={18} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className={styles.navBtn}
              aria-label="الشهر اللي جاي"
              title="الشهر اللي جاي"
              onClick={() => move(1)}
            >
              <ChevronLeft size={18} strokeWidth={1.8} />
            </button>
          </div>
        </header>
      )}

      <button
        type="button"
        className={styles.monthToggle}
        aria-expanded={monthOpen}
        onClick={() => setMonthOpen((open) => !open)}
      >
        {monthOpen ? "اقفل الشهر" : "الشهر كامل"}
      </button>

      <p className={styles.monthTotal}>
        <strong>{viewModel.totalTasks > 0 ? tasksAr(viewModel.totalTasks) : "مفيش مهام"}</strong>
        {viewModel.formattedTotalDuration ? <span>·</span> : null}
        {viewModel.formattedTotalDuration ? <span>{viewModel.formattedTotalDuration}</span> : null}
      </p>

      <div
        className={[styles.grid, monthOpen ? styles.gridOpen : ""].filter(Boolean).join(" ")}
        role="grid"
        aria-label={`تقويم ${monthName} ${arDigits(year)}`}
        ref={gridRef}
        data-entrance="true"
      >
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
              const isSelected = cell.date === selectedIso;
              const isToday = cell.isToday;
              const tasks = cell.tasks;
              return (
                <button
                  key={cell.date}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`${cell.fullLabel}${tasks.length ? ` — ${cell.summary.text}` : ""}`}
                  data-density={tasks.length === 0 ? "0" : tasks.length === 1 ? "1" : tasks.length <= 3 ? "2" : "3"}
                  className={[
                    styles.cell,
                    cell.inMonth ? "" : styles.cellOutside,
                    isToday ? styles.cellToday : "",
                    isSelected ? styles.cellOn : "",
                    tasks.length ? styles.cellBusy : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => onSelect(cell.date)}
                >
                  <span className={styles.cellNum}>
                    {cell.dayNumberAr}
                    {tasks.length > 0 && cell.summary.doneTasks === cell.summary.totalTasks ? (
                      <span className={styles.cellDone} aria-label="اليوم ده كله تم">
                        ✓
                      </span>
                    ) : null}
                  </span>
                  <span className={styles.cellMarks} aria-hidden="true">
                    {tasks.slice(0, 3).map((task) => (
                      <span
                        key={task.id}
                        className={styles.cellDot}
                        style={{ background: subjectToken(task.subjectName) }}
                      />
                    ))}
                    {tasks.length > 3 ? (
                      <span className={styles.cellMore}>
                        <bdi dir="ltr">{`+${arDigits(tasks.length - 3)}`}</bdi>
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <p className={styles.gridKey}>
        كل نقطة = مهمة · و«+٢» معناها فيه مهمتين كمان في اليوم
      </p>

      <section className={styles.agenda} aria-label="خطة اليوم المختار" ref={agendaRef} data-entrance="true">
        <div className={styles.agendaHead}>
          <h3 className={styles.agendaTitle}>{selectedDay.fullLabel}</h3>
          <span className={styles.agendaMeta}>{selectedDay.summary.text}</span>
        </div>

        {selectedDay.isEmpty ? (
          <p className={styles.agendaEmpty}>اليوم فاضي في الخطة. مفيش حاجة متسجّلة عليه.</p>
        ) : (
          <ul className={styles.agendaList}>
            {selectedDay.tasks.map((task) => {
              const isOpen = openNodeId === task.id;
              return (
                <li key={task.id} data-row="true">
                  <div
                    className={[styles.agendaRow, isOpen ? styles.agendaRowOpen : ""].filter(Boolean).join(" ")}
                    data-done={task.status === "done" || undefined}
                  >
                    <button
                      type="button"
                      className={styles.rowOpen}
                      aria-expanded={isOpen}
                      onClick={() => {
                        if (onOpenTask) {
                          onOpenTask(task);
                        } else {
                          setOpenNodeId(isOpen ? null : task.id);
                        }
                      }}
                    >
                      <span className={styles.rowText}>
                        <span className={styles.rowTitle}>{task.title}</span>
                        <span className={styles.rowSub}>
                          <SubjectMark name={task.subjectName} size={13} />{" "}
                          {task.subjectName}
                          {task.formattedDuration ? ` · ${task.formattedDuration}` : ""}
                        </span>
                      </span>
                    </button>
                    {task.status === "done" ? (
                      <span className={styles.tickOn} aria-hidden="true">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    ) : onComplete && task.status === "upcoming" ? (
                      <button
                        type="button"
                        className={styles.tickBtn}
                        onClick={() => onComplete(task.id, task.knownMinutes)}
                        aria-label={`تم: ${task.title}`}
                      />
                    ) : null}
                  </div>
                  {!onOpenTask && isOpen && (
                    <div className={styles.rowDetail}>
                      {task.lessonLabels.length > 0 && (
                        <span className={styles.rowLine}>{task.lessonLabels.join(" · ")}</span>
                      )}
                      <span className={styles.rowLine}>
                        المصدر: {task.sourceLabel ?? "مفيش مصدر مسجّل للخطوة دي"}
                        {task.teacherName ? ` · ${task.teacherName}` : ""}
                      </span>
                      {task.reasonText && <span className={styles.rowLine}>{task.reasonText}</span>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {nextBusy.length > 0 ? (
        <section className={styles.nextUp} aria-label="أقرب أيام فيها شغل">
          <h3 className={styles.nextUpTitle}>الجاي</h3>
          <ul className={styles.nextUpList}>
            {nextBusy.map((day) => (
              <li key={day.date}>
                <button type="button" className={styles.nextUpRow} onClick={() => onSelect(day.date)}>
                  <span className={styles.nextUpDay}>{day.weekday}</span>
                  <span className={styles.nextUpNum}>{day.dayNumberAr}</span>
                  <span className={styles.nextUpCount}>{day.summary.formattedTasks}</span>
                  <span className={styles.nextUpOpen}>افتح</span>
                  <span className={styles.nextUpLesson}>{day.tasks[0]?.title ?? ""}</span>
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
