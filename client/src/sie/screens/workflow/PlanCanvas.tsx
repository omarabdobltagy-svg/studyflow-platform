import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Minus, Plus, Maximize2 } from "lucide-react";
import {
  BookOpen,
  Braces,
  Calculator,
  FlaskConical,
  Globe2,
  Languages,
  Sigma,
} from "lucide-react";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { showsClock } from "../week/planClock";
import type { PlanMode } from "@core/types";
import { cardFactsFor, cardKindLabel, cardKindOf } from "./cardFacts";
import { arDigits } from "../../copy/ar";
import { CARD_MIN_H, canvasEdges, layoutCanvas, type CanvasEdge } from "./canvasLayout";
import styles from "./PlanCanvas.module.css";

export type CanvasNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  kind?: string;
  lessonLabels?: string[];
  source?: { label: string; teacherName?: string; platform?: string } | null;
  reasonText?: string;
};

type Edge = CanvasEdge & { done: boolean; live: boolean; label: string };

const ICONS = [Languages, Sigma, BookOpen, Braces, FlaskConical, Globe2, Calculator];

function iconFor(subject: string, index: number) {
  const Icon = ICONS[index % ICONS.length];
  return <Icon size={18} strokeWidth={1.6} aria-hidden="true" />;
}

function arSteps(count: number) {
  if (count === 1) return "خطوة واحدة";
  if (count === 2) return "خطوتان";
  return `${arDigits(count)} خطوات`;
}

/**
 * The day as a node canvas, in the Quam language: a dotted board, node cards
 * grouped by subject, and glowing wires that carry the step count. Positions
 * come from the real layout, so the same board holds at 390, 768 and 1440.
 */
