import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AR, formatArabicDateParts } from "../../copy/ar";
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
  /* "42 / 2070" read as two numbers on either side of a slash: in a right-to-left
     line the browser decides which one comes first. «42 من 2070» has one order. */
  const ratio = raw.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (ratio) return `${ratio[1]} من ${ratio[2]} ${unit}`;
  return unit === "%" ? `${raw}%` : `${raw} ${unit}`;
}

/** Metric rows measured in minutes. In task mode none of them is rendered. */
const TIME_METRIC_IDS = new Set(["m_actual_est"]);

/* «الالتزام الهادئ» repeats the ratio the minutes row already states, in a unit
   nobody can check on the screen. One measure, said once. */
const DROPPED_METRIC_IDS = new Set(["m_adherence"]);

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
  const [openLecture, setOpenLecture] = useState<ProgramLecture | null>(null);
  const [weights, setWeights] = useState<Record<string, WeightItem>>({});
  const [weightsState, setWeightsState] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [savingItem, setSavingItem] = useState<string | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);

  const bySubject = snapshot?.progress.bySubject ?? [];
  // Coverage is the hero of this screen, so its own metric row would repeat the
  // same number twice. Only the other measures get a row.
  const metrics = (snapshot?.progress.metrics ?? []).filter(
    (metric) => metric.metricId !== "m_coverage" && !DROPPED_METRIC_IDS.has(metric.metricId),
  );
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
  /* Nothing recorded yet is a different state from «you did zero minutes»: the
     screen used to answer a student who had just worked with a row of zeros and
     an empty chart, which reads as lost work. Declared before the rows that
     read it: it used to sit below them, and reading a const above its own
     declaration threw on every render of this screen. */
  const recordedMin = daily.reduce((sum, day) => sum + Math.max(0, day.actualMin), 0);
  /* The subject rows and the day rows are two views of the same log. If either
     carries a minute, something is recorded: «لسه مسجلتش وقت» over a subject row
     that says «30 دقيقة» is the page contradicting itself. */
  const recordedInSubjects = bySubject.some((row) => (row.actualMin ?? 0) > 0);
  const noRecordedTime = recordedMin === 0 && !recordedInSubjects;
  /* in task mode the minutes rows are not shown, and the minutes band is not
     drawn: the student chose steps, so the screen answers in steps */
  const shownMetrics = (clockMode ? metrics : metrics.filter((row) => !TIME_METRIC_IDS.has(row.metricId)))
    /* With nothing recorded, the minutes row has already said so in words; a
       second row reading «0 دقيقة» would only contradict it. */
    .filter((row) => !(row.metricId === "m_actual_est" && recordedMin === 0));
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

  /* The number at the top of the page is the one thing the block under it does
     not say: what is left of today. It used to repeat the covered count, so the
     hero and the block printed the same ratio twice, one above the other. */
  const today = snapshot?.followThrough.today;
  const facts = snapshot?.platformFacts;
  const heroCaption = (
    <span className={styles.heroCaption}>
      <span>{(today?.planned ?? 0) > 0 ? `من ${num(today?.planned ?? 0)} خطوة النهاردة` : "مفيش خطوات في خطة النهاردة"}</span>
    </span>
  );

  /** One bar per subject: the covered share filled, the rest a quiet track.
   *  It used to be forty separate squares, which read as a barcode rather than
   *  as progress. */
  const SubjectTrack = ({ covered, total }: { covered: number; total: number }) => {
    const pct = total > 0 ? Math.min(100, Math.max(0, (Math.max(0, covered) / total) * 100)) : 0;
    return (
      <span className={styles.track} aria-hidden="true">
        <span className={styles.trackFill} style={{ width: `${pct}%` }} />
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
              <span className={styles.subjectNumbers}>
                {num(covered)} من {num(total)}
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

    /* One bar for the whole syllabus: how much of it is covered. It used to be
       one block per subject, which read as five unrelated meters with no scale
       of its own. */
    const band = clockMode ? (
      <div
        className={styles.band}
        role="img"
        aria-label={`اتغطى ${num(totals.pct)}% من المنهج`}
      >
        <span className={styles.bandFill} style={{ width: `${Math.min(100, Math.max(0, totals.pct))}%` }} />
      </div>
    ) : null;

    return (
      <div ref={rootRef} className={[styles.stack].filter(Boolean).join(" ")}>
        {/* One number owns this page, and it is the one he owes. The day's own
            count is a caption over the bar, not a second hero competing with it. */}
        <section className={styles.hero}>
          <div className={styles.heroTop}>
            {heroCaption}
          </div>
          {band}
        </section>

        {/* The platforms' own numbers, and one number that matters: what is
            still owed in marks. Everything else is a detail under it. */}
        {facts ? (
          <section className={styles.facts} aria-label="أرقام المنصات">
            <div className={styles.factsHero}>
              <span className={styles.factsBig}>{num(facts.programming.pendingMarks)}</span>
              <span className={styles.factsUnit}>درجة معلقة في برمجة</span>
            </div>
            <p className={styles.factsLine}>
              {facts.programming.pending
                .map((item) => `${item.label} ${num(item.marks)}`)
                .join(" · ")}
            </p>
            <ul className={styles.factsRows}>
              <li>
                <span className={styles.factsRowLabel}>برمجة · {facts.programming.platform}</span>
                <span className={styles.factsRowValue}>
                  {num(facts.programming.videosDone)} من {num(facts.programming.videosTotal)} فيديو خلصوا
                </span>
              </li>
              <li>
                <span className={styles.factsRowLabel}>إنجليزي · {facts.english.platform}</span>
                <span className={styles.factsRowValue}>
                  {num(facts.english.attempts)} محاولة · متوسط{" "}
                  <bdi dir="ltr">{num(facts.english.averagePct)}%</bdi> · أفضل{" "}
                  <bdi dir="ltr">{num(facts.english.bestPct)}%</bdi> · آخر محاولة{" "}
                  {formatArabicDateParts(facts.english.lastAttemptIso).dayMonth}
                </span>
                <span className={styles.factsRowNote}>
                  {num(facts.english.pagesOpened)} من {num(facts.english.pagesTotal)} صفحة اتفتحت، والوحدات{" "}
                  {facts.english.openUnstudiedUnits.map((unit) => num(unit)).join(" و")} مفتوحة ومش مدروسة
                </span>
              </li>
              <li>
                <span className={styles.factsRowLabel}>عربي · {facts.arabic.platform}</span>
                <span className={styles.factsRowValue}>بانتظار المنصة — {facts.arabic.noteAr}</span>
              </li>
              <li>
                <span className={styles.factsRowLabel}>تاريخ</span>
                <span className={styles.factsRowValue}>{num(facts.history.lectures)} محاضرات · {facts.history.noteAr}</span>
              </li>
            </ul>
          </section>
        ) : null}

        {/* Where he stands, right under the number: it is the block he came to
            read, and it used to sit at the very end of a 2,700px page, behind
            every lecture in the list. */}
        <section className={styles.reading} aria-label="قراءة المساعد في تقدمك">
          <AiProgressSection />
        </section>

        {/* The row follows the plan, not the device: a plan built in minutes
            prints minutes, a plan built in steps prints steps. A device that
            still holds an old display choice cannot make a minute plan look
            like a step plan. */}
        {!clockMode ? (
          <div className={styles.metrics}>
            <div className={styles.metricRow}>
              <span className={styles.metricHead}>
                <span className={styles.metricLabel}>خطوات خلصتها</span>
                <span className={styles.metricValue}>
                  {stepTotals.all > 0 ? `${num(stepTotals.all)} خطوة` : "لسه فاضية"}
                </span>
              </span>
              <span className={styles.metricCaption}>
                {stepTotals.all > 0
                  ? `خلصت منهم ${num(stepTotals.done)} خطوة`
                  : "لسه مفيش خطوات في الخطة"}
              </span>
            </div>
          </div>
        ) : null}

        {noRecordedTime ? (
          <div className={styles.metrics}>
            <div className={styles.metricRow}>
              <span className={styles.metricHead}>
                <span className={styles.metricLabel}>الوقت المسجّل</span>
                <span className={styles.metricValue}>لسه مسجلتش وقت</span>
              </span>
              <span className={styles.metricCaption}>
                أول ما تخلّص خطوة، الوقت اللي خدته بيتسجل هنا لوحده.
              </span>
              <button type="button" className={styles.recordCta} onClick={() => setLocation("/")}>
                افتح مسار النهاردة
              </button>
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
                  <span className={styles.metricValue}>
                    {metricValueText(metric.value, metric.unit)}
                  </span>
                </span>
                {/* A ratio row already says both numbers; the engine's caption
                    repeats them in words, so it is only shown when the row is a
                    single number that needs its meaning spelled out. */}
                {/^\d+\s*\/\s*\d+$/.test(String(metric.value).trim()) ? null : (
                  <span className={styles.metricCaption}>{num(metric.reasonText)}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className={styles.split}>
          {daily.length > 0 && !noRecordedTime && (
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
                      <span className={styles.chartBars} data-empty={actual > 0 ? "0" : "1"}>
                        {actual > 0 ? (
                          <span
                            className={styles.chartBar}
                            style={{ height: `${Math.max(4, Math.round((actual / dayScale) * 100))}%` }}
                            title={`${day.date}: ${num(actual)} دقيقة`}
                          />
                        ) : null}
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
              </div>
            </section>
          )}

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>{AR.progress.bySubjectHeading}</h2>
              <span className={styles.panelNote}>
                الدرس اللي خلصته بيتلوّن
              </span>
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
    </AppShell>
  );
}
export default ProgressScreen;
