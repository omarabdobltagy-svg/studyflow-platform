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
  /** Minutes the day has left, so an oversized method can offer «اضغطها». */
  availableMinutes?: number;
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
  onVariant,
  collapsedCount = 3,
}: {
  method: MethodShape;
  busy?: boolean;
  onToggle?: (stepId: string, done: boolean) => void;
  onChange?: () => void;
  onVariant?: (variant: "full" | "quick") => void;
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
      <header className={styles.head}>
        <span className={styles.title}>خطوات المذاكرة</span>
        <span className={styles.count}>{`${num(Math.min(doneCount + 1, total))} من ${num(total)}`}</span>
      </header>
      <p className={styles.method}>{method.nameAr}</p>
      <p className={styles.why} data-why>{method.whyAr}</p>
      {/* كاملة أو مضغوطة: his call, written on the server like the method itself. */}
      {onVariant && method.quickMinutes ? (
        <div className={styles.variant} role="group" aria-label="حجم الطريقة" data-variant-switch>
          <button
            type="button"
            className={styles.variantBtn}
            data-on={method.variant === "quick" ? undefined : "true"}
            disabled={busy}
            onClick={() => onVariant("full")}
          >
            {`كاملة — ${num(method.fullMinutes ?? method.steps.reduce((sum, s) => sum + s.minutes, 0))} د`}
          </button>
          <button
            type="button"
            className={styles.variantBtn}
            data-on={method.variant === "quick" ? "true" : undefined}
            disabled={busy}
            onClick={() => onVariant("quick")}
          >
            {`مضغوطة — ${num(method.quickMinutes)} دقايق`}
          </button>
        </div>
      ) : null}
      {onVariant &&
      method.variant !== "quick" &&
      (method.fullMinutes ?? 0) > 0 &&
      (method.availableMinutes ?? 0) > 0 &&
      (method.fullMinutes ?? 0) > (method.availableMinutes ?? 0) ? (
        <button type="button" className={styles.squeeze} data-squeeze disabled={busy} onClick={() => onVariant("quick")}>
          {`اضغطها — وقتك فاضل ${num(method.availableMinutes ?? 0)} دقايق`}
        </button>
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
              <span className={styles.min}>{step.minutes ? `${num(step.minutes)} د` : ""}</span>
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
      {hidden > 0 ? (
        <button type="button" className={styles.more} onClick={() => setAll(true)}>
          {`+${num(hidden)} خطوات`}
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
