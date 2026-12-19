import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, tasksAr } from "../../copy/format";
import { subjectLetter, subjectShortName } from "../../copy/subjects";
import type { CanvasNode, CanvasSubject, CanvasWeekDay } from "./CanvasBoard";
import "./rail.css";

/**
 * المحور — the day's line, for a tablet and a desktop.
 *
 * Ported from the reference file: same classes, same sizes, same glass cards,
 * same beam of a rail under the cards with a stem down to every node. Only the
 * numbers and the words inside the cards are ours: they come from the same
 * snapshot the rest of the app reads.
 */

const KIND_WORD: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

function kindWord(node: CanvasNode): string {
  if (node.kind && KIND_WORD[node.kind]) return KIND_WORD[node.kind];
  return "درس";
}

/** The reference's own public-domain covers, one per subject. */
const COVER: Record<string, { src: string; caption: string }> = {
  "اللغة العربية": { src: "/mehwar/img/ar-cand-a.jpg", caption: "ديوان الحماسة · ١٩٠٧" },
  "اللغة الإنجليزية": { src: "/mehwar/img/en-milton.jpg", caption: "Paradise Lost · ١٦٦٧" },
  "التاريخ": { src: "/mehwar/img/hero-1919.jpg", caption: "ثورة ١٩١٩" },
  "البرمجة والذكاء الاصطناعي": { src: "/mehwar/img/cs-eniac.jpg", caption: "ENIAC · ١٩٤٦" },
};

