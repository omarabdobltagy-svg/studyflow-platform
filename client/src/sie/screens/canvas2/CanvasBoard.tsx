import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowUpLeft, Maximize2, Minimize2, Plus } from "lucide-react";
import { arDigits, formatArabicDateParts, arTitle } from "../../copy/ar";
import { durationAr, num, tasksAr } from "../../copy/format";
import { hoursAr } from "../../copy/ar";
import { subjectLetter, subjectShortName, findSubject } from "../../copy/subjects";
import { subjectToken } from "../../design/subjectTone";
import { estimateText, loadText, sumKnownMinutes } from "../../core/estimate";
import styles from "./CanvasBoard.module.css";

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
  /** The book's own labels for the lesson, when the plan carries them. */
  lessonLabels?: string[];
  /** الوحدة اللي الدرس جواها، من الكتالوج. */
  unitName?: string | null;
  /** مهارات الدروس اللي المهمة دي بتدرّسها. وسوم، مش خطوات. */
  skillTitles?: string[];
  /** محاضرات المستر اللي بتغطي المهمة. فاضية = مفيش محاضرة. */
  resources?: { kind: string; title: string; teacherName?: string | null }[];
  /** The platform record behind the step: who teaches it, and when it was opened. */
  source?: { label: string; teacherName: string; platform: string; openedAt: string | null } | null;
  /** The plan's own sentence about why this step is here. */
  reason?: { text: string } | null;
  /** The day the step is planned for. */
  dueDate?: string | null;
  /** اللي اختاره بنفسه على الكارت ده، أو null لو المنصة هي اللي اختارت. */
  methodChoice?: string | null;
  /** How to study this card, as the server computed or as he chose it. */
  method?: {
    methodId: string;
    nameAr: string;
    source: "ai" | "student";
    chosenAt: string;
    whyAr: string;
    confidence: "confirmed" | "probable";
    steps: { id: string; order: number; label: string; hint: string; minutes: number; done: boolean; doneAt: string | null }[];
    libraryVersion: number;
    variant?: "full" | "quick";
    fullMinutes?: number;
    quickMinutes?: number;
    availableMinutes?: number;
    decisionAr?: string;
    sourceShort?: string;
    isCustom?: boolean;
    nameEn?: string;
    author?: string;
  } | null;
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
export const CANVAS_H = 900;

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


/** One task, drawn as a node: icon, title, a chevron that opens its menu, and
 *  the three controls the reference puts inside a node. */
function TaskNode({
  node,
  variant,
  active,
  onComplete,
  onManage,
  num: nodeNumber,
  when,
}: {
  node: CanvasNode;
  variant: "A" | "B" | "C" | "D";
  active?: boolean;
  onComplete: () => void;
  onManage: () => void;
  num?: string;
  when?: string;
}) {
  const position = variant === "A" ? styles.cardA : variant === "B" ? styles.cardB : variant === "C" ? styles.cardC : styles.cardD;
  return (
    <article
      className={`${styles.card} ${position}`}
      data-card={active ? "active" : undefined}
      data-active={active ? "true" : undefined}
    >
      <span className={styles.portIn} aria-hidden="true" />
      <span className={styles.portOut} aria-hidden="true" />
      {nodeNumber ? <span className={styles.nodeNum}>{nodeNumber}</span> : null}
      {when ? <span className={styles.nodeWhen}>{when}</span> : null}
      <div className={styles.nodeHead}>
        <span className={styles.nodeIcon} style={{ background: subjectToken(node.subjectName) }} aria-hidden="true">
          {subjectLetter(node.subjectName)}
        </span>
        <h2 className={styles.nodeTitle}>{arTitle(node.title)}</h2>
        <button type="button" className={styles.chevron} aria-label={`خيارات: ${arTitle(node.title)}`} onClick={onManage}>
          ⌄
        </button>
      </div>
      <div className={styles.nodeBody}>
        <div className={styles.ctl}>
          <span className={styles.ctlLabel}>المادة</span>
          <span className={styles.ctlValue}>{subjectShortName(node.subjectName)}</span>
        </div>
        <div className={styles.ctl}>
          <span className={styles.ctlLabel}>النوع</span>
          <span className={styles.ctlValue}>{kindWord(node)}</span>
        </div>
        <div className={styles.ctl}>
          <span className={styles.ctlLabel}>المدة</span>
          {/* «مش معروف» لما مفيش رقم — مش صفر ومش شرطة. */}
          <span className={styles.ctlValue}>{estimateText(node, durationAr) ?? "مش معروف"}</span>
        </div>
      </div>
      {/[A-Za-z]/.test(node.title) ? (
        <span className={styles.latinNote}>اسم المحاضرة زي ما هو على المنصة</span>
      ) : null}
      <div className={styles.nodeFoot}>
        <button type="button" className={active ? styles.primary : styles.ghost} onClick={onComplete}>
          خلصت
        </button>
      </div>
    </article>
  );
}

