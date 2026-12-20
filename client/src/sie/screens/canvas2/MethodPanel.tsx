import React from "react";
import { countAr, MINUTE_FORMS } from "../../copy/format";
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
  const activeRef = React.useRef<HTMLLIElement>(null);
  const steps = method.steps;
  if (steps.length === 0) return null;
  const total = steps.length;
  const doneCount = steps.filter((step) => step.done).length;
  const activeStep = steps.find((step) => !step.done) ?? null;
  const upcoming = activeStep ? steps.filter((step) => !step.done && step.id !== activeStep.id) : [];
  const percent = Math.round((doneCount / total) * 100);

  /* الضغطة بتعمل حاجة: الخطوة الحالية بتطلع بحركة، واللي بعدها بتاخد مكانها.
     مفيش سطر «تم» — الحالة نفسها هي اللي بتتغير على الشاشة. */
  /* One step, one write. A tap that arrives while the step is animating out
     used to send a second toggle for the same step: the server answered both
     and the network carried a duplicate. The step id is the lock, and the
     effect below releases it when the next step takes its place. */
  const sending = React.useRef<string | null>(null);

  function completeStep() {
    if (!activeStep || !onToggle) return;
    if (sending.current === activeStep.id) return;
    sending.current = activeStep.id;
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
    sending.current = null;
    const el = activeRef.current;
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(el, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.28, ease: EASE.enter, clearProps: "transform,opacity" });
  }, [activeStep?.id]);

  return (
    <section className={styles.panel} data-method-panel aria-label={`طريقة المذاكرة: ${method.nameAr}`}>
      <header className={styles.head}>
        <span className={styles.title}>مهام النهاردة</span>
        {/* «١ من ٨» مش «١/٨»: الشرطة المائلة في سياق عربي بتقلب الترتيب
            وبتخلّي «٨ / ١» مقروءة غلط. */}
        <span className={styles.count}>{`${num(doneCount)} من ${num(total)}`}</span>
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

      <ol className={styles.tasks} data-task-list>
        {steps.map((step) => {
          const state = step.done ? "done" : step.id === activeStep?.id ? "now" : "next";
          return (
            <li
              key={step.id}
              className={styles.task}
              data-task-state={state}
              data-task-id={step.id}
              ref={state === "now" ? activeRef : undefined}
            >
              <span className={styles.taskBadge} aria-hidden="true">
                {state === "done" ? "✓" : state === "now" ? "•" : ""}
              </span>
              <span className={styles.taskBody}>
                <span className={styles.taskLabel}>{step.label}</span>
                {/* المدة والحالة كلام عادي تحت العنوان، مش عمود على الجنب:
                    «د ٤» و«خلصت» في عمود منفصل مكانوش مفهومين. */}
                <span className={styles.taskLine}>
                  {step.minutes ? countAr(step.minutes, MINUTE_FORMS) : null}
                  {step.minutes ? " · " : null}
                  {state === "done" ? "خلصتها" : state === "now" ? "دلوقتي" : "لسه"}
                </span>
                {state === "now" && step.hint ? <span className={styles.taskHint}>{step.hint}</span> : null}
              </span>
              {state === "now" && onToggle ? (
                <button
                  type="button"
                  className={styles.taskDone}
                  disabled={busy}
                  onClick={completeStep}
                  data-step-done
                >
                  خلصتها
                </button>
              ) : null}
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
    </section>
  );
}

export default MethodPanel;
