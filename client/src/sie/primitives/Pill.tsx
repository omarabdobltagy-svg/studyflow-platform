import React from "react";
import styles from "./Pill.module.css";

export interface PillProps {
  children: React.ReactNode;
  variant?: "default" | "strong" | "dashed" | "accent";
  marker?: "none" | "wine" | "accent";
  meta?: boolean;
  className?: string;
}

export function Pill({
  children,
  variant = "default",
  marker = "none",
  meta = true,
  className = "",
}: PillProps) {
  return (
    <span
      data-meta={meta ? "true" : undefined}
      className={[
        styles.pill,
        variant === "strong" ? styles.strong : "",
        variant === "dashed" ? styles.dashed : "",
        variant === "accent" ? styles.accentSolid : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {marker === "wine" && <span className={styles.markerDot} aria-hidden="true" />}
      {marker === "accent" && <span className={styles.accentDot} aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
