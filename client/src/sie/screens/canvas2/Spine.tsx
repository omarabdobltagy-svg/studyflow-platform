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
 * خريطة النهاردة: عمود واحد على اليمين، وعقد مرقّمة ٣٢×٣٢ مركزها على العمود.
 * العقدة النشطة بس بتفتح كارت، والباقي سطر واحد ٤٨px. خطوات المذاكرة ساتلايتس
 * ١١٠×٧٢ على وصلات منحنية. الأرقام كلها من الـspec: عمود عند ٣٤٦، عقدة ٣٢،
 * المسافة بين المراكز ٩٦، الكارت ٣٢٠.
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
  todayIso = "",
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
  todayIso?: string;
}) {
  const activeRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!centre) return;
    const toActive = () => activeRef.current?.scrollIntoView({ block: "start" });
    toActive();
    const timer = window.setTimeout(toActive, 260);
    return () => window.clearTimeout(timer);
  }, [activeIndex, nodes.length, centre]);

  return (
    <ol
      className={styles.map}
      data-path
      role="tree"
      aria-label="خطة النهاردة"
      aria-orientation="vertical"
    >
      {nodes.map((node, index) => {
        const done = isDone(node);
        const missed = missedIds?.includes(node.id) ?? false;
        const state = done && index < activeIndex ? "done" : index === activeIndex ? "now" : "next";
        const peek = Boolean(node.dueDate && todayIso && node.dueDate > todayIso);
        const steps = node.method?.steps ?? [];
        const stepsDone = steps.filter((step) => step.done).length;
        const num = arDigits(index + 1);
        const pill = peek
          ? `${num}- بكرة`
          : missed
            ? `${num}- فجوة`
            : state === "now"
              ? `${num}- قيد التنفيذ`
              : done
                ? `${num}- تم ✓`
                : `${num}- الخطة التالية`;
        const gateLocked = index > 0 && !isDone(nodes[index - 1]);
        return (
          <React.Fragment key={node.id}>
            {index > 0 ? (
              <li className={styles.gate} data-gate={gateLocked ? "locked" : "open"} aria-hidden="true">
                <span className={styles.gateDiamond} />
                <span className={styles.gateLabel}>
                  {gateLocked ? "بوابة الواجب مقفولة" : "بوابة الواجب مفتوحة"}
                </span>
              </li>
            ) : null}
            <li
              className={styles.station}
              data-state={state}
              data-peek={peek ? "true" : undefined}
              ref={state === "now" ? activeRef : undefined}
              data-path-state={state}
              role="treeitem"
              aria-level={1}
              aria-posinset={index + 1}
              aria-setsize={nodes.length}
              aria-expanded={state === "now" ? true : undefined}
              aria-labelledby={`path-t-${node.id}`}
              aria-describedby={`path-m-${node.id}`}
            >
              <span className={styles.node} aria-hidden="true">{done && state !== "now" ? "✓" : num}</span>
              {state !== "now" ? null : (
                <span className={styles.pill} data-state={missed ? "gap" : state}>
                  {pill}
                </span>
              )}
              {state === "now" ? (
                <div className={styles.cardSlot}>
                  <svg className={styles.wire} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                    <path d="M0 20 C 18 20, 22 6, 40 6" />
                  </svg>
                  <Station
                    node={node}
                    index={index + 1}
                    active
                    next={false}
                    onComplete={onComplete ? () => onComplete(node) : undefined}
                    onMiss={onMiss ? () => onMiss(node) : undefined}
                    missed={missed}
                    onOpen={onOpen ? () => onOpen(node) : undefined}
                    branches={branches?.get(node.id)}
                    onToggleStep={onToggleStep}
                    onChangeMethod={onChangeMethod}
                    methodBusy={methodBusy}
                    afterAction={null}
                  />
                  {steps.length > 0 ? (
                    <ul className={styles.sats} data-satellites role="group" aria-label="خطوات المذاكرة">
                      {steps.slice(0, 4).map((step) => (
                        <li key={step.id} className={styles.sat} data-done={step.done ? "true" : undefined}>
                          <span className={styles.satDot} aria-hidden="true" />
                          <span className={styles.satTitle}>{step.label}</span>
                          <span className={styles.satCount}>
                            {step.done ? "تم ✓" : step.minutes > 0 ? durationAr(step.minutes) : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <span className={styles.line}>
                  <span className={styles.lineTitle} id={`path-t-${node.id}`}>{arTitle(node.title)}</span>
                  <span className={styles.lineMeta} id={`path-m-${node.id}`}>
                    <span className={styles.pillInline} data-state={missed ? "gap" : state}>
                      {pill}
                    </span>
                    {node.subjectName ?? ""}
                  </span>
                </span>
              )}
            </li>
          </React.Fragment>
        );
      })}
      <li className={styles.summary} data-path-summary>
        {`${arDigits(nodes.filter(isDone).length)} من ${arDigits(nodes.length)} مهام`}
      </li>
    </ol>
  );
}

export default Spine;
