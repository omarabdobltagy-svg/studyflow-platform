import React, { useEffect, useRef } from "react";
import { durationAr } from "../../copy/format";
import type { CanvasNode } from "./CanvasBoard";
import { Station, type BranchItem } from "./Station";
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
  missedIds,
  onOpen,
  branches,
  centre = true,
  onToggleStep,
  onVariant,
  onChangeMethod,
  methodBusy,
}: {
  nodes: CanvasNode[];
  activeIndex: number;
  onComplete?: (node: CanvasNode) => void;
  onMiss?: (node: CanvasNode) => void;
  missedIds?: string[];
  onOpen?: (node: CanvasNode) => void;
  branches?: Map<string, BranchItem[]>;
  /** Open on the station he is on. The canvas keeps its own scroll, so it does not. */
  centre?: boolean;
  onToggleStep?: (nodeId: string, stepId: string, done: boolean) => void;
  onVariant?: (nodeId: string, methodId: string, variant: "full" | "quick") => void;
  onChangeMethod?: (node: CanvasNode) => void;
  methodBusy?: boolean;
}) {
  const activeRef = useRef<HTMLDivElement>(null);

  /* on a phone the line is taller than the screen: open on the station he is on */
  useEffect(() => {
    if (!centre) return;
    const toActive = () => activeRef.current?.scrollIntoView({ block: "start" });
    toActive();
    /* a photo or a font landing after the first paint moves the line, so the
       station is centred again once the page has settled */
    const timer = window.setTimeout(toActive, 260);
    return () => window.clearTimeout(timer);
  }, [activeIndex, nodes.length, centre]);

  return (
    <div className={styles.spine} data-spine>
      {nodes.map((node, index) => (
        <React.Fragment key={node.id}>

          <div
            className={`${styles.slot}${index === activeIndex ? ` ${styles.slotActive}` : ""}`}
            style={{ animationDelay: `${index * 60}ms` }}
            ref={index === activeIndex ? activeRef : undefined}
          >
            <Station
              node={node}
              index={index + 1}
              active={index === activeIndex}
              next={index === activeIndex + 1}
              onComplete={onComplete ? () => onComplete(node) : undefined}
              onMiss={onMiss ? () => onMiss(node) : undefined}
              missed={missedIds?.includes(node.id)}
              onOpen={onOpen ? () => onOpen(node) : undefined}
              branches={branches?.get(node.id)}
              onToggleStep={onToggleStep}
              onVariant={onVariant}
              onChangeMethod={onChangeMethod}
              methodBusy={methodBusy}
              afterAction={
                index === activeIndex && index + 1 < nodes.length
                  ? isDone(node)
                    ? "تم"
                    : `التالي · ${durationAr(Math.max(15, nodes[index + 1].estimateMin))}`
                  : null
              }
            />
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

export default Spine;
