import React, { useEffect, useRef } from "react";
import { Check, Lock } from "lucide-react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { addDays } from "./calendarGrid";
import { subjectToken } from "../../design/subjectTone";
import { subjectShortName } from "../../copy/subjects";
import type { DayBucket, TaskItem } from "@/features/week/domain/types";
import styles from "./WeekBoard.module.css";

export type WeekBoardNode = TaskItem;
export type WeekBoardDay = DayBucket;

function shortSubject(name: string): string {
  return subjectShortName(name);
}

/**
 * الأيام القريبة بكلمتها، مش برقمها: الطالب مش عايز يحسب «٢٢» ده بكرة ولا بعده.
 * النهاردة وبكرة وامبارح بس — أبعد من كده التاريخ نفسه أوضح.
 */
function relativeWord(iso: string, todayIso: string): "today" | "tomorrow" | "yesterday" | "" {
  if (iso === todayIso) return "today";
  if (iso === addDays(todayIso, 1)) return "tomorrow";
  if (iso === addDays(todayIso, -1)) return "yesterday";
  return "";
}

const REL_LABEL: Record<string, string> = { today: "النهاردة", tomorrow: "بكرة", yesterday: "امبارح" };

/**
 * الحاوية اللي بتسكرول فعلاً. على الموبايل الصفحة نفسها هي اللي بتسكرول، وعلى
 * الديسكتوب ممكن يكون عنصر جوه. بنمشي لفوق لحد ما نلاقي واحد منهم.
 */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  let n: HTMLElement | null = el?.parentElement ?? null;
  while (n) {
    const oy = getComputedStyle(n).overflowY;
    if (oy === "auto" || oy === "scroll") return n;
    n = n.parentElement;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

export function WeekBoard({
  days,
  todayIso,
  onSelect,
  onComplete,
  onOpen,
  openIso,
  onToggleDay,
  selectedNodeId,
}: {
  days: DayBucket[];
  todayIso: string;
  onSelect?: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
  onOpen?: (node: TaskItem) => void;
  /** اليوم المفتوح في مكانه. الأسبوع بيفضل أسبوع، واليوم بيتفتح جواه. */
  openIso?: string | null;
  onToggleDay?: (iso: string) => void;
  selectedNodeId?: string | null;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const head = document.querySelector<HTMLElement>('[data-week-topbar="true"]');
    const set = () => {
      const h = head?.getBoundingClientRect().height ?? 0;
      document.documentElement.style.setProperty("--dayStick", `${Math.round(h + 8)}px`);
    };
    set();
    const ro = head ? new ResizeObserver(set) : null;
    if (head && ro) ro.observe(head);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
    };
  }, []);

  useEffect(() => {
    if (!openIso) return;
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-day="${openIso}"]`);
    if (!el) return;
    const sc = scrollParent(el);
    if (!sc) return;
    const stick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dayStick")) || 0;
    const top = sc.scrollTop + el.getBoundingClientRect().top - (sc.getBoundingClientRect?.().top ?? 0) - stick - 6;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    sc.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
    sc.scrollLeft = 0;
  }, [openIso]);

  return (
    <div className={styles.board} ref={rootRef} data-week-board="true">
      {days.map((day, dayIndex) => {
        const isToday = day.isToday;
        const rel = relativeWord(day.date, todayIso);
        const isOpen = openIso === day.date;
        const isBare = day.isEmpty;
        const done = day.summary.doneTasks;
        const isHeavy = day.summary.totalTasks >= 6;
        const next = days[dayIndex + 1];
        const carriedTo =
          next && next.tasks.some((task) => task.movedFrom === day.date)
            ? formatArabicDateParts(next.date).weekday
            : "";

        return (
          <section
            key={day.date}
            style={{ ["--i" as string]: dayIndex }}
            className={styles.row}
            data-today={isToday || undefined}
            data-bare={isBare || undefined}
            data-heavy={isHeavy || undefined}
            data-open={isOpen || undefined}
            data-day={day.date}
          >
            <button
              type="button"
              className={styles.dayCell}
              onClick={() => (onToggleDay ? onToggleDay(day.date) : onSelect?.(day.date))}
              aria-expanded={onToggleDay && !isBare ? isOpen : undefined}
              aria-label={`${isOpen ? "اقفل" : "افتح"} ${day.fullLabel}`}
            >
              <span className={styles.dayName}>{day.weekday}</span>
              <span className={styles.dayDate}>{day.dayNumberAr}</span>
              {rel && !isBare ? (
                <span className={styles.relTag} data-rel={rel}>
                  {REL_LABEL[rel]}
                </span>
              ) : null}
            </button>

            <div className={styles.items}>
              {isBare ? (
                <span className={styles.emptyLine}>
                  {carriedTo ? `يوم هادي — اتنقل ل${carriedTo.replace(/^ال/, "ل")}` : day.summary.text}
                </span>
              ) : (
                day.tasks.map((task, taskIdx) => (
                  <div
                    key={task.id}
                    className={styles.itemCell}
                    style={{ ["--i" as string]: taskIdx }}
                  >
                    <button
                      type="button"
                      className={styles.item}
                      data-done={task.status === "done" || undefined}
                      data-locked={task.status === "locked" || undefined}
                      data-selected={selectedNodeId === task.id || undefined}
                      style={{ ["--dot" as string]: subjectToken(task.subjectName) }}
                      onClick={() => onOpen?.(task)}
                    >
                      <span className={styles.itemHead}>
                        <span
                          className={styles.itemDot}
                          style={{ background: subjectToken(task.subjectName) }}
                          aria-hidden="true"
                        />
                        <span className={styles.itemSubject}>{shortSubject(task.subjectName)}</span>
                        {task.status === "locked" ? (
                          <Lock size={11} strokeWidth={2} aria-label="مقفولة مؤقتًا" />
                        ) : null}
                        {task.formattedDuration ? (
                          <span className={styles.itemMin}>{task.formattedDuration}</span>
                        ) : null}
                      </span>
                      <span className={styles.itemTopic} dir="auto">
                        {task.title}
                      </span>
                    </button>
                    {task.status === "upcoming" ? (
                      <button
                        type="button"
                        className={styles.quickDone}
                        onClick={() => onComplete(task.id, task.knownMinutes)}
                        aria-label={`تم: ${task.title}`}
                      >
                        تم
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {isHeavy ? (
              <span className={styles.heavyFlag}>{day.summary.formattedTasks} — يوم تقيل</span>
            ) : null}

            {!isBare ? (
              <div className={styles.dayPanel} aria-hidden={!isOpen}>
                <div className={styles.dayPanelIn}>
                  <span className={styles.daySum}>
                    {day.summary.text}
                    {done > 0 ? ` · خلصت ${arDigits(done)}` : ""}
                  </span>
                  <button
                    type="button"
                    className={styles.dayOpen}
                    onClick={() => onSelect?.(day.date)}
                    tabIndex={isOpen ? 0 : -1}
                  >
                    ركّز على اليوم
                  </button>
                </div>
              </div>
            ) : null}
            {!isBare && done === day.summary.totalTasks ? (
              <span className={styles.doneFlag}>
                <Check size={12} strokeWidth={2.6} aria-hidden="true" />
              </span>
            ) : day.exams.length > 0 ? (
              <span className={styles.examFlag}>امتحان</span>
            ) : null}
          </section>
        );
      })}
      <span className={styles.srOnly}>{arDigits(days.length)} أيام</span>
    </div>
  );
}
