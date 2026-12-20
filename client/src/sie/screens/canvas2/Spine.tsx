import React, { useEffect, useRef } from "react";
import { durationAr } from "../../copy/format";
import { arDigits, arTitle } from "../../copy/ar";
import type { CanvasNode } from "./CanvasBoard";
import { Station, type BranchItem } from "./Station";
import styles from "./Spine.module.css";

function isDone(node: CanvasNode): boolean {
  return node.status === "done" || node.status === "تم";
}

/**
 * مسار النهاردة: خط رأسي واحد، والمادة كلها عقدة عليه.
 *
 * خلصت → عقدة صغيرة مطوية بعلامة صح. دلوقتي → أكبر حاجة على الشاشة، كل
 * خطواتها ظاهرة. جاية → وسط، باينة بس أهدى. الخط بينهم متصل، وعقدة «دلوقتي»
 * عليها علامة البراند عشان العين تلاقيها فورًا.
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
  centre?: boolean;
  onToggleStep?: (nodeId: string, stepId: string, done: boolean) => void;
  onChangeMethod?: (node: CanvasNode) => void;
  methodBusy?: boolean;
}) {
  const activeRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!centre) return;
    const toActive = () => activeRef.current?.scrollIntoView({ block: "start" });
    toActive();
    const timer = window.setTimeout(toActive, 260);
    return () => window.clearTimeout(timer);
  }, [activeIndex, nodes.length, centre]);

  const doneCount = nodes.filter(isDone).length;
  /* «فاضل ساعة ونص» is a claim about every open task on the screen. */
  const leftTimed = nodes.filter((n) => !isDone(n)).every((n) => n.estimateMin > 0);

  return (
    <ol className={styles.path} data-path>
      <li className={styles.summary} data-path-summary>
        <span className={styles.summaryCount}>{`${arDigits(doneCount)} من ${arDigits(nodes.length)} مواد`}</span>
        <span className={styles.summaryTime}>
          {leftTimed
            ? `فاضل ${durationAr(nodes.filter((n) => !isDone(n)).reduce((sum, n) => sum + (n.estimateMin > 0 ? n.estimateMin : 0), 0))}`
            : null}
        </span>
      </li>
      {nodes.map((node, index) => {
        const state = isDone(node) && index < activeIndex ? "done" : index === activeIndex ? "now" : "next";
        if (state === "now") {
          return (
            <li
              key={node.id}
              className={`${styles.slot} ${styles.slotActive}`}
              ref={activeRef}
              data-path-state="now"
            >
              <span className={styles.node} aria-hidden="true" />
              <Station
                node={node}
                index={index + 1}
                active
                next={false}
                onComplete={onComplete ? () => onComplete(node) : undefined}
                onMiss={onMiss ? () => onMiss(node) : undefined}
                missed={missedIds?.includes(node.id)}
                onOpen={onOpen ? () => onOpen(node) : undefined}
                branches={branches?.get(node.id)}
                onToggleStep={onToggleStep}
                onChangeMethod={onChangeMethod}
                methodBusy={methodBusy}
                afterAction={
                  index + 1 < nodes.length && nodes[index + 1].estimateMin > 0
                    ? `التالي · ${durationAr(nodes[index + 1].estimateMin)}`
                    : null
                }
              />
            </li>
          );
        }
        const method = node.method;
        return (
          <li key={node.id} className={styles.row} data-path-state={state}>
            <span className={styles.node} aria-hidden="true" />
            {state === "done" ? (
              <>
                <span className={styles.tick} aria-hidden="true">✓</span>
                <span className={styles.rowText}>
                  <span className={styles.rowTitle}>{arTitle(node.title)}</span>
                  <span className={styles.rowMeta}>{`${node.subjectName ?? ""} · خلصت`}</span>
                </span>
              </>
            ) : (
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>{arTitle(node.title)}</span>
                <span className={styles.rowMeta}>
                  {`${node.subjectName ?? ""} · ${method?.nameAr ?? "من غير طريقة"}`}
                  {method
                    ? ` · ${arDigits(method.steps.length)} خطوات${
                        (method.fullMinutes ?? node.estimateMin) > 0
                          ? ` · ${durationAr(method.fullMinutes ?? node.estimateMin)}`
                          : ""
                      }`
                    : ""}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default Spine;
