import React, { useEffect, useRef } from "react";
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

  const trackRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);

  /* The line opens with the hero in the middle of the band. */
  useEffect(() => {
    const track = trackRef.current;
    const hero = heroRef.current;
    if (!track || !hero) return;
    const trackRect = track.getBoundingClientRect();
    const heroRect = hero.getBoundingClientRect();
    track.scrollLeft += heroRect.left + heroRect.width / 2 - (trackRect.left + trackRect.width / 2);
  }, [active?.id]);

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
          <div className="lane">
            <div className="glow" />
            <div className="rail" style={{ ["--p" as string]: `${share}%` }} />
            <div className="track" ref={trackRef}>
              {done.map((node) => (
                <article key={node.id} className="node done">
                  <div className="card-top">
                    <span className="mark">✓</span>
                    <h2>{node.title}</h2>
                    <span className="dotst g" />
                  </div>
                  <figure className="media">
                    <img src={coverFor(node.subjectName).src} alt="" />
                    <figcaption>{coverFor(node.subjectName).caption}</figcaption>
                  </figure>
                  <div className="rows">
                    <div className="row">
                      <span className="k">المادة</span>
                      <span className="v">{subjectShortName(node.subjectName)}</span>
                    </div>
                  </div>
                  <button type="button" className="link" onClick={() => onReopen(node.id)}>
                    رجّعها
                  </button>
                </article>
              ))}

              {!hasPlan ? (
                <article className="node end">
                  <div>
                    <b>مفيش خطة في اليوم ده</b>
                    <i>ارجع للنهاردة</i>
                  </div>
                </article>
              ) : null}

              {active ? (
                <article className="node hero" ref={heroRef}>
                  <figure className="media">
                    <img src={coverFor(active.subjectName).src} alt="" />
                    <span className="now-tag">{active.started ? "قيد التغطية" : "دلوقتي"}</span>
                    <figcaption>{coverFor(active.subjectName).caption}</figcaption>
                  </figure>
                  <div className="card-top">
                    <span className="mark on">{subjectLetter(active.subjectName)}</span>
                    <h2>{active.title}</h2>
                    <button
                      type="button"
                      className="chev"
                      aria-label={`خيارات: ${active.title}`}
                      onClick={() => onManage(active)}
                    >
                      ⌄
                    </button>
                  </div>
                  <div className="rows">
                    <div className="row">
                      <span className="k">المادة</span>
                      <span className="v">{subjectShortName(active.subjectName)}</span>
                    </div>
                    <div className="row">
                      <span className="k">النوع</span>
                      <span className="v">{kindWord(active)}</span>
                    </div>
                    <div className="row">
                      <span className="k">المدة</span>
                      <span className="v">{`${arDigits(Math.max(15, active.estimateMin))} دقيقة`}</span>
                    </div>
                    {blocker ? (
                      <div className="row">
                        <span className="k">قبلها</span>
                        <span className="v">{blocker.title}</span>
                      </div>
                    ) : null}
                  </div>
                  <button type="button" className="cta" onClick={() => onComplete(active.id, active.estimateMin)}>
                    {blocker ? `ابدأ من ${blocker.title}` : "ابدأ"}
                  </button>
                </article>
              ) : null}

              {ahead.map((node, index) => (
                <article key={node.id} className={`node next ${["w1", "w2", "w3"][index] ?? ""}`}>
                  <div className="card-top">
                    <span className="mark">{subjectLetter(node.subjectName)}</span>
                    <h2>{node.title}</h2>
                  </div>
                  <figure className="media">
                    <img src={coverFor(node.subjectName).src} alt="" />
                    <figcaption>{coverFor(node.subjectName).caption}</figcaption>
                  </figure>
                  <div className="rows">
                    <div className="row">
                      <span className="k">المدة</span>
                      <span className="v">{`${arDigits(Math.max(15, node.estimateMin))} دقيقة`}</span>
                    </div>
                  </div>
                </article>
              ))}

              <article className="node end">
                <div>
                  <b>خلصت النهاردة</b>
                  <i>{durationAr(totalMin)}</i>
                </div>
              </article>
            </div>
            <div className="mask" />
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
