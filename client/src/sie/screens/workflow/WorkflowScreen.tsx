import React, { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap, useCoreActions, usePlanBrief } from "../../core/hooks";
import { arDigits } from "../../copy/ar";
import { useNodeTransition } from "../../motion/useNodeTransition";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import {
  Button,
  Card,
  ChangeCard,
  ConfidenceLabel,
  Connector,
  EmptyState,
  ErrorState,
  IconButton,
  Pill,
  ReasonLine,
  Skeleton,
  TapNumber,
} from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { PlanCanvas } from "./PlanCanvas";
import styles from "./WorkflowScreen.module.css";

export function WorkflowScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const brief = usePlanBrief(Boolean(snapshot), snapshot?.plan.version ?? 0);
  const { completeNode, markMissed, undo } = useCoreActions();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();

  const rootRef = useRef<HTMLDivElement>(null);
  const activeCardRef = useRef<HTMLDivElement>(null);
  const connectorRef = useRef<HTMLDivElement>(null);
  const pointerStartY = useRef<number | null>(null);

  const [dismissedChangeIds, setDismissedChangeIds] = useState<Record<string, boolean>>({});
  const [boardView, setBoardView] = useState<"board" | "list">("board");
  const [focusedOffset, setFocusedOffset] = useState(0);

  const today = snapshot?.plan.days[0];
  const tomorrow = snapshot?.plan.days[1];

  const { doneNodes, selectableNodes } = useMemo(() => {
    const allToday = today?.nodes ?? [];
    const done = allToday.filter((n) => n.status === "done");
    const open = [
      ...allToday.filter((n) => n.status !== "done"),
      ...(tomorrow?.nodes.filter((n) => n.status !== "done").slice(0, 2) ?? []),
    ];
    return { doneNodes: done, selectableNodes: open };
  }, [today, tomorrow]);

  const safeIdx = Math.max(0, Math.min(focusedOffset, Math.max(0, selectableNodes.length - 1)));
  const activeNode = selectableNodes[safeIdx] ?? null;
  const upcomingNodes = selectableNodes.slice(safeIdx + 1, safeIdx + 3);
  const visibleDone = doneNodes.slice(0, 3);
  const extraDoneCount = Math.max(0, doneNodes.length - 3);

  const todayAllDone =
    Boolean(snapshot && today && today.nodes.length > 0 && today.nodes.every((n) => n.status === "done"));

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${safeIdx}`);
  const { animateDeparture } = useNodeTransition(activeCardRef, connectorRef, activeNode?.id);

  const stepNode = (delta: number) => {
    const target = safeIdx + delta;
    if (target < 0 || target >= selectableNodes.length) return;
    void animateDeparture(() => setFocusedOffset(target));
  };

  const recentChange = snapshot?.changes.find(
    (c) =>
      !dismissedChangeIds[c.id] &&
      c.autonomous &&
      Boolean(c.undoUntil && Date.parse(c.undoUntil) > Date.now()) &&
      (snapshot.plan.version > 1 || c.id.startsWith("dec_init_")),
  );

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="workflow" />;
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
      const firstTomorrow = tomorrow?.nodes[0];
      return (
        <div ref={rootRef} className={styles.layout}>
          <div className={styles.chainCol}>
            <Card lifted data-entrance="true">
              <h2 className="t-h2">{AR.workflow.dayDoneTitle}</h2>
              <p className="t-body" style={{ color: "var(--text-muted)", marginTop: "var(--s-2)" }}>
                {AR.workflow.dayDoneSub}
              </p>
              <div style={{ marginTop: "var(--s-4)" }}>
                <Button variant="primary" onClick={() => setLocation("/week")}>
                  {AR.workflow.dayDoneNextBtn}
                </Button>
              </div>
            </Card>
            {firstTomorrow && (
              <>
                <Connector ref={connectorRef} label={`${arDigits(firstTomorrow.estimateMin)} ${AR.workflow.minuteUnit}`} />
                <button
                  type="button"
                  className={styles.upcomingRow}
                  onClick={() => sheets.openNode(firstTomorrow.id)}
                >
                  <span className="t-body">{firstTomorrow.subjectName}: {firstTomorrow.title}</span>
                  <span className={`t-meta num ${styles.nowrapMeta}`} data-meta="true">
                    {arDigits(firstTomorrow.estimateMin)} {AR.workflow.minuteUnit}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      );
    }

    // The score is the engine's own weighted rubric out of 100. With no
    // comparison there is no score, and nothing is printed in its place.
    const activeComp = activeNode ? snapshot.comparisons[activeNode.id] : undefined;
    const activeTickCount = activeComp
      ? Math.max(1, Math.min(20, Math.round((activeComp.chosenTotal / 100) * 20)))
      : 0;

    return (
      <div ref={rootRef} className={styles.layout}>
        {today && today.nodes.length > 0 && (
          <div data-entrance="true" className={styles.canvasRow}>
            <div className={styles.boardTabs} role="tablist" aria-label="طريقة عرض خطة النهاردة">
              <button
                type="button"
                role="tab"
                aria-selected={boardView === "board"}
                data-active={boardView === "board" ? "true" : "false"}
                onClick={() => setBoardView("board")}
              >
                اللوحة
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={boardView === "list"}
                data-active={boardView === "list" ? "true" : "false"}
                onClick={() => setBoardView("list")}
              >
                القائمة
              </button>
            </div>
            {boardView === "list" ? (
              <div className={styles.boardList}>
                {today.nodes.map((node) => (
                  <button
                    key={`bl_${node.id}`}
                    type="button"
                    className={styles.boardListRow}
                    onClick={() => sheets.openNode(node.id)}
                  >
                    <span className={styles.boardListText}>
                      <span className="t-small" style={{ color: "var(--text-muted)" }}>{node.subjectName}</span>
                      <span className="t-body" style={{ fontWeight: 600 }}>{node.title}</span>
                    </span>
                    <span className="t-meta num" data-meta="true">
                      {node.status === "done" ? "خلصت" : snapshot.plan.mode === "task" ? "لسه" : `${arDigits(node.estimateMin)} ${AR.workflow.minuteUnit}`}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
            <>
              {(brief.data?.brief?.summary || brief.data?.noteAr) && (
                <p className={styles.brief} data-entrance="true">
                  <span className={styles.briefMark} aria-hidden="true" />
                  {brief.data?.brief?.summary || brief.data?.noteAr}
                </p>
              )}
              <PlanCanvas
              ariaLabel={AR.workflow.screenTitle}
              mode={snapshot.plan.mode}
              activeId={activeNode?.id}
              nodes={today.nodes.map((node) => ({
                id: node.id,
                title: node.title,
                subjectName: node.subjectName,
                estimateMin: node.estimateMin,
                status: node.status,
                kind: node.kind,
                lessonLabels: node.lessonLabels,
                source: node.source
                  ? { label: node.source.label, teacherName: node.source.teacherName, platform: node.source.platform }
                  : null,
                reasonText: node.reason?.text,
              }))}
              onOpen={(id) => sheets.openNode(id)}
              />
            </>
            )}
          </div>
        )}
        <section
          className={styles.chainCol}
          aria-label={AR.workflow.screenTitle}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              stepNode(1);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              stepNode(-1);
            }
          }}
          onPointerDown={(e) => {
            pointerStartY.current = e.clientY;
          }}
          onPointerUp={(e) => {
            if (pointerStartY.current === null) return;
            const dy = e.clientY - pointerStartY.current;
            pointerStartY.current = null;
            if (Math.abs(dy) >= 48) {
              stepNode(dy < 0 ? 1 : -1);
            }
          }}
        >
          {snapshot.pendingQuestion && (
            <div data-entrance="true">
              <Button variant="secondary" fullWidth onClick={() => sheets.openQuestion(snapshot.pendingQuestion!.id)}>
                {snapshot.pendingQuestion.text}
              </Button>
            </div>
          )}

          {recentChange && (
            <div data-entrance="true">
              <ChangeCard
                change={recentChange}
                undoLoading={undo.isPending}
                onAcknowledge={(id) => setDismissedChangeIds((p) => ({ ...p, [id]: true }))}
                onUndo={(id) => void undo.mutateAsync(id)}
              />
            </div>
          )}

          {visibleDone.length > 0 && (
            <div className={styles.foldedList} data-entrance="true">
              {visibleDone.map((dn) => (
                <button
                  key={dn.id}
                  type="button"
                  className={styles.foldedRow}
                  onClick={() => sheets.openNode(dn.id)}
                >
                  <span className="t-small">{dn.subjectName}: {dn.title}</span>
                  <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              ))}
              {extraDoneCount > 0 && (
                <span className="t-meta" data-meta="true" style={{ paddingInlineStart: "var(--s-3)" }}>
                  {AR.workflow.morePrevious(extraDoneCount)}
                </span>
              )}
            </div>
          )}

          {today && (
            <div className={styles.todayMeterRow} data-entrance="true">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "var(--s-2)", flexWrap: "wrap" }}>
                <span className="t-small" style={{ color: "var(--text-muted)" }}>
                  {AR.workflow.scheduledTodayLabel}
                </span>
                {snapshot.plan.mode === "time" && today.loadMin > today.capMin && (
                  <Pill>{AR.workflow.withinCapHint}</Pill>
                )}
              </div>
              {snapshot.plan.mode === "time" ? (
                <TapNumber
                  value={arDigits(`${today.loadMin}/${today.capMin}`)}
                  unit={AR.workflow.minuteUnit}
                  ariaLabel={AR.week.dayLoadAria(today.loadMin, today.capMin)}
                  onClick={() => sheets.openWhy(`day_${today.date}`)}
                />
              ) : (
                <TapNumber
                  value={AR.workflow.taskModeHint}
                  unit=""
                  ariaLabel={AR.workflow.desktopWhyBtn}
                  onClick={() => activeNode && sheets.openWhy(activeNode.id)}
                />
              )}
            </div>
          )}

          {activeNode && (
            <div className={styles.activeZone} data-entrance="true">
              {visibleDone.length > 0 && (
                <Connector ref={connectorRef} label={`${arDigits(activeNode.estimateMin)} ${AR.workflow.minuteUnit}`} />
              )}

              <div className={styles.outerFrame}>
                <div ref={activeCardRef}>
                  <Card
                    lifted
                    node
                    overdue={activeNode.status === "overdue" || activeNode.status === "needs_explanation"}
                    className="glow"
                  >
                    <div className={styles.activeHeader}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)", alignItems: "center" }}>
                        <Pill variant="strong">{activeNode.subjectName}</Pill>
                        {activeNode.partIndex && activeNode.partTotal && (
                          <Pill>{AR.workflow.partBadge(activeNode.partIndex, activeNode.partTotal)}</Pill>
                        )}
                        {(activeNode.status === "overdue" || activeNode.status === "needs_explanation") && (
                          <Pill marker="wine">
                            {activeNode.status === "needs_explanation"
                              ? AR.workflow.statusNeedsExplain
                              : AR.workflow.statusOverdue}
                          </Pill>
                        )}
                      </div>
                      <ConfidenceLabel confidence={activeNode.reason.confidence} />
                    </div>

                    <div className={styles.activeBody}>
                      <h2 className="t-h2">{activeNode.title}</h2>
                      {activeNode.source && (
                        <p className="t-small" style={{ color: "var(--text-muted)" }}>
                          {activeNode.source.label} · <span className="num">{arDigits(activeNode.estimateMin)}</span> {AR.workflow.minutesFull}
                        </p>
                      )}
                      <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                        {activeNode.status === "needs_explanation"
                          ? AR.workflow.statusNeedsExplain
                          : activeNode.status === "overdue"
                            ? AR.workflow.statusOverdue
                            : AR.workflow.statusReady}
                      </p>

                      <ReasonLine reason={activeNode.reason.text} onClick={() => sheets.openWhy(activeNode.id)} />

                      {activeNode.lessonLabels.length > 0 && (
                        <div className={styles.lessonChips}>
                          {activeNode.lessonLabels.map((lbl) => (
                            <Pill key={lbl}>{lbl}</Pill>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className={styles.activeFooter}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--s-2)" }}>
                        <Button
                          variant="primary"
                          onClick={() => sheets.openNode(activeNode.id)}
                        >
                          {AR.workflow.startBtn}
                        </Button>
                        {activeNode.status === "overdue" && (
                          <Button
                            variant="secondary"
                            loading={markMissed.isPending}
                            onClick={() => void markMissed.mutateAsync({ nodeId: activeNode.id, cause: "no_time" })}
                          >
                            {AR.workflow.overdueAction}
                          </Button>
                        )}
                      </div>

                      <div className={styles.stepNav}>
                        <IconButton
                          aria-label={AR.workflow.prevNodeAria}
                          disabled={safeIdx <= 0}
                          onClick={() => stepNode(-1)}
                        >
                          <ArrowUp size={20} strokeWidth={1.5} />
                        </IconButton>
                        <IconButton
                          aria-label={AR.workflow.nextNodeAria}
                          disabled={safeIdx >= selectableNodes.length - 1}
                          onClick={() => stepNode(1)}
                        >
                          <ArrowDown size={20} strokeWidth={1.5} />
                        </IconButton>
                      </div>
                    </div>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {upcomingNodes.length > 0 && (
            <div className={styles.upcomingList} data-entrance="true">
              <Connector label={`${arDigits(upcomingNodes[0].estimateMin)} ${AR.workflow.minuteUnit}`} />
              {upcomingNodes.map((un) => (
                <button
                  key={un.id}
                  type="button"
                  className={styles.upcomingRow}
                  onClick={() => sheets.openNode(un.id)}
                >
                  <span className="t-small">{un.subjectName}: {un.title}</span>
                  <span className={`t-meta num ${styles.nowrapMeta}`} data-meta="true">
                    {arDigits(un.estimateMin)} {AR.workflow.minuteUnit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Desktop activity rail (r3 pattern) */}
        {activeNode && (
          <aside className={styles.railCol} aria-label={AR.workflow.desktopRailTitle}>
            <Card>
              {activeComp ? (
                <>
                  <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                    {AR.workflow.railScoreCaption}
                  </p>
                  <TapNumber
                    value={arDigits(activeComp.chosenTotal)}
                    unit={AR.whySheet.scoreOutOf}
                    size="display"
                    accentColor
                    ariaLabel={AR.workflow.desktopWhyBtn}
                    onClick={() => sheets.openWhy(activeNode.id)}
                  />
                  {/* Ten dots, not a bar: the owner rejected bar and pill shapes
                      as data marks, and the score is already a number. */}
                  <div className={styles.ticksBar} aria-hidden="true">
                    {Array.from({ length: 10 }, (_, i) => (
                      <span
                        key={i}
                        className={[styles.tick, i < Math.ceil(activeTickCount / 2) ? styles.tickActive : ""].filter(Boolean).join(" ")}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <p className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                  مفيش مقارنة مصادر للخطوة دي، فمفيش تقييم.
                </p>
              )}
              <p className="t-small" style={{ color: "var(--text-muted)", marginTop: "var(--s-3)" }}>
                {arDigits(activeNode.reason.text)}
              </p>
              <div className={styles.railStats}>
                <div className={styles.railStatRow}>
                  <span className="t-small" style={{ color: "var(--text-muted)" }}>{AR.workflow.railDoneLabel}</span>
                  <span className="t-small num" style={{ fontWeight: 600 }}>{arDigits(doneNodes.length)}</span>
                </div>
                <div className={styles.railStatRow}>
                  <span className="t-small" style={{ color: "var(--text-muted)" }}>{AR.workflow.railActiveLabel}</span>
                  <span className="t-small num" style={{ fontWeight: 600 }}>{arDigits(activeNode.estimateMin)} {AR.workflow.minuteUnit}</span>
                </div>
                <div className={styles.railStatRow}>
                  <span className="t-small" style={{ color: "var(--text-muted)" }}>{AR.workflow.railNextLabel}</span>
                  <span className="t-small num" style={{ fontWeight: 600 }}>
                    {upcomingNodes[0] ? `${arDigits(upcomingNodes[0].estimateMin)} ${AR.workflow.minuteUnit}` : "—"}
                  </span>
                </div>
              </div>
              <div className={styles.desktopToolbar}>
                <Button
                  variant="primary"
                  loading={completeNode.isPending}
                  onClick={() => void completeNode.mutateAsync({ nodeId: activeNode.id, actualMin: activeNode.estimateMin })}
                >
                  {AR.nodeOpen.doneBtn}
                </Button>
                <Button
                  variant="secondary"
                  loading={markMissed.isPending}
                  onClick={() => void markMissed.mutateAsync({ nodeId: activeNode.id, cause: "not_understood" })}
                >
                  {AR.nodeOpen.notUnderstoodBtn}
                </Button>
                <Button variant="quiet" onClick={() => sheets.openWhy(activeNode.id)}>
                  {AR.workflow.desktopWhyBtn}
                </Button>
              </div>
            </Card>
          </aside>
        )}
      </div>
    );
  };

  return (
    <AppShell title={AR.workflow.screenTitle} accent="none" activeRoute="/" snapshot={snapshot} useDotGrid>
      {renderBody()}
    </AppShell>
  );
}
