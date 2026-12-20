import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { durationAr } from "../../copy/format";
import { arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { hoursAr } from "../../copy/ar";
import { subjectLetter, subjectShortName } from "../../copy/subjects";
import type { CanvasNode, CanvasSubject, CanvasWeekDay } from "./CanvasBoard";
import "./ref.css";

/**
 * المحور — خط اليوم, wide screens.
 *
 * This is a one-to-one port of the reference file (rail/index.html): the same
 * markup, the same class names, the same CSS and the same wire-drawing code.
 * Only the contents come from the app: the steps, the numbers, the subjects.
 */

const KIND_WORD: Record<string, string> = {
  lesson: "مهمة",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

function kindWord(node: CanvasNode): string {
  if (node.kind && KIND_WORD[node.kind]) return KIND_WORD[node.kind];
  return "مهمة";
}

/** The reference's public-domain covers, one per subject. Nothing invented. */
const COVER: Record<string, string> = {
  "اللغة العربية": "/mehwar/img/ar-cand-a.jpg",
  "اللغة الإنجليزية": "/mehwar/img/en-milton.jpg",
  "التاريخ": "/mehwar/img/hero-1919.jpg",
  "البرمجة والذكاء الاصطناعي": "/mehwar/img/cs-eniac.jpg",
};

function coverFor(subjectName: string): string | null {
  return COVER[subjectName] ?? null;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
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
  const totalMin = nodes.reduce((sum, node) => sum + (node.estimateMin > 0 ? node.estimateMin : 0), 0);
  const share = nodes.length > 0 ? Math.round((done.length / nodes.length) * 100) : 0;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;

  /* Below 1100px the side panel steps aside and the cards take the whole canvas. */
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1100);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 1100);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const slots = useMemo(() => {
    const W = narrow
      ? { done: 158, now: 272, next: [140, 132, 126], end: 96 }
      : { done: 190, now: 330, next: [172, 162, 154], end: 104 };
    const TH = narrow
      ? { done: 58, now: 118, next: [54, 50, 48] }
      : { done: 72, now: 150, next: [70, 66, 64] };
    const out: Array<{
      key: string;
      kind: "done" | "now" | "next" | "end";
      stagger: string;
      width: number;
      thumb: number;
      title: string;
      subject: string;
      letter: string;
      minutes: number;
      kindLabel: string;
      wire: string;
      image: string | null;
      captionTop: string;
      captionBottom: string;
    }> = [];

    const lastDone = done[done.length - 1];
    if (lastDone) {
      out.push({
        key: lastDone.id,
        kind: "done",
        stagger: "dn",
        width: W.done,
        thumb: TH.done,
        title: lastDone.title,
        subject: subjectShortName(lastDone.subjectName),
        letter: subjectLetter(lastDone.subjectName),
        minutes: (lastDone.estimateMin > 0 ? lastDone.estimateMin : 0),
        kindLabel: kindWord(lastDone),
        wire: lastDone.estimateMin > 0 ? arDigits(lastDone.estimateMin) + " دقايق" : "خلصت",
        image: coverFor(lastDone.subjectName),
        captionTop: "خلصت",
        captionBottom: `${subjectShortName(lastDone.subjectName)}${lastDone.estimateMin > 0 ? ` · ${durationAr(lastDone.estimateMin)}` : ""}`,
      });
    }

    if (active) {
      out.push({
        key: active.id,
        kind: "now",
        stagger: "up2",
        width: W.now,
        thumb: TH.now,
        title: active.title,
        subject: subjectShortName(active.subjectName),
        letter: subjectLetter(active.subjectName),
        minutes: (active.estimateMin > 0 ? active.estimateMin : 0),
        kindLabel: kindWord(active),
        wire: "بعدها",
        image: coverFor(active.subjectName),
        captionTop: "دلوقتي",
        captionBottom: `${subjectShortName(active.subjectName)}${active.estimateMin > 0 ? ` · ${durationAr(active.estimateMin)}` : ""}`,
      });
    }

    const widths = W.next;
    const thumbs = TH.next;
    const staggers = ["up", "dn2", "up2"];
    open.slice(1, 4).forEach((node, index) => {
      out.push({
        key: node.id,
        kind: "next",
        stagger: staggers[index] ?? "up",
        width: widths[index] ?? 154,
        thumb: thumbs[index] ?? 64,
        title: node.title,
        subject: subjectShortName(node.subjectName),
        letter: subjectLetter(node.subjectName),
        minutes: (node.estimateMin > 0 ? node.estimateMin : 0),
        kindLabel: kindWord(node),
        wire: "١ درس",
        image: coverFor(node.subjectName),
        captionTop: "بعد كده",
        captionBottom: `${subjectShortName(node.subjectName)}${node.estimateMin > 0 ? ` · ${durationAr(node.estimateMin)}` : ""}`,
      });
    });

    out.push({
      key: "end",
      kind: "end",
      stagger: "dn",
      width: W.end,
      thumb: 0,
      title: "خلصت النهاردة",
      subject: "",
      letter: "",
      minutes: 0,
      kindLabel: "",
      wire: "",
      image: null,
      captionTop: "",
      captionBottom: "",
    });
    return out;
  }, [done, open, active, narrow]);

  /* The wires: the reference's own draw() — measured from the cards, redrawn on
     resize and whenever the steps change. */
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const NS = "http://www.w3.org/2000/svg";
    const make = (name: string, attrs: Record<string, string>) => {
      const el = document.createElementNS(NS, name);
      Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]));
      return el;
    };
    const draw = () => {
      const svg = svgRef.current;
      const inner = stageRef.current;
      const scroller = scrollerRef.current;
      if (!svg || !inner || !scroller) return;
      const box = inner.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      const defs = make("defs", {});
      [
        ["ag", "#7ED88C"],
        ["ao", "#FF8A45"],
        ["aw", "rgba(255,255,255,.45)"],
      ].forEach(([id, fill]) => {
        const mk = make("marker", {
          id,
          viewBox: "0 0 10 10",
          refX: "8.4",
          refY: "5",
          markerWidth: "6.5",
          markerHeight: "6.5",
          orient: "auto",
        });
        mk.appendChild(make("path", { d: "M 0 1.2 L 9 5 L 0 8.8 z", fill }));
        defs.appendChild(mk);
      });
      const fg = make("filter", { id: "wg", x: "-70%", y: "-250%", width: "240%", height: "600%" });
      fg.appendChild(make("feGaussianBlur", { stdDeviation: "7" }));
      defs.appendChild(fg);
      svg.appendChild(defs);

      const list = Array.from(inner.querySelectorAll<HTMLElement>(".slot"));
      for (let i = 0; i < list.length - 1; i += 1) {
        const ca = list[i].querySelector<HTMLElement>(".card");
        const cb = list[i + 1].querySelector<HTMLElement>(".card");
        if (!ca || !cb) continue;
        const a = ca.getBoundingClientRect();
        const b = cb.getBoundingClientRect();
        const x1 = a.left - box.left;
        const y1 = a.top - box.top + a.height / 2;
        const x2 = b.right - box.left + 3;
        const y2 = b.top - box.top + b.height / 2;
        const isDone = list[i].classList.contains("done");
        const isNow = list[i].classList.contains("now");
        const glowC = isDone ? "#48A050" : isNow ? "#E65518" : "rgba(255,255,255,.10)";
        const coreC = isDone ? "#7ED88C" : isNow ? "#FF8A45" : "rgba(255,255,255,.45)";
        const marker = isDone ? "url(#ag)" : isNow ? "url(#ao)" : "url(#aw)";
        const dx = (x1 - x2) * 0.55;
        const d = `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;
        svg.appendChild(
          make("path", {
            d,
            fill: "none",
            stroke: glowC,
            "stroke-width": isDone || isNow ? "18" : "9",
            "stroke-linecap": "round",
            opacity: isDone || isNow ? "0.55" : "0.5",
            filter: "url(#wg)",
          }),
        );
        const p = make("path", {
          d,
          fill: "none",
          stroke: coreC,
          "stroke-width": isDone || isNow ? "3" : "1.5",
          "stroke-linecap": "round",
          "marker-end": marker,
        });
        if (!isDone && !isNow) p.setAttribute("stroke-dasharray", "1.5 5.5");
        svg.appendChild(p);

        const lab = list[i].getAttribute("data-wire");
        if (lab && (isDone || isNow)) {
          const len = (p as SVGPathElement).getTotalLength();
          const mid = (p as SVGPathElement).getPointAtLength(len * 0.5);
          const g = make("g", {});
          const tw = lab.length * 5.4 + 16;
          g.appendChild(
            make("rect", {
              x: String(mid.x - tw / 2),
              y: String(mid.y - 20),
              width: String(tw),
              height: "18",
              rx: "9",
              fill: "rgba(8,10,12,.95)",
              stroke: isDone ? "rgba(126,216,140,.4)" : "rgba(255,138,69,.4)",
              "stroke-width": "1",
            }),
          );
          const t = make("text", {
            x: String(mid.x),
            y: String(mid.y - 7),
            "text-anchor": "middle",
            fill: isDone ? "#9FE3AA" : "#FFB48F",
            "font-size": "9",
            "font-family": "var(--font-ar)",
          });
          t.textContent = lab;
          g.appendChild(t);
          svg.appendChild(g);
        }
      }
    };
    const center = () => {
      const sc = scrollerRef.current;
      const cur = stageRef.current?.querySelector<HTMLElement>(".slot.now");
      if (!sc || !cur) return;
      sc.scrollLeft = cur.offsetLeft - (sc.clientWidth - cur.offsetWidth) / 2 + 60;
    };
    const all = () => {
      draw();
      center();
    };
    all();
    const timers = [80, 350, 800].map((ms) => window.setTimeout(all, ms));
    window.addEventListener("resize", all);
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("resize", all);
    };
  }, [slots]);

  return (
    <div className="railRoot">
      <div className="app">
        <header className="topbar">
          <div className="tb-r">
            <div className="brand">
              <b>محور</b>
              <span>MEHWAR</span>
            </div>
            <div className="crumb">
              <i>‹</i> محور <i>›</i> <b>خط النهاردة</b>
            </div>
          </div>
          <div className="tb-c">
            <button type="button" className="icobtn" aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
              ‹
            </button>
            <div className="pill">{arDigits(formatArabicDateParts(dateIso).full)}</div>
            <button type="button" className="icobtn" aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
              ›
            </button>
          </div>
          <div className="tb-l">
            <button type="button" className="addbtn" onClick={onAdd}>
              + خطوة
            </button>
            <div className="avat">ع</div>
          </div>
        </header>

        <div className="stage">
          <aside className="rail">
            <div className="ri">⌂</div>
            <div className="ri on">≡</div>
            <div className="ri">▤</div>
            <div className="ri">◔</div>
            <div className="ri">✳</div>
            <div className="sp" />
            <div className="sep" />
            <div className="ri">⚙</div>
          </aside>

          <div className="canvas">
            <div className="scroller" ref={scrollerRef}>
              <div className="inner" ref={stageRef}>
                <svg className="wires" ref={svgRef} />
                <div className="track">
                  {slots.map((slot) => (
                    <div key={slot.key} className={`slot ${slot.kind} ${slot.stagger}`} data-wire={slot.wire}>
                      {slot.kind !== "end" ? (
                        <>
                          <div className="ghost g1" />
                          <div className="ghost g2" />
                          <div className="ghost g3" />
                        </>
                      ) : null}
                      <div className="card" style={{ width: slot.width }}>
                        {slot.kind === "end" ? (
                          <div>
                            <b>
                              خلصت
                              <br />
                              النهاردة
                            </b>
                            <i>{hoursAr(totalMin)}</i>
                          </div>
                        ) : slot.kind === "now" ? (
                          <>
                            {slot.image ? (
                              <div className="thumb" style={{ height: slot.thumb, borderRadius: "20px 20px 0 0" }}>
                                <img src={slot.image} alt="" />
                                <span className="nowtag">دلوقتي</span>
                              </div>
                            ) : (
                              <div className="thumb" style={{ height: slot.thumb, borderRadius: "20px 20px 0 0" }}>
                                <span className="nowtag">دلوقتي</span>
                              </div>
                            )}
                            <div className="pad">
                              <div className="hd">
                                <span className="ic">{slot.letter}</span>
                                <h2>{arTitle(slot.title)}</h2>
                              </div>
                              <div className="rows">
                                <div className="row">
                                  <span className="k">المادة</span>
                                  <span className="v">{slot.subject}</span>
                                </div>
                                <div className="row">
                                  <span className="k">النوع</span>
                                  <span className="v">{slot.kindLabel}</span>
                                </div>
                                <div className="row">
                                  <span className="k">المدة</span>
                                  <span className="v">{durationAr(slot.minutes)}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="cta"
                                onClick={() => active && onComplete(active.id, active.estimateMin)}
                              >
                                {blocker ? `ابدأ من ${arTitle(blocker.title)}` : "ابدأ"}
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="pad">
                            <div className="hd">
                              <span className="ic">{slot.letter}</span>
                              <h2>{arTitle(slot.title)}</h2>
                              {slot.kind === "done" ? <span className="chk">✓</span> : null}
                            </div>
                            {slot.image ? (
                              <div className="thumb" style={{ height: slot.thumb, marginTop: 9 }}>
                                <img src={slot.image} alt="" />
                              </div>
                            ) : (
                              <div className="thumb" style={{ height: slot.thumb, marginTop: 9 }} />
                            )}
                            <div className="rows">
                              {slot.kind === "done" ? (
                                <div className="row">
                                  <span className="k">المادة</span>
                                  <span className="v">{slot.subject}</span>
                                </div>
                              ) : (
                                <div className="row">
                                  <span className="k">المدة</span>
                                  <span className="v">{durationAr(slot.minutes)}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      {slot.kind !== "end" ? (
                        <div className="cap">
                          <b>{slot.captionTop}</b>
                          {slot.captionBottom}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="toolbar">
              <div className="tb on">+</div>
              <div className="tb">−</div>
              <div className="tb">⤢</div>
              <div className="tsep" />
              <div className="tb">◫</div>
              <div className="tb">↺</div>
              <div className="tb">⋯</div>
            </div>
          </div>

          <aside className="panel">
            <div className="ph">
              <h3>إيه اللي بعده؟</h3>
              <p>{`${arDigits(open.length)} مهام فاضلة النهاردة${
                open.length > 0 && open.every((node) => node.estimateMin > 0)
                  ? ` · ${hoursAr(open.reduce((sum, node) => sum + node.estimateMin, 0))}`
                  : ""
              }`}</p>
            </div>
            <div className="pstats">
              <div>
                <div className="n">{arDigits(nodes.length)}</div>
                <div className="l">مهام</div>
              </div>
              <div>
                <div className="n g">{`${arDigits(share)}%`}</div>
                <div className="l">مكتمل</div>
              </div>
              <div>
                <div className="n">{exam ? arDigits(examDays) : "—"}</div>
                <div className="l">أيام للامتحان</div>
              </div>
            </div>
            <div className="plist">
              {open.slice(0, 5).map((node, index) => (
                <div key={node.id} className={`pitem ${index === 0 ? "t1" : ""}`}>
                  <div className="pi">{subjectLetter(node.subjectName)}</div>
                  <div className="pt">
                    <b>{arTitle(node.title)}</b>
                    <span>{`${subjectShortName(node.subjectName)}${node.estimateMin > 0 ? ` · ${arDigits(node.estimateMin)} دقيقة` : ""}`}</span>
                  </div>
                  <button
                    type="button"
                    className="go"
                    aria-label={`افتح ${arTitle(node.title)}`}
                    onClick={() => onManage({ id: node.id, title: node.title })}
                  >
                    ‹
                  </button>
                </div>
              ))}
            </div>
            <div className="pfoot">
              <span>تغطية المنهج</span>
              <b>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</b>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
