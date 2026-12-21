import React, { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Sparkles } from "lucide-react";
import { AR } from "../../copy/ar";
import { durationAr, num } from "../../copy/format";
import { hoursAr } from "../../copy/ar";
import { fetchProgressInsight } from "../../core/aiClient";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./AiProgressScreen.module.css";

/**
 * The screen that spends the model. Three things, in the order he would ask
 * them: where am I, what is tight before an exam, and a question of his own.
 *
 * The numbers are the engine's, always on screen, whatever the model does. When
 * the model is unavailable the same numbers keep their sentences and one calm
 * line says the extra reading is not available right now.
 */
/**
 * The reading itself, without the page around it. «التقدّم» shows it under its
 * own numbers: one page for progress, not two that answer the same question.
 */
/* Three questions a student actually asks, one tap each. */
const READY_QUESTIONS = ["متأخر في إيه؟", "أذاكر إيه النهاردة؟", "امتحاني امتى؟"];


/** «بعد 10 أيام» reads right; «بعد 10 يوم» does not. */
function daysWord(days: number): string {
  if (days === 1) return "يوم";
  if (days === 2) return "يومين";
  if (days >= 3 && days <= 10) return "أيام";
  return "يوم";
}

function lessonsWord(count: number): string {
  if (count === 1) return "درس";
  if (count === 2) return "درسين";
  return "درس";
}

