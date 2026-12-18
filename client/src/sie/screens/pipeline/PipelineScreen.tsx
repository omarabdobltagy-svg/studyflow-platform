import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useLocation } from "wouter";
import type { PlanNode } from "@core/types";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { arDigits } from "../../copy/ar";
import styles from "./PipelineScreen.module.css";

/**
 * The day as one pipeline: a single open step the student can act on now,
 * the steps behind it as finished strips, and the steps ahead compressed to a
 * line each. One column at every width — the same column, the same fonts and
 * the same spacing as the phone, centred — so the order never depends on the
 * breakpoint and the numbers stay attached to their step.
 *
 * Every number here is read from the plan: the minutes are the node's own
 * estimate, the remaining total is the sum of the open nodes, and the dial is
 * that same remaining time. Nothing on this screen is a placeholder.
 */

const KIND_LABEL: Record<string, string> = {
  lesson: "مشاهدة",
  review: "مراجعة",
  practice: "تمرين",
  buffer: "احتياطي",
  exam: "امتحان",
};

/* The plan is typed with `estimatedMinutes`, and the wire carries the same
   number as `estimateMin` on some nodes. One reader for both, so the header
   and the cards can never disagree about how long a step is. */
function nodeMinutes(node: PlanNode): number {
  const raw = node as PlanNode & { estimateMin?: number; minutes?: number };
  const min = raw.estimatedMinutes ?? raw.estimateMin ?? raw.minutes ?? 0;
  return typeof min === "number" && min > 0 ? Math.round(min) : 0;
}

function nodeSource(node: PlanNode): string {
  const source = (node as PlanNode & { source?: unknown }).source;
  return typeof source === "string" ? source.trim() : "";
}

function arSteps(count: number) {
  if (count === 1) return "خطوة واحدة";
  if (count === 2) return "خطوتان";
  return `${arDigits(count)} خطوات`;
}

function minutesLabel(min: number) {
  if (!min || min <= 0) return "";
  return `${arDigits(min)} دقيقة`;
}

/* The plan carries a reason as { text, ruleId, source, confidence } on the wire
   and as a plain string in the type. Render the sentence either way. */
function reasonText(reason: unknown): string {
  if (typeof reason === "string") return reason;
  if (reason && typeof reason === "object" && "text" in reason) {
    const text = (reason as { text?: unknown }).text;
    return typeof text === "string" ? text : "";
  }
  return "";
}

/* The plan still carries the sentence the old «مش فاهم» flow wrote on some
   steps. It offers the student nothing to act on, so it never reaches the card:
   the reason shown is the step's own, or where the step sits in the day. */
const LEFTOVER_REASON = /جربنا المصادر المتاحة|محتاجين نعرف أنهي جزء|مش فاهم/;

function whyNow(node: PlanNode, previous: PlanNode | undefined): string {
  const own = reasonText(node.reason).trim();
  if (own && !LEFTOVER_REASON.test(own)) return own;
  if (previous) return `بعد ما خلّصت «${previous.title}»، ده اللي بعده في مسار النهاردة.`;
  return `أول خطوة في ${node.subjectName} النهاردة.`;
}

const HINTS_KEY = "mw-pipeline-hints";

