import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
import { clock, durationAr, num } from "../../copy/format";
import { useBootstrap } from "../../core/hooks";
import {
  fetchPriorityWeights,
  setPriorityWeight,
  WEIGHT_WORD,
  type WeightItem,
  type WeightLevel,
} from "../../core/priorityWeights";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Sheet, Skeleton} from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { AiProgressSection } from "../ai/AiProgressScreen";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "../week/planClock";
import styles from "./ProgressScreen.module.css";

type PriorityLevel = "high" | "medium" | "low" | "unknown";

type ProgramChild = {
  id: string;
  kind: "quiz" | "homework" | "video" | "file";
  title: string;
  durationSec: number | null;
  grade: number | null;
  done: boolean;
  priority: { level: PriorityLevel; label: string; reason: string };
};

type ProgramLecture = {
  id: string;
  order: number;
  title: string | null;
  state: "locked" | "open" | "done";
  after: number | null;
  next: number | null;
  children: ProgramChild[];
};

/**
 * The engine hands some measures as a single number and some as a ratio
 * ("549/615" for actual against planned minutes). Reading a ratio through
 * Number() turns it into 0, which is how this row once printed "0 دقيقة"
 * next to a caption that said 549. Render what the engine sent.
 */
function metricValueText(value: string, unit: string): string {
  const raw = num(String(value)).trim();
  const pretty = /^\d+\s*\/\s*\d+$/.test(raw) ? raw.replace(/\s*\/\s*/, " / ") : raw;
  return unit === "%" ? `${pretty}%` : `${pretty} ${unit}`;
}

/** Metric rows measured in minutes. In task mode none of them is rendered. */
const TIME_METRIC_IDS = new Set(["m_actual_est"]);

const KIND_WORD: Record<ProgramChild["kind"], string> = {
  quiz: "كويز",
  homework: "واجب",
  video: "فيديو",
  file: "ملف",
};

/**
 * The count is a number in the data, so the sentence is built here rather than
 * stored as a title. The programme's own docstring says durations and grades
 * are numbers and are never baked into a title string; the stored title still
 * carries the count for other screens, so the kind word is stripped before it
 * is shown next to the kind chip.
 */
function childTitleText(child: ProgramChild): string {
  const stored = child.title.replace(/^كويز\s+/, "").trim();
  if (child.kind === "quiz" && child.grade !== null) return `من ${num(child.grade)} سؤال`;
  return stored || KIND_WORD[child.kind];
}

const STATE_WORD: Record<ProgramLecture["state"], string> = {
  open: "متاح",
  locked: "مقفول",
  done: "خلصت",
};

/**
 * Progress is read as a shape, not as a list of cards: one band for the whole
 * syllabus, one track per subject, the real minutes of the last two weeks, and
 * the program lectures as a ladder you move down. Every number comes from the
 * snapshot; nothing here is estimated by the screen.
 */
