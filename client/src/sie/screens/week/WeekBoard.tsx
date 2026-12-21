import React from "react";
import { arDigits, arText, formatArabicDateParts } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import { Check } from "lucide-react";
import { subjectToken } from "../../design/subjectTone";
import { subjectShortName } from "../../copy/subjects";
import styles from "./WeekBoard.module.css";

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
}: {
  days: WeekBoardDay[];
  todayIso: string;
  onSelect?: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
  onOpen?: (node: WeekBoardNode) => void;
}) {
  /* When most of the week has nothing on it, the empty days are one line: six
     rows of «مفيش شغل» say the same thing six times and take the screen. */
  const bareCount = days.filter((day) => day.nodes.length === 0).length;
  const collapseBare = bareCount >= 4;
  const collapsedLine = `${bareCount === 1 ? "يوم واحد" : `${bareCount} أيام`} من غير خطة`;

  return (
    <div className={styles.board}>
      {days.map((day) => {
        const parts = formatArabicDateParts(day.date);
        const isToday = day.date === todayIso;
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
                          aria-label={`افتح ${bareParts.full} — يوم من غير خطة`}
                        >
                          <span className={styles.collapsedRowDay}>{bareParts.weekday}</span>
                          <span className={styles.collapsedRowNum}>{arDigits(bare.date.slice(8, 10))}</span>
                          <span className={styles.collapsedRowEmpty}>مفيش شغل</span>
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
          >
            <button type="button" className={styles.dayCell} onClick={() => onSelect?.(day.date)} aria-label={`افتح ${parts.full}`}>
              <span className={styles.dayName}>{parts.weekday}</span>
              <span className={styles.dayDate}>{arDigits(day.date.slice(8, 10))}</span>
              {isToday ? <span className={styles.todayTag}>النهاردة</span> : null}
            </button>

            <div className={styles.items}>
              {isBare ? (
                <span className={styles.emptyLine} aria-hidden="true">
                  {carriedTo ? `مفيش شغل — اتنقل ل${carriedTo.replace(/^ال/, "ل")}` : "مفيش شغل"}
                </span>
              ) : (
                day.nodes.map((node) => (
                  <button
                    key={node.id}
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
                ))
              )}
            </div>

            {isHeavy ? (
              <span className={styles.heavyFlag}>{arDigits(day.nodes.length)} مهام — يوم تقيل</span>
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
