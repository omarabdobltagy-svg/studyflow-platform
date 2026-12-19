import React from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { Check } from "lucide-react";
import { subjectToken } from "../../design/subjectTone";
import { subjectShortName } from "../../copy/subjects";
import { SubjectMark } from "../../design/SubjectMark";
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


/** What tells two chips of the same subject apart: the lecture number when the
 *  title carries one, and a short code from the title's own digits otherwise.
 *  Never a cut word: «الاستج» is worse than two identical chips. */
/* Every chip carries a number, so two chips of one subject are not identical
   and the row reads as a list. The lecture number when the title has one; the
   item's place in the day when it does not — never an invented lecture. */
function chipMark(title: string, place: number): string {
  const lecture = /محاضرة\s*([0-9]+)/.exec(title);
  if (lecture) return `م${lecture[1]}`;
  const digits = /([0-9]+)/.exec(title);
  if (digits) return `م${digits[1]}`;
  return String(place);
}

function shortSubject(name: string): string {
  return subjectShortName(name);
}

export function WeekBoard({
  days,
  todayIso,
  onSelect,
  onComplete,
}: {
  days: WeekBoardDay[];
  todayIso: string;
  onSelect?: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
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
        /* Two chips and the «+N» that follows them: three chips plus the
           counter did not fit one card, so the third chip was sliced at the
           card's edge and the counter fell outside it. */
        const shown = day.nodes.slice(0, 2);
        const rest = day.nodes.length - shown.length;
        return (
          <section
            key={day.date}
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
                shown.map((node, index) => (
                  <button
                    key={node.id}
                    type="button"
                    className={styles.item}
                    data-done={node.status === "done" || undefined}
                    style={{ ["--dot" as string]: subjectToken(node.subjectName) }}
                    onClick={() => {
                      if (node.status !== "done") onComplete(node.id, node.estimateMin);
                    }}
                    title={node.title}
                  >
                    <SubjectMark name={node.subjectName} size={14} />
                    <span className={styles.itemName}>{shortSubject(node.subjectName)}</span>
                    {chipMark(node.title, index + 1) ? (
                      <span className={styles.itemMark}>{`${chipMark(node.title, index + 1)} ·`}</span>
                    ) : null}
                    <span className={styles.itemMin}>{`${arDigits(node.estimateMin)} د`}</span>
                  </button>
                ))
              )}
              {rest > 0 ? (
                <button
                  type="button"
                  className={styles.more}
                  onClick={() => onSelect?.(day.date)}
                  aria-label={`افتح ${parts.full} — فيه ${arDigits(rest)} عناصر كمان`}
                >
                  <bdi dir="ltr">{`+${arDigits(rest)}`}</bdi>
                </button>
              ) : null}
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
