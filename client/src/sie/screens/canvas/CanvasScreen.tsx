import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  FileText,
  Layers,
  Maximize2,
  Minus,
  PenLine,
  Plus,
  Send,
  Share2,
  Sparkles,
  StickyNote,
  Type,
  ZoomIn,
} from "lucide-react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { useLocation } from "wouter";
import { num } from "../../copy/format";
import { useBootstrap } from "../../core/hooks";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { AppShell } from "../../shell/AppShell";
import styles from "./CanvasScreen.module.css";

type Node = CoreBootstrapSnapshot["plan"]["days"][number]["nodes"][number];

type BeamState = "active" | "normal" | "neutral";
type Side = "t" | "b" | "l" | "r";

type Card = {
  id: string;
  label: string;
  title: string;
  rows: Array<{ key: string; value: string }>;
  body: string;
  tags: string[];
  state: BeamState;
  art: "plan" | "doc" | "chart" | "camera";
  x: number;
  y: number;
  w: number;
  h: number;
  labelBelow?: string;
};

/** Designed coordinates in a 640 x 700 plane: two columns, staggered, not an even grid. */
const SLOTS = [
  { x: 348, y: 8, w: 288, h: 306 },
  { x: 2, y: 40, w: 276, h: 286 },
  { x: 344, y: 364, w: 292, h: 328 },
  { x: 6, y: 390, w: 282, h: 302 },
];

/** Which card feeds which, and from which edge, so the beams read as a tree. */
const LINKS: Array<{ a: number; b: number; sa: Side; sb: Side }> = [
  { a: 0, b: 1, sa: "l", sb: "r" },
  { a: 0, b: 2, sa: "b", sb: "t" },
  { a: 1, b: 3, sa: "b", sb: "t" },
];

const KIND_LABEL: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
  practice: "تدريب",
  buffer: "احتياطي",
  exam: "امتحان",
};

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/** A point on a card edge, so a beam leaves one card and enters the next. */
function anchor(card: { x: number; y: number; w: number; h: number }, side: Side, t = 0.5) {
  if (side === "l") return { x: card.x, y: card.y + card.h * t, axis: "h" as const };
  if (side === "r") return { x: card.x + card.w, y: card.y + card.h * t, axis: "h" as const };
  if (side === "t") return { x: card.x + card.w * t, y: card.y, axis: "v" as const };
  return { x: card.x + card.w * t, y: card.y + card.h, axis: "v" as const };
}

/** A bundle of three parallel wires that move together. */
function bundle(from: { x: number; y: number; axis: "h" | "v" }, to: { x: number; y: number; axis: "h" | "v" }): string[] {
  const horizontal = from.axis === "h";
  return [-2.6, 0, 2.6].map((offset) => {
    if (horizontal) {
      const mid = (from.x + to.x) / 2;
      return `M ${from.x} ${from.y} C ${mid} ${from.y + offset}, ${mid} ${to.y + offset}, ${to.x} ${to.y}`;
    }
    const mid = (from.y + to.y) / 2;
    return `M ${from.x} ${from.y} C ${from.x + offset} ${mid}, ${to.x + offset} ${mid}, ${to.x} ${to.y}`;
  });
}

