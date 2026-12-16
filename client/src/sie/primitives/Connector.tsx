import React from "react";
import styles from "./Connector.module.css";

export const Connector = React.forwardRef<HTMLDivElement, { label?: string }>(function Connector(
  { label },
  ref,
) {
  return (
    <div
      ref={ref}
      className={[styles.wrap, label ? styles.withLabel : ""].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <div className={styles.line} />
      <span className={`${styles.port} ${styles.portTop}`} />
      <span className={`${styles.port} ${styles.portBottom}`} />
      {label && (
        <span className={`num ${styles.pill}`} data-meta="true">
          {label}
        </span>
      )}
    </div>
  );
});
