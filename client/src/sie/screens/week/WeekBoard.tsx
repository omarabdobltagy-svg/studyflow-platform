import React, { useEffect, useRef } from "react";
import { arCount, arDigits, arText, formatArabicDateParts, AR_LESSON } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import { addDays } from "./calendarGrid";
import { Check } from "lucide-react";
import { subjectToken } from "../../design/subjectTone";
import { subjectShortName } from "../../copy/subjects";
import { loadText, sumKnownMinutes } from "../../core/estimate";
import styles from "./WeekBoard.module.css";
import { knownMinutesOf } from "../../core/estimate";

/**
 * الأسبوع as a picture of the week: seven rows, one per day, each carrying the
 * day's real items — subject, length, and the subject's own colour — with the
 * rest counted in a «+n». A day with two items looks like a day with two, and a
 * day with nothing is a dashed line, not a footnote. Every row opens its day.
 */
export type WeekBoardNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  started?: boolean;
  startedPercent?: number | null;
  /** Set when this item was carried over from an earlier day. */
  movedFrom?: string;
};

export type WeekBoardDay = {
  date: string;
  nodes: WeekBoardNode[];
  examIds: string[];
};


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

const REL_LABEL: Record<string, string> = { today: "النهاردة", tomorrow: "بكرة", yesterday: "امبارح" };;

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

/** «Renewable Energy — Powering,» arrives cut in the plan itself. A dangling
 *  comma or dash at the end of a card is noise, so it goes. */
function cleanTitle(title: string): string {
  /* الأرقام في عنوان الدرس بتتعرض عربي-هندي، والداتا نفسها ماتلمسش. */
  return arText(title.replace(/[\s،,—–-]+$/u, ""));
}

