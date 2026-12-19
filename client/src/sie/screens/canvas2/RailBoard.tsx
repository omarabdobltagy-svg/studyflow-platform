import React, { useEffect, useMemo, useRef } from "react";
import { Link } from "wouter";
import { ArrowUpLeft, Check, Plus } from "lucide-react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, tasksAr } from "../../copy/format";
import { subjectLetter, subjectShortName } from "../../copy/subjects";
import { subjectToken } from "../../design/subjectTone";
import type { CanvasNode, CanvasSubject, CanvasWeekDay } from "./CanvasBoard";
import styles from "./RailBoard.module.css";

/**
 * المحور — the day as one track, for a tablet and a desktop.
 *
 * The plan is linear, so the screen is one rail running right to left: the
 * first step on the right, the last on the left, the finished part of the rail
 * in orange and the rest faint. The cards hang under the rail on one axis, and
 * the step he is on is the loudest thing on the screen by a wide margin.
 *
 * The phone keeps the board it already has; this is the wide shape of the same
 * day, from the same snapshot.
 */

/** The reference's own public-domain covers, one per subject. */
const COVER: Record<string, string> = {
  "اللغة العربية": "/mehwar/img/ar-cand-a.jpg",
  "اللغة الإنجليزية": "/mehwar/img/en-milton.jpg",
  "التاريخ": "/mehwar/img/hero-1919.jpg",
  "البرمجة والذكاء الاصطناعي": "/mehwar/img/cs-eniac.jpg",
};

function coverFor(subjectName: string): string {
  return COVER[subjectName] ?? "/mehwar/img/hero-1919.jpg";
}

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
  /** The earlier lesson this step cannot be understood without. */
  title: string;
  /** The day it sits on, when the plan holds it. */
  dateLabel: string | null;
  /** The node id, when the same day already carries it. */
  nodeId: string | null;
}