export function CanvasScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const phone = useMedia("(max-width: 600px)");

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<{ x: number; y: number; px: number; py: number } | null>(null);
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>("progress");

  const today = snapshot?.plan.days[0];
  const tomorrow = snapshot?.plan.days[1];
  const coverage = useMemo(() => {
    const rows = snapshot?.progress.bySubject ?? [];
    const covered = rows.reduce((sum, row) => sum + row.coveredLessons, 0);
    const total = rows.reduce((sum, row) => sum + row.totalLessons, 0);
    return { covered, total, pct: total > 0 ? Math.round((covered / total) * 100) : 0, rows };
  }, [snapshot?.progress.bySubject]);

  const cards: Card[] = useMemo(() => {
    const out: Card[] = [];
    const todayNodes: Node[] = today?.nodes ?? [];
    const tomorrowNodes: Node[] = tomorrow?.nodes ?? [];
    const programme = snapshot?.progress.programLectures ?? null;
    const nearestExam = snapshot?.exams[0] ?? null;

    const push = (card: Omit<Card, "x" | "y" | "w" | "h">) => {
      const slot = SLOTS[out.length];
      if (!slot) return;
      out.push({ ...card, ...slot });
    };

    todayNodes.forEach((node, index) => {
      push({
        id: node.id,
        label: node.status === "done" ? "خلصت" : index === 0 ? "قيد التنفيذ" : "الجاي",
        title: node.title,
        rows: [
          { key: "Info", value: node.subjectName },
          { key: "Type", value: KIND_LABEL[node.kind] ?? "خطوة" },
          { key: "Status", value: node.status === "done" ? "خلصت" : "مفتوح" },
        ],
        body: node.reason?.text ?? "خطوة من خطة النهاردة، مرتبة على اللي فاضل من المنهج.",
        tags: [node.subjectName, KIND_LABEL[node.kind] ?? "خطوة"],
        state: index === 0 && node.status !== "done" ? "active" : "normal",
        art: node.kind === "review" ? "chart" : "plan",
      });
    });

    tomorrowNodes.slice(0, 2).forEach((node) => {
      push({
        id: node.id,
        label: "بكرة",
        title: node.title,
        rows: [
          { key: "Info", value: node.subjectName },
          { key: "Type", value: KIND_LABEL[node.kind] ?? "خطوة" },
          { key: "Status", value: "مجدول" },
        ],
        body: "الخطوة اللي بعد النهاردة، جاهزة لو خلصت بدري.",
        tags: [node.subjectName, "بكرة"],
        state: "normal",
        art: "doc",
        labelBelow: node.subjectName,
      });
    });

    if (programme && programme.total > 0) {
      push({
        id: "programme",
        label: "المنصة",
        title: "محاضرات البرمجة",
        rows: [
          { key: "Info", value: "برمجتهالك" },
          { key: "Type", value: "محاضرات 5 لـ10" },
          { key: "Status", value: `${num(programme.done)} من ${num(programme.total)}` },
        ],
        body: "عناصر على المنصة، مش دروس من فهرس المنهج، عشان كده مش داخلة في نسبة التغطية.",
        tags: ["برمجة", "منصة"],
        state: programme.done === 0 ? "normal" : "neutral",
        art: "camera",
        labelBelow: "برمجتهالك",
      });
    }

    if (nearestExam) {
      push({
        id: nearestExam.id,
        label: nearestExam.origin === "expected" ? "متوقع" : "مؤكد",
        title: `امتحان ${nearestExam.subjectName}`,
        rows: [
          { key: "Info", value: nearestExam.dateLabel },
          { key: "Type", value: nearestExam.origin === "expected" ? "توقع" : "مؤكد" },
          { key: "Status", value: `${num(nearestExam.lessonsInScope.length)} دروس` },
        ],
        body: nearestExam.hasExactDate
          ? "الميعاد ده جاي من مصدره، والدروس اللي جواه ظاهرة على الكارت."
          : "الميعاد تقريبي، ومش داخل في أوزان الأولويات لحد ما يتأكد.",
        tags: ["امتحان", nearestExam.origin === "expected" ? "متوقع" : "مؤكد"],
        state: "neutral",
        art: "chart",
      });
    }

    return out;
  }, [today?.nodes, tomorrow?.nodes, snapshot?.progress.programLectures, snapshot?.exams]);

  const week = (snapshot?.progress.daily14 ?? []).slice(-7);
  const weekMax = Math.max(1, ...week.map((day) => Math.max(day.estimatedMin, day.actualMin)));
  const points = week.map((day, index) => ({
    x: 6 + (index * 200) / Math.max(1, week.length - 1),
    y: 74 - (Math.max(day.estimatedMin, day.actualMin) / weekMax) * 58,
    label: day.dayShort,
  }));
  const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1]?.x ?? 0} 80 L ${points[0]?.x ?? 0} 80 Z`;
  const peak = points.reduce((best, point) => (point.y < best.y ? point : best), points[0] ?? { x: 0, y: 80, label: "" });

  const doneCount = (today?.nodes ?? []).filter((node) => node.status === "done").length;
  const totalCount = today?.nodes.length ?? 0;

  // The plane is a fixed 640 x 700 design. Scale it to the box it lives in, leaving room for the dock.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || phone) return;
    const fit = () => {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const scale = Math.min(box.width / 640, (box.height - 74) / 700, 1.08);
      setStageScale(Number(scale.toFixed(3)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phone, snapshot]);

  // Entrance: cards rise in sequence, then each bundle draws itself.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const cardEls = Array.from(root.querySelectorAll("[data-beam-card]"));
    const wires = Array.from(root.querySelectorAll<SVGPathElement>("[data-beam-wire]"));
    const tl = gsap.timeline();
    tl.fromTo(
      cardEls,
      { y: 14, scale: 0.97, opacity: 0 },
      {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.52,
        stagger: 0.06,
        ease: "cubic-bezier(0.22,1,0.36,1)",
        clearProps: "transform,opacity",
      },
    );
    wires.forEach((wire, index) => {
      const length = wire.getTotalLength();
      wire.style.strokeDasharray = `${length}`;
      wire.style.strokeDashoffset = `${length}`;
      tl.to(wire, { strokeDashoffset: 0, duration: 0.7, ease: "power2.out" }, 0.22 + index * 0.04);
    });
    return () => {
      tl.kill();
    };
  }, [snapshot?.plan.version, phone]);

  const onWheel = (event: React.WheelEvent) => {
    if (phone) return;
    event.preventDefault();
    const next = Math.min(1.6, Math.max(0.6, zoom - event.deltaY * 0.001));
    setZoom(Number(next.toFixed(3)));
  };

  const onPointerDown = (event: React.PointerEvent) => {
    if (phone) return;
    if ((event.target as HTMLElement).closest("[data-no-drag]")) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    setDrag({ x: event.clientX, y: event.clientY, px: pan.x, py: pan.y });
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!drag) return;
    setPan({ x: drag.px + (event.clientX - drag.x), y: drag.py + (event.clientY - drag.y) });
  };

  const renderBody = () => {
    if (isLoading) return <div className={styles.loading}>بنجهّز الكانفس…</div>;
    if (isError || !snapshot) {
      return (
        <div className={styles.loading}>
          <span>{error instanceof Error ? error.message : "حصلت مشكلة في التحميل"}</span>
          <button type="button" className={styles.ghostBtn} onClick={() => void refetch()}>
            جرّب تاني
          </button>
        </div>
      );
    }

    return (
      <div ref={rootRef} className={styles.root} data-phone={phone ? "true" : "false"}>
        <button type="button" className={styles.drawerBtn} aria-label="المواد" onClick={() => setDrawer(true)}>
          <Layers size={18} strokeWidth={1.6} />
        </button>
        <button type="button" className={styles.railBtn} aria-label="نشاط الأسبوع" onClick={() => setSheet(true)}>
          <ChevronLeft size={18} strokeWidth={1.6} />
        </button>

        <aside className={styles.sidebar} data-open={drawer ? "true" : "false"}>
          <div className={styles.sidebarHead}>
            <span className={styles.brandMark} aria-hidden="true" />
            <span className={styles.brandName}>مِحور</span>
            {drawer ? (
              <button type="button" className={styles.sidebarClose} aria-label="إغلاق" onClick={() => setDrawer(false)}>
                ×
              </button>
            ) : null}
          </div>

          <nav className={styles.tree} aria-label="المواد والوحدات">
            {coverage.rows.map((row) => {
              const open = openSubject === row.subjectName;
              const lessons = (today?.nodes ?? []).filter((node) => node.subjectName === row.subjectName);
              return (
                <div key={row.subjectName}>
                  <button
                    type="button"
                    className={styles.treeRow}
                    data-active={open ? "true" : "false"}
                    aria-expanded={open}
                    onClick={() => setOpenSubject(open ? null : row.subjectName)}
                  >
                    <BookOpen size={14} strokeWidth={1.5} className={styles.treeIcon} />
                    <span className={styles.treeName}>{row.subjectName}</span>
                    <span className={styles.treeCount}>{num(row.coveredLessons)}</span>
                    <ChevronDown size={13} strokeWidth={1.6} className={styles.treeChevron} data-open={open ? "true" : "false"} />
                  </button>
                  {open ? (
                    <div className={styles.treeChildren}>
                      {lessons.length > 0 ? (
                        lessons.map((lesson) => (
                          <div key={lesson.id} className={styles.treeLeaf}>
                            <FileText size={12} strokeWidth={1.4} />
                            <span>{lesson.title}</span>
                          </div>
                        ))
                      ) : (
                        <div className={styles.treeLeaf}>
                          <span>مفيش دروس متخططة النهاردة</span>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <section className={styles.audit}>
            <h2 className={styles.auditTitle}>تغطية المنهج</h2>
            <p className={styles.auditBody}>
              بنعدّ الدروس اللي اتغطت بأدلة مسجلة، من غير أي حساب بالدقايق.
            </p>
            <div className={styles.iso} aria-hidden="true">
              <svg viewBox="0 0 160 120" role="presentation">
                {/* One isometric plane, four by four cells, with a few bars standing on it. */}
                <g fill="none" stroke="currentColor" strokeWidth="0.7">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <path key={`i${i}`} d={`M ${80 + (i - 2) * 30 - 60} ${60 + (i - 2) * 15 + 30} L ${80 + (i - 2) * 30 + 60} ${60 + (i - 2) * 15 - 30}`} opacity="0.28" />
                  ))}
                  {Array.from({ length: 5 }).map((_, i) => (
                    <path key={`j${i}`} d={`M ${80 + (i - 2) * 30 - 60} ${60 - (i - 2) * 15 + 30} L ${80 + (i - 2) * 30 + 60} ${60 - (i - 2) * 15 - 30}`} opacity="0.28" />
                  ))}
                </g>
                <g stroke="var(--beam-accent)" strokeWidth="1.1" fill="none" opacity="0.85">
                  {[[-1, -1, 26], [0, -1, 34], [1, -1, 20], [-1, 0, 30], [0, 0, 44], [1, 0, 24], [-1, 1, 16], [0, 1, 28]].map(([i, j, h], k) => {
                    const x = 80 + i * 30 - j * 30;
                    const y = 60 + i * 15 + j * 15;
                    return <path key={`bar${k}`} d={`M ${x} ${y} L ${x} ${y - h}`} />;
                  })}
                </g>
                <g fill="var(--beam-accent)">
                  {[[-1, -1, 26], [0, -1, 34], [1, -1, 20], [-1, 0, 30], [0, 0, 44], [1, 0, 24], [-1, 1, 16], [0, 1, 28]].map(([i, j, h], k) => {
                    const x = 80 + i * 30 - j * 30;
                    const y = 60 + i * 15 + j * 15;
                    return <circle key={`top${k}`} cx={x} cy={y - h} r={1.7} />;
                  })}
                </g>
              </svg>
            </div>
            <p className={styles.auditNumber}>
              {num(coverage.pct)}%
              <ArrowUpRight size={14} strokeWidth={1.8} className={styles.auditArrow} />
            </p>
          </section>

          <div className={styles.sidebarFoot}>
            <button type="button" className={styles.iconBtn} aria-label="الإعدادات" onClick={() => setLocation("/settings")}>
              <PenLine size={15} strokeWidth={1.6} />
            </button>
            <button type="button" className={styles.iconBtn} aria-label="التقدّم" onClick={() => setLocation("/progress")}>
              <Sparkles size={15} strokeWidth={1.6} />
            </button>
          </div>
        </aside>

        <main
          className={styles.canvas}
          onWheel={onWheel}
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
          data-dragging={drag ? "true" : "false"}
        >
          <div
            className={styles.plane}
            style={phone ? undefined : { transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
          >
            <div className={styles.dots} aria-hidden="true" />

            <div className={styles.stage} style={phone ? undefined : { transform: `scale(${stageScale})` }}>
            <svg className={styles.wires} viewBox="0 0 640 700" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
              <defs>
                <marker id="arrow-active" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="15" markerHeight="15" orient="auto">
                  <path d="M1 1 L13 7 L1 13 Z" fill="var(--beam-accent)" />
                </marker>
                <marker id="arrow-normal" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="11" markerHeight="11" orient="auto">
                  <path d="M1 1 L13 7 L1 13 Z" fill="var(--beam-accent)" fillOpacity="0.55" />
                </marker>
                <marker id="arrow-neutral" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="8" markerHeight="8" orient="auto">
                  <path d="M1 1 L13 7 L1 13 Z" fill="var(--pearl)" fillOpacity="0.2" />
                </marker>
              </defs>
              {LINKS.map((link) => {
                const fromCard = cards[link.a];
                const toCard = cards[link.b];
                if (!fromCard || !toCard) return null;
                const state: BeamState =
                  fromCard.state === "active" ? "active" : toCard.state === "neutral" ? "neutral" : "normal";
                const from = anchor(fromCard, link.sa, 0.58);
                const to = anchor(toCard, link.sb, 0.42);
                return (
                  <g key={`${fromCard.id}-${toCard.id}`} data-beam-state={state}>
                    {bundle(from, to).map((d, wireIndex) => (
                      <path
                        key={wireIndex}
                        className={styles.wire}
                        data-beam-wire
                        data-state={state}
                        d={d}
                        markerEnd={`url(#arrow-${state})`}
                      />
                    ))}
                  </g>
                );
              })}
            </svg>

            {cards.map((card) => (
              <article
                key={card.id}
                className={styles.card}
                data-beam-card
                data-state={card.state}
                data-no-drag="true"
                style={phone ? undefined : { left: card.x, top: card.y, width: card.w, height: card.h }}
              >
                <header className={styles.cardHead}>
                  <span className={styles.cardDot} data-state={card.state} aria-hidden="true" />
                  <span className={styles.cardLabel}>{card.label}</span>
                  <span className={styles.cardMenu} aria-hidden="true">···</span>
                </header>

                <h2 className={styles.cardTitle}>{card.title}</h2>

                <div className={styles.cardArt} data-art={card.art} aria-hidden="true">
                  {card.art === "plan" ? (
                    <svg viewBox="0 0 240 110" className={styles.artSvg}>
                      <g stroke="currentColor" fill="none" strokeWidth="0.8">
                        <path d="M10 90 L230 90" opacity="0.25" />
                        <path d="M18 82 L18 30 L74 30 L74 82" opacity="0.4" />
                        <path d="M92 82 L92 48 L140 48 L140 82" opacity="0.4" />
                        <path d="M158 82 L158 62 L206 62 L206 82" opacity="0.4" />
                      </g>
                      <path d="M18 66 L74 66 L92 74 L140 74 L158 78 L206 78" stroke="var(--beam-accent)" strokeWidth="1.2" fill="none" opacity="0.75" />
                    </svg>
                  ) : null}
                  {card.art === "doc" ? (
                    <div className={styles.docStack}>
                      <span className={styles.docSheet} />
                      <span className={styles.docSheet} data-back="true" />
                      <div className={styles.docBadges}>
                        <span className={styles.docBadge}>N</span>
                        <span className={styles.docBadge}>W</span>
                        <span className={styles.docBadge}>★</span>
                      </div>
                    </div>
                  ) : null}
                  {card.art === "chart" ? (
                    <svg viewBox="0 0 240 110" className={styles.artSvg}>
                      <g stroke="currentColor" opacity="0.18">
                        {Array.from({ length: 7 }).map((_, i) => (
                          <path key={i} d={`M ${20 + i * 32} 14 L ${20 + i * 32} 96`} />
                        ))}
                      </g>
                      <path d="M20 80 L52 64 L84 72 L116 40 L148 52 L180 34 L212 44" stroke="var(--beam-accent)" strokeWidth="1.4" fill="none" />
                      <circle cx="180" cy="34" r="3.4" fill="var(--beam-accent)" className={styles.artNode} />
                    </svg>
                  ) : null}
                  {card.art === "camera" ? (
                    <svg viewBox="0 0 240 110" className={styles.artSvg}>
                      <rect x="24" y="20" width="192" height="70" rx="8" fill="none" stroke="currentColor" opacity="0.28" />
                      <path d="M24 74 L84 52 L140 66 L216 40" stroke="currentColor" opacity="0.35" fill="none" />
                      <circle cx="52" cy="44" r="7" fill="none" stroke="var(--beam-accent)" strokeWidth="1.2" />
                    </svg>
                  ) : null}
                </div>

                <dl className={styles.rows}>
                  {card.rows.map((row) => (
                    <div key={row.key} className={styles.row}>
                      <dt>{row.key}</dt>
                      <dd>{row.value}</dd>
                    </div>
                  ))}
                </dl>

                <div className={styles.tags}>
                  {card.tags.map((tag) => (
                    <span key={tag} className={styles.tag}>
                      {tag}
                    </span>
                  ))}
                </div>

                {card.labelBelow ? <span className={styles.cardLabelBelow}>{card.labelBelow}</span> : null}
              </article>
            ))}
            </div>
          </div>

          <div className={styles.dock} data-no-drag="true">
            <div className={styles.dockGroup}>
              <button type="button" className={styles.dockIcon} aria-label="زوّم للداخل" onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}>
                <Minus size={16} strokeWidth={1.6} />
              </button>
              <button type="button" className={styles.dockIcon} aria-label="زوّم للخارج" onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}>
                <Plus size={16} strokeWidth={1.6} />
              </button>
              <button type="button" className={styles.dockIcon} aria-label="ملاحظة">
                <StickyNote size={16} strokeWidth={1.6} />
              </button>
              <button type="button" className={styles.dockIcon} aria-label="نص">
                <Type size={16} strokeWidth={1.6} />
              </button>
              <button type="button" className={styles.dockIcon} aria-label="ملء الشاشة">
                <Maximize2 size={16} strokeWidth={1.6} />
              </button>
              <button type="button" className={styles.dockIcon} aria-label="تكبير">
                <ZoomIn size={16} strokeWidth={1.6} />
              </button>
            </div>
            <span className={styles.dockDivider} aria-hidden="true" />
            <button type="button" className={styles.dockState} onClick={() => setLocation("/")}>
              <span className={styles.dockDot} aria-hidden="true" />
              قيد التنفيذ
              <ChevronDown size={13} strokeWidth={1.8} />
            </button>
            <button type="button" className={styles.dockPrimary} aria-label="روح للخطة" onClick={() => setLocation("/")}>
              <Send size={17} strokeWidth={1.7} />
            </button>
          </div>
        </main>

        <aside className={styles.rail} data-open={sheet ? "true" : "false"}>
          <section className={styles.railPanel}>
            <header className={styles.railHead}>
              <h2 className={styles.railTitle}>نشاط الأسبوع</h2>
              <div className={styles.railTools} aria-hidden="true">
                <PenLine size={14} strokeWidth={1.5} />
                <Sparkles size={14} strokeWidth={1.5} />
                <Share2 size={14} strokeWidth={1.5} />
              </div>
            </header>

            <div className={styles.railCard}>
              <p className={styles.railCardTitle}>تغطية المنهج</p>
              <p className={styles.railCardLink}>آخر ٧ أيام</p>

              <svg viewBox="0 0 212 92" className={styles.area} aria-hidden="true">
                <defs>
                  <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--beam-accent)" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="var(--beam-accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <g stroke="currentColor" opacity="0.12">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <path key={i} d={`M ${6 + i * 33} 6 L ${6 + i * 33} 80`} />
                  ))}
                </g>
                <path d={areaPath} fill="url(#area-fill)" />
                <path d={linePath} fill="none" stroke="var(--beam-accent)" strokeWidth="1.6" />
                <circle cx={peak.x} cy={peak.y} r="4" fill="var(--beam-accent)" className={styles.peakDot} />
                <text x={peak.x + 8} y={peak.y + 2} className={styles.peakLabel}>
                  {num(coverage.pct)}%
                </text>
              </svg>

              <div className={styles.railNumbers}>
                <div>
                  <p className={styles.railBig}>
                    {num(coverage.covered)}
                    <span className={styles.railDelta}>+{num(Math.max(0, doneCount))}</span>
                  </p>
                  <p className={styles.railCaption}>درس اتغطى</p>
                </div>
                <div className={styles.railFlags}>
                  <span className={styles.flag}>
                    <span className={styles.flagDot} data-kind="open" aria-hidden="true" />
                    {num(totalCount - doneCount)} مفتوح
                  </span>
                  <span className={styles.flag}>
                    <span className={styles.flagDot} data-kind="done" aria-hidden="true" />
                    {num(doneCount)} خلص
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.accordion}>
              <button
                type="button"
                className={styles.accRow}
                aria-expanded={openRow === "done"}
                onClick={() => setOpenRow(openRow === "done" ? null : "done")}
              >
                <span className={styles.accText}>
                  <span className={styles.accTitle}>خلصت</span>
                  <span className={styles.accSub}>{num(doneCount)} خطوة خلصت النهاردة</span>
                </span>
                <ChevronDown size={13} strokeWidth={1.7} data-open={openRow === "done" ? "true" : "false"} className={styles.accChevron} />
              </button>
              <button
                type="button"
                className={styles.accRow}
                aria-expanded={openRow === "progress"}
                onClick={() => setOpenRow(openRow === "progress" ? null : "progress")}
              >
                <span className={styles.accText}>
                  <span className={styles.accTitle}>قيد التنفيذ</span>
                  <span className={styles.accSub}>{num(totalCount - doneCount)} فاضل النهاردة</span>
                </span>
                <ChevronDown size={13} strokeWidth={1.7} data-open={openRow === "progress" ? "true" : "false"} className={styles.accChevron} />
              </button>
              <button
                type="button"
                className={styles.accRow}
                aria-expanded={openRow === "next"}
                onClick={() => setOpenRow(openRow === "next" ? null : "next")}
              >
                <span className={styles.accText}>
                  <span className={styles.accTitle}>الجاي</span>
                  <span className={styles.accSub}>
                    {tomorrow?.nodes.length ? `${num(tomorrow.nodes.length)} خطوة بكرة` : "مفيش حاجة متخططة لبكرة"}
                  </span>
                </span>
                <ChevronDown size={13} strokeWidth={1.7} data-open={openRow === "next" ? "true" : "false"} className={styles.accChevron} />
              </button>
            </div>
          </section>

          <section className={styles.railPanel}>
            <header className={styles.railHead}>
              <h2 className={styles.railTitle}>رؤى سريعة</h2>
              <button type="button" className={styles.shareBtn}>
                <Share2 size={13} strokeWidth={1.6} />
                مشاركة
              </button>
            </header>
            <div className={styles.insights}>
              {coverage.rows.slice(0, 3).map((row) => (
                <div key={row.subjectName} className={styles.insight}>
                  <span className={styles.insightKey}>{row.subjectName}</span>
                  <span className={styles.insightValue}>
                    {num(row.coveredLessons)}/{num(row.totalLessons)}
                  </span>
                  <span className={styles.insightBar} aria-hidden="true">
                    <span
                      className={styles.insightFill}
                      style={{ width: `${row.totalLessons > 0 ? Math.round((row.coveredLessons / row.totalLessons) * 100) : 0}%` }}
                    />
                  </span>
                </div>
              ))}
            </div>
          </section>

          <span className={styles.grabber} aria-hidden="true" />
        </aside>

        {drawer ? <button type="button" className={styles.scrim} aria-label="إغلاق" onClick={() => setDrawer(false)} /> : null}
        {sheet ? <button type="button" className={styles.scrim} aria-label="إغلاق" onClick={() => setSheet(false)} /> : null}
      </div>
    );
  };

  return (
    <AppShell title="" accent="none" activeRoute="/" snapshot={snapshot} wide useDotGrid>
      {renderBody()}
    </AppShell>
  );
}

export default CanvasScreen;