export function WeekBoard({
  days,
  todayIso,
  onSelect,
  onComplete,
  onOpen,
  openIso,
  onToggleDay,
}: {
  days: WeekBoardDay[];
  todayIso: string;
  onSelect?: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
  onOpen?: (node: WeekBoardNode) => void;
  /** اليوم المفتوح في مكانه. الأسبوع بيفضل أسبوع، واليوم بيتفتح جواه. */
  openIso?: string | null;
  onToggleDay?: (iso: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  /* اليوم اللاصق بيقف تحت الهيدر بالظبط: بنقيس الهيدر نفسه بدل ما نكتب رقم
     ثابت بيتكسر أول ما الهيدر يتغيّر. */
  useEffect(() => {
    const head = document.querySelector<HTMLElement>('[class*="pageHead"]');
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

  /* اليوم اللي بيتفتح بيتظبط تحت الهيدر بحركة، والصفحة تفضل في الأسبوع. */
  useEffect(() => {
    if (!openIso) return;
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-day="${openIso}"]`);
    if (!el) return;
    const sc = scrollParent(el);
    if (!sc) return;
    const stick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dayStick")) || 0;
    const top = sc.scrollTop + el.getBoundingClientRect().top - (sc.getBoundingClientRect?.().top ?? 0) - stick - 6;
    sc.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    /* في RTL السكرول الأفقي بيتحرّك مع الطولي، فبنرجّعه مكانه. */
    sc.scrollLeft = 0;
  }, [openIso]);
  /* When most of the week has nothing on it, the empty days are one line: six
     rows of «مفيش شغل» say the same thing six times and take the screen. */
  const bareCount = days.filter((day) => day.nodes.length === 0).length;
  const collapseBare = bareCount >= 4;
  const collapsedLine = `${bareCount === 1 ? "يوم واحد" : `${bareCount} أيام`} من غير خطة`;

  return (
    <div className={styles.board} ref={rootRef}>
      {days.map((day) => {
        const parts = formatArabicDateParts(day.date);
        const isToday = day.date === todayIso;
        const rel = relativeWord(day.date, todayIso);
        const isOpen = openIso === day.date;
        const isBare = day.nodes.length === 0;
        const done = day.nodes.filter((node) => node.status === "done").length;
        /* A day carrying yesterday's unfinished work is not a normal day, and
           it should not look like one. Six items is the line. */
        const isHeavy = day.nodes.length >= 6;
        /* Where this day's work went, when a later day in the same week carries
           an item marked as coming from it. A bare row with no words made the
           student think the work had vanished. */
        const next = days[days.indexOf(day) + 1];
        const carriedTo = next && next.nodes.some((node) => node.movedFrom === day.date)
          ? formatArabicDateParts(next.date).weekday
          : "";
        if (collapseBare && isBare && !isToday) {
          const firstBare = days.findIndex((candidate) => candidate.nodes.length === 0);
          if (days.indexOf(day) !== firstBare) return null;
          return (
            <div key={`bare_${day.date}`} className={styles.collapsedWeek}>
              {/* One sentence and a thin strip left half the screen empty. The
                  empty days are days: each one gets its own line, says it has
                  nothing, and opens itself. */}
              <ul className={styles.collapsedList}>
                {days
                  .filter((bare) => bare.nodes.length === 0 && bare.date !== todayIso)
                  .map((bare) => {
                    const bareParts = formatArabicDateParts(bare.date);
                    return (
                      <li key={`bareRow_${bare.date}`}>
                        <button
                          type="button"
                          className={styles.collapsedRow}
                          onClick={() => onSelect?.(bare.date)}
                          aria-label={`افتح ${bareParts.full} — مفيش حاجة متخططة`}
                        >
                          <span className={styles.collapsedRowDay}>{bareParts.weekday}</span>
                          <span className={styles.collapsedRowNum}>{arDigits(bare.date.slice(8, 10))}</span>
                          <span className={styles.collapsedRowEmpty}>مفيش حاجة</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          );
        }
        return (
          <section
            key={day.date}
            /* ترتيب الصف في حركة الدخول: الأيام بتنزل واحدة ورا التانية. */
            style={{ ["--i" as string]: days.indexOf(day) }}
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
              aria-expanded={onToggleDay ? isOpen : undefined}
              aria-label={`${isOpen ? "اقفل" : "افتح"} ${parts.full}`}
            >
              <span className={styles.dayName}>{parts.weekday}</span>
              <span className={styles.dayDate}>{arDigits(day.date.slice(8, 10))}</span>
              {rel && !isBare ? (
                <span className={styles.relTag} data-rel={rel}>
                  {REL_LABEL[rel]}
                </span>
              ) : null}
            </button>

            <div className={styles.items}>
              {isBare ? (
                <span className={styles.emptyLine} aria-hidden="true">
                  {carriedTo ? `مفيش حاجة متخططة — اتنقل ل${carriedTo.replace(/^ال/, "ل")}` : "مفيش حاجة متخططة"}
                </span>
              ) : (
                day.nodes.map((node) => (
                  <div
                    key={node.id}
                    className={styles.itemCell}
                    style={{ ["--i" as string]: day.nodes.indexOf(node) }}
                  >
                    <button
                      type="button"
                      className={styles.item}
                      data-done={node.status === "done" || node.status === "تم" || undefined}
                      style={{ ["--dot" as string]: subjectToken(node.subjectName) }}
                      /* The card opens its step; finishing happens in the sheet,
                         so a stray tap can no longer mark work done. */
                      onClick={() => onOpen?.(node)}
                    >
                      <span className={styles.itemHead}>
                        <span
                          className={styles.itemDot}
                          style={{ background: subjectToken(node.subjectName) }}
                          aria-hidden="true"
                        />
                        <span className={styles.itemSubject}>{shortSubject(node.subjectName)}</span>
                        {/* A time exists only when the platform gave one. No
                            number, no placeholder: the line is simply not there. */}
                        {node.estimateMin > 0 ? (
                          <span className={styles.itemMin}>{durationAr(node.estimateMin)}</span>
                        ) : null}
                      </span>
                      <span className={styles.itemTopic} dir="auto">{cleanTitle(node.title)}</span>
                    </button>
                    {/* في اليوم المفتوح بس: تخلّص الخطوة من غير ما تسيب الأسبوع. */}
                    {node.status !== "done" ? (
                      <button
                        type="button"
                        className={styles.quickDone}
                        onClick={() => onComplete(node.id, knownMinutesOf(node))}
                        aria-label={`تم: ${cleanTitle(node.title)}`}
                      >
                        تم
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {isHeavy ? (
              <span className={styles.heavyFlag}>{arDigits(day.nodes.length)} مهام — يوم تقيل</span>
            ) : null}

            {/* اليوم المفتوح: عدّاده ومجموعه، وباب للتركيز على اليوم لوحده. */}
            {!isBare ? (
              <div className={styles.dayPanel} aria-hidden={!isOpen}>
                <div className={styles.dayPanelIn}>
                  <span className={styles.daySum}>
                    {arCount(day.nodes.length, AR_LESSON)}
                    {done > 0 ? ` · خلصت ${arDigits(done)}` : ""}
                    {(() => {
                      const sum = sumKnownMinutes(day.nodes);
                      if (sum.minutes === 0 && sum.unknownCount === 0) return "";
                      return ` · ${loadText(sum, durationAr)}`;
                    })()}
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
            {!isBare && done === day.nodes.length ? (
              <span className={styles.doneFlag}>
                <Check size={12} strokeWidth={2.6} aria-hidden="true" />
              </span>
            ) : day.examIds.length > 0 ? (
              <span className={styles.examFlag}>امتحان</span>
            ) : null}
          </section>
        );
      })}
      <span className={styles.srOnly}>{arDigits(days.length)} أيام</span>
    </div>
  );
}