export function RailBoard({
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
  const leftMin = open.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const totalMin = nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const share = nodes.length > 0 ? Math.round((done.length / nodes.length) * 100) : 0;
  const coveredPct = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;
  const allDone = nodes.length > 0 && open.length === 0;

  /* The track is one row of slots; the current one is wider than the rest, so
     the row's own widths decide the scroll and the centring. */
  const stageRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const card = activeRef.current;
    if (!stage || !card) return;
    /* Measured, not computed from offsetLeft: the card sits inside its slot, so
       offsetLeft is relative to the slot and every scroll the screen asked for
       landed on the wrong card. */
    const stageRect = stage.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const dx = cardRect.left + cardRect.width / 2 - (stageRect.left + stageRect.width / 2);
    stage.scrollLeft += dx;
  }, [active?.id]);

  const slots = useMemo(() => nodes, [nodes]);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.headTop}>
          <button type="button" className={styles.dayStep} aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
            ›
          </button>
          <span className={styles.dayPill}>{arDigits(formatArabicDateParts(dateIso).full)}</span>
          <button type="button" className={styles.dayStep} aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
            ‹
          </button>
          <span className={styles.eyebrow}>النهاردة</span>
          <button type="button" className={styles.addBtn} aria-label="أضف مهمة" onClick={onAdd}>
            <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        {/* The day said in three numbers, at the size they deserve. */}
        <div className={styles.figures}>
          <span className={styles.figure}>
            <b>{arDigits(nodes.length)}</b>
            <span>خطوات</span>
          </span>
          <span className={styles.figureRule} aria-hidden="true" />
          <span className={styles.figure}>
            <b>{durationAr(totalMin)}</b>
            <span>النهاردة</span>
          </span>
          <span className={styles.figureRule} aria-hidden="true" />
          <span className={styles.figure}>
            <b>{`${arDigits(share)}%`}</b>
            <span>خلصت</span>
          </span>
        </div>
        <span className={styles.progressBar} aria-hidden="true">
          <span className={styles.progressFill} style={{ width: `${share}%` }} />
        </span>
      </header>

      {!hasPlan ? (
        <div className={styles.emptyDay}>
          <p className={styles.emptyTitle}>مفيش خطة في اليوم ده</p>
          <button type="button" className={styles.start} onClick={() => onShiftDay(0)}>
            ارجع للنهاردة
          </button>
        </div>
      ) : (
        <div className={styles.stage} ref={stageRef}>
          <div className={styles.track}>
            <span className={styles.rail} aria-hidden="true">
              <span className={styles.railDone} style={{ width: `${share}%` }} />
            </span>

            {blocker ? (
              <div className={styles.slot} data-kind="prereq">
                <span className={styles.node} data-state="blocker" aria-hidden="true" />
                <div className={styles.prereqCard}>
                  <span className={styles.prereqTag}>
                    {blocker.dateLabel ? `ناقص من قبل · ${blocker.dateLabel}` : "ناقص من قبل"}
                  </span>
                  <h3 className={styles.prereqTitle}>{blocker.title}</h3>
                </div>
              </div>
            ) : null}

            {slots.map((node, index) => {
              const isDone = node.status === "done";
              const isActive = active?.id === node.id;
              const state = isDone ? "done" : isActive ? "now" : "next";
              return (
                <div
                  key={node.id}
                  className={styles.slot}
                  data-state={state}
                  ref={isActive ? activeRef : undefined}
                >
                  <span className={styles.node} data-state={state} aria-hidden="true">
                    {isDone ? <Check size={10} strokeWidth={3.2} /> : null}
                  </span>
                  {isActive ? <span className={styles.nowLabel}>الخطوة اللي عليك دلوقتي</span> : null}
                  <article className={styles.card}>
                    {isActive ? (
                      <span className={styles.cover}>
                        <img src={coverFor(node.subjectName)} alt="" />
                        <span className={styles.coverTag}>{node.started ? "قيد التغطية" : "دلوقتي"}</span>
                      </span>
                    ) : null}
                    <div className={styles.cardTop}>
                      <span className={styles.stepNum}>{arDigits(index + 1)}</span>
                      <span
                        className={styles.subjectMark}
                        style={{ background: subjectToken(node.subjectName) }}
                        aria-hidden="true"
                      >
                        {subjectLetter(node.subjectName)}
                      </span>
                      <span className={styles.subjectName}>{subjectShortName(node.subjectName)}</span>
                      <button
                        type="button"
                        className={styles.chevron}
                        aria-label={`خيارات: ${node.title}`}
                        onClick={() => onManage(node)}
                      >
                        ⌄
                      </button>
                    </div>
                    <h2 className={styles.cardTitle}>{node.title}</h2>
                    <div className={styles.meta}>
                      <span>{kindWord(node)}</span>
                      <span className={styles.dot} aria-hidden="true" />
                      <span>{`${arDigits(Math.max(15, node.estimateMin))} دقيقة`}</span>
                    </div>
                    {isActive && blocker ? (
                      <span className={styles.beforeTag}>{`قبلها: ${blocker.title}`}</span>
                    ) : null}
                    {isDone ? (
                      <button type="button" className={styles.reopen} onClick={() => onReopen(node.id)}>
                        رجّعها
                      </button>
                    ) : null}
                    {isActive ? (
                      <button
                        type="button"
                        className={styles.start}
                        onClick={() => onComplete(node.id, node.estimateMin)}
                      >
                        {blocker ? `ابدأ من ${blocker.title}` : "ابدأ"}
                      </button>
                    ) : null}
                  </article>
                </div>
              );
            })}

            <div className={styles.slot} data-state={allDone ? "now" : "end"}>
              <span className={styles.node} data-state={allDone ? "now" : "end"} aria-hidden="true">
                {allDone ? <Check size={10} strokeWidth={3.2} /> : null}
              </span>
              <span className={styles.endLabel}>خلصت النهاردة</span>
            </div>
          </div>
        </div>
      )}

      <footer className={styles.strip}>
        <Link to="/progress" className={styles.footCard}>
          <span className={styles.footLabel}>تغطية المنهج</span>
          <span className={styles.footValue}>{`${arDigits(coveredPct)}%`}</span>
          <span className={styles.footMeta}>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</span>
        </Link>
        {exam ? (
          <Link to="/exams" className={styles.footCard}>
            <span className={styles.footLabel}>الامتحان القادم</span>
            <span className={styles.footValue}>{arDigits(formatArabicDateParts(exam.date).dayMonth)}</span>
            <span className={styles.footMeta}>{`${exam.title} · ${daysLeftAr(examDays)}`}</span>
          </Link>
        ) : null}
        {platform ? (
          <Link to="/teachers" className={styles.footCard}>
            <span className={styles.footLabel}>محاضرات المنصة</span>
            <span className={styles.footValue}>{arDigits(platform.total)}</span>
            <span className={styles.footMeta}>{platform.name}</span>
          </Link>
        ) : null}
        <Link to={`/horizon?date=${tomorrow.iso}`} className={styles.footCard}>
          <span className={styles.footLabel}>{`بكرة · ${formatArabicDateParts(tomorrow.iso).weekday}`}</span>
          <span className={styles.footValue}>
            {tomorrow.total === 0 ? "فاضي" : tasksAr(tomorrow.total)}
          </span>
          <span className={styles.footMeta}>
            {tomorrow.total === 0 ? "تحب تحط فيه حاجة؟" : durationAr(tomorrow.minutes)}
          </span>
        </Link>
      </footer>
    </div>
  );
}
