import React from "react";
import { Link } from "wouter";
import { ArrowUpLeft, Check, Plus } from "lucide-react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, tasksAr } from "../../copy/format";
import { subjectLetter, subjectShortName } from "../../copy/subjects";
import { subjectToken } from "../../design/subjectTone";
import styles from "./HorizonCanvas.module.css";

/**
 * المحور — the day as one line.
 *
 * The plan is linear: one step after another. So the screen is a single spine
 * down the middle, the steps hung on it in order, the finished part of the
 * spine in orange and the rest faint. The step he is on is the loudest thing on
 * the page and the only card with a button; what is behind it is quiet, and
 * what is ahead is legible but not shouting.
 *
 * The visual language (near-black, one signal orange, IBM Plex Arabic, the
 * card, the small panels) comes from the reference; the canvas does not.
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

export function HorizonCanvas({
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
  hasPlan: boolean;
  nodes: CanvasNode[];
  tomorrow: { iso: string; total: number; minutes: number; firstTitle: string | null };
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
  const done = nodes.filter((node) => node.status === "done");
  const open = nodes.filter((node) => node.status !== "done");
  const active = open[0] ?? null;
  const leftMin = open.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const totalMin = nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const share = nodes.length > 0 ? Math.round((done.length / nodes.length) * 100) : 0;
  const coveredPct = coverage.total > 0 ? Math.round((coverage.covered / coverage.total) * 100) : 0;
  const examDays = exam ? daysBetween(todayIso, exam.date) : 0;
  const allDone = nodes.length > 0 && open.length === 0;

  return (
    <div className={styles.page}>
      {/* The head is a fixed strip: the date, one line of numbers and the day's
          progress. The first 300px of the phone carry it, the current step and
          its button. */}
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
            <Plus size={17} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <h1 className={styles.title}>المحور</h1>
        <p className={styles.stat}>
          {`${tasksAr(nodes.length)} · ${durationAr(leftMin)} · آخر تحديث ${clockAr(updatedAt)}`}
        </p>
        <span className={styles.bar} aria-hidden="true">
          <span className={styles.barFill} style={{ width: `${share}%` }} />
        </span>
      </header>

      <div className={styles.shell}>
        <main className={styles.line}>
          <span className={styles.spine} aria-hidden="true">
            <span className={styles.spineDone} style={{ height: `${share}%` }} />
          </span>

          {!hasPlan ? (
            <article className={styles.emptyDay}>
              <p className={styles.emptyTitle}>مفيش خطة في اليوم ده</p>
              <button type="button" className={styles.primary} onClick={() => onShiftDay(0)}>
                ارجع للنهاردة
              </button>
            </article>
          ) : null}

          {nodes.map((node, index) => {
            const isDone = node.status === "done";
            const isActive = active?.id === node.id;
            const state = isDone ? "done" : isActive ? "now" : "next";
            return (
              <div key={node.id} className={styles.step} data-state={state}>
                <span className={styles.node} aria-hidden="true">
                  {isDone ? <Check size={9} strokeWidth={3.2} /> : null}
                </span>
                {isActive ? <span className={styles.nowLabel}>الخطوة اللي عليك دلوقتي</span> : null}
                <article className={styles.card}>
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
                      ابدأ
                    </button>
                  ) : null}
                </article>
              </div>
            );
          })}

          {nodes.length > 0 ? (
            <div className={styles.step} data-state={allDone ? "now" : "end"}>
              <span className={styles.node} aria-hidden="true">
                {allDone ? <Check size={9} strokeWidth={3.2} /> : null}
              </span>
              <p className={styles.endLabel}>خلصت النهاردة</p>
            </div>
          ) : null}

          <Link to={`/horizon?date=${tomorrow.iso}`} className={styles.tomorrowRow}>
            <span className={styles.tomorrowLabel}>
              بكرة · {formatArabicDateParts(tomorrow.iso).weekday}
            </span>
            <span className={styles.tomorrowValue}>
              {tomorrow.total === 0
                ? "فاضي — تحب تحط فيه حاجة؟"
                : `${tasksAr(tomorrow.total)} · ${durationAr(tomorrow.minutes)}`}
            </span>
          </Link>
        </main>

        {/* The side column: small and quiet, it must not compete with the line. */}
        <aside className={styles.side}>
          <Link to="/progress" className={styles.panel}>
            <span className={styles.panelChip}>
              تغطية المنهج
              <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className={styles.panelValue}>{`${arDigits(coveredPct)}%`}</span>
            <span className={styles.panelMeta}>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</span>
          </Link>

          {exam ? (
            <Link to="/exams" className={styles.panel}>
              <span className={styles.panelChip}>
                امتحان قادم
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.panelTitle}>{exam.title}</span>
              <span className={styles.panelMeta}>
                {arDigits(formatArabicDateParts(exam.date).dayMonth)}
                {examDays >= 0 ? ` · ${daysLeftAr(examDays)}` : ""}
              </span>
            </Link>
          ) : null}

          {platform ? (
            <Link to="/teachers" className={styles.panel}>
              <span className={styles.panelChip}>
                محاضرات المنصة
                <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
              </span>
              <span className={styles.panelTitle}>{platform.name}</span>
              <span className={styles.panelMeta}>{`${arDigits(platform.total)} محاضرة`}</span>
            </Link>
          ) : null}

          <Link to="/week" className={styles.panel}>
            <span className={styles.panelChip}>
              نشاط الأسبوع
              <ArrowUpLeft size={11} strokeWidth={2} aria-hidden="true" />
            </span>
            <span className={styles.bars} aria-hidden="true">
              {weekDays.map((day) => {
                const max = Math.max(1, ...weekDays.map((entry) => entry.minutes));
                return (
                  <span key={day.date} className={styles.barCol} data-today={day.date === todayIso ? "true" : undefined}>
                    <span
                      className={styles.barTick}
                      style={{ height: `${day.minutes === 0 ? 0 : Math.max(8, Math.round((day.minutes / max) * 100))}%` }}
                    />
                  </span>
                );
              })}
            </span>
            <span className={styles.panelMeta}>دقايق مذاكرة فعلية</span>
          </Link>
        </aside>
      </div>

      <p className={styles.totalLine}>{`النهاردة ${tasksAr(nodes.length)} · ${durationAr(totalMin)}`}</p>
    </div>
  );
}
