import React, { useEffect, useMemo, useRef } from "react";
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

const W = 1420;
const H = 620;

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

  /* One design space, scaled to the window: the whole day has to fit, so the
     composition is measured once and the whole board is scaled rather than the
     cards being squeezed. */
  const [scale, setScale] = React.useState(1);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => setScale(Math.min(1, wrap.clientWidth / W));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  /* Right to left: what is finished, the step he is on, the three after it, and
     the end of the day. The cards are staggered so the line between them has a
     curve to draw. */
  const cards = useMemo(() => {
    const out: Array<{
      key: string;
      kind: "done" | "hero" | "next" | "end";
      x: number;
      y: number;
      w: number;
      h: number;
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
        x: 1225,
        y: 300,
        w: 190,
        h: 210,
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
        x: 760,
        y: 100,
        w: 420,
        h: 470,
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
      { x: 530, y: 165, w: 205, h: 245 },
      { x: 300, y: 330, w: 190, h: 230 },
      { x: 90, y: 235, w: 180, h: 215 },
    ];
    open.slice(1, 4).forEach((node, index) => {
      const spot = spots[index] ?? spots[2];
      out.push({
        key: node.id,
        kind: "next",
        x: spot.x,
        y: spot.y,
        w: spot.w,
        h: spot.h,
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
      x: 10,
      y: 375,
      w: 95,
      h: 95,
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

  /* The line: from the left edge of each card to the right edge of the one
     after it, curved, with the relation written on it. */
  const links = useMemo(() => {
    const out: Array<{ id: string; d: string; kind: "done" | "now" | "next"; label: string; lx: number; ly: number }> = [];
    const ordered = [...cards].sort((a, b) => b.x - a.x);
    for (let i = 0; i < ordered.length - 1; i += 1) {
      const from = ordered[i];
      const to = ordered[i + 1];
      const x1 = from.x;
      const y1 = from.y + from.h * 0.45;
      const x2 = to.x + to.w;
      const y2 = to.y + to.h * 0.35;
      const mid = (x1 + x2) / 2;
      const d = `M ${x1} ${y1} C ${mid + 20} ${y1}, ${mid - 20} ${y2}, ${x2} ${y2}`;
      const kind = from.kind === "done" ? "done" : from.kind === "hero" ? "now" : "next";
      out.push({
        id: `${from.key}_${to.key}`,
        d,
        kind,
        label: from.kind === "done" ? "بعدها" : "بعدها",
        lx: mid - 18,
        ly: (y1 + y2) / 2 - 9,
      });
    }
    return out;
  }, [cards]);

  return (
    <div className="railRoot">
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <b>محور</b>
            <span>MEHWAR</span>
          </div>
          <div className="date">
            <button type="button" aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
              ‹
            </button>
            <div className="pill">{arDigits(formatArabicDateParts(dateIso).full)}</div>
            <button type="button" aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
              ›
            </button>
          </div>
          <button type="button" className="plus" aria-label="أضف مهمة" onClick={onAdd}>
            +
          </button>
        </header>

        <section className="dayhead">
          <div className="dh-right">
            <div className="eyebrow">{`النهاردة · ${arDigits(formatArabicDateParts(dateIso).full)}`}</div>
            <h1>خط اليوم</h1>
          </div>
          <div className="stats">
            <div className="stat">
              <div className="n">{arDigits(nodes.length)}</div>
              <div className="l">خطوات</div>
            </div>
            <div className="stat">
              <div className="n">{durationAr(totalMin)}</div>
              <div className="l">دقيقة</div>
            </div>
            <div className="stat green">
              <div className="n">{`${arDigits(share)}%`}</div>
              <div className="l">مكتمل</div>
            </div>
          </div>
        </section>

        <section className="band">
          <div className="flowWrap" ref={wrapRef} style={{ height: Math.round(H * scale) }}>
            <div className="flow" style={{ width: W, height: H, transform: `scale(${scale})` }}>
              <svg className="flowSvg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
                <defs>
                  {["done", "now", "next"].map((kind) => (
                    <marker
                      key={kind}
                      id={`arrow_${kind}`}
                      viewBox="0 0 10 10"
                      refX="9"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 0 L 10 5 L 0 10 z" className={`arrowFill ${kind}`} />
                    </marker>
                  ))}
                </defs>
                {links.map((link) => (
                  <path
                    key={link.id}
                    d={link.d}
                    className={`flowLink ${link.kind}`}
                    markerEnd={`url(#arrow_${link.kind})`}
                  />
                ))}
              </svg>

              {cards.map((card) => (
                <div key={card.key} className="flowSlot" style={{ left: card.x, top: card.y, width: card.w }}>
                  <div className={`flowCard ${card.kind}`} style={{ height: card.h }}>
                    {card.kind === "hero" ? (
                      <figure className="flowMedia">
                        <img src={card.cover.src} alt="" />
                        <span className="now-tag">{card.started ? "قيد التغطية" : "دلوقتي"}</span>
                        <figcaption>{card.cover.caption}</figcaption>
                      </figure>
                    ) : card.kind === "done" || card.kind === "next" ? (
                      <figure className="flowMedia small">
                        <img src={card.cover.src} alt="" />
                        <figcaption>{card.cover.caption}</figcaption>
                      </figure>
                    ) : null}

                    {card.kind === "end" ? (
                      <div className="flowEnd">
                        <b>خلصت النهاردة</b>
                        <i>{durationAr(totalMin)}</i>
                      </div>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                  <span className="flowCaption">{card.caption}</span>
                  <span className="flowMeta">{card.meta}</span>
                </div>
              ))}

              {links.map((link) =>
                link.label ? (
                  <span key={`l_${link.id}`} className={`flowLabel ${link.kind}`} style={{ left: link.lx, top: link.ly }}>
                    {link.label}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </section>

        <section className="strip">
          <div className="mini">
            <div>
              <div className="k">تغطية المنهج</div>
              <div className="s">{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</div>
            </div>
            <div className="grp g">
              <div className="v">{`${arDigits(coveredPct)}%`}</div>
            </div>
          </div>
          {exam ? (
            <div className="mini">
              <div>
                <div className="k">الامتحان القادم</div>
                <div className="s">{`${exam.title} · ${daysLeftAr(examDays)}`}</div>
              </div>
              <div className="grp">
                <div className="v">{arDigits(formatArabicDateParts(exam.date).dayMonth)}</div>
              </div>
            </div>
          ) : null}
          {platform ? (
            <div className="mini">
              <div>
                <div className="k">محاضرات المنصة</div>
                <div className="s">{platform.name}</div>
              </div>
              <div className="grp">
                <div className="v">{arDigits(platform.total)}</div>
              </div>
            </div>
          ) : null}
          <div className="mini">
            <div>
              <div className="k">{`بكرة · ${formatArabicDateParts(tomorrow.iso).weekday}`}</div>
              <div className="s">
                {tomorrow.total === 0 ? "فاضي — تحب تحط فيه حاجة؟" : durationAr(tomorrow.minutes)}
              </div>
            </div>
            <div className="grp">
              <div className="v">{tomorrow.total === 0 ? "—" : tasksAr(tomorrow.total)}</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
