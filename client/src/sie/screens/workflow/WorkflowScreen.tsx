import React, { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { showsClock } from "../week/planClock";
import { cardFactsFor, cardKindLabel, type CardKind } from "./cardFacts";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./WorkflowScreen.module.css";

/** Arabic count words so the one line under the card reads like a sentence. */
function stepsWord(n: number): string {
  if (n === 0) return "ولا خطوة";
  if (n === 1) return "خطوة واحدة";
  if (n === 2) return "خطوتين";
  if (n <= 10) return `${arDigits(n)} خطوات`;
  return `${arDigits(n)} خطوة`;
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
  if (n === 1) return "خطوة واحدة";
  if (n === 2) return "خطوتين";
  if (n <= 10) return `${arDigits(n)} خطوات`;
  return `${arDigits(n)} خطوة`;
}

export function WorkflowScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { completeNode, markMissed, undo } = useCoreActions();
  const [, setLocation] = useLocation();

  const rootRef = useRef<HTMLDivElement>(null);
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
  // Task mode carries no clock: no cap and no per-step minutes anywhere.
  const clock = showsClock(snapshot?.plan.mode);
  const folderOpen = Boolean(activeNode && openFolderId === activeNode.id);
  const lessons = activeNode?.lessonLabels ?? [];

  const todayAllDone =
    Boolean(snapshot && today && today.nodes.length > 0 && today.nodes.every((n) => n.status === "done"));

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${activeNode?.id ?? "none"}`);

  const facts = activeNode
    ? cardFactsFor(activeNode.subjectName, [...(activeNode.lessonLabels ?? []), activeNode.title])
    : null;
  // The plan's own kind wins: the catalog lookup only fills in the branch.
  const kind = ((activeNode?.kind as string | undefined) ?? facts?.kind ?? "other") as CardKind;
  const kindLabel = cardKindLabel(kind);
  const sourceShort = activeNode?.source?.teacherName || activeNode?.source?.label || "";
  const metaParts = [activeNode?.subjectName, facts?.branch, kindLabel, sourceShort].filter(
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
            {clock && (
              <p className={styles.focusTime}>
                <span className="num">{arDigits(activeNode.estimateMin)}</span> دقيقة
              </p>
            )}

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

            {lessons.length > 0 && (
              <div className={styles.folderZone} data-folder="true">
                <button
                  type="button"
                  className={`${styles.folderBtn} ${folderOpen ? styles.folderBtnOpen : ""}`}
                  aria-expanded={folderOpen}
                  onClick={() => setOpenFolderId(folderOpen ? null : activeNode.id)}
                >
                  <span className={styles.folderIcon} aria-hidden="true">
                    <span className={styles.folderLid} />
                    <span className={styles.folderBody} />
                  </span>
                  <span>{folderOpen ? "اقفل المجلد" : `افتح المجلد · ${lessonsWord(lessons.length)}`}</span>
                </button>

                {folderOpen && (
                  <div className={styles.folderPanel} data-folder-panel="true">
                    {lessons.map((label, index) => (
                      <div
                        key={`${label}_${index}`}
                        className={styles.folderRow}
                        style={{ ["--i" as string]: String(index) } as React.CSSProperties}
                      >
                        <span className={styles.folderRowName}>{label}</span>
                        <span className={styles.folderRowState}>
                          {activeNode.status === "done" ? "خلصت" : "لسه"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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
    <AppShell title="" accent="none" activeRoute="/" snapshot={snapshot} useDotGrid>
      {renderBody()}
    </AppShell>
  );
}

export default WorkflowScreen;
