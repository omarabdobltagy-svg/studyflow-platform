import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CustomEase } from "gsap/CustomEase";
import { MoreHorizontal, X } from "lucide-react";
import { Link, useLocation } from "wouter";
import type { PlanNode } from "@core/types";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { gsap } from "../../motion/motion";
import { rectFrom, type ScreenRect } from "../../motion/folderMorph";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { arDigits, arTitle } from "../../copy/ar";
import { MoreControl } from "../../shell/MoreControl";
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

/* The plan still carries the sentence the old miss flow wrote on some
   steps. It offers the student nothing to act on, so it never reaches the card:
   the reason shown is the step's own, or where the step sits in the day. */
const LEFTOVER_REASON = /جربنا المصادر المتاحة|محتاجين نعرف أنهي جزء/;

function whyNow(node: PlanNode, previous: PlanNode | undefined): string {
  const own = reasonText(node.reason).trim();
  if (own && !LEFTOVER_REASON.test(own)) return own;
  if (previous) return `بعد ما خلّصت «${previous.title}»، ده اللي بعده في مسار النهاردة.`;
  return `أول خطوة في ${node.subjectName} النهاردة.`;
}

/* The curriculum the step is drawn from, as the plan names it: the node keeps
   the lesson labels it covers. Nothing here is composed for the panel — a step
   with no labels simply shows no lesson row. */
function lessonLine(node: PlanNode): string {
  const labels = (node.lessonLabels ?? []).map((label) => label.trim()).filter(Boolean);
  if (labels.length === 0) return "";
  const shown = labels.slice(0, 2).join(" · ");
  return labels.length > 2 ? `${shown} +${arDigits(labels.length - 2)}` : shown;
}

/* A step can be one part of a longer piece: the plan says which part. */
function partLine(node: PlanNode): string {
  const part = node.partIndex;
  const total = node.partTotal;
  if (!part || !total || total < 2) return "";
  return `جزء ${arDigits(part)} من ${arDigits(total)}`;
}

/* When the plan wants it done. Today's steps say so; a step that carries a
   later date says the date instead of pretending it is due now. */
function dueLine(node: PlanNode, todayIso: string | undefined): string {
  const due = (node.dueDate ?? "").slice(0, 10);
  if (!due) return "";
  if (todayIso && due === todayIso.slice(0, 10)) return "النهاردة";
  const [year, month, day] = due.split("-").map(Number);
  if (!year || !month || !day) return "";
  return `${arDigits(day)}/${arDigits(month)}`;
}

const HINTS_KEY = "mw-pipeline-hints";

/* The card becomes the panel: one surface that grows, on a spring-like curve,
   never a second surface sliding in from the edge. */
const CARD_EASE = CustomEase.create("sie-card", "0.2,0.9,0.15,1");
const MORPH_OPEN = 0.38;
const MORPH_CLOSE = 0.32;

