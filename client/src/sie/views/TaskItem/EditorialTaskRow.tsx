import React from "react";
import styles from "./EditorialTaskRow.module.css";

/**
 * A task as one line of an editorial stream.
 *
 * No card, no border, no shadow: the row is separated from the next one by a
 * hairline, and the task itself is the unit. This is the liquid-zen shape of
 * the same data the classic card shows — same fields, same handlers, different
 * frame — which is why it takes only what it renders.
 *
 * Arabic copy is allowed two lines and no more: past that a task title stops
 * being scannable and starts being a paragraph.
 */
export interface EditorialTaskRowProps {
  title: string;
  subjectLabel?: string | null;
  minutes?: number | null;
  done?: boolean;
  meta?: string | null;
  onToggle?: () => void;
  onOpen?: () => void;
}

export function EditorialTaskRow({
  title,
  subjectLabel,
  minutes,
  done = false,
  meta,
  onToggle,
  onOpen,
}: EditorialTaskRowProps) {
  const detail = [subjectLabel, typeof minutes === "number" && minutes > 0 ? `${minutes} د` : null, meta]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  return (
    <div className={styles.row} data-done={done ? "true" : "false"}>
      <button
        type="button"
        className={styles.check}
        aria-pressed={done}
        aria-label={done ? "رجّع المهمة" : "خلّصت المهمة"}
        onClick={onToggle}
      >
        <span className={styles.checkDot} aria-hidden="true" />
      </button>

      <button type="button" className={styles.body} onClick={onOpen}>
        <span className={styles.title}>{title}</span>
        {detail ? <span className={styles.meta}>{detail}</span> : null}
      </button>
    </div>
  );
}

export default EditorialTaskRow;