export function AiProgressSection() {
  const { data: snapshot } = useBootstrap();
  const rootRef = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<string | null>(null);

  // The analysis is stored, not computed on open. While it is being prepared
  // the screen says so and shows the plan's own numbers, then picks the reading
  // up on its own a few seconds later instead of making the student reload.
  const insightQuery = useQuery({
    queryKey: ["sie", "ai-progress", snapshot?.plan.version ?? 0],
    queryFn: () => fetchProgressInsight(),
    /* The key carries the plan version, and the plan arrives after the first
       render: without this the screen asked for the same reading twice, once
       under version 0 and once under the real one. */
    enabled: Boolean(snapshot),
    staleTime: 60_000,
    retry: 0,
    refetchInterval: (query) => (query.state.data?.source === "pending" ? 6_000 : false),
  });

  const answerQuery = useQuery({
    queryKey: ["sie", "ai-progress-answer", asked],
    queryFn: () => fetchProgressInsight(asked ?? undefined),
    enabled: Boolean(asked),
    staleTime: 60_000,
    retry: 0,
    refetchInterval: (query) => (query.state.data?.source === "pending" ? 6_000 : false),
  });

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${insightQuery.dataUpdatedAt}`);

  const payload = answerQuery.data ?? insightQuery.data;
  const facts = payload?.facts;
  /* The nearest exam the student actually has a date for. The catalog's own
     estimates carry no date, so this line appears only when a real date exists
     — entered by the student, not invented here. */
  const nearestExam = (() => {
    if (!facts) return null;
    const dated = facts.subjects.filter((subject) => subject.examIso && subject.daysToExam !== null && subject.daysToExam >= 0);
    if (dated.length === 0) return null;
    return dated.reduce((soonest, subject) => ((subject.daysToExam ?? 0) < (soonest.daysToExam ?? 0) ? subject : soonest));
  })();

  /* One sentence, and it is true in every state: what is on screen is the plan's
     own numbers. The model's prose is not shown on this block any more, so a
     line promising its reading would be a promise about nothing. */
  const sourceLine = payload ? "الأرقام دي من خطتك." : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3) return;
    setAsked(trimmed);
  };

  const renderBody = () => {
    if (insightQuery.isLoading) return <Skeleton variant="chart" />;
    /* الزائر مالوش أرقام: السيرفر بيرجّع `facts: null` وبيرفض يعرض أرقام
       البذرة كأنها تقدّمه. الشاشة بتقول الحقيقة بدل ما تعرض خطأ. */
    if (payload?.source === "guest") {
      return (
        <div className={styles.stack}>
          <section className={styles.position}>
            <span className={styles.eyebrow}>تقدّمك</span>
            <p className={styles.positionText}>
              {payload.noteAr ?? "سجّل دخولك وشوف تقدّمك — من غير حساب مفيش أرقام نعرضها."}
            </p>
          </section>
        </div>
      );
    }
    if (insightQuery.isError || !facts) {
      return (
        <ErrorState
          message={insightQuery.error instanceof Error ? insightQuery.error.message : AR.states.errorTitle}
          onRetry={() => void insightQuery.refetch()}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <section className={styles.position}>
          <span className={styles.eyebrow}>فين انت دلوقتي</span>
          {/* The sentence is the engine's, built from his own numbers. The
              model's paraphrase used to replace it, and it arrived with words
              that are not Arabic («سجّل حطوكك»), so it is not shown at all. */}
          <p className={styles.positionText}>{facts.positionAr}</p>
          <div className={styles.stats}>
            {/* Four cells, four different facts: how much of the syllabus is
                done, how big the plan is, what share that is, and how much is
                left. It used to repeat the same ratio twice and print a
                recorded-time cell that contradicted the line above it. */}
            <span className={styles.stat}>
              <span className={styles.statValue}>
                {num(facts.coverage.covered)} من {num(facts.coverage.total)}
              </span>
              <span className={styles.statLabel}>درس</span>
            </span>
            <span className={styles.stat}>
              {/* A plan with no minutes in it yet is not «أقل من دقيقة»: it
                  has no time in it at all, and saying a fraction of a minute
                  reads as a measurement nobody made. */}
              <span className={styles.statValue}>
                {facts.minutes.planned > 0 ? hoursAr(facts.minutes.planned) : "لسه مفيش وقت"}
              </span>
              <span className={styles.statLabel}>في خطتك</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue}>{num(facts.coverage.pct)}%</span>
              <span className={styles.statLabel}>من المقرر</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue}>
                {num(Math.max(0, facts.coverage.total - facts.coverage.covered))} درس
              </span>
              <span className={styles.statLabel}>فاضلك</span>
            </span>
          </div>
          {sourceLine && <p className={styles.source}>{sourceLine}</p>}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>
              {nearestExam ? "أقرب امتحان" : "إيقاعك"}
            </h2>
            <span className={styles.panelNote}>
              {nearestExam ? "" : "درس واحد في اليوم"}
            </span>
          </div>
          {nearestExam ? (
            <p className={styles.clearLine}>
              «{nearestExam.name}» بعد <span dir="ltr">{num(nearestExam.daysToExam ?? 0)}</span>{" "}
              {daysWord(nearestExam.daysToExam ?? 0)} — فاضلك <span dir="ltr">{num(nearestExam.lessonsLeft)}</span>{" "}
              {lessonsWord(nearestExam.lessonsLeft)}.
            </p>
          ) : facts.behind.length === 0 ? (
            <p className={styles.clearLine}>
              خطتك ماشية بمعدل درس في اليوم، ومفيش مادة متأخرة عن امتحانها.
            </p>
          ) : (
            <ul className={styles.behindList}>
              {facts.behind.map((entry) => {
                const days = Math.max(1, entry.daysToExam);
                const ratio = Math.min(100, Math.round((entry.lessonsLeft / days) * 100));
                return (
                  <li key={entry.subjectName} className={styles.behindRow}>
                    <span className={styles.behindHead}>
                      <span className={styles.behindName}>{entry.subjectName}</span>
                      <span className={styles.behindNumbers}>
                        <span dir="ltr">{num(entry.lessonsLeft)}</span> درس فاضل · الامتحان بعد{" "}
                        <span dir="ltr">{num(entry.daysToExam)}</span> يوم
                      </span>
                    </span>
                    <span className={styles.paceTrack} aria-hidden="true">
                      <span className={styles.paceFill} style={{ width: `${ratio}%` }} />
                    </span>
                    <span className={styles.behindLine}>{entry.lineAr}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>اسأل عن تقدمك</h2>
            <span className={styles.panelNote}>
              <Sparkles size={12} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>
          <div className={styles.askChips}>
            {READY_QUESTIONS.map((ready) => (
              <button
                key={ready}
                type="button"
                className={styles.askChip}
                onClick={() => {
                  setQuestion(ready);
                  setAsked(ready);
                }}
              >
                {ready}
              </button>
            ))}
          </div>
          <form className={styles.askForm} onSubmit={submit}>
            <input
              className={styles.askInput}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="اكتب سؤالك عن خطتك"
              aria-label="سؤالك عن تقدمك"
              maxLength={200}
            />
            <Button type="submit" variant="editorialCta" disabled={question.trim().length < 3}>
              اسأل
              <ArrowLeft size={16} strokeWidth={1.8} />
            </Button>
          </form>

          {asked && (
            <div className={styles.answer}>
              <span className={styles.answerQuestion}>{num(asked)}</span>
              {answerQuery.isLoading ? (
                <span className={styles.answerPending}>بص في بياناتك…</span>
              ) : answerQuery.isError ? (
                <span className={styles.answerPending}>
                  {answerQuery.error instanceof Error ? answerQuery.error.message : "مش قادرين نجاوب دلوقتي"}
                </span>
              ) : answerQuery.data?.insight.answer ? (
                <span className={styles.answerText}>{num(answerQuery.data.insight.answer)}</span>
              ) : (
                <span className={styles.answerPending}>
                  {answerQuery.data?.noteAr ?? "الإجابة النصية مش متاحة دلوقتي. الأرقام فوق من خطتك."}
                </span>
              )}
            </div>
          )}
        </section>
      </div>
    );
  };

  return <>{renderBody()}</>;
}

/* Kept as a page of its own for a link that still points here; the list the
   student sees no longer offers it. */
export function AiProgressScreen() {
  const { data: snapshot } = useBootstrap();
  return (
    <AppShell title="قراءة التقدم" accent="none" activeRoute="/progress" align="top" snapshot={snapshot}>
      <AiProgressSection />
    </AppShell>
  );
}
export default AiProgressScreen;
