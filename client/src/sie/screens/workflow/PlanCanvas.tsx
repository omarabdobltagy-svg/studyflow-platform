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
import styles from "./PlanCanvas.module.css";

export type CanvasNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  kind?: string;
};

type Placed = {
  node: CanvasNode;
  x: number;
  y: number;
  w: number;
  h: number;
};

type Wire = {
  id: string;
  d: string;
  mid: { x: number; y: number };
  done: boolean;
  live: boolean;
  label: string;
};

const ICONS = [Languages, Sigma, BookOpen, Braces, FlaskConical, Globe2, Calculator];

function iconFor(subject: string, index: number) {
  const Icon = ICONS[index % ICONS.length];
  return <Icon size={18} strokeWidth={1.6} aria-hidden="true" />;
}

function arSteps(count: number) {
  if (count === 1) return "خطوة واحدة";
  if (count === 2) return "خطوتان";
  return `${count} خطوات`;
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
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [zoom, setZoom] = useState(1);

  const columns = useMemo(() => {
    const map = new Map<string, CanvasNode[]>();
    for (const node of nodes) {
      const list = map.get(node.subjectName) ?? [];
      list.push(node);
      map.set(node.subjectName, list);
    }
    return Array.from(map.entries()).map(([subject, list], idx) => ({ subject, list, idx }));
  }, [nodes]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const measure = () => {
      const rect = board.getBoundingClientRect();
      const cards = Array.from(board.querySelectorAll<HTMLElement>("[data-canvas-node]"));
      const boardRect = rect;
      setSize({ w: rect.width, h: rect.height });
      setPlaced(
        cards.map((card) => {
          const r = card.getBoundingClientRect();
          return {
            node: nodeById.get(card.dataset.canvasNode ?? "") ?? {
              id: card.dataset.canvasNode ?? "",
              title: "",
              subjectName: "",
              estimateMin: 0,
              status: "",
            },
            x: r.left - boardRect.left,
            y: r.top - boardRect.top,
            w: r.width,
            h: r.height,
          };
        }),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [nodes, zoom, nodeById]);

  const wires = useMemo<Wire[]>(() => {
    if (placed.length < 2) return [];
    const out: Wire[] = [];
    for (let i = 0; i < placed.length - 1; i += 1) {
      const a = placed[i];
      const b = placed[i + 1];
      // Same row: the two cards overlap vertically, whatever their exact tops.
      const horizontal = b.y < a.y + a.h && a.y < b.y + b.h;
      let d: string;
      let mid: { x: number; y: number };
      if (horizontal) {
        const goingLeft = b.x < a.x;
        const fromX = goingLeft ? a.x : a.x + a.w;
        const toX = goingLeft ? b.x + b.w : b.x;
        const y = a.y + a.h / 2;
        const bend = Math.max(28, Math.abs(fromX - toX) / 2);
        const dir = goingLeft ? -1 : 1;
        d = `M ${fromX} ${y} C ${fromX + bend * dir} ${y}, ${toX - bend * dir} ${y}, ${toX} ${y}`;
        mid = { x: (fromX + toX) / 2, y: y - 16 };
      } else {
        const x = a.x + a.w / 2;
        const fromY = a.y + a.h;
        const toY = b.y;
        const bend = Math.max(24, Math.abs(toY - fromY) / 2);
        d = `M ${x} ${fromY} C ${x} ${fromY + bend}, ${x} ${toY - bend}, ${x} ${toY}`;
        mid = { x: x + 34, y: (fromY + toY) / 2 };
      }
      out.push({ id: `wire_${i}`, d, mid, done: a.node.status === "done", live: a.node.id === activeId, label: `${i + 1}` });
    }
    return out;
  }, [placed, activeId]);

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
      <header className={styles.head}>
        <div className={styles.headLeft}>
          <span className={styles.headTitle}>مسار النهاردة</span>
          <span className={styles.headMeta}>
            {arSteps(nodes.length)}
            <span className={styles.branchDot} aria-hidden="true" />
            {columns.length === 1 ? "مادة واحدة" : `${columns.length} مواد`}
          </span>
        </div>
        <div className={styles.zoom} role="group" aria-label="تكبير اللوحة">
          <button type="button" aria-label="تصغير" onClick={() => setZoom((z) => Math.max(0.7, Math.round((z - 0.1) * 10) / 10))}>
            <Minus size={15} strokeWidth={2} />
          </button>
          <button type="button" aria-label="تكبير" onClick={() => setZoom((z) => Math.min(1.3, Math.round((z + 0.1) * 10) / 10))}>
            <Plus size={15} strokeWidth={2} />
          </button>
          <button type="button" aria-label="ملاءمة" onClick={() => setZoom(1)}>
            <Maximize2 size={15} strokeWidth={2} />
          </button>
        </div>
      </header>

      <div className={styles.board} ref={boardRef} style={{ ["--zoom" as string]: String(zoom) }}>
        <div className={styles.boardInner}>
          <svg className={styles.wires} width={size.w} height={size.h} aria-hidden="true">
            {wires.map((wire) => (
              <g key={wire.id}>
                <path d={wire.d} className={[styles.wireGlow, wire.done ? styles.wireDone : "", wire.live ? styles.wireLive : ""].filter(Boolean).join(" ")} />
                <path d={wire.d} data-canvas-path className={[styles.wire, wire.done ? styles.wireDone : "", wire.live ? styles.wireLive : ""].filter(Boolean).join(" ")} />
                <circle cx={wire.mid.x} cy={wire.mid.y + 14} r={3} className={styles.port} />
              </g>
            ))}
          </svg>

          {wires.map((wire) => (
            <span
              key={`label_${wire.id}`}
              className={styles.edgeLabel}
              style={{ insetInlineStart: wire.mid.x, insetBlockStart: wire.mid.y }}
              aria-hidden="true"
            >
              {wire.label}
            </span>
          ))}

          <div className={styles.flow}>
            <span className={styles.rootChip} aria-hidden="true">
              <span className={styles.rootDot} />
              خطة النهاردة
            </span>
            <span className={styles.flowJoint} aria-hidden="true" />
            {nodes.map((node, index) => {
              const isDone = node.status === "done";
              const isLive = node.id === activeId;
              const showSubject = index === 0 || nodes[index - 1].subjectName !== node.subjectName;
              return (
                <React.Fragment key={node.id}>
                  {index > 0 && <span className={styles.flowJoint} aria-hidden="true" />}
                  <div className={styles.step}>
                    {showSubject && <span className={styles.columnTitle}>{node.subjectName}</span>}
                    <button
                      type="button"
                      data-canvas-node={node.id}
                      className={[styles.node, isDone ? styles.nodeDone : "", isLive ? styles.nodeLive : ""].filter(Boolean).join(" ")}
                      onClick={() => onOpen(node.id)}
                    >
                      <span className={styles.nodeStack} aria-hidden="true" />
                      <span className={styles.nodeBody}>
                        <span className={styles.nodeIcon}>{iconFor(node.subjectName, index)}</span>
                        <span className={styles.nodeText}>
                          <span className={styles.nodeTitle}>{node.title}</span>
                          <span className={styles.nodeSub}>
                            {node.kind === "review" ? "مراجعة" : node.kind === "exam" ? "امتحان" : "درس"}
                            {clock ? ` · ${node.estimateMin} د` : ""}
                          </span>
                        </span>
                        {isDone && (
                          <span className={styles.tick} aria-hidden="true">
                            <Check size={13} strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <span className={styles.portDot} aria-hidden="true" />
                    </button>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export default PlanCanvas;
