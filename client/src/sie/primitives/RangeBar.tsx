import React from "react";
import type { UIConfidence } from "@core/types";
import { AR, formatLessonsCount } from "../copy/ar";
import { ConfidenceLabel } from "./ConfidenceLabel";
import styles from "./RangeBar.module.css";

export function RangeBar({
  studentAt,
  expected,
  teachersAt,
  total,
  months,
}: {
  studentAt: number;
  expected: { min: number; max: number; confidence: UIConfidence } | null;
  teachersAt: { value: number; sourceLabel: string } | null;
  total: number;
  months: string[];
}) {
  const denom = Math.max(1, total);
  const pct = (v: number) => Math.max(2, Math.min(98, Math.round((v / denom) * 100)));

  const expStart = expected ? pct(expected.min) : 0;
  const expWidth = expected ? Math.max(8, pct(expected.max) - expStart) : 0;

  return (
    <div className={styles.wrap}>
      <div className={styles.axis} aria-label={`${AR.year.studentPrefix} ${studentAt} ${AR.workflow.ofText} ${total}`}>
        <div className={styles.track}>
          {expected && (
            <div
              className={styles.expectedBand}
              style={{
                insetInlineStart: `${expStart}%`,
                width: `${Math.min(100 - expStart, expWidth)}%`,
              }}
              aria-hidden="true"
            />
          )}
          {teachersAt && (
            <div
              className={styles.teacherRing}
              style={{ insetInlineStart: `${pct(teachersAt.value)}%` }}
              aria-hidden="true"
            />
          )}
          <div
            className={styles.studentDot}
            style={{ insetInlineStart: `${pct(studentAt)}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      {months.length > 0 && (
        <div className={styles.months} data-meta="true">
          <span className="t-meta">{months[0]}</span>
          <span className="t-meta">{months[Math.floor(months.length / 2)]}</span>
          <span className="t-meta">{months[months.length - 1]}</span>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)", alignItems: "center" }}>
        <span className="t-small">
          {AR.year.studentPrefix}: <strong className="num">{formatLessonsCount(studentAt)}</strong>
        </span>
        {expected ? (
          <>
            <span className="t-small" style={{ color: "var(--text-muted)" }}>
              {AR.year.expectedPrefix}: <span className="num">{expected.min}–{expected.max}</span>
            </span>
            <ConfidenceLabel confidence={expected.confidence} />
          </>
        ) : (
          <span className="t-small" style={{ color: "var(--text-muted)" }}>
            {AR.year.unknownExpected}
          </span>
        )}
        {teachersAt && (
          <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
            {AR.year.teachersPrefix}: <span className="num">{teachersAt.value}</span> — {AR.year.sourcePrefix}: {teachersAt.sourceLabel}
          </span>
        )}
      </div>
    </div>
  );
}