export function ProgressScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  /* The one task/time switch. This screen used to ignore it: the setting changed
     six other screens and left the screen named التقدم answering in minutes no
     matter what the student chose. In task mode the numbers are steps and the
     minutes rows and the minutes band are not shown at all, because a step
     screen that still prints a clock is the same screen with a different number
     bolted on. */
  const { metric } = useSieMetric();
  const clockMode = showsClock(metric);
  const planMode = snapshot?.plan.mode;
  /* Minutes in the plan: what is done and what the whole plan holds. */
  const minuteTotals = (() => {
    let all = 0;
    let done = 0;
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes) {
        if (node.kind === "exam" || node.kind === "buffer") continue;
        const minutes = node.estimateMin ?? 0;
        all += minutes;
        if (node.status === "done") done += minutes;
      }
    }
    return { all, done };
  })();
  const sheets = useSheetParams();
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  // The full-screen view already had a close button; Escape closes it too.
  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);
  const [openLecture, setOpenLecture] = useState<ProgramLecture | null>(null);
  const [weights, setWeights] = useState<Record<string, WeightItem>>({});
  const [weightsState, setWeightsState] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);

  const bySubject = snapshot?.progress.bySubject ?? [];
  // Coverage is the hero of this screen, so its own metric row would repeat the
  // same number twice. Only the other measures get a row.
  const metrics = (snapshot?.progress.metrics ?? []).filter((metric) => metric.metricId !== "m_coverage");
  const daily = snapshot?.progress.daily14 ?? [];
  const stepTotals = useMemo(() => {
    let done = 0;
    let all = 0;
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes) {
        all += 1;
        if (node.status === "done") done += 1;
      }
    }
    return { done, all };
  }, [snapshot]);
  /* in task mode the minutes rows are not shown, and the minutes band is not
     drawn: the student chose steps, so the screen answers in steps */
  const shownMetrics = clockMode ? metrics : metrics.filter((row) => !TIME_METRIC_IDS.has(row.metricId));
  const programLectures = snapshot?.progress.programLectures ?? null;
  const programTeacher =
    snapshot?.settings.teachers.find((teacher) => teacher.subjectId === "PROG_AI_G2_BAC")?.teacherName ?? null;

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${bySubject.length}`);

  const totals = useMemo(() => {
    let covered = 0;
    let total = 0;
    let actualMin = 0;
    let estimatedMin = 0;
    for (const subject of bySubject) {
      covered += Math.max(0, subject.coveredLessons);
      total += Math.max(0, subject.totalLessons);
      actualMin += Math.max(0, subject.actualMin ?? 0);
      estimatedMin += Math.max(0, subject.estimatedMin ?? 0);
    }
    return {
      covered,
      total,
      actualMin,
      estimatedMin,
      pct: total > 0 ? Math.round((covered / total) * 100) : 0,
    };
  }, [bySubject]);

  // The 14-day band: the tallest real minute count sets the scale, so the bars
  // read as proportion of the student's own heaviest day, not of a made-up cap.
  const dayScale = useMemo(() => {
    const peak = daily.reduce((max, day) => Math.max(max, day.actualMin, day.estimatedMin), 0);
    return peak > 0 ? peak : 1;
  }, [daily]);

  const daysWithWork = daily.filter((day) => day.actualMin > 0).length;

  const orderedLectures = useMemo(() => {
    const unit = programLectures?.units[0];
    if (!unit) return [] as ProgramLecture[];
    return [...unit.lectures].sort((a, b) => a.order - b.order);
  }, [programLectures]);

  // The weight control lives with the lecture items, so the list is fetched when
  // a lecture opens rather than on every visit to the screen.
  React.useEffect(() => {
    if (!openLecture || weightsState !== "idle") return;
    setWeightsState("loading");
    fetchPriorityWeights()
      .then((payload) => {
        const map: Record<string, WeightItem> = {};
        for (const item of payload.items) map[item.id] = item;
        setWeights(map);
        setWeightsState("ready");
      })
      .catch(() => setWeightsState("unavailable"));
  }, [openLecture, weightsState]);

  const chooseWeight = async (itemId: string, level: WeightLevel | null) => {
    setSavingItem(itemId);
    setWeightError(null);
    try {
      await setPriorityWeight(itemId, level);
      setWeights((current) => {
        const existing = current[itemId];
        if (!existing) return current;
        // null means the entry is gone, so the item is back on its default.
        return {
          ...current,
          [itemId]: { ...existing, currentLevel: level ?? existing.defaultLevel },
        };
      });
    } catch (error) {
      setWeightError(error instanceof Error ? error.message : "الوزن ماتحفظش");
    } finally {
      setSavingItem(null);
    }
  };

  const weightControl = (childId: string) => {
    if (weightsState === "unavailable") {
      return <span className={styles.weightUnavailable}>تعديل الأولوية مش متاح على النسخة دي</span>;
    }
    const item = weights[childId];
    const current = item?.currentLevel ?? "unknown";
    const isExplicit = Boolean(item && item.currentLevel !== item.defaultLevel);
    return (
      <span className={styles.weightBlock}>
        <span className={styles.weightRow}>
          <span className={styles.weightLabel}>الأولوية</span>
          <span className={styles.weightChoices} role="group" aria-label="أولوية البند">
            {(["low", "medium", "high"] as WeightLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                className={styles.weightChoice}
                data-on={isExplicit && current === level ? "1" : "0"}
                disabled={savingItem === childId || weightsState !== "ready"}
                onClick={() => void chooseWeight(childId, level)}
                aria-pressed={isExplicit && current === level}
              >
                {WEIGHT_WORD[level]}
              </button>
            ))}
            {/* The fourth state: back to the plan's own rule. It is the one
                that is on when he has not set a weight. */}
            <button
              type="button"
              className={styles.weightChoice}
              data-on={isExplicit ? "0" : "1"}
              disabled={savingItem === childId || weightsState !== "ready"}
              onClick={() => void chooseWeight(childId, null)}
              aria-pressed={!isExplicit}
            >
              افتراضي
            </button>
          </span>
        </span>
        {isExplicit ? (
          <span className={styles.weightExplicit}>الوزن اللي انت حددته</span>
        ) : current !== "unknown" ? (
          <span className={styles.weightDefault}>ماشي على قاعدة الخطة</span>
        ) : null}
        {weightError && savingItem === null ? <span className={styles.weightError}>{weightError}</span> : null}
      </span>
    );
  };

  const heroCaption = (
    <span className={styles.heroCaption}>
      <span>من {num(totals.total)} درس مقرر</span>
    </span>
  );

  /** One cell per lesson: filled cells are the lessons already covered. */
  const SubjectTrack = ({ covered, total }: { covered: number; total: number }) => {
    const cells = Math.max(1, Math.min(total, 40));
    const filled = total > 0 ? Math.round((Math.max(0, covered) / total) * cells) : 0;
    return (
      <span className={styles.track} aria-hidden="true">
        {Array.from({ length: cells }, (_, index) => (
          <span key={index} className={styles.cell} data-on={index < filled ? "1" : "0"} />
        ))}
      </span>
    );
  };

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="chart" />;

    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }

    if (bySubject.length === 0 && metrics.length === 0) {
      return (
        <EmptyState body={AR.progress.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setLocation("/welcome")} />
      );
    }

    const subjectRow = (forOverlay: boolean) =>
      bySubject.map((subject) => {
        const total = Math.max(0, subject.totalLessons);
        const covered = Math.max(0, subject.coveredLessons);
        const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
        const content = (
          <>
            <span className={styles.subjectHead}>
              <span className={styles.subjectName}>{subject.subjectName}</span>
              <span className={styles.subjectNumbers} dir="ltr">
                {num(covered)}/{num(total)}
              </span>
              <span className={styles.subjectPct}>{num(pct)}%</span>
            </span>
            <SubjectTrack covered={covered} total={total} />
            {/* task mode answers in steps, so the per-subject minutes line is
                not printed at all: it used to leak through because the metric
                filter works on ids and this line is not a metric row */}
            {clockMode && subject.actualMin > 0 ? (
              <span className={styles.subjectMinutes}>{durationAr(subject.actualMin)} وقت فعلي</span>
            ) : null}
          </>
        );
        if (forOverlay) {
          return (
            <div key={`full_${subject.reasonId}`} className={styles.subjectRow}>
              {content}
            </div>
          );
        }
        return (
          <button
            key={subject.reasonId}
            type="button"
            className={styles.subjectRow}
            onClick={() => sheets.openWhy(subject.reasonId)}
          >
            {content}
          </button>
        );
      });

    const band = clockMode ? (
      <div className={styles.band} aria-hidden="true">
        {bySubject.map((subject) => {
          const total = Math.max(0, subject.totalLessons);
          const covered = Math.max(0, subject.coveredLessons);
          if (total === 0) return null;
          return (
            <span
              key={`band_${subject.reasonId}`}
              className={styles.bandGroup}
              style={{ flexGrow: total }}
              title={`${subject.subjectName}: ${num(covered)} من ${num(total)}`}
            >
              <span className={styles.bandFill} style={{ width: `${total > 0 ? (covered / total) * 100 : 0}%` }} />
            </span>
          );
        })}
      </div>
    ) : null;

    return (
      <div ref={rootRef} className={[styles.stack].filter(Boolean).join(" ")}>
        <header className={styles.head}>
          <button
            type="button"
            className={styles.expandBtn}
            aria-label="افتح العرض على الشاشة كاملة"
            onClick={() => setFull(true)}
          >
            <Maximize2 size={14} strokeWidth={1.9} aria-hidden="true" />
            <span>ملء الشاشة</span>
          </button>
        </header>

        <section className={styles.hero}>
          <div className={styles.heroTop}>
            <span className={styles.heroBig}>{num(totals.covered)}</span>
            {heroCaption}
          </div>
          {band}
          <div className={styles.heroFoot}>
            <span>
              التغطية <span className={styles.heroPctValue} dir="ltr">{num(totals.pct)}%</span> —{" "}
              <span dir="ltr">{num(totals.covered)}</span> من <span dir="ltr">{num(totals.total)}</span> درس مسجّل
            </span>
            {/* The time measure lives in its own row above, from daily14. The
                per-subject minutes do not add up to it (sessions are recorded
                against the program subject only), so a second total here would
                contradict the row above on the same screen. */}
          </div>
        </section>

        {/* The row follows the plan, not the device: a plan built in minutes
            prints minutes, a plan built in steps prints steps. A device that
            still holds an old display choice cannot make a minute plan look
            like a step plan. */}
        {planMode === "time" ? (
          <div className={styles.metrics}>
            <div className={styles.metricRow}>
              <span className={styles.metricHead}>
                <span className={styles.metricLabel}>دقايق في الخطة</span>
                <span className={styles.metricValue} dir="ltr">
                  {num(minuteTotals.done)} / {num(minuteTotals.all)}
                </span>
              </span>
              <span className={styles.metricCaption}>
                {minuteTotals.all > 0
                  ? `من ${num(minuteTotals.all)} دقيقة في الخطة، خلصت ${num(minuteTotals.done)}`
                  : "لسه مفيش دقايق في الخطة"}
              </span>
            </div>
          </div>
        ) : !clockMode ? (
          <div className={styles.metrics}>
            <div className={styles.metricRow}>
              <span className={styles.metricHead}>
                <span className={styles.metricLabel}>خطوات خلصتها</span>
                <span className={styles.metricValue} dir="ltr">
                  {num(stepTotals.done)} / {num(stepTotals.all)}
                </span>
              </span>
              <span className={styles.metricCaption}>
                {stepTotals.all > 0
                  ? `من ${num(stepTotals.all)} خطوة في الخطة، خلصت ${num(stepTotals.done)}`
                  : "لسه مفيش خطوات في الخطة"}
              </span>
            </div>
          </div>
        ) : null}

        {shownMetrics.length > 0 && (
          <div className={styles.metrics}>
            {shownMetrics.map((metric) => (
              <button
                key={metric.metricId}
                type="button"
                className={styles.metricRow}
                onClick={() => sheets.openWhy(metric.reasonId)}
              >
                <span className={styles.metricHead}>
                  <span className={styles.metricLabel}>{metric.label}</span>
                  <span className={styles.metricValue} dir="ltr">
                    {metricValueText(metric.value, metric.unit)}
                  </span>
                </span>
                <span className={styles.metricCaption}>{num(metric.reasonText)}</span>
              </button>
            ))}
          </div>
        )}

        <div className={styles.split}>
          {daily.length > 0 && (
            <section className={styles.panel}>
              <div className={styles.panelHead}>
                <h2 className={styles.panelTitle}>آخر 14 يوم</h2>
                <span className={styles.panelNote}>
                  <span dir="ltr">{num(daysWithWork)}</span> يوم فيهم شغل مسجّل
                </span>
              </div>
              <div className={styles.chart}>
                {daily.map((day) => {
                  const actual = Math.max(0, day.actualMin);
                  const estimated = Math.max(0, day.estimatedMin);
                  return (
                    <div key={day.date} className={styles.chartCol} data-today={day.isToday ? "1" : "0"}>
                      <span className={styles.chartBars}>
                        <span
                          className={styles.chartGhost}
                          style={{ height: `${Math.max(6, Math.round((estimated / dayScale) * 100))}%` }}
                        />
                        <span
                          className={styles.chartBar}
                          style={{ height: `${Math.round((actual / dayScale) * 100)}%` }}
                          title={`${day.date}: ${num(actual)} دقيقة`}
                        />
                      </span>
                      <span className={styles.chartDay}>{day.dayShort}</span>
                    </div>
                  );
                })}
              </div>
              <div className={styles.chartLegend}>
                <span className={styles.legendItem}>
                  <span className={styles.legendSwatch} data-kind="actual" /> اللي عملته
                </span>
                <span className={styles.legendItem}>
                  <span className={styles.legendSwatch} data-kind="estimated" /> اللي كان مخطط
                </span>
              </div>
            </section>
          )}

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>{AR.progress.bySubjectHeading}</h2>
              <span className={styles.panelNote}>كل خانة = درس</span>
            </div>
            {bySubject.length > 0 ? (
              <div className={styles.rows}>{subjectRow(false)}</div>
            ) : (
              <p className={styles.legendNote}>{AR.progress.emptyBody}</p>
            )}
          </section>
        </div>

        {programLectures && programLectures.total > 0 && (
          <section className={styles.section}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>محاضرات البرمجة</h2>
              <span className={styles.panelNote}>
                <span dir="ltr">{num(programLectures.done)}</span> من{" "}
                <span dir="ltr">{num(programLectures.total)}</span> خلصوا
              </span>
            </div>
            <ol className={styles.ladder}>
              {orderedLectures.map((lecture) => (
                <li key={lecture.id} className={styles.ladderStep} data-state={lecture.state}>
                  <span className={styles.ladderRail} aria-hidden="true">
                    <span className={styles.ladderNode}>{num(lecture.order)}</span>
                  </span>
                  <button type="button" className={styles.ladderCard} onClick={() => setOpenLecture(lecture)}>
                    <span className={styles.ladderTop}>
                      <span className={styles.ladderText}>
                        <span className={styles.ladderTitle}>المحاضرة {num(lecture.order)}</span>
                        {lecture.title ? (
                          <span className={styles.ladderName}>{lecture.title}</span>
                        ) : (
                          <span className={styles.ladderNoTitle}>مفيش عنوان على المنصة</span>
                        )}
                      </span>
                      <span className={styles.stateBadge} data-state={lecture.state}>
                        {STATE_WORD[lecture.state]}
                      </span>
                    </span>
                    <span className={styles.ladderMeta}>
                      <span className={styles.ladderCount}>{num(lecture.children.length)} عناصر</span>
                      <span className={styles.ladderTicks} aria-hidden="true">
                        {lecture.children.map((child) => (
                          <span key={child.id} className={styles.ladderTick} data-done={child.done ? "1" : "0"} />
                        ))}
                      </span>
                      {lecture.state === "locked" && lecture.after !== null ? (
                        <span className={styles.lockNote}>بيتفتح بعد المحاضرة {num(lecture.after)}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <p className={styles.legendNote}>
              المحاضرات دي عناصر شغل على المنصة مش دروس من فهرس المنهج، عشان كده مش داخلة في نسبة التغطية فوق.
            </p>
          </section>
        )}

        {full &&
          createPortal(
            <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="التقدّم على الشاشة كاملة">
              <button type="button" className={styles.closeBtn} aria-label="اقفل" onClick={() => setFull(false)}>
                <X size={18} strokeWidth={1.9} />
              </button>
              <div className={styles.overlayBody}>
                <div className={styles.heroTop}>
                  <span className={styles.heroBig}>{num(totals.covered)}</span>
                  {heroCaption}
                      </div>
                {band}
                <div className={styles.rows}>{subjectRow(true)}</div>
              </div>
            </div>,
            document.body,
          )}

        <Sheet
          open={Boolean(openLecture)}
          onOpenChange={(open) => {
            if (!open) setOpenLecture(null);
          }}
          title={openLecture ? `المحاضرة ${num(openLecture.order)}` : ""}
          description={openLecture?.title ?? "مفيش عنوان على المنصة"}
          accent="none"
        >
          {openLecture && (
            <div className={styles.detailBody}>
              <dl className={styles.detailList}>
                <div className={styles.detailRow}>
                  <dt>الحالة</dt>
                  <dd>{STATE_WORD[openLecture.state]}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>المدرس</dt>
                  <dd>{programTeacher ?? "مش معروف"}</dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>شرط الفتح</dt>
                  <dd>
                    {openLecture.after !== null
                      ? `لازم تخلص المحاضرة ${num(openLecture.after)}`
                      : "مفتوحة — مفيش شرط قبلها"}
                  </dd>
                </div>
                <div className={styles.detailRow}>
                  <dt>بيتفتح بعده</dt>
                  <dd>{openLecture.next !== null ? `المحاضرة ${num(openLecture.next)}` : "مفيش بعدها حاجة"}</dd>
                </div>
              </dl>

              <p className={styles.detailHeading}>اللي جواها</p>
              <p className={styles.legendNote}>
                الأولوية دلوقتي = اتعمل ولا لأ + عليه درجات ولا لأ. عامل الامتحان مقفول لحد ما يبقى في ميعاد امتحان معروف للترم التاني.
              </p>
              <ul className={styles.detailChildren}>
                {openLecture.children.map((child) => (
                  <li key={child.id} className={styles.detailChild}>
                    <span className={styles.childKind}>{KIND_WORD[child.kind]}</span>
                    <span className={styles.childText}>
                      <span className={styles.childTitle}>{childTitleText(child)}</span>
                      <span className={styles.priorityChip} data-priority={child.priority.level}>
                        <span className={styles.priorityDot} aria-hidden="true" />
                        {child.priority.label}
                      </span>
                    </span>
                    <span className={styles.childNumbers}>
                      {child.durationSec !== null ? <span dir="ltr">{clock(child.durationSec)}</span> : null}
                      {child.grade !== null ? (
                        <span dir="ltr" className={styles.childGrade}>
                          {num(child.grade)} درجة
                        </span>
                      ) : null}
                    </span>
                    {weightControl(child.id)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title={AR.progress.screenTitle} accent="none" activeRoute="/progress" snapshot={snapshot}>
      {renderBody()}
      {/* The model's reading of the same numbers, on the same page. It used to
          be a second screen called «قراءة التقدم», which asked the student to
          choose between two pages about his own progress. */}
      <section className="sie-progress-reading" aria-label="قراءة المساعد في تقدمك">
        <h2 className="sie-progress-reading-title">قراءة المساعد</h2>
        <AiProgressSection />
      </section>
      <button type="button" className="sie-follow-link" onClick={() => setLocation("/follow")}>
        المتابعة والسلسلة ›
      </button>
    </AppShell>
  );
}
export default ProgressScreen;
