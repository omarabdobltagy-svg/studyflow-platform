import React from "react";
import { CalendarCheck2, CalendarClock } from "lucide-react";
import { arDigits } from "@/sie/copy/ar";
import type { ExamAnchor, MomentumSummary } from "../domain/types";
import { MomentumRibbon } from "./MomentumRibbon";
import styles from "./WeekPulseHeader.module.css";

function examCapsuleLabel(exam: ExamAnchor): string {
  const daysPart =
    typeof exam.daysLeft === "number" && exam.daysLeft >= 0
      ? exam.daysLeft === 0
        ? "النهاردة"
        : exam.daysLeft === 1
          ? "بكرة"
          : `بعد ${arDigits(exam.daysLeft)} ي`
      : exam.dateLabel;
  if (exam.status === "estimated") {
    return `${exam.subjectName} · تقديري (${daysPart})`;
  }
  return `${exam.subjectName} · ${daysPart}`;
}

export function WeekPulseHeader({
  pulseSentenceAr,
  formattedTotalDuration,
  nearestExam,
  momentum,
}: {
  pulseSentenceAr: string;
  formattedTotalDuration: string | null;
  nearestExam: ExamAnchor | null;
  momentum: MomentumSummary;
}) {
  return (
    <section
      className={styles.pulse}
      aria-label="نبض الأسبوع"
      data-week-pulse="true"
    >
      <div className={styles.statusRow}>
        <p className={styles.statusText}>{pulseSentenceAr}</p>
        {formattedTotalDuration ? (
          <span className={styles.durationMeta}>{formattedTotalDuration}</span>
        ) : null}
      </div>

      <div className={styles.bottomRow}>
        <MomentumRibbon momentum={momentum} />
        {nearestExam ? (
          <span
            className={styles.examCapsule}
            data-status={nearestExam.status}
            data-exam-capsule="true"
            title={`${nearestExam.title} — ${nearestExam.dateLabel} (${nearestExam.status === "confirmed" ? "مؤكد" : "تقديري"})`}
          >
            {nearestExam.status === "confirmed" ? (
              <CalendarCheck2
                size={13}
                strokeWidth={2.2}
                className={styles.examIconConfirmed}
                aria-hidden="true"
              />
            ) : (
              <CalendarClock
                size={13}
                strokeWidth={2}
                className={styles.examIconEstimated}
                aria-hidden="true"
              />
            )}
            <span className={styles.examText}>{examCapsuleLabel(nearestExam)}</span>
          </span>
        ) : null}
      </div>
    </section>
  );
}
