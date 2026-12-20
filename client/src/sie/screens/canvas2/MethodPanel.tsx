import React from "react";
import styles from "./MethodPanel.module.css";

export type MethodStep = {
  id: string;
  order: number;
  label: string;
  hint: string;
  minutes: number;
  done: boolean;
  doneAt: string | null;
};

export type MethodShape = {
  methodId: string;
  nameAr: string;
  source: "ai" | "student";
  chosenAt: string;
  whyAr: string;
  confidence: "confirmed" | "probable";
  steps: MethodStep[];
  /** Which of the method's two sizes is on: the long one, or the compressed one. */
  variant?: "full" | "quick";
  fullMinutes?: number;
  quickMinutes?: number;
  /** Minutes the day has left. */
  availableMinutes?: number;
  /** The platform's own sentence about which size it picked, and why. */
  decisionAr?: string;
  /** «Robinson 1946» — واحد وسنة، آخر اللوحة. */
  sourceShort?: string;
  isCustom?: boolean;
};

const AR = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const num = (value: string | number) => String(value).replace(/[0-9]/g, (d) => AR[Number(d)]);

/**
 * The card's study steps: the method's own name and the engine's one-line «ليه»,
 * a rail that fills as he goes, and the step he is on left open with its hint.
 *
 * One component for both canvases: the phone's line and the wide board draw the
 * same card, so the steps cannot exist on one and be missing on the other.
 */
export function MethodPanel({
  method,
  busy,
  onToggle,
  onChange,
  collapsedCount = 3,
}: {
  method: MethodShape;
  busy?: boolean;
  onToggle?: (stepId: string, done: boolean) => void;
  onChange?: () => void;
  collapsedCount?: number;
}) {
  const [all, setAll] = React.useState(false);
  const steps = method.steps;
  if (steps.length === 0) return null;
  const total = steps.length;
  const doneCount = steps.filter((step) => step.done).length;
  const activeStep = steps.find((step) => !step.done) ?? null;
  const shown = all ? steps : steps.slice(0, collapsedCount);
  const hidden = Math.max(0, total - shown.length);
  const percent = Math.round((doneCount / total) * 100);
  return (
    <section className={styles.panel} data-method-panel aria-label={`طريقة المذاكرة: ${method.nameAr}`}>
      {/* مفيش عدّاد هنا: «١ من ٤» كان بيتقري كعدد خطوات غلط، وشريط التقدم تحت كفاية. */}
      <header className={styles.head}>
        <span className={styles.title}>خطوات المذاكرة</span>
      </header>
      <p className={styles.method}>{method.nameAr}</p>
      <p className={styles.why} data-why>{method.whyAr}</p>
      {/* كاملة أو مضغوطة مش اختياره: المنصة بتقرر، والسطر ده بيقول القرار وسببه. */}
      {method.decisionAr ? (
        <p className={styles.decision} data-decision>{method.decisionAr}</p>
      ) : null}
      <span className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${percent}%` }} />
      </span>
      {onChange ? (
        <button type="button" className={styles.change} onClick={onChange} disabled={busy}>
          غيّر الطريقة
        </button>
      ) : null}
      <ol className={styles.list}>
        {shown.map((step) => {
          const isActive = activeStep?.id === step.id;
          return (
            <li key={step.id} className={styles.row} data-done={step.done ? "true" : undefined} data-active={isActive ? "true" : undefined}>
              <span className={styles.num} aria-hidden="true">{step.done ? "✓" : num(step.order)}</span>
              <span className={styles.text}>
                <span className={styles.label} data-done={step.done ? "true" : undefined}>{step.label}</span>
                {isActive && step.hint ? <span className={styles.hint}>{step.hint}</span> : null}
              </span>
              <span className={styles.min}>{step.minutes ? `${num(step.minutes)} دقيقة` : ""}</span>
              <button
                type="button"
                role="checkbox"
                aria-checked={step.done}
                aria-label={step.label}
                className={styles.box}
                disabled={busy}
                onClick={() => onToggle?.(step.id, !step.done)}
              />
            </li>
          );
        })}
      </ol>
      {method.sourceShort ? (
        <p className={styles.source} data-source>
          {"المصدر: "}
          <bdi dir={/[A-Za-z]/.test(method.sourceShort) ? "ltr" : "rtl"}>{method.sourceShort}</bdi>
        </p>
      ) : null}
      {hidden > 0 ? (
        <button type="button" className={styles.more} onClick={() => setAll(true)}>
          {`+${num(hidden)} ${hidden === 1 ? "خطوة" : "خطوات"}`}
        </button>
      ) : null}
      {all && total > collapsedCount ? (
        <button type="button" className={styles.more} onClick={() => setAll(false)}>
          اقفل الخطوات
        </button>
      ) : null}
    </section>
  );
}

export default MethodPanel;
