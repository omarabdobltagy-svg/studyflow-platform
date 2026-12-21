import React, { useMemo, useState } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { tasksAr } from "../../copy/format";
import { exactMinutesAr } from "../../copy/ar";
import { durationLabel, nodeStateLabel, showsClock } from "./planClock";
import { Check, MoreHorizontal } from "lucide-react";
import { SubjectMark } from "../../design/SubjectMark";
import { subjectShortName } from "../../copy/subjects";
import { FocusPanel } from "./FocusPanel";
import styles from "./DayView.module.css";
import { knownMinutesOf } from "../../core/estimate";

/**
 * A step's title as it reads on a card: the work's own name, then the lecture
 * and the marks beside it in the meta line. The stored title carries both, so
 * the split happens here rather than in the data.
 */
function splitStep(title: string): { name: string; lecture: string; marks: string } {
  const marksMatch = /\s*·\s*([0-9]+)\s*درجة\s*$/.exec(title);
  const marks = marksMatch ? `${marksMatch[1]} درجة` : "";
  let name = marksMatch ? title.slice(0, marksMatch.index) : title;
  const lectureMatch = /\s*—\s*(محاضرة\s*[0-9]+)\s*$/.exec(name);
  const lecture = lectureMatch ? lectureMatch[1] : "";
  if (lectureMatch) name = name.slice(0, lectureMatch.index);
  return { name: name.trim(), lecture, marks };
}

/**
 * The subject as the meta line says it: one word, the same one the week chips
 * use. The full name is written once, where the subject is the subject, not
 * inside every task row.
 */
export function shortSubject(name: string): string {
  return subjectShortName(name);
}

/** Three states, one word each: لسه / شغال / خلصت. */
function stateWord(status: string, started?: boolean): string {
  if (status === "done") return "خلصت";
  if (started || status === "active") return "شغال";
  return "لسه";
}




export type DayViewNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  /** He began this lesson and has not finished it. */
  started?: boolean;
  /** How far in, only when a source said a number. */
  startedPercent?: number | null;
};

/**
 * The day as a list of thin rows, the way the reference reads a day: time,
 * what it is, how long, and a small state. No coloured timeline.
 *
 * A lesson is finished from here, exactly as it is from the week agenda: the
 * day view is not a read-only copy of the week.
 */
