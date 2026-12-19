import React, { useEffect, useMemo, useRef } from "react";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import { durationAr, tasksAr } from "../../copy/format";
import { subjectLetter, subjectShortName } from "../../copy/subjects";
import type { CanvasNode, CanvasSubject, CanvasWeekDay } from "./CanvasBoard";
import styles from "./RailBoard.module.css";

/**
 * المحور — the day's line, for a tablet and a desktop.
 *
 * Ported from the reference file: the same classes, the same sizes, the same
 * rail under the cards with a stem down to each node. The rail never runs
 * through a card; every card stands on the rail through its own stem.
 *
 * Only the numbers are ours: they come from the same snapshot the rest of the
 * app reads.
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
const COVER: Record<string, string> = {
  "اللغة العربية": "/mehwar/img/ar-cand-a.jpg",
  "اللغة الإنجليزية": "/mehwar/img/en-milton.jpg",
  "التاريخ": "/mehwar/img/hero-1919.jpg",
  "البرمجة والذكاء الاصطناعي": "/mehwar/img/cs-eniac.jpg",
};

function coverFor(subjectName: string): string {
  return COVER[subjectName] ?? "/mehwar/img/hero-1919.jpg";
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
    const dx = heroRect.left + heroRect.width / 2 - (trackRect.left + trackRect.width / 2);
    track.scrollLeft += dx;
  }, [active?.id]);

  const nextClass = useMemo(() => [styles.w1, styles.w2, styles.w3], []);

  return (
    <div className={styles.app}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <b>محور</b>
          <span>MEHWAR</span>
        </div>
        <div className={styles.date}>
          <button type="button" aria-label="اليوم اللي فات" onClick={() => onShiftDay(-1)}>
            ‹
          </button>
          <div className={styles.pill}>{arDigits(formatArabicDateParts(dateIso).full)}</div>
          <button type="button" aria-label="اليوم الجاي" onClick={() => onShiftDay(1)}>
            ›
          </button>
        </div>
        <button type="button" className={styles.plus} aria-label="أضف مهمة" onClick={onAdd}>
          +
        </button>
      </header>

      <section className={styles.dayhead}>
        <div className={styles["dh-right"]}>
          <div className={styles.eyebrow}>{`النهاردة · ${arDigits(formatArabicDateParts(dateIso).full)}`}</div>
          <h1>خط اليوم</h1>
        </div>
        <div className={styles.stats}>
          <div className={styles.stat}>
            <div className={styles.n}>{arDigits(nodes.length)}</div>
            <div className={styles.l}>خطوات</div>
          </div>
          <div className={styles.stat}>
            <div className={styles.n}>{durationAr(totalMin)}</div>
            <div className={styles.l}>دقيقة</div>
          </div>
          <div className={`${styles.stat} ${styles.green}`}>
            <div className={styles.n}>{`${arDigits(share)}%`}</div>
            <div className={styles.l}>مكتمل</div>
          </div>
        </div>
      </section>

      <section className={styles.band}>
        <div className={styles.lane}>
          <div className={styles.glow} />
          <div className={styles.rail} style={{ ["--p" as string]: `${share}%` }} />
          <div className={styles.track} ref={trackRef}>
            {done.map((node) => (
              <article key={node.id} className={`${styles.node} ${styles.done}`}>
                <span className={styles.ck}>✓</span>
                <div className={styles.t}>{node.title}</div>
                <div className={styles.m}>{`${subjectShortName(node.subjectName)} · ${arDigits(Math.max(15, node.estimateMin))} دقيقة`}</div>
              </article>
            ))}

            {!hasPlan ? (
              <article className={`${styles.node} ${styles.end}`}>
                <div>
                  <b>مفيش خطة في اليوم ده</b>
                  <i>ارجع للنهاردة</i>
                </div>
              </article>
            ) : null}

            {active ? (
              <article className={`${styles.node} ${styles.hero}`} ref={heroRef}>
                <div className={styles["hero-img"]} style={{ backgroundImage: `url(${coverFor(active.subjectName)})` }}>
                  <span className={styles["now-tag"]}>{active.started ? "قيد التغطية" : "دلوقتي"}</span>
                </div>
                <div className={styles["hero-body"]}>
                  <div className={styles["hero-row"]}>
                    <div className={styles.subj}>
                      <i>{subjectLetter(active.subjectName)}</i> {subjectShortName(active.subjectName)}
                    </div>
                    <button
                      type="button"
                      className={styles.chevron}
                      aria-label={`خيارات: ${active.title}`}
                      onClick={() => onManage(active)}
                    >
                      ⌄
                    </button>
                  </div>
                  <h2>{active.title}</h2>
                  <div className={styles.m}>{`${kindWord(active)} · ${arDigits(Math.max(15, active.estimateMin))} دقيقة`}</div>
                  {blocker ? <div className={styles.m}>{`قبلها: ${blocker.title}`}</div> : null}
                  <button type="button" className={styles.btn} onClick={() => onComplete(active.id, active.estimateMin)}>
                    {blocker ? `ابدأ من ${blocker.title}` : "ابدأ"}
                  </button>
                </div>
              </article>
            ) : null}

            {ahead.map((node, index) => (
              <article key={node.id} className={`${styles.node} ${styles.next} ${nextClass[index] ?? ""}`}>
                <div className={styles.subj}>
                  <i>{subjectLetter(node.subjectName)}</i> {subjectShortName(node.subjectName)}
                </div>
                <div className={styles.t}>{node.title}</div>
                <div className={styles.m}>{`${arDigits(Math.max(15, node.estimateMin))} دقيقة`}</div>
              </article>
            ))}

            <article className={`${styles.node} ${styles.end}`}>
              <div>
                <b>خلصت النهاردة</b>
                <i>{durationAr(totalMin)}</i>
              </div>
            </article>
          </div>
          <div className={styles.mask} />
        </div>
      </section>

      <section className={styles.strip}>
        <div className={styles.mini}>
          <div>
            <div className={styles.k}>تغطية المنهج</div>
            <div className={styles.s}>{`${arDigits(coverage.covered)} من ${arDigits(coverage.total)} محاضرة`}</div>
          </div>
          <div className={`${styles.grp} ${styles.g}`}>
            <div className={styles.v}>{`${arDigits(coveredPct)}%`}</div>
          </div>
        </div>
        {exam ? (
          <div className={styles.mini}>
            <div>
              <div className={styles.k}>الامتحان القادم</div>
              <div className={styles.s}>{`${exam.title} · ${daysLeftAr(examDays)}`}</div>
            </div>
            <div className={styles.grp}>
              <div className={styles.v}>{arDigits(formatArabicDateParts(exam.date).dayMonth)}</div>
            </div>
          </div>
        ) : null}
        {platform ? (
          <div className={styles.mini}>
            <div>
              <div className={styles.k}>محاضرات المنصة</div>
              <div className={styles.s}>{platform.name}</div>
            </div>
            <div className={styles.grp}>
              <div className={styles.v}>{arDigits(platform.total)}</div>
            </div>
          </div>
        ) : null}
        <div className={styles.mini}>
          <div>
            <div className={styles.k}>{`بكرة · ${formatArabicDateParts(tomorrow.iso).weekday}`}</div>
            <div className={styles.s}>
              {tomorrow.total === 0 ? "فاضي — تحب تحط فيه حاجة؟" : durationAr(tomorrow.minutes)}
            </div>
          </div>
          <div className={styles.grp}>
            <div className={styles.v}>{tomorrow.total === 0 ? "—" : tasksAr(tomorrow.total)}</div>
          </div>
        </div>
      </section>
    </div>
  );
}
