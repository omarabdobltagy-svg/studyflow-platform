import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowUpLeft, Maximize2, Minimize2, Plus } from "lucide-react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, num, tasksAr } from "../../copy/format";
import { subjectLetter, subjectShortName, findSubject } from "../../copy/subjects";
import { subjectToken } from "../../design/subjectTone";
import styles from "./HorizonCanvas.module.css";

/**
 * المحور — a canvas, not a feed.
 *
 * The screen is one wide board (1180 × 940) with the cards at fixed places and
 * the orange line drawn between them. A phone is a window onto it: it opens
 * scrolled to the card he is working on, at a scale where the Arabic is
 * readable, and «الكل» pulls back to the whole board. Nothing reflows and
 * nothing is re-ordered: the board is the board at every width.
 *
 * Every number is read from the same snapshot the rest of the app reads.
 */

export interface CanvasNode {
  id: string;
  title: string;
  subjectName: string;
  estimateMin: number;
  status: string;
  kind?: string;
  started?: boolean;
}

export interface CanvasSubject {
  name: string;
  covered: number;
  total: number;
}

export interface CanvasWeekDay {
  date: string;
  minutes: number;
  count: number;
}

export const CANVAS_W = 1180;
export const CANVAS_H = 760;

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

/** «4:12 م» — the hour the plan was last rebuilt, in Cairo time. */
function clockAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  const [hh, mm] = parts.split(":");
  const hour = Number(hh);
  const suffix = hour < 12 ? "ص" : "م";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${arDigits(twelve)}:${arDigits(mm)} ${suffix}`;
}

/** «فاضل 9 أيام» — 3 to 10 take the plural, 11 and up take the singular. */
function daysLeftAr(days: number): string {
  if (days === 0) return "النهاردة";
  if (days === 1) return "فاضل يوم";
  if (days === 2) return "فاضل يومين";
  if (days <= 10) return `فاضل ${arDigits(days)} أيام`;
  return `فاضل ${arDigits(days)} يوم`;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

export function HorizonCanvas({
  dateIso,
  todayIso,
  nodes,
  tomorrow,
  subjects,
  exam,
  weekDays,
  platform,
  coverage,
  updatedAt,
  onComplete,
  onReopen,
  onManage,
  onAdd,
  onShiftDay,
}: {
  dateIso: string;
  todayIso: string;
  nodes: CanvasNode[];
  tomorrow: { iso: string; total: number; minutes: number };
  subjects: CanvasSubject[];
  exam: { title: string; date: string } | null;
  weekDays: CanvasWeekDay[];
  platform: { name: string; total: number; lastAt: string | null } | null;
  coverage: { covered: number; total: number };
  updatedAt: string;
  onComplete: (nodeId: string, minutes: number) => void;
  onReopen: (nodeId: string) => void;
  onManage: (node: { id: string; title: string }) => void;
  onAdd: () => void;
  onShiftDay: (delta: number) => void;
}) {
  const open = nodes.filter((node) => node.status !== "done");
  const done = nodes.filter((node) => node.status === "done");
  const active = open[0] ?? null;
  const leftMin = open.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const coveredPct = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
  const arc = 2 * Math.PI * 26;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;
  const weekMax = Math.max(1, ...weekDays.map((day) => day.minutes));

  const stageRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(false);
  const [wide, setWide] = useState(false);
  const [scale, setScale] = useState(1);

  /* One board, two windows. A tablet or a desktop shows the whole canvas, laid
     out to the middle of the screen and never scrolled. A phone shows the same
     board at 1:1 through a window it can drag, opening on the card he is on. */
  useEffect(() => {
    const measure = () => {
      const isWide = window.innerWidth >= 900;
      /* The board fills the window it is given, and never blows past the
         width it was drawn at by more than a fifth: a 27-inch screen should
         show the board, not a poster of it. */
      const fitScale = Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H, 1.2);
      setWide(isWide);
      if (isWide) {
        setScale(fitScale);
        setFit(true);
      } else {
        setScale(fit ? fitScale : 1);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [fit]);

  /* The phone opens on the card he is working on, not on the corner of the
     board. */
  useEffect(() => {
    if (wide) return;
    const stage = stageRef.current;
    if (!stage) return;
    const board = stage.querySelector<HTMLElement>("[data-board]");
    const card = stage.querySelector<HTMLElement>('[data-card="active"]');
    const rect = card?.getBoundingClientRect();
    const boardRect = board?.getBoundingClientRect();
    if (!rect || !boardRect || !scale) return;
    stage.scrollLeft = Math.max(0, (rect.left - boardRect.left) / scale - 16);
    stage.scrollTop = Math.max(0, (rect.top - boardRect.top) / scale - 150);
  }, [wide, scale]);

  /* Pinch is the browser's own page zoom on the phone; a trackpad pinch on a
     desktop arrives as a ctrl+wheel and is applied to the board itself. */
  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey || wide) return;
    event.preventDefault();
    setFit(false);
    setScale((current) => Math.min(1.6, Math.max(0.3, current - event.deltaY * 0.0016)));
  };

  const subjectRows = useMemo(() => subjects, [subjects]);

  return (
    <div className={styles.stage} ref={stageRef} data-wide={wide ? "true" : undefined} onWheel={onWheel}>
      <div
        className={styles.board}
        data-board
        style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}
      >
        <div
          className={styles.canvas}
          style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})` }}
        >
          {/* the line between the cards, drawn once across the whole board */}
          <svg className={styles.wires} viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} aria-hidden="true">
            <defs>
              <filter id="wireGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <g className={styles.wireQuiet}>
              <path d="M 740 400 C 740 445, 722 425, 722 470" />
              <path d="M 415 400 C 415 445, 398 425, 398 470" />
            </g>
            <g className={styles.wireLive} filter="url(#wireGlow)">
              <path d="M 580 268 C 566 268, 552 258, 540 258" />
            </g>
          </svg>

          {/* ---- right rail: the tree ---- */}
          <aside className={styles.railRight}>
            <div className={styles.lockup}>
              <span className={styles.lockupAr}>مِحور</span>
              <span className={styles.lockupEn}>MEHWAR</span>
            </div>

            <span className={styles.railLabel}>المسار</span>
            <ul className={styles.tree}>
              {subjectRows.map((subject) => {
                const isOn = active?.subjectName === subject.name;
                return (
                  <li key={subject.name} className={styles.treeRow} data-on={isOn ? "true" : undefined}>
                    <span
                      className={styles.treeMark}
                      style={{ background: subjectToken(subject.name) }}
                      aria-hidden="true"
                    >
                      {subjectLetter(subject.name)}
                    </span>
                    <span className={styles.treeName}>{subject.name}</span>
                    <span className={styles.treeCount}>
                      {arDigits(subject.covered)}/{arDigits(subject.total)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <Link to="/progress" className={styles.railPanel} aria-label="تغطية المنهج">
              <span className={styles.panelChip}>
                تغطية المنهج
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.coverage}>
                <svg viewBox="0 0 64 64" className={styles.arc} aria-hidden="true">
                  <circle className={styles.arcTrack} cx="32" cy="32" r="26" />
                  <circle
                    className={styles.arcFill}
                    cx="32"
                    cy="32"
                    r="26"
                    strokeDasharray={`${(coveredPct / 100) * arc} ${arc}`}
                  />
                </svg>
                <span className={styles.coverageNum}>
                  <b>{`${arDigits(coveredPct)}%`}</b>
                  <span>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</span>
                </span>
              </span>
            </Link>

            <Link to="/horizon" className={styles.railPanel} aria-label="خطة النهاردة">
              <span className={styles.panelChip}>
                خطة النهاردة
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.railValue}>{tasksAr(nodes.length)}</span>
              <span className={styles.railMeta}>{durationAr(leftMin)} فاضلة</span>
            </Link>
          </aside>

          {/* ---- left rail: the small panels ---- */}
          <aside className={styles.railLeft}>
            <Link to="/week" className={styles.railPanel} aria-label="نشاط الأسبوع">
              <span className={styles.panelChip}>
                نشاط الأسبوع
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.bars} aria-hidden="true">
                {weekDays.map((day) => (
                  <span
                    key={day.date}
                    className={styles.barCol}
                    data-today={day.date === todayIso ? "true" : undefined}
                  >
                    <span
                      className={styles.bar}
                      style={{ height: `${Math.max(6, Math.round((day.minutes / weekMax) * 100))}%` }}
                    />
                  </span>
                ))}
              </span>
              <span className={styles.railMeta}>
                {weekDays.map((day) => formatArabicDateParts(day.date).weekday).join(" · ")}
              </span>
            </Link>

            {exam ? (
              <Link to="/exams" className={styles.railPanel} aria-label="امتحان قادم">
                <span className={styles.panelChip}>
                  امتحان قادم
                  <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className={styles.railTitle}>{exam.title}</span>
                <span className={styles.railMeta}>
                  {arDigits(formatArabicDateParts(exam.date).dayMonth)}
                  {examDays >= 0 ? ` · ${daysLeftAr(examDays)}` : ""}
                </span>
              </Link>
            ) : null}

            {platform ? (
              <Link to="/teachers" className={styles.railPanel} aria-label="محاضرات المنصة">
                <span className={styles.panelChip}>
                  محاضرات المنصة
                  <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className={styles.railTitle}>{platform.name}</span>
                <span className={styles.railMeta}>
                  {`${arDigits(platform.total)} محاضرة`}
                  {platform.lastAt ? ` · آخر محاضرة ${arDigits(formatArabicDateParts(platform.lastAt).dayMonth)}` : ""}
                </span>
              </Link>
            ) : null}

            <Link to={`/horizon?date=${tomorrow.iso}`} className={styles.railPanel} aria-label="خطة بكرة">
              <span className={styles.panelChip}>
                خطة بكرة
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.railTitle}>
                {tomorrow.total === 0 ? "بكرة فاضي" : tasksAr(tomorrow.total)}
              </span>
              <span className={styles.railMeta}>
                {tomorrow.total === 0 ? "تحب تحط فيه حاجة؟" : durationAr(tomorrow.minutes)}
              </span>
            </Link>
          </aside>

          {/* ---- the middle: the title and the cards ---- */}
          <header className={styles.head}>
            <div className={styles.headRow}>
              <button
                type="button"
                className={styles.dayStep}
                aria-label="اليوم اللي فات"
                onClick={() => onShiftDay(-1)}
              >
                ›
              </button>
              <span className={styles.dayPill}>{arDigits(formatArabicDateParts(dateIso).full)}</span>
              <button
                type="button"
                className={styles.dayStep}
                aria-label="اليوم الجاي"
                onClick={() => onShiftDay(1)}
              >
                ‹
              </button>
              <button type="button" className={styles.addBtn} aria-label="أضف مهمة" onClick={onAdd}>
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
            <h1 className={styles.title}>المحور</h1>
            <p className={styles.stat}>
              {`${tasksAr(nodes.length)} · ${durationAr(leftMin)} فاضلة · آخر تحديث ${clockAr(updatedAt)}`}
            </p>
          </header>

          {active ? (
            <article className={styles.cardA} data-card="active" data-active="true">
              <div className={styles.cardTop}>
                <span className={styles.chip} data-live="true">
                  {active.started ? "شغال" : "دلوقتي"}
                </span>
                <h2 className={styles.cardTitle}>{active.title}</h2>
              </div>
              <dl className={styles.rows}>
                <div className={styles.row}>
                  <dt>المادة</dt>
                  <dd>{subjectShortName(active.subjectName)}</dd>
                </div>
                <div className={styles.row}>
                  <dt>النوع</dt>
                  <dd>{kindWord(active)}</dd>
                </div>
                <div className={styles.row}>
                  <dt>المدة</dt>
                  <dd>{`${arDigits(Math.max(15, active.estimateMin))} دقيقة`}</dd>
                </div>
              </dl>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => onComplete(active.id, active.estimateMin)}
                >
                  خلصت
                </button>
                <button
                  type="button"
                  className={styles.more}
                  aria-label={`خيارات: ${active.title}`}
                  onClick={() => onManage(active)}
                >
                  ⋯
                </button>
              </div>
            </article>
          ) : null}

          {open[1] ? (
            <article className={styles.cardB} data-focus={open[1].subjectName === active?.subjectName ? "true" : undefined}>
              <div className={styles.cardTop}>
                <span className={styles.chip}>{kindWord(open[1])}</span>
                <h2 className={styles.cardTitle}>{open[1].title}</h2>
              </div>
              <dl className={styles.rows}>
                <div className={styles.row}>
                  <dt>المادة</dt>
                  <dd>{subjectShortName(open[1].subjectName)}</dd>
                </div>
                <div className={styles.row}>
                  <dt>المدة</dt>
                  <dd>{`${arDigits(Math.max(15, open[1].estimateMin))} دقيقة`}</dd>
                </div>
              </dl>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => onComplete(open[1].id, open[1].estimateMin)}
                >
                  خلصت
                </button>
                <button
                  type="button"
                  className={styles.more}
                  aria-label={`خيارات: ${open[1].title}`}
                  onClick={() => onManage(open[1])}
                >
                  ⋯
                </button>
              </div>
            </article>
          ) : null}

          {open[2] ? (
            <article className={styles.cardC}>
              <div className={styles.cardTop}>
                <span className={styles.chip}>{kindWord(open[2])}</span>
                <h2 className={styles.cardTitle}>{open[2].title}</h2>
              </div>
              <dl className={styles.rows}>
                <div className={styles.row}>
                  <dt>المادة</dt>
                  <dd>{subjectShortName(open[2].subjectName)}</dd>
                </div>
                <div className={styles.row}>
                  <dt>المدة</dt>
                  <dd>{`${arDigits(Math.max(15, open[2].estimateMin))} دقيقة`}</dd>
                </div>
              </dl>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => onComplete(open[2].id, open[2].estimateMin)}
                >
                  خلصت
                </button>
                <button
                  type="button"
                  className={styles.more}
                  aria-label={`خيارات: ${open[2].title}`}
                  onClick={() => onManage(open[2])}
                >
                  ⋯
                </button>
              </div>
            </article>
          ) : null}

          {open[3] ? (
            <article className={styles.cardD}>
              <div className={styles.cardTop}>
                <span className={styles.chip}>{kindWord(open[3])}</span>
                <h2 className={styles.cardTitle}>{open[3].title}</h2>
              </div>
              <dl className={styles.rows}>
                <div className={styles.row}>
                  <dt>المادة</dt>
                  <dd>{subjectShortName(open[3].subjectName)}</dd>
                </div>
                <div className={styles.row}>
                  <dt>المدة</dt>
                  <dd>{`${arDigits(Math.max(15, open[3].estimateMin))} دقيقة`}</dd>
                </div>
              </dl>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => onComplete(open[3].id, open[3].estimateMin)}
                >
                  خلصت
                </button>
                <button
                  type="button"
                  className={styles.more}
                  aria-label={`خيارات: ${open[3].title}`}
                  onClick={() => onManage(open[3])}
                >
                  ⋯
                </button>
              </div>
            </article>
          ) : null}

          {done.length > 0 ? (
            <section className={styles.doneBlock} aria-label="اللي خلص النهاردة">
              <span className={styles.doneHead}>{`خلصت النهاردة · ${tasksAr(done.length)}`}</span>
              <ul className={styles.doneList}>
                {done.slice(0, 4).map((node) => (
                  <li key={node.id} className={styles.doneRow}>
                    <span className={styles.doneName}>{node.title}</span>
                    <button type="button" className={styles.reopen} onClick={() => onReopen(node.id)}>
                      رجّعها
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        className={styles.zoomBtn}
        data-wide={wide ? "true" : undefined}
        onClick={() => setFit(!fit)}
        aria-label={fit ? "قرّب على الكارت" : "شوف الخريطة كلها"}
      >
        {fit ? <Minimize2 size={14} strokeWidth={2} aria-hidden="true" /> : <Maximize2 size={14} strokeWidth={2} aria-hidden="true" />}
        {fit ? "قرّب" : "الكل"}
      </button>
    </div>
  );
}