export function DayView({
  iso,
  nodes,
  onComplete,
  onReopen,
  onNotUnderstood,
  onOpenPlan,
  onManage,
  hideSummary = false,
  flushBottom = false,
}: {
  iso: string;
  nodes: DayViewNode[];
  onComplete?: (nodeId: string, actualMin: number) => void;
  /** Taking a finished step back, from the same box that finished it. */
  onReopen?: (nodeId: string) => void;
  onNotUnderstood?: (nodeId: string) => void;
  onOpenPlan?: () => void;
  /** A row he wrote himself opens its own menu: rename, move, delete. */
  onManage?: (node: DayViewNode) => void;
  /** The plan page counts the day in its own three numbers, so the day's total
   *  line would say the same thing twice. */
  hideSummary?: boolean;
  /* When the page continues under the day, the day does not reserve the dock's
     clearance: the block under it would start 110px below the last card. */
  flushBottom?: boolean;
}) {
  const { metric } = useSieMetric();
  /* The session is a door, not a banner: it opens when he asks for it. */
  const [sessionOpen, setSessionOpen] = useState(false);
  const clock = showsClock(metric);

  const rows = useMemo(
    () => nodes.map((node) => ({ node, minutes: knownMinutesOf(node) })),
    [nodes],
  );

  /**
   * The plan is read in order, so only the first unfinished item of the day is
   * the one he is on now: that one carries the big «خلصت» and the quiet «مش
   * فاهم». Everything after it stays a small «تم», so the day never looks like
   * a list of equally urgent buttons.
   */
  const activeId = rows.find((row) => row.node.status !== "done")?.node.id ?? null;

  const longestMin = rows.reduce((max, row) => Math.max(max, row.minutes), 0);
  /* Hours are a claim about every task in the day: one task without a real
     duration and the day reports its count only. */
  const allTimed = rows.every((row) => row.minutes > 0);
  const totalMin = rows.reduce((sum, row) => sum + row.minutes, 0);
  const doneMin = rows.reduce((sum, row) => (row.node.status === "done" ? sum + row.minutes : sum), 0);
  /* One sentence for the day's progress, in the words the week uses. */
  const doneCount = rows.filter((row) => row.node.status === "done").length;
  const doneLine = doneCount === 0 ? `${tasksAr(rows.length)} لسه` : `خلصت ${arDigits(doneCount)} من ${arDigits(rows.length)}`;

  return (
    <section
      className={styles.wrap}
      data-flush-bottom={flushBottom || undefined}
      aria-label={`خطة ${formatArabicDateParts(iso).full}`}
    >
      {rows.length === 0 ? (
        <p className={styles.empty}>مفيش حاجة متسجّلة على اليوم ده.</p>
      ) : (
        <>
          {/* What the day costs, before the items: the week says «تقيل · 10»
              and the day has to say the same thing in its own words. */}
          {hideSummary ? null : (
          <div className={styles.summaryRow}>
            {/* The count and the finished share in one line: the total is not
                said a second time at the bottom of the list. */}
            <p className={styles.summary}>
              <span className={styles.summaryCount}>{doneLine}</span>
              <span className={styles.summaryDot} aria-hidden="true">·</span>
              {/* A count next to a spelled-out duration read as two kinds of
                  number. Both are numerals, each with its unit. */}
              {allTimed && totalMin > 0 ? (
                <span className={styles.summaryLoad}>{exactMinutesAr(totalMin)}</span>
              ) : null}
            </p>
            {/* The way to the whole plan rides this line instead of owning one. */}
            <span className={styles.summaryActions}>
              {activeId ? (
                <button
                  type="button"
                  className={styles.sessionBtn}
                  onClick={() => setSessionOpen((open) => !open)}
                  aria-expanded={sessionOpen}
                >
                  جلسة تركيز 90 د
                </button>
              ) : null}
              {onOpenPlan ? (
                <button type="button" className={styles.planLink} onClick={onOpenPlan}>
                  شوف الخطة كلها
                </button>
              ) : null}
            </span>
          </div>
          )}

          {/* A session covers three lessons, so it belongs to the day: one
              strip under the total instead of a button inside every card. */}
          {activeId && sessionOpen ? <FocusPanel nodeId={activeId} /> : null}
        <ul className={styles.rows}>
          {rows.map(({ node, minutes }) => {
            const duration = durationLabel(metric, minutes);
            const done = node.status === "done";
            const parts = splitStep(node.title);
            return (
              <li
                key={node.id}
                className={styles.row}
                data-status={node.status}
                data-active={!done && node.id === activeId ? "true" : undefined}
                data-clock={clock ? "true" : "false"}
                /* The row is the control: pressing anywhere on it finishes the
                   lesson, and the inner button stays for a clear target. */
                role={done || !onComplete ? undefined : "button"}
                tabIndex={done || !onComplete ? undefined : 0}
                onClick={
                  done || !onComplete
                    ? undefined
                    : (event) => {
                        const target = event.target as HTMLElement;
                        if (target.closest("button,a")) return;
                        onComplete(node.id, minutes);
                      }
                }
                onKeyDown={
                  done || !onComplete
                    ? undefined
                    : (event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        onComplete(node.id, minutes);
                      }
                }
              >
                {/* The minutes, drawn: the bar is the length of this lesson
                    against the longest one in the day, so a heavy block and a
                    short one are told apart before the label is read. */}
                <span className={styles.text}>
                  <span className={styles.title} dir="auto">{arDigits(parts.name)}</span>
                  <span className={styles.meta}>
                    <SubjectMark name={node.subjectName} size={16} />
                    {" "}
                    {parts.lecture ? `${parts.lecture} · ` : ""}
                    {parts.marks ? `${parts.marks} · ` : ""}
                    {arDigits(shortSubject(node.subjectName))}
                    {duration ? ` · ${duration}` : ""}
                  </span>
                </span>
                <span className={styles.trail}>
                  {/* The state sits in its own column, so it starts at the same
                      x on every row however long the meta line runs. */}
                  {/* The box is the state: empty means open, ticked means done.
                      The word is only worth saying when it is «شغال», because
                      that one says which task he is on. */}
                  {onManage && node.id.startsWith("node_manual_") ? (
                    <button
                      type="button"
                      className={styles.menuBtn}
                      aria-label={`خيارات: ${arTitle(node.title)}`}
                      onClick={() => onManage(node)}
                    >
                      <MoreHorizontal size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  ) : null}
                  <span className={styles.stateCol}>
                    {!done && stateWord(node.status, node.started) === "شغال" ? (
                      <span className={styles.state} data-state="started">
                        شغال
                        {node.started && typeof node.startedPercent === "number" ? (
                          <>
                            {" "}
                            <bdi dir="ltr">{`${arDigits(node.startedPercent)}%`}</bdi>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                  {done ? (
                    /* A finished step is not a dead end: the same box, pressed
                       again, puts it back. */
                    <button
                      type="button"
                      className={styles.checkBtn}
                      data-checked="true"
                      aria-pressed="true"
                      aria-label={`تراجع عن تعليم: ${arTitle(node.title)}`}
                      onClick={() => onReopen?.(node.id)}
                    >
                      <Check size={13} strokeWidth={3} aria-hidden="true" />
                    </button>
                  ) : null}
                  {!done && onComplete && (
                    <button
                      type="button"
                      className={styles.checkBtn}
                      onClick={() => onComplete(node.id, minutes)}
                      aria-label={`تم: ${arTitle(node.title)}`}
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        </>
      )}

    </section>
  );
}

export default DayView;
