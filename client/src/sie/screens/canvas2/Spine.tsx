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
  todayIso = "",
}: {
  nodes: CanvasNode[];
  todayIso?: string;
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
          {/* «فاضل» لوحدها من غير رقم بتبان كلمة سايبة على الشاشة: السطر
              بيتكتب بس لما يبقى فيه وقت فعلي. */}
          {(() => {
            const leftMin = nodes
              .filter((n) => !isDone(n))
              .reduce((sum, n) => sum + (n.estimateMin > 0 ? n.estimateMin : 0), 0);
            return leftTimed && leftMin > 0 ? `فاضل ${durationAr(leftMin)}` : null;
          })()}
        </span>
      </li>
      {nodes.map((node, index) => {
        const done = isDone(node);
        const state = done && index < activeIndex ? "done" : index === activeIndex ? "now" : "next";
        const missed = missedIds?.includes(node.id) ?? false;
        const steps = node.method?.steps ?? [];
        const stepsDone = steps.filter((step) => step.done).length;
        /* البيل بيقول حالة العقدة بكلمة واحدة من الحالات اللي المحرك بيعرفها.
           مفيش ساعة على العقدة في الداتا، فمفيش وقت مخترع. */
        const peek = Boolean(node.dueDate && todayIso && node.dueDate > todayIso);
        const pill = peek
          ? `${arDigits(index + 1)}- بكرة`
          : missed
          ? `${arDigits(index + 1)}- فجوة`
          : state === "now"
            ? `${arDigits(index + 1)}- قيد التنفيذ`
            : done
              ? `${arDigits(index + 1)}- تم ✓`
              : `${arDigits(index + 1)}- الخطة التالية`;
        const when = peek ? "بكرة" : done ? "تم" : state === "now" ? "قيد التنفيذ" : "التالي";
        const pillState = missed ? "gap" : done ? "done" : state === "now" ? "now" : "next";
        const whenTail =
          node.estimateMin > 0 && !done ? ` · ${durationAr(node.estimateMin)}` : "";
        const gateLocked = index > 0 && !isDone(nodes[index - 1]);
        return (
          <React.Fragment key={node.id}>
            {index > 0 ? (
              <li
                className={`${styles.gate}${gateLocked ? " " + styles.gateLocked : ""}`}
                data-gate={gateLocked ? "locked" : "open"}
                aria-hidden="true"
              >
                <span className={styles.gateDiamond} />
                <span className={styles.gateLabel}>
                  {gateLocked ? "بوابة الواجب · مقفولة" : "بوابة الواجب · مفتوحة"}
                </span>
              </li>
            ) : null}
            <li
              className={`${styles.slot} ${state === "now" ? styles.slotActive : styles.row} ${styles["st-" + state]}`}
              ref={state === "now" ? activeRef : undefined}
              data-path-state={state}
            >
              <span className={styles.timeLabel}>
                {when}
                {whenTail}
              </span>
              <span className={styles.node} aria-hidden="true">
                {done && state !== "now" ? "✓" : arDigits(index + 1)}
              </span>
              <span className={styles.pill} data-state={pillState}>
                {pill}
              </span>
              {state === "now" ? (
                <>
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
                    <ul className={styles.satGrid} data-satellites>
                      {steps.map((step) => (
                        <li key={step.id} className={styles.sat} data-done={step.done ? "true" : undefined}>
                          <span className={styles.satWire} aria-hidden="true" />
                          <span className={styles.satTitle}>{step.label}</span>
                          <span className={styles.satCount}>
                            {step.done ? "تم ✓" : step.minutes > 0 ? durationAr(step.minutes) : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {steps.length > 0 ? (
                    <p className={styles.satMeta} data-sat-meta>
                      {`${arDigits(stepsDone)} من ${arDigits(steps.length)} خطوات خلصت`}
                    </p>
                  ) : null}
                </>
              ) : (
                <span className={styles.rowText}>
                  <span className={styles.rowTitle}>{arTitle(node.title)}</span>
                  <span className={styles.rowMeta}>
                    {`${node.subjectName ?? ""}${done ? " · مكتمل" : node.method?.nameAr ? ` · ${node.method.nameAr}` : ""}`}
                  </span>
                </span>
              )}
            </li>
          </React.Fragment>
        );
      })}
    </ol>
  );
}

export default Spine;
