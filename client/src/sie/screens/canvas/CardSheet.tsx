import { MethodPanel } from "../canvas2/MethodPanel";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "../../motion/motion";
import type { CanvasPhoto as Photo } from "./canvasPhotos";
import { num } from "../../copy/format";
import "./CardSheet.css";

/* A canvas card, opened.
 *
 * The motion is the board's folder sheet, because a canvas that answers with a
 * pop-in reads as a picture. The shape starts where the card is, takes long
 * enough that the eye follows it, and the content arrives after the shape has
 * landed. */

export type OpenCard = {
  id: string;
  title: string;
  mark?: string;
  status: { label: string; live: boolean } | null;
  /** The lecture this step opens, when the step has one behind it. */
  record?: {
    label: string;
    teacherName: string;
    platform: string;
    durationMin: number | null;
    watchState: "opened" | "completed" | "unknown" | null;
    openedAt: string | null;
    channelUrl: string | null;
    channelLabel: string | null;
  } | null;
  photo: Photo | null;
  rows: Array<{ k: string; v: string }>;
  desc: string | null;
  tags: Array<{ text: string; pri?: boolean }>;
};

const PLATFORM_WORD: Record<string, string> = {
  youtube: "يوتيوب",
  telegram: "تليجرام",
  whatsapp: "واتساب",
  bassthalk: "بسطتهالك",
  englisawy: "انجلشاوي",
  elkaiser: "القيصر",
  other: "منصة تانية",
};
const WATCH_WORD: Record<string, string> = {
  opened: "اتفتحت (مش خلصت)",
  completed: "خلصت على المنصة",
  unknown: "مش معروف",
};

const OPEN = 0.52;
const CLOSE = 0.34;