export function PipelineScreen() {
  const { data: snapshot } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const activeRef = useRef<HTMLLIElement | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hintsExpanded, setHintsExpanded] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== "done";
    } catch {
      return true;
    }
  });
  const closeHints = () => {
    setHintsOpen(false);
    try {
      localStorage.setItem(HINTS_KEY, "done");
    } catch {
      /* storage blocked: the hints simply come back next visit */
    }
  };

  const today = snapshot?.plan?.days?.[0];
  const nodes: PlanNode[] = useMemo(() => today?.nodes ?? [], [today]);
  const doneCount = nodes.filter((node) => node.status === "done").length;
  const activeIndex = nodes.findIndex((node) => node.status !== "done");
  const remaining = nodes.length - doneCount;
  /* The open steps' own estimates, added up. The dial and the header line both
     read this, so the time on the screen is one number, not two. */
  const leftMin = nodes
    .filter((node) => node.status !== "done")
    .reduce((sum, node) => sum + nodeMinutes(node), 0);
  const ratio = nodes.length ? doneCount / nodes.length : 0;
  const DIAL_R = 17;
  const DIAL_C = 2 * Math.PI * DIAL_R;

  const backlog = snapshot?.backlog;
  const statusLine = backlog && backlog.overdueCount > 0
    ? `متأخر عن الجدول: ${arSteps(backlog.overdueCount)} · ${arDigits(backlog.totalMinutes)} دقيقة`
    : remaining === 0
      ? "خلصت النهاردة — كل الخطوات ورا بعضها."
      : `فاضلك ${arSteps(remaining)}${leftMin > 0 ? ` · ${arDigits(leftMin)} دقيقة` : ""}`;

  /* «منهج الوزارة» is the source of every step the plan did not tie to a
     teacher's material. It is said once, in the header, instead of on every
     card; a step that carries its own source keeps it on the card. */
  const sources = useMemo(() => {
    const seen: string[] = [];
    nodes.forEach((node) => {
      const source = nodeSource(node);
      if (source && !seen.includes(source)) seen.push(source);
    });
    return seen;
  }, [nodes]);
  const uniformSource = sources.length === 1 ? sources[0] : sources.length === 0 ? "منهج الوزارة" : "";

  const openIndex = openId ? nodes.findIndex((node) => node.id === openId) : -1;
  const openNode = openIndex >= 0 ? nodes[openIndex] : null;

  /* The open step is the one thing to act on, so it has to be on screen: the
     first paint, and after every «خلصت», brings the step that is now open out
     from under the dock instead of leaving its button hidden there. */
  useEffect(() => {
    const el = activeRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dockTop = window.innerHeight - 116;
    if (rect.bottom > dockTop || rect.top < 0) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [activeIndex, nodes.length]);

  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
  }, []);

  function showToast(text: string) {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  async function completeStep(node: PlanNode) {
    try {
      await actions.completeNode.mutateAsync({ nodeId: node.id, actualMin: nodeMinutes(node) || undefined });
      setOpenId(null);
      showToast(`«${node.title}» خلصت — نزلت تحت، والخطوة اللي بعدها بقت مفتوحة.`);
    } catch {
      showToast("مش عارف أسجّل الخطوة دلوقتي — جرّب تاني.");
    }
  }

  if (!snapshot) {
    return <div className={styles.screen} aria-busy="true" />;
  }

  if (nodes.length === 0) {
    return (
      <div className={styles.screen}>
        <div className={styles.column}>
          <header className={styles.head}>
            <h1 className={styles.title}>مسار النهاردة</h1>
          </header>
          <p className={styles.empty}>
            مفيش خطوات النهاردة. الخطة بترتاح، وترجع بكرة بخطوة واحدة واضحة.
          </p>
          <button type="button" className={styles.tool} onClick={() => setLocation("/week")}>
            شوف خطة الأسبوع
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <div className={styles.column}>
        <header className={styles.head}>
          <div className={styles.headText}>
            <h1 className={styles.title}>مسار النهاردة</h1>
            <p className={styles.meta}>
              {today?.dayLabel ?? "النهارده"}
              <span className={styles.dot} aria-hidden="true" />
              {arSteps(nodes.length)}
              <span className={styles.dot} aria-hidden="true" />
              {arDigits(doneCount)} خلصت
            </p>
            <p className={styles.status}>{statusLine}</p>
            {uniformSource ? <p className={styles.sourceLine}>المصدر: {uniformSource}</p> : null}
          </div>
          <div
            className={styles.dial}
            role="img"
            aria-label={leftMin > 0 ? `فاضل ${arDigits(leftMin)} دقيقة من مسار النهاردة` : "مسار النهاردة خلص"}
          >
            <svg viewBox="0 0 44 44" aria-hidden="true">
              <circle className={styles.dialTrack} cx="22" cy="22" r={DIAL_R} />
              <circle
                className={styles.dialFill}
                cx="22"
                cy="22"
                r={DIAL_R}
                strokeDasharray={DIAL_C}
                strokeDashoffset={DIAL_C * (1 - ratio)}
              />
            </svg>
            <span className={styles.dialNum}>{leftMin > 0 ? arDigits(leftMin) : arDigits(doneCount)}</span>
            <span className={styles.dialUnit}>{leftMin > 0 ? "دقيقة" : "خلصت"}</span>
          </div>
        </header>

        {hintsOpen ? (
          <div className={styles.hints} role="status">
            <button
              type="button"
              className={styles.hintToggle}
              aria-expanded={hintsExpanded}
              onClick={() => setHintsExpanded((v) => !v)}
            >
              اضغط «خلصت» لما تخلص الخطوة
            </button>
            {hintsExpanded ? (
              <ul>
                <li>لما تخلص الخطوة، اضغط «خلصت» وهي بتنزل تحت لوحدها.</li>
                <li>لو عايز تغيّر ترتيب الخطوات، ده من صفحة الخطة نفسها.</li>
                <li>اللي تحت الخطوة الحالية جاي بعدها.</li>
              </ul>
            ) : null}
            <button type="button" className={styles.tool} onClick={closeHints}>تم</button>
          </div>
        ) : null}

        <ol className={styles.pipe}>
          {/* One continuous wire beside the day, so the steps read as nodes on
              a canvas rather than rows in a list. It sits in the gutter next to
              the cards, not a rail of its own, and the step numbers ride the
              cards themselves. */}
          <svg className={styles.wires} viewBox="0 0 18 1000" preserveAspectRatio="none" aria-hidden="true">
            <path d="M9 0 C 9 140, 5 300, 9 480 C 13 660, 9 830, 9 1000" />
          </svg>
          {nodes.map((node, index) => {
            const isDone = node.status === "done";
            const isActive = index === activeIndex;
            const number = arDigits(String(index + 1).padStart(2, "0"));
            const kind = KIND_LABEL[node.kind] ?? "خطوة";
            const minutes = minutesLabel(nodeMinutes(node));
            const source = nodeSource(node);

            return (
              <li
                key={node.id}
                ref={isActive ? activeRef : undefined}
                className={`${styles.step} ${isDone ? styles.stepDone : ""} ${isActive ? styles.stepActive : ""}`}
                data-state={isDone ? "done" : isActive ? "active" : "next"}
              >
                <div
                  className={styles.body}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`${number} — ${node.title}. افتح تفاصيل الخطوة`}
                  onClick={() => setOpenId(node.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOpenId(node.id);
                    }
                  }}
                >
                  <div className={styles.nodeHead}>
                    <span className={styles.num}>{number}</span>
                    <span className={styles.metaLine}>
                      <span className={styles.subject}>{node.subjectName}</span>
                      <span className={styles.sep} aria-hidden="true">·</span>
                      <span className={styles.kind}>{kind}</span>
                      {minutes ? (
                        <>
                          <span className={styles.sep} aria-hidden="true">·</span>
                          <span className={styles.minutes}>{minutes}</span>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <p className={styles.stepTitle}>{node.title}</p>
                  {source && !uniformSource ? <p className={styles.source}>{source}</p> : null}

                  {isActive ? (
                    <>
                      <p className={styles.why}>{whyNow(node, nodes[index - 1])}</p>
                      <p className={styles.next}>
                        {nodes[index + 1]
                          ? `بعدها: «${nodes[index + 1].title}»`
                          : "بعدها: مسار النهاردة يخلص، وترجع بكرة بخطوة واحدة."}
                      </p>
                      <button
                        type="button"
                        className={styles.done}
                        disabled={actions.completeNode.isPending}
                        onClick={(event) => {
                          event.stopPropagation();
                          void completeStep(node);
                        }}
                      >
                        خلصت
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        {backlog?.suggestionAr ? (
          <p className={styles.note}>{backlog.suggestionAr}</p>
        ) : null}
      </div>

      {toast ? (
        <div className={styles.toast} role="status">{toast}</div>
      ) : null}

      <Dialog.Root open={!!openNode} onOpenChange={(open) => { if (!open) setOpenId(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content className={styles.panel} aria-describedby={undefined}>
            {openNode ? (
              <>
                <div className={styles.panelHead}>
                  <p className={styles.panelKicker}>
                    الخطوة {arDigits(openIndex + 1)} من {arDigits(nodes.length)}
                  </p>
                  <Dialog.Title className={styles.panelTitle}>{openNode.title}</Dialog.Title>
                  <p className={styles.panelMeta}>
                    {openNode.subjectName}
                    <span className={styles.sep} aria-hidden="true">·</span>
                    {KIND_LABEL[openNode.kind] ?? "خطوة"}
                    {nodeMinutes(openNode) ? (
                      <>
                        <span className={styles.sep} aria-hidden="true">·</span>
                        {minutesLabel(nodeMinutes(openNode))}
                      </>
                    ) : null}
                  </p>
                  <Dialog.Close asChild>
                    <button type="button" className={styles.panelClose} aria-label="إغلاق">
                      <X size={18} strokeWidth={1.8} />
                    </button>
                  </Dialog.Close>
                </div>

                <dl className={styles.facts}>
                  <div className={styles.fact}>
                    <dt>المصدر</dt>
                    <dd>{nodeSource(openNode) || uniformSource || "منهج الوزارة"}</dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>ليه دلوقتي</dt>
                    <dd>{whyNow(openNode, nodes[openIndex - 1])}</dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>بعدها</dt>
                    <dd>
                      {nodes[openIndex + 1]
                        ? nodes[openIndex + 1].title
                        : "مسار النهاردة يخلص، وترجع بكرة بخطوة واحدة."}
                    </dd>
                  </div>
                  <div className={styles.fact}>
                    <dt>الحالة</dt>
                    <dd>
                      {openNode.status === "done"
                        ? "خلصت"
                        : openIndex === activeIndex
                          ? "مفتوحة دلوقتي"
                          : "لسه ما بدأتش"}
                    </dd>
                  </div>
                </dl>

                {openIndex === activeIndex ? (
                  <button
                    type="button"
                    className={`${styles.done} ${styles.panelAction}`}
                    disabled={actions.completeNode.isPending}
                    onClick={() => void completeStep(openNode)}
                  >
                    خلصت
                  </button>
                ) : (
                  <p className={styles.panelFoot}>
                    {openNode.status === "done"
                      ? "الخطوة دي خلصت — مفيش حاجة مطلوبة منك فيها."
                      : "الخطوة دي مش مفتوحة دلوقتي. خلّص اللي قبلها وهي اللي هتفتح."}
                  </p>
                )}
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

export default PipelineScreen;
