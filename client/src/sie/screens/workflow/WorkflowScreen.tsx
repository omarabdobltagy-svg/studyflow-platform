import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "../week/planClock";
import { cardKindLabel, cardKindOf, type CardKind } from "./cardKind";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { Button, EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./WorkflowScreen.module.css";

/** Arabic count words so the one line under the card reads like a sentence. */
function stepsWord(n: number): string {
  if (n === 0) return "ولا درس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${arDigits(n)} دروس`;
  return `${arDigits(n)} درس`;
}

function doneWord(n: number): string {
  if (n === 0) return "ولا حاجة";
  if (n === 1) return "واحدة";
  if (n === 2) return "اتنين";
  return arDigits(n);
}

const ORDINALS = ["الأولى", "التانية", "التالتة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];

function ordinal(index: number): string {
  return ORDINALS[index - 1] ?? `${arDigits(index)}`;
}

function lessonsWord(n: number): string {
  if (n === 0) return "مفيش دروس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${arDigits(n)} دروس`;
  return `${arDigits(n)} درس`;
}

function remainingWord(n: number): string {
  if (n === 0) return "مفيش حاجة";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${arDigits(n)} دروس`;
  return `${arDigits(n)} درس`;
}


/** Wide screens get a real dashboard, phones keep the one-card screen. */
function useWideLayout(): boolean {
  const query = "(min-width: 1024px) and (orientation: landscape)";
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

export function WorkflowScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { completeNode, markMissed, undo } = useCoreActions();
  const [, setLocation] = useLocation();

  const rootRef = useRef<HTMLDivElement>(null);
  const wide = useWideLayout();
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const [changeHidden, setChangeHidden] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const today = snapshot?.plan.days[0];
  const tomorrow = snapshot?.plan.days[1];

  const { doneNodes, selectableNodes } = useMemo(() => {
    const allToday = today?.nodes ?? [];
    const done = allToday.filter((n) => n.status === "done");
    const open = [
      ...allToday.filter((n) => n.status !== "done"),
      ...(tomorrow?.nodes.filter((n) => n.status !== "done").slice(0, 1) ?? []),
    ];
    return { doneNodes: done, selectableNodes: open };
  }, [today, tomorrow]);

  const activeNode = selectableNodes[0] ?? null;
  // The one switch decides the unit: steps in task mode, minutes in time mode.
  const { metric } = useSieMetric();
  const clock = showsClock(metric);
  const todayMinutes = (today?.nodes ?? []).reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const todayDoneMinutes = (today?.nodes ?? []).reduce(
    (sum, node) => (node.status === "done" ? sum + Math.max(15, node.estimateMin) : sum),
    0,
  );
  const folderOpen = Boolean(activeNode && openFolderId === activeNode.id);

  const todayAllDone =
    Boolean(snapshot && today && today.nodes.length > 0 && today.nodes.every((n) => n.status === "done"));

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${activeNode?.id ?? "none"}`);

  // Wide dashboard: the panels arrive in reading order, once per plan version.
  useEffect(() => {
    if (!wide || !rootRef.current) return;
    const items = Array.from(rootRef.current.querySelectorAll("[data-grid-item]"));
    if (items.length === 0 || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      items,
      { y: 26, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, stagger: 0.07, ease: "power3.out", clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
    };
  }, [wide, snapshot?.plan.version]);

  // The plan's own kind wins, and the branch arrives resolved from the server.
  const kind = cardKindOf(activeNode?.kind) as CardKind;
  const kindLabel = cardKindLabel(kind);
  // The snapshot node type carries no branch field; the old canvas screen only
  // needs the label when the server sends one.
  const branch: string | null = null;
  const sourceShort = activeNode?.source?.teacherName || activeNode?.source?.label || "";
  const metaParts = [activeNode?.subjectName, branch, kindLabel, sourceShort].filter(
    (part): part is string => Boolean(part),
  );
  let metaLine = metaParts.join(" · ");
  if (metaLine.length > 52 && metaParts.length > 2) {
    metaLine = [metaParts[0], kindLabel, sourceShort].filter(Boolean).join(" · ");
  }
  if (metaLine.length > 52 && sourceShort.length > 16) {
    metaLine = [metaParts[0], kindLabel, sourceShort.slice(0, 16).trim()].filter(Boolean).join(" · ");
  }

  const recentChange = changeHidden
    ? undefined
    : snapshot?.changes.find(
        (c) =>
          c.autonomous &&
          Boolean(c.undoUntil && Date.parse(c.undoUntil) > Date.now()) &&
          (snapshot.plan.version > 1 || c.id.startsWith("dec_init_")),
      );

  // The card leaves first, then the plan moves: 280ms, then the next step arrives.
  const optimisticDone = doneNodes.length + (leaving ? 1 : 0);
  const finishStep = () => {
    if (!activeNode || leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      void completeNode.mutateAsync({ nodeId: activeNode.id, actualMin: activeNode.estimateMin });
      setLeaving(false);
    }, 280);
  };

  const renderBody = () => {
    if (isLoading) {
      // The loading shape is the card that is coming, so nothing jumps when it lands.
      return (
        <div className={styles.focus} aria-busy="true">
          <section className={styles.focusCard}>
            <span className={styles.skLine} data-sk="ask" />
            <span className={styles.skLine} data-sk="subject" />
            <span className={styles.skLine} data-sk="title" />
            <span className={styles.skLine} data-sk="meta" />
            <span className={styles.skBlock} data-sk="folder" />
            <span className={styles.skBlock} data-sk="action" />
          </section>
          <span className={styles.skLine} data-sk="status" />
        </div>
      );
    }
    if (isError || !snapshot) {
      return <ErrorState message={error instanceof Error ? error.message : AR.states.errorTitle} onRetry={() => void refetch()} />;
    }
    if (snapshot.plan.days.length === 0) {
      return (
        <EmptyState
          body={AR.workflow.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    if (todayAllDone) {
      return (
        <div ref={rootRef} className={styles.focus}>
          <section className={styles.focusCard} data-entrance="true">
            <p className={styles.focusSubject}>{AR.workflow.dayDoneTitle}</p>
            <h1 className={styles.focusTitle}>{AR.workflow.dayDoneSub}</h1>
            <div className={styles.focusActions}>
              <Button variant="primary" onClick={() => setLocation("/week")}>
                {AR.workflow.dayDoneNextBtn}
              </Button>
            </div>
          </section>
          {today && (
            <p className={styles.statusLine}>
              {today.nodes.length === doneNodes.length
                ? "خلصت كل حاجة النهاردة"
                : `فاضلك ${remainingWord(today.nodes.length - doneNodes.length)} النهاردة، ودي ${ordinal(doneNodes.length + 1)}`}
            </p>
          )}
        </div>
      );
    }


    if (wide && activeNode) {
      const restOfToday = (today?.nodes ?? []).filter((n) => n.status !== "done" && n.id !== activeNode.id);
      const nearestExam = snapshot.exams[0] ?? null;
      const doneCount = doneNodes.length;
      const totalCount = today?.nodes.length ?? 0;
      return (
        <div ref={rootRef} className={styles.dash}>
          <section className={styles.dashMain} data-queue={restOfToday.length > 0 ? "true" : "false"} data-grid-item>
            <p className={styles.focusAsk}>تذاكر إيه دلوقتي؟</p>
            <p className={styles.focusSubject}>{arDigits(activeNode.subjectName)}</p>
            <h1 className={styles.dashTitle}>{arDigits(activeNode.title)}</h1>
            <button
              type="button"
              className={styles.metaLine}
              aria-expanded={whyOpen}
              onClick={() => setWhyOpen((open) => !open)}
            >
              {arDigits(metaLine)}
            </button>
            {whyOpen && <p className={styles.whyInside} data-why="true">{arDigits(activeNode.reason.text)}</p>}

            <div className={styles.dashActions}>
              <Button variant="primary" loading={completeNode.isPending} onClick={finishStep}>
                {AR.nodeOpen.doneBtn}
              </Button>
              <button
                type="button"
                className={styles.quietAction}
                disabled={markMissed.isPending}
                onClick={() => void markMissed.mutateAsync({ nodeId: activeNode.id, cause: "not_understood" })}
              >
                {AR.nodeOpen.notUnderstoodBtn}
              </button>
            </div>

            {restOfToday.length > 0 && (
              <div className={styles.dashQueue}>
                <p className={styles.dashKicker}>بعد كده النهاردة</p>
                {restOfToday.slice(0, 4).map((node, index) => (
                  <div key={node.id} className={styles.dashQueueRow}>
                    <span className={styles.dashQueueIndex}>{arDigits(index + 2)}</span>
                    <span className={styles.dashQueueText}>
                      <span className={styles.dashQueueTitle}>{arDigits(node.title)}</span>
                      <span className={styles.dashQueueMeta}>{arDigits(node.subjectName)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className={styles.dashSide}>
            <section className={styles.dashPanel} data-grid-item>
              <p className={styles.dashKicker}>تقدّم اليوم</p>
              <p className={styles.dashNumber}>
                {arDigits(clock ? todayDoneMinutes : doneCount)}
                <span className={styles.dashNumberOf}>
                  / {arDigits(clock ? todayMinutes : totalCount)}
                </span>
              </p>
              <p className={styles.dashCaption}>
                {totalCount === 0
                  ? "مفيش حاجة متخططة النهاردة"
                  : clock
                    ? todayDoneMinutes >= todayMinutes
                      ? "خلصت كل دقايق النهاردة"
                      : `فاضلك ${arDigits(todayMinutes - todayDoneMinutes)} دقيقة النهاردة`
                    : doneCount === totalCount
                      ? "خلصت كل حاجة النهاردة"
                      : `فاضلك ${remainingWord(totalCount - doneCount)} النهاردة`}
              </p>
              <div className={styles.dashTrack} aria-hidden="true">
                <span
                  className={styles.dashFill}
                  style={{
                    width: clock
                      ? todayMinutes > 0
                        ? `${Math.round((todayDoneMinutes / todayMinutes) * 100)}%`
                        : "0%"
                      : totalCount > 0
                        ? `${Math.round((doneCount / totalCount) * 100)}%`
                        : "0%",
                  }}
                />
              </div>
            </section>

            <section className={styles.dashPanel} data-grid-item>
              <p className={styles.dashKicker}>الجاي</p>
              {tomorrow && tomorrow.nodes.length > 0 ? (
                <>
                  <p className={styles.dashPanelTitle}>{arDigits(tomorrow.nodes[0].title)}</p>
                  <p className={styles.dashCaption}>{arDigits(tomorrow.nodes[0].subjectName)} · بكرة</p>
                </>
              ) : (
                <p className={styles.dashCaption}>مفيش حاجة متخططة لبكرة</p>
              )}
            </section>

            <section className={styles.dashPanel} data-grid-item>
              <p className={styles.dashKicker}>أقرب امتحان</p>
              {nearestExam ? (
                <>
                  <p className={styles.dashPanelTitle}>{arDigits(nearestExam.subjectName)}</p>
                  <p className={styles.dashCaption}>
                    {arDigits(nearestExam.dateLabel)}
                    {nearestExam.origin === "expected" ? " · متوقع" : nearestExam.origin === "official" ? " · مؤكد" : ""}
                  </p>
                </>
              ) : (
                <p className={styles.dashCaption}>مفيش امتحان مسجل</p>
              )}
            </section>

            <section className={styles.dashPanel} data-grid-item>
              <p className={styles.dashKicker}>المتابعة</p>
              {recentChange ? (
                <>
                  <p className={styles.dashPanelTitle}>الخطة اتعدلت لوحدها</p>
                  <div className={styles.dashRow}>
                    <button
                      type="button"
                      className={styles.changeLineUndo}
                      disabled={undo.isPending}
                      onClick={() => void undo.mutateAsync(recentChange.id)}
                    >
                      رجّعها زي ما كانت
                    </button>
                    <button
                      type="button"
                      className={styles.changeLineHide}
                      aria-label="إخفاء"
                      onClick={() => setChangeHidden(true)}
                    >
                      ×
                    </button>
                  </div>
                </>
              ) : (
                <p className={styles.dashCaption}>مفيش تغيير محتاج مراجعة</p>
              )}
              <button type="button" className={styles.dashLink} onClick={() => setLocation("/teachers")}>
                متابعة المدرسين
              </button>
            </section>
          </aside>
        </div>
      );
    }

    return (
      <div ref={rootRef} className={styles.focus}>
        {activeNode && (
          <section
            className={`${styles.focusCard} ${leaving ? styles.cardLeaving : ""}`}
            data-entrance="true"
          >
            <p className={styles.focusAsk}>تذاكر إيه دلوقتي؟</p>
            <p className={styles.focusSubject}>{arDigits(activeNode.subjectName)}</p>
            <h1 className={styles.focusTitle}>{arDigits(activeNode.title)}</h1>

            <button
              type="button"
              className={styles.metaLine}
              aria-expanded={whyOpen}
              onClick={() => setWhyOpen((open) => !open)}
            >
              {arDigits(metaLine)}
            </button>
            {whyOpen && (
              <p className={styles.whyInside} data-why="true">
                {arDigits(activeNode.reason.text)}
              </p>
            )}

            {recentChange && (
              <div className={styles.changeLine}>
                <span className={styles.changeLineText}>الخطة اتعدلت لوحدها</span>
                <button
                  type="button"
                  className={styles.changeLineUndo}
                  disabled={undo.isPending}
                  onClick={() => void undo.mutateAsync(recentChange.id)}
                >
                  رجّعها زي ما كانت
                </button>
                <button
                  type="button"
                  className={styles.changeLineHide}
                  aria-label="إخفاء"
                  onClick={() => setChangeHidden(true)}
                >
                  ×
                </button>
              </div>
            )}

            <div className={styles.focusActions}>
              <Button variant="primary" loading={completeNode.isPending} onClick={finishStep}>
                {AR.nodeOpen.doneBtn}
              </Button>
              <button
                type="button"
                className={styles.quietAction}
                disabled={markMissed.isPending}
                onClick={() => void markMissed.mutateAsync({ nodeId: activeNode.id, cause: "not_understood" })}
              >
                {AR.nodeOpen.notUnderstoodBtn}
              </button>
            </div>
          </section>
        )}

        {today && (
          <p className={styles.statusLine}>
            {today.nodes.length === optimisticDone
              ? "خلصت كل حاجة النهاردة"
              : `فاضلك ${remainingWord(today.nodes.length - optimisticDone)} النهاردة، ودي ${ordinal(optimisticDone + 1)}`}
          </p>
        )}
      </div>
    );
  };

  return (
    <AppShell title="" accent="none" activeRoute="/" snapshot={snapshot} useDotGrid wide={wide}>
      {renderBody()}
    </AppShell>
  );
}

export default WorkflowScreen;
