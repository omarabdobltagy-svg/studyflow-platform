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
  /* السطر بيتكتب مرة واحدة: جنب أقرب عقدة جاية مقفولة. */
  const firstLockedGate = nodes.findIndex((_, i) => i > 0 && !isDone(nodes[i - 1]));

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
        /* البيل من غير رقم (§٧:٣٣): الرقم على العقدة، والكلمة على البيل. */
        const pill = peek
          ? "بكرة"
          : missed
            ? "فجوة"
            : state === "now"
              ? "قيد التنفيذ"
              : done
                ? "تم ✓"
                : "الخطة التالية";
        const gateLocked = index > 0 && !isDone(nodes[index - 1]);
        return (
          <React.Fragment key={node.id}>
            {index > 0 ? (
              /* عقدة دائرية على المسار: قفل ٨px لما تكون مقفولة، صح لما تفتح. */
              <li className={styles.gate} data-gate={gateLocked ? "locked" : "open"} aria-hidden="true">
                <span className={styles.gateNode}>
                  {gateLocked ? (
                    <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
                      <path d="M2.3 3.5V2.7a1.7 1.7 0 0 1 3.4 0v.8" fill="none" stroke="currentColor" strokeWidth="1" />
                      <rect x="1.5" y="3.4" width="5" height="3.7" rx="1.1" fill="currentColor" />
                    </svg>
                  ) : (
                    <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
                      <path d="M1.5 4.1 3.2 5.8 6.5 2.4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                {index === firstLockedGate ? (
                  <span className={styles.gateLabel}>بوابة الواجب مقفولة</span>
                ) : null}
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
              {/* المحطة النشطة: العنوان سطرين مع البيل فوق الكارت، مش بادج فوق النص. */}
              {state !== "now" ? null : (
                <span className={styles.lineNow}>
                  <span className={styles.lineNowTitle} id={`path-t-${node.id}`}>
                    <bdi>{arTitle(node.title)}</bdi>
                  </span>
                  <span className={styles.pillInline} data-state={missed ? "gap" : state}>
                    {pill}
                  </span>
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
                    headless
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
                /* محطة مطوية: سطر واحد ٤٨ — العنوان يمين والبيل على شماله،
                   والاتنين بيقفوا قبل العمود فمفيش نص تحته (§٧:٣٦). */
                <span className={styles.line}>
                  {/* <bdi> بيعزل اتجاه العنوان: عنوان لاتيني في سطر عربي
                      كان بيتقص من أول حرف. */}
                  <span className={styles.lineTitle} id={`path-t-${node.id}`}><bdi>{arTitle(node.title)}</bdi></span>
                  <span className={styles.lineMeta} id={`path-m-${node.id}`}>
                    <span className={styles.pillInline} data-state={missed ? "gap" : state}>
                      {pill}
                    </span>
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