export function PlanCanvas({
  nodes,
  onOpen,
  ariaLabel,
  mode,
  activeId,
}: {
  nodes: CanvasNode[];
  onOpen: (id: string) => void;
  ariaLabel: string;
  mode?: PlanMode;
  activeId?: string;
}) {
  const clock = showsClock(mode);
  const boardRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);

  const [boardW, setBoardW] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measureWidth = () => {
      const cs = getComputedStyle(board);
      const pad = parseFloat(cs.paddingInlineStart || "0") + parseFloat(cs.paddingInlineEnd || "0");
      setBoardW(Math.max(0, Math.round(board.clientWidth - pad)));
    };
    measureWidth();
    const ro = new ResizeObserver(measureWidth);
    ro.observe(board);
    window.addEventListener("resize", measureWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measureWidth);
    };
  }, []);

  // A card's height depends only on its width, so heights settle after the first
  // paint and the grid positions follow from them.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const next: Record<string, number> = {};
    board.querySelectorAll<HTMLElement>("[data-canvas-node]").forEach((el) => {
      const id = el.dataset.canvasNode;
      if (id) next[id] = el.offsetHeight;
    });
    setHeights((prev) => {
      const ids = Object.keys(next);
      if (ids.length !== Object.keys(prev).length) return next;
      return ids.every((id) => Math.abs((prev[id] ?? 0) - next[id]) < 1) ? prev : next;
    });
  }, [boardW, nodes, zoom, openId]);

  const layout = useMemo(() => layoutCanvas(nodes, heights, boardW), [nodes, heights, boardW]);

  useEffect(() => {
    if (!openId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  // Opening a card is the folder opening: the card takes the light, then its
  // four blocks come out one after another. Closing is instant, so nothing is
  // ever left half-shut.
  useEffect(() => {
    const board = boardRef.current;
    if (!board || !openId || prefersReducedMotion()) return;
    const node = board.querySelector<HTMLElement>(`[data-canvas-node="${openId}"]`);
    if (!node) return;
    const detail = node.querySelector<HTMLElement>("[data-detail]");
    const items = detail ? Array.from(detail.querySelectorAll<HTMLElement>("[data-detail-item]")) : [];
    const tl = gsap.timeline();
    tl.fromTo(node, { scale: 0.986 }, { scale: 1, duration: 0.34, ease: "power3.out", clearProps: "transform" });
    if (items.length) {
      tl.fromTo(
        items,
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.36, stagger: 0.05, ease: "power3.out", clearProps: "transform,opacity" },
        0.02,
      );
    }
    return () => {
      tl.kill();
      gsap.set([node, ...items], { clearProps: "transform,opacity" });
    };
  }, [openId]);

  const edges = useMemo<Edge[]>(
    () =>
      canvasEdges(nodes, layout).map((edge) => ({
        ...edge,
        done: nodes[edge.index].status === "done",
        live: nodes[edge.index].id === activeId,
        label: `خطوة ${arDigits(edge.index + 2)}`,
      })),
    [nodes, layout, activeId],
  );

  useEffect(() => {
    const board = boardRef.current;
    if (!board || prefersReducedMotion()) return;
    const cards = board.querySelectorAll<HTMLElement>("[data-canvas-node]");
    const paths = board.querySelectorAll<SVGPathElement>("[data-canvas-path]");
    const tl = gsap.timeline();
    tl.fromTo(cards, { y: 18, opacity: 0, filter: "blur(8px)" }, { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.55, stagger: 0.06, ease: "power3.out", clearProps: "filter,transform" });
    if (paths.length) {
      paths.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
      });
      tl.to(paths, { strokeDashoffset: 0, duration: 0.8, stagger: 0.05, ease: "power2.out" }, 0.1);
    }
    return () => {
      tl.kill();
    };
  }, [nodes.length]);

  if (nodes.length === 0) return null;

  return (
    <section className={styles.canvas} aria-label={ariaLabel}>
      <header className={styles.head} data-sweep="true">
        <div className={styles.headLeft}>
          <span className={styles.headTitle}>مسار النهاردة</span>
          <span className={styles.headMeta}>
            {arSteps(nodes.length)}
            <span className={styles.branchDot} aria-hidden="true" />
            {new Set(nodes.map((n) => n.subjectName)).size === 1
              ? "مادة واحدة"
              : `${arDigits(new Set(nodes.map((n) => n.subjectName)).size)} مواد`}
          </span>
        </div>
        <div className={styles.zoom} role="group" aria-label="تكبير اللوحة">
          <button type="button" aria-label="تصغير" title="تصغير" onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.1) * 10) / 10))}>
            <Minus size={15} strokeWidth={2} />
          </button>
          <button type="button" aria-label="تكبير" title="تكبير" onClick={() => setZoom((z) => Math.min(1.3, Math.round((z + 0.1) * 10) / 10))}>
            <Plus size={15} strokeWidth={2} />
          </button>
          <button type="button" className={styles.zoomLabel} aria-label="ملاءمة اللوحة" title="ملاءمة اللوحة" onClick={() => setZoom(1)}>
            <Maximize2 size={15} strokeWidth={2} />
            <span>ملاءمة</span>
          </button>
        </div>
      </header>

      <div className={styles.board} ref={boardRef} style={{ ["--zoom" as string]: String(zoom) }}>
        <div className={styles.boardInner} style={{ height: layout.height }}>
          <svg className={styles.wires} width={layout.width} height={layout.height} aria-hidden="true">
            <defs>
              <marker id="mehwar-edge-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
              </marker>
            </defs>
            {edges.map((edge) => (
              <g key={edge.id}>
                <path
                  d={edge.d}
                  data-canvas-path
                  className={[styles.wire, edge.done ? styles.wireDone : "", edge.live ? styles.wireLive : ""].filter(Boolean).join(" ")}
                  markerEnd="url(#mehwar-edge-arrow)"
                />
                <circle cx={edge.start.x} cy={edge.start.y} r={4} className={styles.portOut} />
                <circle cx={edge.end.x} cy={edge.end.y} r={4} className={styles.portIn} />
              </g>
            ))}
          </svg>

          {edges.map((edge) => (
            <span
              key={`label_${edge.id}`}
              className={styles.edgeLabel}
              style={{ left: edge.mid.x, top: edge.mid.y }}
              aria-hidden="true"
            >
              {edge.label}
            </span>
          ))}

          {nodes.map((node, index) => {
            const box = layout.pos.get(node.id);
            if (!box) return null;
            const isDone = node.status === "done";
            const isLive = node.id === activeId;
            const isOpen = openId === node.id;
            const kind = cardKindOf(node.kind);
            const facts = cardFactsFor(node.subjectName, [...(node.lessonLabels ?? []), node.title]);
            const toggle = () => setOpenId(isOpen ? null : node.id);
            return (
              <div key={node.id} className={styles.card} style={{ left: box.x, top: box.y, width: box.w }}>
                <div
                  role="button"
                  tabIndex={0}
                  data-canvas-node={node.id}
                  data-open={isOpen ? "true" : "false"}
                  aria-expanded={isOpen}
                  aria-label={node.title}
                  className={[styles.node, isDone ? styles.nodeDone : "", isLive ? styles.nodeLive : "", isOpen ? styles.nodeOpen : ""].filter(Boolean).join(" ")}
                  onClick={toggle}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggle();
                    }
                  }}
                >
                  <span className={styles.nodeStack} aria-hidden="true" />
                  <div className={styles.nodeBody}>
                    <div className={styles.nodeHead}>
                      <span className={styles.nodeText}>
                        <span className={styles.nodeTitle}>{arDigits(node.title)}</span>
                        <span className={styles.nodeSub}>
                          {node.subjectName} · {cardKindLabel(kind)}
                          {clock ? ` · ${arDigits(node.estimateMin)} د` : ""}
                        </span>
                      </span>
                      {isDone && (
                        <span className={styles.tick} aria-hidden="true">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    {/* The card carries its own information: what the step is,
                        which subject, and where it came from, before anything
                        is opened. */}
                    <dl className={styles.nodeFacts}>
                      <div className={styles.factRow}>
                        <dt>الخطوة</dt>
                        <dd>{cardKindLabel(kind)}</dd>
                      </div>
                      <div className={styles.factRow}>
                        <dt>المادة</dt>
                        <dd>{node.subjectName}</dd>
                      </div>
                      <div className={styles.factRow}>
                        <dt>المصدر</dt>
                        <dd>{arDigits(node.source?.label ?? "مفيش مصدر مسجّل للخطوة دي")}</dd>
                      </div>
                    </dl>

                    <p className={styles.nodeBodyText}>
                      {arDigits(
                        clock
                          ? node.reasonText ??
                              (node.lessonLabels && node.lessonLabels.length > 0
                                ? node.lessonLabels.join(" · ")
                                : "خطوة في خطة النهاردة، من غير تفاصيل زيادة في المصدر.")
                          : (node.lessonLabels && node.lessonLabels.length > 0
                              ? node.lessonLabels.join(" · ")
                              : "خطوة في خطة النهاردة، من غير تفاصيل زيادة في المصدر."),
                      )}
                    </p>

                    <div className={styles.nodeFoot}>
                      <span className={styles.nodeChip}>
                        {node.status === "done" ? "خلصت" : node.status === "active" ? "متاح دلوقتي" : "لسه"}
                      </span>
                    </div>

                    {isOpen && (
                      <div className={styles.nodeDetail} data-detail="true">
                        <div className={styles.detailRow} data-detail-item="true">
                          <span className={styles.detailLabel}>الكارت دي بتاعة إيه</span>
                          <span className={styles.detailValue}>{arDigits(node.title)}</span>
                          {node.lessonLabels && node.lessonLabels.length > 0 && (
                            <span className={styles.detailNote}>{node.lessonLabels.join(" · ")}</span>
                          )}
                        </div>
                        <div className={styles.detailRow} data-detail-item="true">
                          <span className={styles.detailLabel}>تبع مادة إيه</span>
                          <span className={styles.detailValue}>{node.subjectName}</span>
                          <span className={styles.detailNote}>
                            {facts.branch ? `فرع: ${facts.branch}` : "الفرع مش محمّل في الفهرس"}
                          </span>
                        </div>
                        <div className={styles.detailRow} data-detail-item="true">
                          <span className={styles.detailLabel}>محاضرة ولا مراجعة</span>
                          <span className={styles.detailValue}>{cardKindLabel(kind)}</span>
                          <span className={styles.detailNote}>
                            {kind === "review"
                              ? "جلسة مراجعة على دروس اتشافت قبل كده"
                              : kind === "exam"
                                ? "مرتبطة بامتحان"
                                : kind === "lecture"
                                  ? "شرح جديد"
                                  : "خطوة في الخطة"}
                          </span>
                        </div>
                        <div className={styles.detailRow} data-detail-item="true">
                          <span className={styles.detailLabel}>المصدر</span>
                          <span className={styles.detailValue}>{node.source?.label ?? "مفيش مصدر مسجّل للخطوة دي"}</span>
                          <span className={styles.detailNote}>
                            {[node.source?.teacherName, node.source?.platform].filter(Boolean).join(" · ")}
                          </span>
                          {facts.provenance && <span className={styles.provenance}>{facts.provenance}</span>}
                        </div>
                        <div className={styles.detailFoot} data-detail-item="true">
                          <span className={styles.detailChip}>{clock ? `${arDigits(node.estimateMin)} دقيقة` : "بدون وقت"}</span>
                          <span className={styles.detailChip}>
                            {node.status === "done" ? "خلصت" : node.status === "active" ? "متاح دلوقتي" : "لسه"}
                          </span>
                        </div>
                        {node.lessonLabels && node.lessonLabels.length > 0 && (
                          <div className={styles.folderBox} data-folder="true">
                            <button
                              type="button"
                              className={`${styles.folderBtn} ${folderId === node.id ? styles.folderBtnOpen : ""}`}
                              aria-expanded={folderId === node.id}
                              onClick={(event) => {
                                event.stopPropagation();
                                setFolderId(folderId === node.id ? null : node.id);
                              }}
                            >
                              <span className={styles.folderIcon} aria-hidden="true">
                                <span className={styles.folderLid} />
                                <span className={styles.folderBody} />
                              </span>
                              <span>{folderId === node.id ? "اقفل المجلد" : "افتح مجلد الدروس"}</span>
                            </button>
                            {folderId === node.id && (
                              <div className={styles.folderPanel} data-folder-panel="true">
                                {node.lessonLabels.slice(0, 8).map((label, itemIndex) => (
                                  <span
                                    key={`${label}_${itemIndex}`}
                                    className={styles.folderItem}
                                    style={{ ["--i" as string]: String(itemIndex) } as React.CSSProperties}
                                  >
                                    {arDigits(label)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {node.reasonText && clock && <p className={styles.detailReason}>{arDigits(node.reasonText)}</p>}
                        <span className={styles.detailClose} aria-hidden="true">اضغط تاني عشان تقفل</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default PlanCanvas;
