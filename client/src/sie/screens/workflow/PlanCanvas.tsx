import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import styles from "./PlanCanvas.module.css";

export type CanvasNode = {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  kind?: string;
};

function arPlural(count: number, one: string, two: string, many: string) {
  if (count === 1) return one;
  if (count === 2) return two;
  return `${count} ${many}`;
}

type Branch = {
  key: string;
  title: string;
  nodes: CanvasNode[];
  done: number;
  minutes: number;
};

/**
 * The plan as a branching canvas: one spine for the day, a branch per subject,
 * and a curve from the spine to every piece of work. Paths are measured from
 * the real layout, so the same component branches on a phone and on a desktop.
 */
export function PlanCanvas({
  nodes,
  onOpen,
  ariaLabel,
}: {
  nodes: CanvasNode[];
  onOpen: (id: string) => void;
  ariaLabel: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const spineRef = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<Array<{ id: string; d: string; done: boolean; live: boolean }>>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const branches = useMemo<Branch[]>(() => {
    const map = new Map<string, Branch>();
    for (const node of nodes) {
      const key = node.subjectName;
      if (!map.has(key)) map.set(key, { key, title: key, nodes: [], done: 0, minutes: 0 });
      const branch = map.get(key)!;
      branch.nodes.push(node);
      branch.minutes += node.estimateMin;
      if (node.status === "done") branch.done += 1;
    }
    return Array.from(map.values());
  }, [nodes]);

  const totalMinutes = useMemo(() => nodes.reduce((sum, node) => sum + node.estimateMin, 0), [nodes]);

  const liveId = useMemo(() => {
    const open = nodes.find((node) => node.status !== "done");
    return open ? open.id : null;
  }, [nodes]);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const spine = spineRef.current;
    if (!wrap || !spine) return;

    const measure = () => {
      const wrapRect = wrap.getBoundingClientRect();
      const spineRect = spine.getBoundingClientRect();
      const spineX = spineRect.left - wrapRect.left + spineRect.width / 2;
      const next: Array<{ id: string; d: string; done: boolean; live: boolean }> = [];
      const cards = Array.from(wrap.querySelectorAll<HTMLElement>("[data-canvas-node]"));
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const x = rect.left - wrapRect.left + (rect.left > spineRect.left ? 0 : rect.width);
        const y = rect.top - wrapRect.top + 26;
        const startX = spineX;
        const startY = rect.top - wrapRect.top - 8;
        const midX = (startX + x) / 2;
        const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${y}, ${x} ${y}`;
        const id = card.dataset.canvasNode || "";
        const node = nodes.find((item) => item.id === id);
        next.push({ id, d, done: node?.status === "done", live: id === liveId });
      }
      setSize({ w: wrapRect.width, h: wrapRect.height });
      setPaths(next);
    };

    measure();
    const observer = new ResizeObserver(() => measure());
    observer.observe(wrap);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [nodes, liveId]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || prefersReducedMotion()) return;
    const cards = wrap.querySelectorAll<HTMLElement>("[data-canvas-node]");
    const paths = wrap.querySelectorAll<SVGPathElement>("[data-canvas-path]");
    const tl = gsap.timeline();
    tl.fromTo(cards, { y: 16, opacity: 0.35 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: "power3.out" });
    if (paths.length) {
      paths.forEach((path) => {
        const length = path.getTotalLength();
        gsap.set(path, { strokeDasharray: length, strokeDashoffset: length });
      });
      tl.to(paths, { strokeDashoffset: 0, duration: 0.7, stagger: 0.04, ease: "power2.out" }, 0.15);
    }
    return () => {
      tl.kill();
    };
  }, [paths.length]);

  if (nodes.length === 0) return null;

  return (
    <section className={styles.canvas} aria-label={ariaLabel} ref={wrapRef}>
      <header className={styles.head}>
        <span className={styles.headTitle}>مسار النهاردة</span>
        <span className={styles.headMeta}>
          {arPlural(branches.length, "فرع واحد", "فرعان", "فروع")}
          <span className={styles.branchDot} aria-hidden="true" />
          {arPlural(nodes.length, "خطوة واحدة", "خطوتان", "خطوات")}
          <span className={styles.branchDot} aria-hidden="true" />
          <span className="num">{totalMinutes}</span> دقيقة
        </span>
      </header>
      <svg className={styles.wires} width={size.w} height={size.h} aria-hidden="true">
        {paths.map((path) => (
          <path
            key={path.id}
            data-canvas-path
            d={path.d}
            className={[styles.wire, path.done ? styles.wireDone : "", path.live ? styles.wireLive : ""]
              .filter(Boolean)
              .join(" ")}
          />
        ))}
      </svg>

      <div className={styles.spine} ref={spineRef} aria-hidden="true">
        <span className={styles.spineCap} />
        <span className={styles.spineLine} />
      </div>

      <div className={styles.branches}>
        {branches.map((branch) => (
          <div key={branch.key} className={styles.branch}>
            <header className={styles.branchHead}>
              <span className={styles.branchTitle}>{branch.title}</span>
              <span className={styles.branchMeta}>
                <span className="num">{branch.done}/{branch.nodes.length}</span>
                <span className={styles.branchDot} aria-hidden="true" />
                <span className="num">{branch.minutes}</span>
                <span className={styles.branchUnit}>د</span>
              </span>
            </header>
            <div className={styles.branchNodes}>
              {branch.nodes.map((node) => {
                const isDone = node.status === "done";
                const isLive = node.id === liveId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    data-canvas-node={node.id}
                    className={[styles.node, isDone ? styles.nodeDone : "", isLive ? styles.nodeLive : ""]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => onOpen(node.id)}
                  >
                    <span className={styles.nodeTop}>
                      <span className={styles.nodeTitle}>{node.title}</span>
                      {isDone && <Check size={14} strokeWidth={2.4} aria-hidden="true" />}
                    </span>
                    <span className={styles.nodeMeta}>
                      <span className="num">{node.estimateMin}</span>
                      <span className={styles.nodeUnit}>دقيقة</span>
                      {isLive && <span className={styles.liveDot} aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default PlanCanvas;
