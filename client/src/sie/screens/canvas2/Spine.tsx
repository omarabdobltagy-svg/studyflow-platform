import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { durationAr, tasksAr } from "../../copy/format";
import { arDigits, arTitle } from "../../copy/ar";
import { isolateLatin } from "../../copy/bidi";
import type { CanvasNode } from "./CanvasBoard";
import { Station, type BranchItem } from "./Station";
import { elbowPath } from "./pathLayout";
import { useStudySteps } from "../../core/studySteps";
import styles from "./Spine.module.css";
import { knownMinutesOf } from "../../core/estimate";

/* «واجب النظري — محاضرة 6 · 45 درجة»: الرقم اللي بعد «·» كان بيلزق في رقم
   المحاضرة، فـ«٦ · ٤٥» بتتقري «٦٠٥». بنفصل الدرجة ونرسمها بنص أصغر. */
function splitMarks(title: string): { head: string; marks: string } {
  const m = /^(.*?)\s*[·•]\s*(\d+(?:[.,]\d+)?)\s*درجة\s*$/.exec(title);
  return m ? { head: m[1], marks: `${m[2]} درجة` } : { head: title, marks: "" };
}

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
  /* أوقات البدء على الخط: من دلوقتي (مقرّبة لـ٥ دقايق) + تقدير كل محطة.
     رقم محسوب من بيانات الخطة، مش رقم مكتوب. */
  const startTimes = React.useMemo(() => {
    const base = new Date();
    base.setSeconds(0, 0);
    base.setMinutes(Math.ceil(base.getMinutes() / 5) * 5);
    let cursor = base.getTime();
    return nodes.map((node) => {
      const at = cursor;
      cursor += Math.max(0, knownMinutesOf(node)) * 60_000;
      return at;
    });
  }, [nodes]);
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  /* خطوات الدرس المولّدة من نصه: بتوصل من الكاش فورًا، وبتتولّد لو مش موجودة. */
  const activeNode = nodes[activeIndex] ?? null;
  /* السبب بيجي مع الخطوات: الخطوات المولّدة، أو ليه اللي معروض مؤقت.
     العقدة نفسها بتتبعت كمان، عشان السيرفر يختار الطريقة بالوقت ونوع الدرس. */
  const { steps: lessonSteps, generating, fallbackReason } = useStudySteps(activeNode, true);
  /* التابلت: البلاطات على شمال الكارت، والوصلات منحنية من حافة الكارت. */
  const slotRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const satsRef = useRef<HTMLUListElement>(null);
  /* فرع التابلت: elbow من بادج المحطة النشطة لريل رأسي، والبلاطات بتتعلّق منه. */
  const [branch, setBranch] = useState<{
    lead: string; rail: string; stubs: string[];
    railX: number; railTop: number; railBottom: number; fadeStart: number;
    dots: { y: number; state: string }[]; tileLeft: number;
  } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const slot = slotRef.current?.getBoundingClientRect();
      const list = satsRef.current;
      const badge = document.querySelector('[data-path] > li[data-state="now"] span[class*="node"]');
      if (!slot || !list || list.children.length === 0 || !badge) {
        setBranch((prev) => (prev ? null : prev));
        return;
      }
      /* على الموبايل مفيش بلاطات ولا فرع، وعلى المسرح الواسع البلاطات في شبكة
         على جنبين الكارت: الاتنين مش محتاجين ريل ولا stubs. الفرع ده للتابلت بس. */
      if (window.innerWidth < 700 || window.innerWidth >= 1024) {
        setBranch((prev) => (prev ? null : prev));
        return;
      }
      const b = badge.getBoundingClientRect();
      const spineX = b.left + b.width / 2 - slot.left;
      const badgeY = b.top + b.height / 2 - slot.top;
      const railX = spineX + 26;
      /* البلاطة على بُعد ١٢px من الريل بالظبط — الـstub ١٢px. */
      const tileLeft = railX + 12;
      const tiles = [...list.children].map((el) => el.getBoundingClientRect());
      const centers = tiles.map((r) => r.top - slot.top + r.height / 2);
      const railTop = badgeY;
      const railBottom = Math.max(...centers);
      setBranch({
        /* elbow واحد من البادج لليمين لحد الريل. */
        lead: `M ${spineX},${badgeY} L ${railX},${badgeY}`,
        rail: `M ${railX},${railTop} L ${railX},${railBottom}`,
        stubs: centers.map((y) => `M ${railX},${y} L ${tileLeft},${y}`),
        railX, railTop, railBottom,
        /* التلاشي على آخر ٣٠px بس. */
        fadeStart: Math.max(0, 1 - 30 / Math.max(1, railBottom - railTop)),
        dots: centers.map((y, i) => ({
          y,
          state: list.children[i]?.getAttribute("data-state") ?? "later",
        })),
        tileLeft,
      });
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
    /* على المسرح الواسع الكارت بيتمركز في نص الخانة: لو اتظبط على الحرف كان
       نصّه السفلي بيدخل تحت الـdock. بنحرّك رأسياً بس — `scrollIntoView` في RTL
       بيزحّ أفقياً كمان، وده اللي ودّى الكارت لـx = −٢٦٢. */
    const toActive = () => {
      const el = activeRef.current;
      if (!el) return;
      /* الموبايل: نحرّك أقرب حاوية سكرول بس. `scrollIntoView` كان بيحرّك
         الصفحة نفسها — الهيدر (٣٤١px على ٣٦٠) كان بيطلع كله برة الشاشة عند
         التحميل (scrollY = ٣٤١) والعنوان ما كانش بيبان. */
      let sc: HTMLElement | null = el.parentElement;
      while (sc) {
        const cs = getComputedStyle(sc);
        if (sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(cs.overflowY)) break;
        sc = sc.parentElement;
      }
      if (!sc) return;
      const r = el.getBoundingClientRect();
      const sr = sc.getBoundingClientRect();
      sc.scrollTop += r.top - sr.top - (sr.height - r.height) / 2;
      sc.scrollLeft = 0;
    };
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
      {/* تدرّج وصلات البلاطات: مرة واحدة للصفحة كلها. */}
      <svg className={styles.wireDefs} aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="mw-wire-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.9" />
            <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.06" />
          </linearGradient>
        </defs>
      </svg>
      {nodes.map((node, index) => {
        const done = isDone(node);
        const missed = missedIds?.includes(node.id) ?? false;
        const state = done && index < activeIndex ? "done" : index === activeIndex ? "now" : "next";
        const peek = Boolean(node.dueDate && todayIso && node.dueDate > todayIso);
        /* المولّدة من نص الدرس أولاً؛ القالب لو مفيش. */
        const templateSteps = node.method?.steps ?? [];
        const steps =
          state === "now" && lessonSteps && lessonSteps.length
            ? lessonSteps.map((step) => ({
                id: step.id,
                label: step.label,
                minutes: step.minutes,
                done: false,
                hint: step.hint,
                doneAt: null,
                order: step.order,
              }))
            : templateSteps;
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
                <span className={styles.gateTime}>{clock(startTimes[index] ?? Date.now())}</span>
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
                <div className={styles.cardSlot} ref={slotRef} data-card>
                  <svg className={styles.wire} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                    <path d="M0 20 C 18 20, 22 6, 40 6" />
                  </svg>
                  <div
                    className={styles.cardBody}
                    ref={cardRef}
                    tabIndex={0}
                    role="group"
                    aria-label={node.title}
                  >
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
                  {branch ? (
                    <>
                      {/* فرع المحطة النشطة: elbow + ريل رأسي + stub لكل بلاطة. */}
                      <svg className={styles.fans} aria-hidden="true">
                        <defs>
                          <linearGradient
                            id="spine-rail-fade"
                            gradientUnits="userSpaceOnUse"
                            x1={branch.railX}
                            y1={branch.railTop}
                            x2={branch.railX}
                            y2={branch.railBottom}
                          >
                            <stop offset="0%" stopColor="var(--ink-muted)" stopOpacity="0.9" />
                            <stop offset={`${branch.fadeStart * 100}%`} stopColor="var(--ink-muted)" stopOpacity="0.75" />
                            <stop offset="100%" stopColor="var(--ink-muted)" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path className={styles.branchLead} d={branch.lead} />
                        <path className={styles.rail} d={branch.rail} stroke="url(#spine-rail-fade)" />
                        {branch.stubs.map((d, i) => (
                          <path key={i} className={styles.stub} d={d} />
                        ))}
                      </svg>
                      {branch.dots.map((dot, i) => (
                        <span
                          key={`d${i}`}
                          className={styles.railDot}
                          data-state={dot.state}
                          style={{ left: branch.railX - 4, top: dot.y - 4 }}
                          aria-hidden="true"
                        />
                      ))}
                    </>
                  ) : null}
                  {state === "now" && generating && !lessonSteps ? (
                    <ul className={styles.sats} data-satellites data-generating="true" aria-busy="true" aria-label="بنجهّز خطوات الدرس">
                      {/* التوليد بياخد ثواني: الكارت لازم يقول إن فيه حاجة بتحصل،
                          مش يسيب مكان الخطوات فاضي. */}
                      <li className={styles.satsPending}>بنجهّز خطوات الدرس من نصه…</li>
                      {[0, 1, 2].map((row) => (
                        <li key={row} className={styles.sat} data-skeleton="true">
                          <span className={styles.satTitle} />
                          <span className={styles.satCount} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {/* السبب اللي كان بيفضل في السيرفر: الشاشة كانت بتعرض القالب
                      كأنه خطوات الدرس من غير ما تقول إنه مؤقت ولا ليه. */}
                  {state === "now" && !generating && fallbackReason ? (
                    <ul className={styles.sats} data-satellites data-fallback="true" aria-label="حالة خطوات الدرس">
                      <li className={styles.satsPending}>{fallbackReason}</li>
                    </ul>
                  ) : null}
                  {steps.length > 0 ? (
                    <ul
                      className={styles.sats}
                      data-satellites
                      role="group"
                      aria-label="خطوات المذاكرة"
                      ref={satsRef}
                      /* البلاطات بتتعلّق من الريل: موضعها من القياس، مش من عرض الخانة. */
                      style={branch ? { left: branch.tileLeft } : undefined}
                    >
                      {steps.slice(0, 4).map((step, si) => (
                        <li
                          key={step.id}
                          className={styles.sat}
                          data-done={step.done ? "true" : undefined}
                          data-state={step.done ? "done" : step.id === currentStepId ? "now" : "later"}
                        >
                          {/* الوصلة للكارت: منحنى بيتوهّج، بيفتح لفوق للبلاطة
                              العليا ولفوق للّي تحتها. */}
                          <svg className={styles.satWire} viewBox="0 0 44 22" aria-hidden="true" focusable="false">
                            <path d={si < 2 ? "M0 11 C 15 11 24 5 44 5" : "M0 11 C 15 11 24 17 44 17"} />
                          </svg>
                          {/* الرقم جوه النقطة: البلاطة تقرا كخطوة في سلسلة،
                              مش سطرين نص ملزوقين. */}
                          <span className={styles.satDot} aria-hidden="true">
                            {step.done ? "✓" : arDigits(step.order ?? si + 1)}
                          </span>
                          {/* كل مقطع لاتيني جوه التعليمة معزول: «SECTION A:
                              Social Reflection» كان بيتقري مرتين وبترتيب غلط. */}
                          <span className={styles.satTitle}>{isolateLatin(step.label)}</span>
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
                  {(() => {
                    const parts = splitMarks(node.title ?? "");
                    return (
                      <span className={styles.lineTitle} id={`path-t-${node.id}`}>
                        <bdi>{arTitle(parts.head)}</bdi>
                        {parts.marks ? (
                          <span className={styles.lineMarks}>{arTitle(parts.marks)}</span>
                        ) : null}
                      </span>
                    );
                  })()}
                </span>
              )}
            </li>
          </React.Fragment>
        );
      })}
      <li className={styles.summary} data-path-summary>
        {`${arDigits(nodes.filter(isDone).length)} من ${tasksAr(nodes.length)}`}
      </li>
    </ol>
  );
}

export default Spine;