export function PipelineScreen() {
  const { data: snapshot } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const activeRef = useRef<HTMLLIElement | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [originRect, setOriginRect] = useState<ScreenRect | null>(null);
  const [justDone, setJustDone] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  /* One small line, not a bar: the note that tells a first-time student what
     «خلصت» does used to take 44px above the day on every visit. */
  const [hintsOpen] = useState(() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== "done";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!hintsOpen) return;
    try {
      localStorage.setItem(HINTS_KEY, "done");
    } catch {
      /* storage blocked: the line simply comes back next visit */
    }
  }, [hintsOpen]);

  const today = snapshot?.plan?.days?.[0];
  const nodes = useMemo(() => (today?.nodes ?? []) as unknown as PlanNode[], [today]);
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
  /* The dial carries the minutes, so this line carries the count: one number
     said once. */
  const statusLine = backlog && backlog.overdueCount > 0
    ? `متأخر عن الجدول: ${arSteps(backlog.overdueCount)} · ${arDigits(backlog.totalMinutes)} دقيقة`
    : remaining === 0
      ? "خلصت النهاردة — كل الخطوات ورا بعضها."
      : `فاضلك ${arSteps(remaining)}`;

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

  /* FLIP: the panel starts exactly on the card that was tapped — same width,
     same corner, same top edge — and grows into place. The body of the panel
     fades in a beat later, so the surface reads as one thing changing size
     rather than two screens swapping. */
  const morphIn = useCallback((node: HTMLDivElement | null) => {
    panelRef.current = node;
    if (!node) return;
    if (prefersReducedMotion()) {
      gsap.fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: "opacity" });
      return;
    }
    const target = node.getBoundingClientRect();
    if (!target.width || !target.height || !originRect) return;
    const sx = Math.min(1, originRect.width / target.width);
    const sy = Math.min(1, originRect.height / target.height);
    const dx = originRect.left + originRect.width - (target.left + target.width);
    const dy = originRect.top - target.top;
    gsap.set(node, { transformOrigin: "top right", borderRadius: 20 });
    gsap.fromTo(
      node,
      { x: dx, y: dy, scaleX: sx, scaleY: sy, borderRadius: 20 },
      {
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        borderRadius: 24,
        duration: MORPH_OPEN,
        ease: CARD_EASE,
        clearProps: "transform,borderRadius",
      },
    );
    const body = node.querySelectorAll<HTMLElement>("[data-morph-body]");
    if (body.length) {
      gsap.fromTo(body, { opacity: 0 }, { opacity: 1, duration: 0.24, delay: 0.1, clearProps: "opacity" });
    }
  }, [originRect]);

  /* Closing is the same move backwards: the panel shrinks back onto the card it
     came from, in the same place, before it unmounts. */
  const closePanel = useCallback(() => {
    const node = panelRef.current;
    const card = openId ? document.querySelector<HTMLElement>(`[data-card-id="${openId}"]`) : null;
    const rect = rectFrom(card);
    if (!node || !rect || prefersReducedMotion()) {
      setOpenId(null);
      return;
    }
    const target = node.getBoundingClientRect();
    const sx = Math.min(1, rect.width / target.width);
    const sy = Math.min(1, rect.height / target.height);
    const dx = rect.left + rect.width - (target.left + target.width);
    const dy = rect.top - target.top;
    gsap.to(node, {
      x: dx,
      y: dy,
      scaleX: sx,
      scaleY: sy,
      borderRadius: 20,
      duration: MORPH_CLOSE,
      ease: CARD_EASE,
      onComplete: () => setOpenId(null),
    });
  }, [openId]);

  function showToast(text: string) {
    setToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }

  async function completeStep(node: PlanNode) {
    const index = nodes.findIndex((candidate) => candidate.id === node.id);
    const next = index >= 0 ? nodes[index + 1] : undefined;
    try {
      await actions.completeNode.mutateAsync({ nodeId: node.id, actualMin: nodeMinutes(node) || undefined });
      setOpenId(null);
      setJustDone(node.id);
      window.setTimeout(() => setJustDone((current) => (current === node.id ? null : current)), 520);
      showToast(
        next
          ? `«${arTitle(node.title)}» خلصت — نزلت تحت، و«${next.title}» بقت الخطوة المفتوحة.`
          : `«${arTitle(node.title)}» خلصت — مسار النهاردة كله خلص.`,
      );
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
            <div className={styles.headBar}>
              <Link to="/" className={styles.brand} aria-label="مِحور — الصفحة الرئيسية">
                <span className={styles.brandAr}>مِحور</span>
                <span className={styles.brandSign}>MEHWAR</span>
              </Link>
              <MoreControl snapshot={snapshot} activeRoute="/" className={styles.moreChip} label="" />
            </div>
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
          {/* The same bar every screen wears: the lockup home, and the one chip
              that reaches everything the dock does not carry. */}
          <div className={styles.headBar}>
            <Link to="/" className={styles.brand} aria-label="مِحور — الصفحة الرئيسية">
              <span className={styles.brandAr}>مِحور</span>
              <span className={styles.brandSign}>MEHWAR</span>
            </Link>
            <MoreControl snapshot={snapshot} activeRoute="/" className={styles.moreChip} />
          </div>
          <div className={styles.headRow}>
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
            <span className={styles.dialUnit}>{leftMin > 0 ? "دقيقة فاضلة" : "خلصت"}</span>
          </div>
          </div>
        </header>

        {hintsOpen ? (
          <p className={styles.hint}>
            اضغط «خلصت» لما تخلص الخطوة، وهي بتنزل تحت لوحدها.
          </p>
        ) : null}

        <ol className={styles.pipe}>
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
                data-card-id={node.id}
                data-just-done={justDone === node.id ? "true" : undefined}
              >
                <div
                  className={styles.body}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`${number} — ${arTitle(node.title)}. افتح تفاصيل الخطوة`}
                  onClick={(event) => {
                    setOriginRect(rectFrom(event.currentTarget));
                    setOpenId(node.id);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOriginRect(rectFrom(event.currentTarget));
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
                  <p className={styles.stepTitle}>{arTitle(node.title)}</p>
                  {source && !uniformSource ? <p className={styles.source}>{source}</p> : null}

                  {isActive ? (
                    <>
                      <p className={styles.why}>{whyNow(node, nodes[index - 1])}</p>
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

      <Dialog.Root open={!!openNode} onOpenChange={(open) => { if (!open) closePanel(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className={styles.scrim} />
          <Dialog.Content
            ref={morphIn}
            className={styles.panel}
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              /* The panel itself takes focus, not its close button: a ring on
                 the X at the moment the card grows reads as an error. */
              event.preventDefault();
              panelRef.current?.focus();
            }}
          >
            {openNode ? (
              <>
              <div className={styles.panelBody} data-morph-body>
                <div className={styles.panelHead}>
                  <p className={styles.panelKicker}>
                    الخطوة {arDigits(openIndex + 1)} من {arDigits(nodes.length)}
                  </p>
                  <Dialog.Title className={styles.panelTitle}>{openNode.title}</Dialog.Title>
                  <p className={styles.panelMeta}>{openNode.subjectName}</p>
                  <Dialog.Close asChild>
                    <button type="button" className={styles.panelClose} aria-label="إغلاق">
                      <X size={18} strokeWidth={1.8} />
                    </button>
                  </Dialog.Close>
                </div>

                <dl className={styles.facts}>
                  <div className={styles.fact}>
                    <dt>النوع</dt>
                    <dd>{KIND_LABEL[openNode.kind] ?? "خطوة"}</dd>
                  </div>
                  {nodeMinutes(openNode) ? (
                    <div className={styles.fact}>
                      <dt>المدة</dt>
                      <dd>{minutesLabel(nodeMinutes(openNode))}</dd>
                    </div>
                  ) : null}
                  <div className={styles.fact}>
                    <dt>المصدر</dt>
                    <dd>{nodeSource(openNode) || uniformSource || "منهج الوزارة"}</dd>
                  </div>
                  {lessonLine(openNode) ? (
                    <div className={styles.fact}>
                      <dt>الدرس</dt>
                      <dd>{lessonLine(openNode)}</dd>
                    </div>
                  ) : null}
                  {partLine(openNode) ? (
                    <div className={styles.fact}>
                      <dt>الجزء</dt>
                      <dd>{partLine(openNode)}</dd>
                    </div>
                  ) : null}
                  {dueLine(openNode, snapshot?.todayIso) ? (
                    <div className={styles.fact}>
                      <dt>موعدها</dt>
                      <dd>{dueLine(openNode, snapshot?.todayIso)}</dd>
                    </div>
                  ) : null}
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

              </div>
                <div className={styles.panelFooter} data-morph-body>
                  {openIndex === activeIndex ? (
                    <button
                      type="button"
                      className={styles.done}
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
                </div>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

export default PipelineScreen;