export function CanvasBoard({
  dateIso,
  todayIso,
  hasPlan,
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
  /** Whether the plan holds anything for the day being shown. */
  hasPlan: boolean;
  nodes: CanvasNode[];
  tomorrow: { iso: string; total: number; minutes: number; allTimed?: boolean; firstTitle: string | null };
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
  /* مصدر واحد: نفس الدالة اللي الكارت بيستخدمها. */
  const leftSum = sumKnownMinutes(open);
  const allTimed = open.length > 0 && leftSum.unknownCount === 0;
  const leftMin = leftSum.minutes;
  const coveredPct = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
  const arc = 2 * Math.PI * 26;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;
  const weekMax = Math.max(1, ...weekDays.map((day) => day.minutes));

  const stageRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(false);
  const [wide] = useState(false);
  const [scale, setScale] = useState(1);

  /* One board, two windows. A tablet or a desktop shows the whole canvas, laid
     out to the middle of the screen and never scrolled. A phone shows the same
     board at 1:1 through a window it can drag, opening on the card he is on. */
  useEffect(() => {
    const measure = () => {
      /* The board fills the window it is given, and never blows past the
         width it was drawn at by more than a fifth: a 27-inch screen should
         show the board, not a poster of it. */
      const fitScale = Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H, 1.2);
      /* The width no longer forks the component: the column and the panels
         change through CSS, so the board itself is one board at every size. */
      setScale(fit ? fitScale : 1);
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
    /* The window opens with the active card filling it: a small margin on the
       left of the card, and the head (title + the one stat line) above it. */
    const cardLeft = (rect.left - boardRect.left) / scale;
    const cardTop = (rect.top - boardRect.top) / scale;
    stage.scrollLeft = Math.max(0, cardLeft - 28);
    stage.scrollTop = Math.max(0, cardTop - 8);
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
            {/* one vertical spine through the stations */}
            <g className={styles.wireQuiet}>
              <path d="M 590 520 V 545" />
              <path d="M 590 633 V 655" />
              <path d="M 590 743 V 765" />
            </g>
            <g className={styles.wireLive} filter="url(#wireGlow)">
              <path d="M 590 520 V 545" />
            </g>
          </svg>
          <span className={`${styles.wireLabel} ${styles.wireLabelA}`}>بعدها</span>
          <span className={`${styles.wireLabel} ${styles.wireLabelB}`}>بعدها</span>
          <span className={`${styles.wireLabel} ${styles.wireLabelC}`}>بعدها</span>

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
              {allTimed ? <span className={styles.railMeta}>{hoursAr(leftMin)} فاضلة</span> : null}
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
                <span className={styles.railTitle}>{arTitle(exam.title)}</span>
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
                {tomorrow.total === 0 ? "بكرة فاضي" : tomorrow.firstTitle ?? tasksAr(tomorrow.total)}
              </span>
              <span className={styles.railMeta}>
                {tomorrow.total === 0
                  ? "تحب تحط فيه حاجة؟"
                  : `${formatArabicDateParts(tomorrow.iso).weekday} · ${tasksAr(tomorrow.total)}${tomorrow.allTimed ? ` · ${hoursAr(tomorrow.minutes)}` : ""}`}
              </span>
            </Link>
          </aside>

          {/* ---- the middle: the title and the cards ---- */}
          {!hasPlan ? (
            <article className={`${styles.card} ${styles.cardA}`}>
              <div className={styles.nodeHead}>
                <h2 className={styles.nodeTitle}>مفيش خطة في اليوم ده</h2>
              </div>
              <div className={styles.nodeBody}>
                <div className={styles.ctl}>
                  <span className={styles.ctlLabel}>اليوم</span>
                  <span className={styles.ctlValue}>{arDigits(formatArabicDateParts(dateIso).full)}</span>
                </div>
              </div>
              <div className={styles.nodeFoot}>
                <button type="button" className={styles.primary} onClick={() => onShiftDay(0)}>
                  ارجع للنهاردة
                </button>
              </div>
            </article>
          ) : null}

          {/* One vertical line: the station he is on in the middle of the screen,
              what comes next below it. Each station carries its number and the
              time of the hop that leads to it. */}
          {active ? (
            <TaskNode
              node={active}
              variant="A"
              active
              num={arDigits(1)}
              when="قيد التنفيذ"
              onComplete={() => onComplete(active.id, active.estimateMin)}
              onManage={() => onManage(active)}
            />
          ) : null}

          {open[1] ? (
            <TaskNode
              node={open[1]}
              variant="B"
              num={arDigits(2)}
              when={open[1].estimateMin > 0 ? `التالي · ${durationAr(open[1].estimateMin)}` : "التالي"}
              onComplete={() => onComplete(open[1].id, open[1].estimateMin)}
              onManage={() => onManage(open[1])}
            />
          ) : null}

          {open[2] ? (
            <TaskNode
              node={open[2]}
              variant="C"
              num={arDigits(3)}
              when={open[2].estimateMin > 0 ? `التالي · ${durationAr(open[2].estimateMin)}` : "التالي"}
              onComplete={() => onComplete(open[2].id, open[2].estimateMin)}
              onManage={() => onManage(open[2])}
            />
          ) : null}

          {open[3] ? (
            <TaskNode
              node={open[3]}
              variant="D"
              num={arDigits(4)}
              when={open[3].estimateMin > 0 ? `التالي · ${durationAr(open[3].estimateMin)}` : "التالي"}
              onComplete={() => onComplete(open[3].id, open[3].estimateMin)}
              onManage={() => onManage(open[3])}
            />
          ) : null}

          {done.length > 0 ? (
            <section className={styles.doneBlock} aria-label="اللي خلص النهاردة">
              <span className={styles.doneHead}>{`خلصت النهاردة · ${tasksAr(done.length)}`}</span>
              <ul className={styles.doneList}>
                {done.slice(0, 4).map((node) => (
                  <li key={node.id} className={styles.doneRow}>
                    <span className={styles.doneName}>{arTitle(node.title)}</span>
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


      {/* The head does not belong to the board: it is a fixed strip over it, so
          the phone can move the canvas under a title that stays put. */}
      <header className={styles.head}>
        <div className={styles.headRow}>
          <button type="button" className={styles.dayStep} aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
            ›
          </button>
          <span className={styles.dayPill}>{arDigits(formatArabicDateParts(dateIso).full)}</span>
          <button type="button" className={styles.dayStep} aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
            ‹
          </button>
          <button type="button" className={styles.addBtn} aria-label="أضف مهمة" onClick={onAdd}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <h1 className={styles.title}>المحور</h1>
        <p className={styles.stat}>
          {allTimed ? `${tasksAr(nodes.length)} · ${hoursAr(leftMin)} فاضلة` : tasksAr(nodes.length)}
        </p>
      </header>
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
