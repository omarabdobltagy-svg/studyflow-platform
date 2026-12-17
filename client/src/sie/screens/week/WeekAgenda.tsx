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

const START_HOUR = 15;

function timeLabel(minutesFromMidnight: number): string {
  const hour = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  const suffix = hour >= 12 ? "م" : "ص";
  const display = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  return `${arDigits(display)}:${arDigits(String(minutes).padStart(2, "0"))} ${suffix}`;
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
}: {
  days: WeekAgendaDay[];
  todayIso: string;
  onSelect: (iso: string) => void;
}) {
  const loaded = useMemo(() => days.filter((day) => day.nodes.length > 0), [days]);

  if (loaded.length === 0) {
    return <p className={styles.empty}>مفيش دروس متخططة في الأسبوع ده.</p>;
  }

  return (
    <div className={styles.wrap}>
      {loaded.map((day) => {
        const totalMin = day.nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
        let cursor = START_HOUR * 60;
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
                const at = cursor;
                cursor += Math.max(15, node.estimateMin);
                return (
                  <li key={node.id} className={styles.row} data-status={node.status}>
                    <span className={styles.time}>{timeLabel(at)}</span>
                    <span className={styles.text}>
                      <span className={styles.title}>{arDigits(node.title)}</span>
                      <span className={styles.meta}>
                        {arDigits(node.subjectName)} · {arDigits(Math.max(15, node.estimateMin))} دقيقة
                      </span>
                    </span>
                    <span className={styles.state}>{stateLabel(node.status)}</span>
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
