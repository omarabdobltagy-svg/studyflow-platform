import React from "react";
import styles from "./DotGrid.module.css";

export function DotGrid({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={[styles.gridBg, className].filter(Boolean).join(" ")}>{children}</div>;
}
