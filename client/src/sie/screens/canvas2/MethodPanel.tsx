import React from "react";
import { gsap, EASE } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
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
  const activeRef = React.useRef<HTMLDivElement>(null);
  const steps = method.steps;
  if (steps.length === 0) return null;
  const total = steps.length;
  const doneCount = steps.filter((step) => step.done).length;
  const activeStep = steps.find((step) => !step.done) ?? null;
  const upcoming = activeStep ? steps.filter((step) => !step.done && step.id !== activeStep.id) : [];
  const percent = Math.round((doneCount / total) * 100);

  /* الضغطة بتعمل حاجة: الخطوة الحالية بتطلع بحركة، واللي بعدها بتاخد مكانها.
     مفيش سطر «تم» — الحالة نفسها هي اللي بتتغير على الشاشة. */
  function completeStep() {
    if (!activeStep || !onToggle) return;
    const el = activeRef.current;
    if (!el || prefersReducedMotion()) {
      onToggle(activeStep.id, true);
      return;
    }
    gsap
      .timeline()
      .to(el, { y: -12, opacity: 0, height: 0, marginBlock: 0, duration: 0.22, ease: EASE.exit })
      .add(() => onToggle(activeStep.id, true), ">-0.02");
  }

  /* الخطوة اللي وصلت بتدخل من تحت، عشان العين تلحقها. */
  React.useEffect(() => {
    const el = activeRef.current;
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(el, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.28, ease: EASE.enter, clearProps: "transform,opacity" });
  }, [activeStep?.id]);

  return (
    <section className={styles.panel} data-method-panel aria-label={`طريقة المذاكرة: ${method.nameAr}`}>
      <header className={styles.head}>
        <span className={styles.title}>خطوات المذاكرة</span>
        <span className={styles.count}>{`${num(doneCount)} / ${num(total)}`}</span>
      </header>
      <p className={styles.method}>{method.nameAr}</p>
      <p className={styles.why} data-why>{method.whyAr}</p>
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

      {activeStep ? (
        <div className={styles.stepCard} ref={activeRef} data-active-step>
          <p className={styles.stepLabel} data-step-label>{activeStep.label}</p>
          {activeStep.hint ? <p className={styles.stepHint}>{activeStep.hint}</p> : null}
          <div className={styles.stepFoot}>
            <span className={styles.stepMin}>{activeStep.minutes ? `${num(activeStep.minutes)} دقيقة` : ""}</span>
            <button
              type="button"
              className={styles.stepDone}
              onClick={completeStep}
              disabled={busy}
              data-step-done
            >
              خلصت دي
            </button>
          </div>
        </div>
      ) : (
        <p className={styles.allDone}>خلصت كل خطوات الطريقة دي.</p>
      )}

      {upcoming.length > 0 ? (
        <ol className={styles.upcoming}>
          {upcoming.map((step) => (
            <li key={step.id} className={styles.upcomingRow}>
              <span className={styles.upcomingNum} aria-hidden="true">{num(step.order)}</span>
              <span className={styles.upcomingText}>{step.label}</span>
              <span className={styles.min}>{step.minutes ? `${num(step.minutes)} د` : ""}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {method.sourceShort ? (
        <p className={styles.source} data-source>
          {"المصدر: "}
          <bdi dir={/[A-Za-z]/.test(method.sourceShort) ? "ltr" : "rtl"}>{method.sourceShort}</bdi>
        </p>
      ) : null}
    </section>
  );
}

export default MethodPanel;
