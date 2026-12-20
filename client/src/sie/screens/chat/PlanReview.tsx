import React from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { arDigits, arTitle } from "../../copy/ar";
import type { PlanOp, PlanRecommendation } from "../../core/chatClient";
import styles from "./PlanReview.module.css";

/**
 * What the model proposed, as decisions the student makes one by one.
 *
 * Nothing on this card writes. Each row is a proposal with its reason, and the
 * bar under it says how many of them he has agreed to; the plan changes only
 * when he presses that bar.
 */

const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function formatIso(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "مش محدد";
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS_AR[(month ?? 1) - 1] ?? "";
  return `${arDigits(day)} ${name} ${arDigits(year)}`;
}

const CAP_WORDS: Record<string, string> = {
  variable: "حسب اليوم",
  shifts: "حسب الشيفت",
  split: "مقسّم",
  after_school: "بعد المدرسة",
  weekend: "الويكند",
};

function capLabel(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return "مش محدد";
  if (typeof value === "number") return `${arDigits(value)} دقيقة`;
  return CAP_WORDS[value] ?? String(value);
}

function intensityLabel(value: number | null | undefined): string {
  if (typeof value !== "number") return "مش محدد";
  if (value <= 2) return "خفيفة";
  if (value <= 4) return "متوسطة";
  return "كثيفة";
}

function modeLabel(value: string | null | undefined): string {
  if (value === "task") return "بالمهام";
  if (value === "time") return "بالوقت";
  return "مش محدد";
}

interface Row {
  label: string;
  from: string;
  to: string;
  why: string;
}

function rowFor(op: PlanOp, snapshot: CoreBootstrapSnapshot): Row {
  if (op.op === "exam_date") {
    const exam = snapshot.exams.find((entry) => entry.id === op.examId);
    return {
      label: "تاريخ امتحان",
      from: `${exam?.subjectName ?? op.subject ?? "امتحان"} — ${exam?.dateLabel ?? "مش محدد"}`,
      to: formatIso(op.dateIso),
      why: op.why ?? "",
    };
  }
  if (op.op === "cap") {
    return {
      label: "الدقايق اليومية",
      from: capLabel(snapshot.settings.capMin),
      to: capLabel(op.capMin ?? null),
      why: op.why ?? "",
    };
  }
  if (op.op === "intensity") {
    return {
      label: "كثافة الخطة",
      from: intensityLabel(snapshot.settings.intensity),
      to: intensityLabel(op.intensity ?? null),
      why: op.why ?? "",
    };
  }
  if (op.op === "mode") {
    return {
      label: "طريقة القياس",
      from: modeLabel(snapshot.settings.mode),
      to: modeLabel(op.mode ?? null),
      why: op.why ?? "",
    };
  }
  return {
    label: "مهمة زيادة",
    from: "مش في خطة المنصة",
    to: `${op.title ?? "مهمة"} · ${op.subject ?? ""} · ${formatIso(op.dateIso)} · ${arDigits(op.minutes ?? 30)} د`,
    why: op.why ?? "",
  };
}

export function PlanReview(props: {
  ops: PlanOp[];
  recommendations: PlanRecommendation[];
  decisions: Record<number, "accept" | "reject">;
  onDecide: (index: number, decision: "accept" | "reject") => void;
  snapshot: CoreBootstrapSnapshot;
}) {
  const { ops, recommendations, decisions, onDecide, snapshot } = props;
  const accepted = ops.filter((_op, index) => decisions[index] !== "reject").length;
  if (!ops.length && !recommendations.length) return null;

  return (
    <div className={styles.plan}>
      {ops.length > 0 && (
        <>
          <div className={styles.head}>
            <b>تعديلات مقترحة</b>
            <span>
              {arDigits(ops.length)} تعديلات · هيتطبق {arDigits(accepted)}
            </span>
          </div>
          {ops.map((op, index) => {
            const row = rowFor(op, snapshot);
            const decision = decisions[index] ?? "accept";
            return (
              <div key={index} className={styles.op} data-state={decision === "reject" ? "reject" : "accept"}>
                <div className={styles.label}>{row.label}</div>
                <div className={styles.value}>
                  <s>{row.from}</s>
                  <span className={styles.arrow} aria-hidden="true">
                    ←
                  </span>
                  <em>{row.to}</em>
                </div>
                {row.why ? <div className={styles.why}>{row.why}</div> : null}
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={decision === "accept" ? `${styles.pill} ${styles.pillOn}` : styles.pill}
                    onClick={() => onDecide(index, "accept")}
                    aria-pressed={decision === "accept"}
                  >
                    موافق
                  </button>
                  <button
                    type="button"
                    className={decision === "reject" ? `${styles.pill} ${styles.pillOn}` : styles.pill}
                    onClick={() => onDecide(index, "reject")}
                    aria-pressed={decision === "reject"}
                  >
                    مش موافق
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      {recommendations.length > 0 && (
        <div className={styles.recs}>
          <div className={styles.recsHead}>توصياتي على خطتك</div>
          {recommendations.map((item, index) => (
            <div key={index} className={styles.rec} data-severity={item.severity ?? "medium"}>
              <span className={styles.recBar} aria-hidden="true" />
              <div>
                <div className={styles.recTitle}>{arTitle(item.title)}</div>
                <div className={styles.recText}>{item.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PlanApplyBar(props: {
  count: number;
  applying: boolean;
  applied: { applied: number; failed: string[] } | null;
  onApply: () => void;
}) {
  if (props.applied) {
    const { applied, failed } = props.applied;
    return (
      <div className={styles.applyBar}>
        <div className={styles.applied} role="status">
          {failed.length === 0
            ? `اتطبّق ${arDigits(applied)} تعديل على خطتك`
            : `اتطبّق ${arDigits(applied)} · فشل: ${failed.join("، ")}`}
        </div>
      </div>
    );
  }
  if (props.count <= 0) {
    return (
      <div className={styles.applyBar}>
        <div className={styles.applyNote}>مفيش تعديل موافق عليه — الخطة زي ما هي</div>
      </div>
    );
  }
  return (
    <div className={styles.applyBar}>
      <button type="button" className={styles.applyBtn} onClick={props.onApply} disabled={props.applying}>
        {props.applying ? "بطبّق…" : `طبّق ${arDigits(props.count)} تعديل`}
      </button>
      <div className={styles.applyNote}>مفيش حاجة بتتغير في خطتك قبل ما تدوس</div>
    </div>
  );
}
