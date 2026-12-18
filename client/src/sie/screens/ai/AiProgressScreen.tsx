import React, { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Sparkles } from "lucide-react";
import { AR } from "../../copy/ar";
import { durationAr, num } from "../../copy/format";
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

  const sourceLine = useMemo(() => {
    if (!payload) return null;
    if (payload.source === "ai" || payload.source === "stored") return "القراءة دي من المساعد، وكل رقم فيها من خطتك.";
    if (payload.source === "pending") return payload.noteAr ?? "التحليل لسه بيتحضر. اللي قدامك خطتك نفسها.";
    if (payload.source === "facts") return payload.noteAr ?? "الأرقام دي من خطتك.";
    return payload.noteAr ?? "الأرقام دي من خطتك، والقراءة الإضافية مش متاحة دلوقتي.";
  }, [payload]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3) return;
    setAsked(trimmed);
  };

  const renderBody = () => {
    if (insightQuery.isLoading) return <Skeleton variant="chart" />;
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
          <p className={styles.positionText}>{num(payload?.insight.position ?? facts.positionAr)}</p>
          <div className={styles.stats}>
            <span className={styles.stat}>
              <span className={styles.statValue} dir="ltr">
                {num(facts.coverage.covered)}/{num(facts.coverage.total)}
              </span>
              <span className={styles.statLabel}>درس متغطي</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue}>{num(facts.coverage.pct)}%</span>
              <span className={styles.statLabel}>من المقرر</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue}>{durationAr(facts.minutes.actual)}</span>
              <span className={styles.statLabel}>وقت مسجّل</span>
            </span>
            <span className={styles.stat}>
              <span className={styles.statValue} dir="ltr">
                {num(facts.minutes.activeDays)}
              </span>
              <span className={styles.statLabel}>يوم فيهم شغل</span>
            </span>
          </div>
          {sourceLine && <p className={styles.source}>{sourceLine}</p>}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>قبل الامتحان</h2>
            <span className={styles.panelNote}>درس واحد في اليوم</span>
          </div>
          {facts.behind.length === 0 ? (
            <p className={styles.clearLine}>
              مفيش مادة فاضلها دروس أكتر من الأيام اللي قبل امتحانها. الوتيرة اللي في خطتك ماشية.
            </p>
          ) : (
            <ul className={styles.behindList}>
              {facts.behind.map((entry) => {
                const offered = payload?.insight.behind.find((item) => item.subjectName === entry.subjectName);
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
                    <span className={styles.behindLine}>{num(offered?.text ?? entry.lineAr)}</span>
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
          <form className={styles.askForm} onSubmit={submit}>
            <input
              className={styles.askInput}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="مثال: أنا متأخر في إيه؟"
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