function coverFor(subjectName: string) {
  return COVER[subjectName] ?? { src: "/mehwar/img/hero-1919.jpg", caption: "" };
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function daysLeftAr(days: number): string {
  if (days === 0) return "النهاردة";
  if (days === 1) return "فاضل يوم";
  if (days === 2) return "فاضل يومين";
  if (days <= 10) return `فاضل ${arDigits(days)} أيام`;
  return `فاضل ${arDigits(days)} يوم`;
}

export interface Prerequisite {
  title: string;
  dateLabel: string | null;
  nodeId: string | null;
}

export function RailBoard({
  dateIso,
  todayIso,
  hasPlan,
  nodes,
  tomorrow,
  exam,
  platform,
  coverage,
  blocker,
  onComplete,
  onReopen,
  onManage,
  onAdd,
  onShiftDay,
}: {
  dateIso: string;
  todayIso: string;
  hasPlan: boolean;
  nodes: CanvasNode[];
  tomorrow: { iso: string; total: number; minutes: number; firstTitle: string | null };
  subjects: CanvasSubject[];
  exam: { title: string; date: string } | null;
  weekDays: CanvasWeekDay[];
  platform: { name: string; total: number; lastAt: string | null } | null;
  coverage: { covered: number; total: number };
  updatedAt: string;
  blocker: Prerequisite | null;
  onComplete: (nodeId: string, minutes: number) => void;
  onReopen: (nodeId: string) => void;
  onManage: (node: { id: string; title: string }) => void;
  onAdd: () => void;
  onShiftDay: (delta: number) => void;
}) {
  const done = nodes.filter((node) => node.status === "done");
  const open = nodes.filter((node) => node.status !== "done");
  const active = open[0] ?? null;
  const ahead = open.slice(1, 4);
  const totalMin = nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const share = nodes.length > 0 ? Math.round((done.length / nodes.length) * 100) : 0;
  const coveredPct = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;


  /* Right to left: what is finished, the step he is on, the three after it, and
     the end of the day. The cards are staggered so the line between them has a
     curve to draw. */
  const cards = useMemo(() => {
    const out: Array<{
      key: string;
      kind: "done" | "hero" | "next" | "end";
      dy: number;
      w: number;
      title: string;
      subject: string;
      letter: string;
      minutes: number;
      caption: string;
      meta: string;
      cover: { src: string; caption: string };
      started?: boolean;
      estimateMin?: number;
    }> = [];

    const doneNodes = done.slice(-1);
    doneNodes.forEach((node) => {
      out.push({
        key: node.id,
        kind: "done",
        dy: 245,
        w: 190,
        title: node.title,
        subject: subjectShortName(node.subjectName),
        letter: subjectLetter(node.subjectName),
        minutes: Math.max(15, node.estimateMin),
        caption: node.title,
        meta: `${subjectShortName(node.subjectName)} · ${arDigits(Math.max(15, node.estimateMin))} دقيقة`,
        cover: coverFor(node.subjectName),
      });
    });

    if (active) {
      out.push({
        key: active.id,
        kind: "hero",
        dy: 105,
        w: 380,
        title: active.title,
        subject: subjectShortName(active.subjectName),
        letter: subjectLetter(active.subjectName),
        minutes: Math.max(15, active.estimateMin),
        caption: active.title,
        meta: `${kindWord(active)} · ${arDigits(Math.max(15, active.estimateMin))} دقيقة`,
        cover: coverFor(active.subjectName),
        started: active.started,
        estimateMin: active.estimateMin,
      });
    }

    const spots = [
      { dy: 30, w: 190 },
      { dy: 220, w: 175 },
      { dy: 120, w: 165 },
      { dy: 195, w: 155 },
    ];
    open.slice(1, 5).forEach((node, index) => {
      const spot = spots[index] ?? spots[2];
      out.push({
        key: node.id,
        kind: "next",
        dy: spot.dy,
        w: spot.w,
        title: node.title,
        subject: subjectShortName(node.subjectName),
        letter: subjectLetter(node.subjectName),
        minutes: Math.max(15, node.estimateMin),
        caption: node.title,
        meta: `${subjectShortName(node.subjectName)} · ${arDigits(Math.max(15, node.estimateMin))} دقيقة`,
        cover: coverFor(node.subjectName),
      });
    });

    out.push({
      key: "end",
      kind: "end",
      dy: 230,
      w: 120,
      title: "خلصت النهاردة",
      subject: "",
      letter: "",
      minutes: 0,
      caption: "خلصت النهاردة",
      meta: durationAr(totalMin),
      cover: { src: "", caption: "" },
    });
    return out;
  }, [done, open, active, totalMin]);

  /* The cards keep their own size. On a narrow window the track scrolls
     sideways instead of shrinking them, so nothing is ever clipped or scaled.
     The links are drawn from where the cards actually land. */
  const railRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [geo, setGeo] = useState<Record<string, { l: number; t: number; w: number; h: number }>>({});
  const [railH, setRailH] = useState(0);
  const lastGeo = useRef("");
  const [zoom, setZoom] = useState(1);

  useLayoutEffect(() => {
    const inner = railRef.current;
    if (!inner) return;
    const measure = () => {
      const base = inner.getBoundingClientRect();
      const next: Record<string, { l: number; t: number; w: number; h: number }> = {};
      let bottom = 0;
      cards.forEach((card) => {
        const el = cardRefs.current[card.key];
        if (!el) return;
        const r = el.getBoundingClientRect();
        next[card.key] = { l: r.left - base.left, t: r.top - base.top, w: r.width, h: r.height };
        bottom = Math.max(bottom, r.bottom - base.top);
      });
      const stamp = JSON.stringify(next);
      if (stamp !== lastGeo.current) {
        lastGeo.current = stamp;
        setGeo(next);
      }
      setRailH(Math.ceil(bottom) + 10);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(inner);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [cards]);

  const links = useMemo(() => {
    const out: Array<{ id: string; d: string; kind: "done" | "now" | "next"; label: string }> = [];
    const placed = cards
      .filter((card) => geo[card.key])
      .map((card) => ({ card, box: geo[card.key] }))
      .sort((a, b) => b.box.l - a.box.l);
    for (let i = 0; i < placed.length - 1; i += 1) {
      const from = placed[i];
      const to = placed[i + 1];
      const x1 = from.box.l;
      const y1 = from.box.t + from.box.h * 0.42;
      const x2 = to.box.l + to.box.w;
      const y2 = to.box.t + to.box.h * 0.42;
      const reach = Math.max(28, (x1 - x2) * 0.55);
      const d = `M ${x1} ${y1} C ${x1 - reach} ${y1}, ${x2 + reach} ${y2}, ${x2} ${y2}`;
      const kind = from.card.kind === "done" ? "done" : from.card.kind === "hero" ? "now" : "next";
      out.push({ id: `${from.card.key}_${to.card.key}`, d, kind, label: "بعدها" });
    }
    return out;
  }, [cards, geo]);

  /* The pill sits on the exact middle of the drawn line, measured from the
     path itself rather than guessed from its ends. */
  const svgRef = useRef<SVGSVGElement>(null);
  const [labelAt, setLabelAt] = useState<Record<string, { x: number; y: number }>>({});
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const next: Record<string, { x: number; y: number }> = {};
    links.forEach((link) => {
      const path = svg.querySelector<SVGPathElement>(`path[data-link="${link.id}"]`);
      if (!path) return;
      const len = path.getTotalLength();
      const pt = path.getPointAtLength(len / 2);
      next[link.id] = { x: pt.x, y: pt.y };
    });
    const stamp = JSON.stringify(next);
    setLabelAt((prev) => (JSON.stringify(prev) === stamp ? prev : next));
  }, [links]);

  return (
    <div className="railRoot">
      <div className="frame">
        <header className="top2">
          <div className="brand2">
            <b>محور</b>
            <span>MEHWAR</span>
          </div>
          <div className="date2">
            <button type="button" aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
              ‹
            </button>
            <div className="pill2">{arDigits(formatArabicDateParts(dateIso).full)}</div>
            <button type="button" aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
              ›
            </button>
          </div>
          <nav className="crumb" aria-label="المسار">
            <span>محور</span>
            <i>›</i>
            <b>خط النهاردة</b>
          </nav>
          <div className="t2-left">
            <button type="button" className="addStep" onClick={onAdd}>
              + خطوة
            </button>
            <span className="avatar" aria-hidden="true">
              ع
            </span>
          </div>
        </header>

        <div className="stage">
          <aside className="side" aria-label="التنقل">
            <a className="ico on" href="/horizon" aria-label="خط اليوم" aria-current="page">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 13h3l3-6 3 6h5" /></svg>
            </a>
            <a className="ico" href="/week" aria-label="الأسبوع">
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="3" /><path d="M3 8h14M7 2v4M13 2v4" /></svg>
            </a>
            <a className="ico" href="/progress" aria-label="التقدم">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 15V9M8 15V5M13 15v-4M18 15V7" /></svg>
            </a>
            <a className="ico" href="/teachers" aria-label="المدرسين">
              <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="7" r="3" /><path d="M4 17c0-3 2.7-5 6-5s6 2 6 5" /></svg>
            </a>
            <a className="ico" href="/exams" aria-label="الامتحانات">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3h8v14l-4-3-4 3z" /></svg>
            </a>
            <span className="sideSep" aria-hidden="true" />
            <a className="ico bottom" href="/settings" aria-label="الإعدادات">
              <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="2.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" /></svg>
            </a>
          </aside>

          <div className="canvas">
            <div className="railTrack">
              <div className="railInner" ref={railRef} style={{ minHeight: railH || undefined, transform: zoom === 1 ? undefined : `scale(${zoom})`, transformOrigin: "center right" }}>
                <svg className="railSvg" ref={svgRef} aria-hidden="true">
                  <defs>
                    <filter id="wglow" x="-70%" y="-250%" width="240%" height="600%">
                      <feGaussianBlur stdDeviation="7" />
                    </filter>
                    {["done", "now", "next"].map((kind) => (
                      <marker
                        key={kind}
                        id={`arw-${kind}`}
                        viewBox="0 0 10 10"
                        refX="8.5"
                        refY="5"
                        markerWidth="7"
                        markerHeight="7"
                        orient="auto"
                      >
                        <path d="M0 1 L9 5 L0 9 Z" className={`arrowFill ${kind}`} />
                      </marker>
                    ))}
                  </defs>
                  {links.map((link) => (
                    <g key={link.id}>
                      <path d={link.d} className={`flowGlow ${link.kind}`} />
                      <path
                        d={link.d}
                        data-link={link.id}
                        className={`flowCore ${link.kind}`}
                        markerEnd={link.kind === "next" ? undefined : `url(#arw-${link.kind})`}
                      />
                    </g>
                  ))}
                </svg>

                {cards.map((card) => (
                  <div
                    key={card.key}
                    className={`slide ${card.kind}`}
                    style={{ width: card.w, marginTop: card.dy }}
                    ref={(el) => {
                      cardRefs.current[card.key] = el;
                    }}
                  >
                    <span className="ghost3" aria-hidden="true" />
                    <div className={`flowCard ${card.kind}`}>
                      {card.kind === "hero" ? (
                        <figure className="thumb">
                          <img src={card.cover.src} alt="" />
                          <span className="now-tag">{card.started ? "قيد التغطية" : "دلوقتي"}</span>
                          <figcaption>{card.cover.caption}</figcaption>
                        </figure>
                      ) : card.kind === "done" || card.kind === "next" ? (
                        <figure className="thumb small">
                          <img src={card.cover.src} alt="" />
                          <figcaption>{card.cover.caption}</figcaption>
                        </figure>
                      ) : null}

                      {card.kind === "end" ? (
                        <div className="flowEnd">
                          <span className="endCheck" aria-hidden="true">✓</span>
                          <b>خلصت النهاردة</b>
                          <i>{durationAr(totalMin)}</i>
                        </div>
                      ) : (
                        <div className="cardBody">
                          <div className="card-top">
                            <span className={`mark ${card.kind === "hero" ? "on" : ""}`}>
                              {card.kind === "done" ? "✓" : card.letter}
                            </span>
                            <h2>{card.title}</h2>
                            {card.kind === "hero" ? (
                              <button
                                type="button"
                                className="chev"
                                aria-label={`خيارات: ${card.title}`}
                                onClick={() => active && onManage(active)}
                              >
                                ⌄
                              </button>
                            ) : null}
                          </div>
                          <div className="rows">
                            <div className="row">
                              <span className="k">المادة</span>
                              <span className="v">{card.subject}</span>
                            </div>
                            <div className="row">
                              <span className="k">المدة</span>
                              <span className="v">{`${arDigits(card.minutes)} دقيقة`}</span>
                            </div>
                          </div>
                          {card.kind === "hero" ? (
                            <button
                              type="button"
                              className="cta"
                              onClick={() => active && onComplete(active.id, active.estimateMin)}
                            >
                              {blocker ? `ابدأ من ${blocker.title}` : "ابدأ"}
                            </button>
                          ) : null}
                        </div>
                      )}
                    </div>
                    <span className="flowMeta">{card.meta}</span>
                  </div>
                ))}

                {links.map((link) =>
                  labelAt[link.id] ? (
                    <span
                      key={`l_${link.id}`}
                      className={`flowLabel ${link.kind}`}
                      style={{ left: labelAt[link.id].x, top: labelAt[link.id].y }}
                    >
                      {link.label}
                    </span>
                  ) : null,
                )}
              </div>
            </div>

            <div className="tools" role="toolbar" aria-label="أدوات اللوحة">
              <button type="button" aria-label="تكبير" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))}>+</button>
              <button type="button" aria-label="تصغير" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))}>−</button>
              <button
                type="button"
                aria-label="ملء الشاشة"
                onClick={() => {
                  if (document.fullscreenElement) void document.exitFullscreen();
                  else void document.documentElement.requestFullscreen?.();
                }}
              >
                ⤢
              </button>
              <span className="tsep" aria-hidden="true" />
              <button type="button" aria-label="إعادة الضبط" onClick={() => setZoom(1)}>◫</button>
              <button type="button" aria-label="تحديث" onClick={() => window.location.reload()}>↺</button>
              <button type="button" aria-label="خيارات الخطوة" onClick={() => active && onManage(active)}>⋯</button>
            </div>
          </div>

          <aside className="panel" aria-label="إيه اللي بعده">
            <div className="pHead">
              <b>إيه اللي بعده؟</b>
              <span>{`${arDigits(open.length)} خطوات فاضلة النهاردة · ${durationAr(open.reduce((s, n) => s + Math.max(15, n.estimateMin), 0))}`}</span>
            </div>
            <div className="pStats">
              <div className="ps">
                <b>{arDigits(nodes.length)}</b>
                <i>خطوات</i>
              </div>
              <div className="ps">
                <b className="g">{`${arDigits(share)}%`}</b>
                <i>مكتمل</i>
              </div>
              <div className="ps">
                <b>{exam ? arDigits(examDays) : "—"}</b>
                <i>أيام للامتحان</i>
              </div>
            </div>
            <div className="pList">
              {open.slice(1, 6).map((node, index) => (
                <div key={node.id} className={`pRow ${index === 0 ? "first" : ""}`}>
                  <span className="pMark">{subjectLetter(node.subjectName)}</span>
                  <div className="pText">
                    <b>{node.title}</b>
                    <i>{`${subjectShortName(node.subjectName)} · ${arDigits(Math.max(15, node.estimateMin))} دقيقة`}</i>
                  </div>
                  <button type="button" className="pGo" aria-label={`ابدأ ${node.title}`} onClick={() => onComplete(node.id, node.estimateMin)}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5" /></svg>
                  </button>
                </div>
              ))}
            </div>
            <div className="pFoot">
              <b>تغطية المنهج</b>
              <span>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
