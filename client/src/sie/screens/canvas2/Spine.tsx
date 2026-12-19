import React, { useEffect, useRef } from "react";
import { arDigits } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import type { CanvasNode } from "./CanvasBoard";
import { Station } from "./Station";
import styles from "./Spine.module.css";

function isDone(node: CanvasNode): boolean {
  return node.status === "done" || node.status === "تم";
}

/**
 * One vertical line through the day. The station he is on sits in the middle of
 * the screen, the finished ones above it, the next ones below. Between every two
 * stations there is one connector that says what the hop is: done, running, or
 * how long the next one takes.
 */
export function Spine({
  nodes,
  activeIndex,
  onComplete,
  onMiss,
}: {
  nodes: CanvasNode[];
  activeIndex: number;
  onComplete?: (node: CanvasNode) => void;
  onMiss?: (node: CanvasNode) => void;
}) {
  const activeRef = useRef<HTMLDivElement>(null);

  /* on a phone the line is taller than the screen: open on the station he is on */
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "center" });
  }, [activeIndex, nodes.length]);

  const fill = nodes.length > 1 ? Math.round(((activeIndex + 0.5) / nodes.length) * 100) : 100;

  return (
    <div className={styles.spine} data-spine>
      <span className={styles.line} aria-hidden="true" />
      <span className={styles.fill} style={{ height: `${fill}%` }} data-fill={activeIndex + 1} aria-hidden="true" />
      {nodes.map((node, index) => (
        <React.Fragment key={node.id}>
          {index > 0 ? (
            <div className={styles.link} data-testid="spine-link">
              {isDone(nodes[index - 1]) ? "تم" : index === activeIndex ? "قيد التنفيذ" : `التالي · ${durationAr(Math.max(15, node.estimateMin))}`}
            </div>
          ) : null}
          <div
            className={`${styles.slot}${index === activeIndex ? ` ${styles.slotActive}` : ""}`}
            ref={index === activeIndex ? activeRef : undefined}
          >
            <Station
              node={node}
              index={index + 1}
              active={index === activeIndex}
              onComplete={onComplete ? () => onComplete(node) : undefined}
              onMiss={onMiss ? () => onMiss(node) : undefined}
            />
          </div>
        </React.Fragment>
      ))}
      <span className={styles.count} aria-hidden="true">
        {arDigits(activeIndex + 1)} / {arDigits(nodes.length)}
      </span>
    </div>
  );
}

export default Spine;
