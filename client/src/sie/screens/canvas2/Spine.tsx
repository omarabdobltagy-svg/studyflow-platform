import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { durationAr } from "../../copy/format";
import { arDigits, arTitle } from "../../copy/ar";
import type { CanvasNode } from "./CanvasBoard";
import { Station, type BranchItem } from "./Station";
import { elbowPath } from "./pathLayout";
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
  /* التابلت: البلاطات على شمال الكارت، والوصلات منحنية من حافة الكارت. */
  const slotRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const satsRef = useRef<HTMLUListElement>(null);
  const [fans, setFans] = useState<{ d: string; x1: number; y1: number; x2: number; y2: number }[]>([]);

  useLayoutEffect(() => {
    const measure = () => {
      const slot = slotRef.current?.getBoundingClientRect();
      const card = cardRef.current?.getBoundingClientRect();
      const list = satsRef.current;
      if (!slot || !card || !list || list.children.length === 0) {
        setFans((prev) => (prev.length ? [] : prev));
        return;
      }
      /* على الموبايل مفيش بلاطات ولا وصلات: المسار المتفرّع هو اللي بيرسم. */
      if (window.innerWidth < 700) {
        setFans((prev) => (prev.length ? [] : prev));
        return;
      }
      /* العمود نفسه: مركز البادج النشط — الوصلة بتبدأ منه وبتقف عنده. */
      const node = document.querySelector('[data-path] > li[data-state="now"] span[class*="node"]');
      const nodeRect = node?.getBoundingClientRect();
      const spineX = nodeRect ? nodeRect.left + nodeRect.width / 2 - slot.left : card.right - slot.left;
      const next = [...list.children].map((el) => {
        const r = el.getBoundingClientRect();
        const top = r.top - slot.top;
        const bottom = top + r.height;
        /* نقطة البداية على العمود، جوه شريط البلاطة — مش نقطة واحدة للكل. */
        const startY = Math.min(Math.max(card.top - slot.top + card.height / 2, top + 6), bottom - 6);
        const from = { x: spineX, y: startY };
        const to = { x: r.left - slot.left, y: top + r.height / 2 };
        return { d: elbowPath(from, to), x1: from.x, y1: from.y, x2: to.x, y2: to.y };
      });
      setFans(next);
    };
    measure();
    /* القياس الأول بيسبق استقرار الخطوط: نعيده بعد أول frame وبعد تحميل الخط. */
    const raf = requestAnimationFrame(measure);
    const later = window.setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(later);
      window.removeEventListener("resize", measure);
    };
  }, [activeIndex, nodes.length]);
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
        /* الخطوة اللي هو فيها: أول واحدة لسه ما خلصتش. */
        const currentStepId = steps.find((step) => !step.done)?.id;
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
                  {/* قاعدة واحدة لكل محطة: البيل سطر لوحده فوق العنوان، يمين. */}
                  <span className={styles.pillInline} data-state={missed ? "gap" : state}>
                    {pill}
                  </span>
                  <span className={styles.lineNowTitle} id={`path-t-${node.id}`}>
                    <bdi>{arTitle(node.title)}</bdi>
                  </span>
                </span>
              )}
              {state === "now" ? (
                <div className={styles.cardSlot} ref={slotRef}>
                  <svg className={styles.wire} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                    <path d="M0 20 C 18 20, 22 6, 40 6" />
                  </svg>
                  <div className={styles.cardBody} ref={cardRef}>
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
                  </div>
                  {fans.length > 0 ? (
                    /* وصلات منحنية: كاملة عند الكارت، شفافة عند البلاطة. */
                    <svg className={styles.fans} aria-hidden="true">
                      <defs>
                        {fans.map((f, i) => (
                          <linearGradient
                            key={`g${i}`}
                            id={`spine-fan-${i}`}
                            gradientUnits="userSpaceOnUse"
                            x1={f.x1}
                            y1={f.y1}
                            x2={f.x2}
                            y2={f.y2}
                          >
                            <stop offset="0%" stopColor="var(--accent-line)" stopOpacity="1" />
                            <stop offset="62%" stopColor="var(--accent-line)" stopOpacity="0.75" />
                            <stop offset="100%" stopColor="var(--accent-line)" stopOpacity="0" />
                          </linearGradient>
                        ))}
                      </defs>
                      {fans.map((f, i) => (
                        <path key={i} d={f.d} stroke={`url(#spine-fan-${i})`} />
                      ))}
                    </svg>
                  ) : null}
                  {steps.length > 0 ? (
                    <ul className={styles.sats} data-satellites role="group" aria-label="خطوات المذاكرة" ref={satsRef}>
                      {steps.slice(0, 4).map((step) => (
                        <li
                          key={step.id}
                          className={styles.sat}
                          data-done={step.done ? "true" : undefined}
                          data-state={step.done ? "done" : step.id === currentStepId ? "now" : "later"}
                        >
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
                  {/* قاعدة واحدة: البيل سطر لوحده فوق العنوان، يمين، ١٠px. */}
                  <span className={styles.lineMeta} id={`path-m-${node.id}`}>
                    <span className={styles.pillInline} data-state={missed ? "gap" : state}>
                      {pill}
                    </span>
                  </span>
                  <span className={styles.lineTitle} id={`path-t-${node.id}`}><bdi>{arTitle(node.title)}</bdi></span>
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
