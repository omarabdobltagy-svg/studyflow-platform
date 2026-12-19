import React from "react";
import { arDigits } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import type { CanvasNode } from "./CanvasBoard";
import styles from "./Station.module.css";

const KIND_WORD: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

function kindWord(node: CanvasNode): string {
  if (node.kind && KIND_WORD[node.kind]) return KIND_WORD[node.kind];
  return "درس";
}

/**
 * One station on the line. It carries its number, its title and its duration.
 * Only the station he is on carries the two actions; every other station is a
 * label on the line, not a card with controls.
 */
export function Station({
  node,
  index,
  active,
  onComplete,
  onMiss,
}: {
  node: CanvasNode;
  index: number;
  active?: boolean;
  onComplete?: () => void;
  onMiss?: () => void;
}) {
  const done = node.status === "done" || node.status === "تم";
  return (
    <article
      className={`${styles.station}${active ? ` ${styles.active}` : ""}${done ? ` ${styles.done}` : ""}`}
      data-testid="station"
      data-station={active ? "active" : undefined}
    >
      <span className={styles.num} data-num aria-hidden="true">
        {arDigits(index)}
      </span>
      {active ? (
        <>
          <span className={styles.meta}>
            <span>{node.subjectName}</span>
            <span>{kindWord(node)}</span>
            <span>{durationAr(Math.max(15, node.estimateMin))}</span>
          </span>
          <h2 className={styles.title}>{node.title}</h2>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onComplete}>
              خلصت
            </button>
            <button type="button" className={styles.ghost} onClick={onMiss}>
              مش فاهم
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className={styles.smallTitle}>{node.title}</h3>
          <span className={styles.smallMeta}>{durationAr(Math.max(15, node.estimateMin))}</span>
        </>
      )}
    </article>
  );
}

export default Station;