export function CardSheet({
  card,
  from,
  onClose,
  node,
  onComplete,
  onMiss,
  pending,
  onToggleStep,
  onVariant,
  onChangeMethod,
}: {
  card: OpenCard;
  /** The card's rect at the moment it was tapped: where the shape comes from. */
  from: { x: number; y: number; w: number; h: number };
  onClose: () => void;
  /** The plan node behind the card, when the card is one. Its two actions are the
      ones he already has on the board, wired to the same state. */
  node: {
    id: string;
    estimateMin: number;
    method?: {
      methodId: string;
      nameAr: string;
      source: "ai" | "student";
      chosenAt: string;
      whyAr: string;
      confidence: "confirmed" | "probable";
      steps: { id: string; order: number; label: string; hint: string; minutes: number; done: boolean; doneAt: string | null }[];
    } | null;
  } | null;
  onComplete?: (nodeId: string, actualMin: number) => Promise<unknown> | void;
  onMiss?: (nodeId: string) => Promise<unknown> | void;
  pending?: boolean;
  onToggleStep?: (stepId: string, done: boolean) => void;
  onVariant?: (variant: "full" | "quick") => void;
  onChangeMethod?: () => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const dimRef = useRef<HTMLDivElement | null>(null);
  const closing = useRef(false);
  const [ready, setReady] = useState(false);
  const [acting, setActing] = useState<"" | "done" | "miss">("");

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const width = Math.min(560, window.innerWidth - 32);
    /* Measure the natural height at the resting width before placing it, so the
       shape starts as the card and ends as the sheet it will be. */
    panel.style.width = `${width}px`;
    const height = Math.min(window.innerHeight * 0.82, panel.scrollHeight);
    const restX = (window.innerWidth - width) / 2;
    const restY = Math.max(16, (window.innerHeight - height) / 2);
    panel.style.left = `${restX}px`;
    panel.style.top = `${restY}px`;
    panel.style.height = `${height}px`;

    const sx = Math.max(0.06, from.w / width);
    const sy = Math.max(0.06, from.h / height);
    const dx = from.x + from.w / 2 - (restX + width / 2);
    const dy = from.y + from.h / 2 - (restY + height / 2);

    setReady(true);
    if (dimRef.current) gsap.fromTo(dimRef.current, { opacity: 0 }, { opacity: 1, duration: OPEN * 0.9, ease: "power2.out" });
    if (innerRef.current) gsap.set(innerRef.current, { opacity: 0 });
    gsap.fromTo(
      panel,
      { x: dx, y: dy, scaleX: sx, scaleY: sy, opacity: 0.65 },
      {
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
        duration: OPEN,
        ease: "power3.out",
        onComplete: () => {
          panel.removeAttribute("data-travelling");
        },
      },
    );
    if (innerRef.current) {
      gsap.to(innerRef.current, { opacity: 1, duration: 0.24, delay: OPEN * 0.66, ease: "power2.out" });
    }
  }, [from]);

  const close = () => {
    const panel = panelRef.current;
    if (closing.current || !panel) return;
    closing.current = true;
    if (dimRef.current) gsap.to(dimRef.current, { opacity: 0, duration: CLOSE, ease: "power2.in" });
    gsap.to(panel, {
      opacity: 0,
      scaleX: 0.94,
      scaleY: 0.94,
      duration: CLOSE,
      ease: "power2.in",
      onComplete: onClose,
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The sheet lives on document.body, not inside the artboard: the artboard is
     scaled by a transform, and a fixed layer inside it inherits that scale and
     is clipped to it. */
  return createPortal(
    <div className="cs-layer" data-ready={ready ? "1" : undefined}>
      <div className="cs-dim" ref={dimRef} onClick={close} />
      <div className="cs-panel" id="mw-card-sheet" ref={panelRef} data-travelling="true" role="dialog" aria-modal="true" aria-label={card.title}>
        <div className="cs-inner" ref={innerRef}>
          <div className="cs-head">
            <h2>{card.title}</h2>
            <button type="button" className="cs-close" onClick={close} aria-label="أغلق">
              أغلق
            </button>
          </div>
          {card.status ? (
            <p className="cs-status">
              {card.status.live ? <span className="cs-dot" /> : null}
              {card.status.label}
            </p>
          ) : null}
          {card.photo ? (
            <figure className="cs-media">
              <img src={card.photo.src} alt={card.photo.alt} />
              <figcaption>{card.photo.caption}</figcaption>
            </figure>
          ) : null}
          {card.record ? (
            <section className="cs-record" aria-label="سجل المحاضرة">
              <p className="cs-record-head">المحاضرة</p>
              <dl className="cs-rows">
                <div>
                  <dt>المدرس</dt>
                  <dd>{card.record.teacherName}</dd>
                </div>
                <div>
                  <dt>المنصة</dt>
                  <dd>{PLATFORM_WORD[card.record.platform] ?? card.record.platform}</dd>
                </div>
                <div>
                  <dt>المدة</dt>
                  <dd>{card.record.durationMin === null ? "المنصة ما ذكرتش مدة" : `${num(card.record.durationMin)} دقيقة`}</dd>
                </div>
                <div>
                  <dt>على المنصة</dt>
                  <dd>{WATCH_WORD[card.record.watchState ?? "unknown"] ?? "مش معروف"}</dd>
                </div>
                {card.record.openedAt ? (
                  <div>
                    <dt>آخر فتح</dt>
                    <dd dir="ltr">{card.record.openedAt.slice(0, 10)}</dd>
                  </div>
                ) : null}
              </dl>
              {card.record.channelUrl ? (
                <a className="cs-channel" href={card.record.channelUrl} target="_blank" rel="noreferrer">
                  افتح قناة {card.record.teacherName}
                  {card.record.channelLabel ? ` على ${card.record.channelLabel}` : ""}
                </a>
              ) : (
                <p className="cs-record-note">قناة المدرس مش مسجّلة، فمفيش لينك يتفتح من هنا.</p>
              )}
            </section>
          ) : (
            <p className="cs-record-note">
              مفيش محاضرة مربوطة بالبند ده — الخطوة دي من الخطة، وملهاش فيديو أو ملف على المنصة.
            </p>
          )}
          <dl className="cs-rows">
            {card.rows.map((row) => (
              <div key={row.k}>
                <dt>{row.k}</dt>
                <dd>{row.v}</dd>
              </div>
            ))}
          </dl>
          {card.desc ? <p className="cs-desc">{card.desc}</p> : null}
          {node?.method ? (
            <div className="cs-method">
              <MethodPanel
                method={node.method}
                busy={pending}
                onToggle={onToggleStep}
                onVariant={onVariant}
                onChange={onChangeMethod}
              />
            </div>
          ) : null}
          {node ? (
            <div className="cs-actions">
              <button
                type="button"
                className="cs-act cs-act--primary"
                disabled={pending || acting !== ""}
                onClick={async () => {
                  setActing("done");
                  try {
                    await onComplete?.(node.id, node.estimateMin);
                  } finally {
                    /* The sheet closes on the landing: the card behind it already
                       carries the new state, so nothing has to be announced. */
                    close();
                  }
                }}
              >
                خلصت
              </button>
            </div>
          ) : null}

          {card.tags.length > 0 ? (
            <div className="cs-tags">
              {card.tags.map((tag) => (
                <span key={tag.text} className={`cs-tag${tag.pri ? " cs-tag--pri" : ""}`}>
                  {tag.text}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
