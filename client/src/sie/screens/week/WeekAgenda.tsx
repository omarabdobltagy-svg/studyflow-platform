import React, { useMemo } from "react";
import { AR_LESSON, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import styles from "./WeekAgenda.module.css";

export type WeekAgendaNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
};

export type WeekAgendaDay = {
  date: string;
  nodes: WeekAgendaNode[];
};

function durationLabel(minutes: number): string {
  return `${arDigits(minutes)} د`;
}

function stateLabel(status: string): string {
  if (status === "done") return "خلصت";
  if (status === "active") return "متاح دلوقتي";
  return "لسه";
}

/**
 * The week underneath its columns: every day that carries lessons, as thin
 * rows, with the day's own total beside its date. Days with nothing are left
 * out on purpose — the columns already show they are empty.
 */
export function WeekAgenda({
  days,
  todayIso,
  onSelect,
  onComplete,
}: {
  days: WeekAgendaDay[];
  todayIso: string;
  onSelect: (iso: string) => void;
  onComplete: (nodeId: string, actualMin: number) => void;
}) {
  const loaded = useMemo(() => days.filter((day) => day.nodes.length > 0), [days]);
  const weekTotals = useMemo(() => {
    let lessons = 0;
    let minutes = 0;
    let doneMinutes = 0;
    for (const day of days) {
      for (const node of day.nodes) {
        const min = Math.max(15, node.estimateMin);
        lessons += 1;
        minutes += min;
        if (node.status === "done") doneMinutes += min;
      }
    }
    return { lessons, minutes, pct: minutes > 0 ? Math.round((doneMinutes / minutes) * 100) : 0 };
  }, [days]);

  const hero = (
    <section className={styles.hero} aria-label="مجموع الأسبوع">
      <div className={styles.heroTop}>
        <span className={styles.heroBig}>{arDigits(weekTotals.lessons)}</span>
        <span className={styles.heroSmall}>
          {weekTotals.lessons === 1 ? "درس" : weekTotals.lessons === 2 ? "درسان" : "دروس"} · {arDigits(weekTotals.minutes)} دقيقة
        </span>
      </div>
      <span className={styles.heroTrack} aria-hidden="true">
        <span className={styles.heroFill} style={{ width: `${weekTotals.pct}%` }} />
      </span>
    </section>
  );

  if (loaded.length === 0) {
    return (
      <div className={styles.wrap}>
        {hero}
        <p className={styles.empty}>مفيش دروس متخططة في الأسبوع ده.</p>
      </div>
    );
  }

  return (
    <div className={styles.wrap}>
      {hero}
      {loaded.map((day) => {
        const totalMin = day.nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
        return (
          <section key={day.date} className={styles.day} data-today={day.date === todayIso ? "true" : "false"}>
            <button type="button" className={styles.head} onClick={() => onSelect(day.date)}>
              <span className={styles.headDay}>{formatArabicDateParts(day.date).full}</span>
              <span className={styles.headSum}>
                {arCount(day.nodes.length, AR_LESSON)} · {arDigits(totalMin)} دقيقة
              </span>
            </button>
            <ul className={styles.rows}>
              {day.nodes.map((node) => {
                const minutes = Math.max(15, node.estimateMin);
                return (
                  <li key={node.id} className={styles.row} data-status={node.status}>
                    <span className={styles.time}>{durationLabel(minutes)}</span>
                    <span className={styles.text}>
                      <span className={styles.title}>{arDigits(node.title)}</span>
                      <span className={styles.meta}>
                        {arDigits(node.subjectName)}
                      </span>
                    </span>
                    {node.status === "done" ? (
                      <span className={styles.state}>{stateLabel(node.status)}</span>
                    ) : (
                      <button
                        type="button"
                        className={styles.doneBtn}
                        onClick={(event) => {
                          event.stopPropagation();
                          onComplete(node.id, minutes);
                        }}
                        aria-label={`تم: ${node.title}`}
                      >
                        تم
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default WeekAgenda;
