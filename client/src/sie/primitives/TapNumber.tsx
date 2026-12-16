import React, { useEffect, useRef } from "react";
import { gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./TapNumber.module.css";

export interface TapNumberProps {
  value: string | number;
  unit?: string;
  label?: string;
  size?: "compact" | "medium" | "display";
  accentColor?: boolean;
  stackUnit?: boolean;
  animateValue?: boolean;
  onClick?: () => void;
  ariaLabel: string;
}

function formatAnimatedValue(template: string, progress: number): string {
  return template.replace(/\d+(?:[.,]\d+)?/g, (token) => {
    const normalized = token.replace(",", ".");
    const target = Number.parseFloat(normalized);

    if (!Number.isFinite(target)) return token;

    const decimalPlaces = normalized.includes(".")
      ? normalized.split(".")[1].length
      : 0;

    const current = target * progress;

    return decimalPlaces > 0
      ? current.toFixed(decimalPlaces)
      : String(Math.round(current));
  });
}

export function TapNumber({
  value,
  unit,
  label,
  size = "compact",
  accentColor = false,
  stackUnit = false,
  animateValue = false,
  onClick,
  ariaLabel,
}: TapNumberProps) {
  const valueRef = useRef<HTMLSpanElement>(null);
  const textValue = String(value);

  const numClass =
    size === "display"
      ? styles.emphasized
      : size === "medium"
        ? styles.medium
        : styles.compact;

  useEffect(() => {
    const element = valueRef.current;
    if (!element) return;

    if (
      !animateValue ||
      prefersReducedMotion() ||
      !/\d/.test(textValue)
    ) {
      element.textContent = textValue;
      return;
    }

    const counter = { progress: 0 };

    element.textContent = formatAnimatedValue(textValue, 0);

    const tween = gsap.to(counter, {
      progress: 1,
      duration: 0.72,
      ease: "power2.out",
      onUpdate: () => {
        element.textContent = formatAnimatedValue(
          textValue,
          counter.progress,
        );
      },
      onComplete: () => {
        element.textContent = textValue;
      },
    });

    return () => {
      tween.kill();
    };
  }, [animateValue, textValue]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={[
        styles.tapBtn,
        stackUnit ? styles.stacked : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        ref={valueRef}
        className={`num ${numClass}`}
        style={accentColor ? { color: "var(--accent)" } : undefined}
      >
        {textValue}
      </span>

      {unit && (
        <span className={styles.unit} data-meta="true">
          {unit}
        </span>
      )}

      {label && (
        <span className={styles.unit} data-meta="true">
          {label}
        </span>
      )}
    </button>
  );
}