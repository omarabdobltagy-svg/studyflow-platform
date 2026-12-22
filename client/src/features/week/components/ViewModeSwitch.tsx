import React from "react";
import type { WeekViewMode } from "../domain/types";
import styles from "./ViewModeSwitch.module.css";

const OPTIONS: readonly { value: WeekViewMode; label: string }[] = [
  { value: "week", label: "أسبوع" },
  { value: "month", label: "شهر" },
];

export function ViewModeSwitch({
  value,
  onChange,
}: {
  value: WeekViewMode;
  onChange: (next: WeekViewMode) => void;
}) {
  return (
    <div
      className={styles.switch}
      role="radiogroup"
      aria-label="تبديل العرض بين الأسبوع والشهر"
      data-mode={value}
      data-view-switch="true"
    >
      <span className={styles.thumb} aria-hidden="true" />
      {OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={styles.option}
            onClick={() => {
              if (!selected) onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
