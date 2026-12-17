import React, { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AR, AR_CARD, arCount, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./BoardScreen.module.css";

/** One day forward or back, on the ISO date string the plan already uses. */
function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

type DragState = { nodeId: string; fromDate: string; title: string; x: number; y: number; active: boolean };

export function BoardScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { reschedule, undo } = useCoreActions();
  const rootRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<{ id: string; date: string } | null>(null);
  const [impact, setImpact] = useState<{
    changeId: string | null;
    moved: number;
    examIn: number | null;
    kind: "move" | "swap";
  } | null>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}`);

  const clock = snapshot?.plan.mode === "time";
  const roadmap = snapshot?.roadmap;
  const days = useMemo(() => snapshot?.plan.days ?? [], [snapshot]);

  const examIn = useMemo(() => {
    const today = days[0]?.date;
    if (!today) return null;
    const examDay = days.find((day) => day.nodes.some((node) => node.kind === "exam"))?.date;
    return examDay ? daysBetween(today, examDay) : null;
  }, [days]);

  const countMoved = (beforeDays: { date: string; nodes: { id: string }[] }[], afterDays: { date: string; nodes: { id: string }[] }[]) => {
    let moved = 0;
    beforeDays.forEach((day) => {
      day.nodes.forEach((node) => {
        const now = afterDays.find((d) => d.nodes.some((n) => n.id === node.id));
        if (now && now.date !== day.date) moved += 1;
      });
    });
    return moved;
  };

  const finishDrag = useCallback(
    async (state: DragState, targetDate: string | null, swapWith: { id: string; date: string } | null) => {
      setDrag(null);
      setHoverDate(null);
      setHoverNode(null);
      if (swapWith && swapWith.date !== state.fromDate) {
        const beforeDays = snapshot?.plan.days ?? [];
        const first = await reschedule.mutateAsync({ nodeId: state.nodeId, targetDate: swapWith.date });
        const second = await reschedule.mutateAsync({ nodeId: swapWith.id, targetDate: state.fromDate });
        const afterDays = second.snapshot.plan.days;
        setImpact({
          changeId: second.snapshot.changes[0]?.id ?? first.snapshot.changes[0]?.id ?? null,
          moved: Math.max(2, countMoved(beforeDays, afterDays)),
          examIn,
          kind: "swap",
        });
        return;
      }
      if (!targetDate || targetDate === state.fromDate) return;
      const beforeDays = snapshot?.plan.days ?? [];
      const res = await reschedule.mutateAsync({ nodeId: state.nodeId, targetDate });
      setImpact({
        changeId: res.snapshot.changes[0]?.id ?? null,
        moved: Math.max(1, countMoved(beforeDays, res.snapshot.plan.days)),
        examIn,
        kind: "move",
      });
    },
    [examIn, reschedule, snapshot],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLElement>, node: { id: string; title: string }, fromDate: string) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragStart.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ nodeId: node.id, fromDate, title: node.title, x: event.clientX, y: event.clientY, active: false });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (!drag) return;
    const start = dragStart.current;
    const active = drag.active || (start ? Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 : false);
    if (!active) return;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const dayEl = under?.closest("[data-day]");
    const cardEl = under?.closest("[data-node]");
    const cardId = cardEl?.getAttribute("data-node") ?? null;
    const cardDate = dayEl?.getAttribute("data-day") ?? null;
    setHoverDate(cardDate);
    setHoverNode(cardId && cardId !== drag.nodeId && cardDate ? { id: cardId, date: cardDate } : null);
    setDrag({ ...drag, active, x: event.clientX, y: event.clientY });
  };

  const onPointerUp = () => {
    if (!drag) return;
    const state = drag;
    const target = drag.active ? hoverDate : null;
    void finishDrag(state, target, drag.active ? hoverNode : null);
    dragStart.current = null;
  };

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.board}>
        {days.map((day, index) => (
          <section
            key={day.date}
            className={styles.day}
            data-day={day.date}
            data-hover={hoverDate === day.date ? "true" : "false"}
          >
            <header className={styles.dayHead} data-today={index === 0 ? "true" : "false"}>
              <span className={styles.dayLabel}>{day.dayLabel}</span>
              <span className={styles.dayMeta}>{arCount(day.nodes.length, AR_CARD)}</span>
            </header>

            <div className={styles.cards}>
              {day.nodes.map((node) => (
                <article
                  key={node.id}
                  className={styles.card}
                  data-node={node.id}
                  data-dragging={drag?.nodeId === node.id && drag.active ? "true" : "false"}
                  data-target={hoverNode?.id === node.id && drag?.active ? "true" : "false"}
                  tabIndex={0}
                  onPointerDown={(event) => onPointerDown(event, { id: node.id, title: node.title }, day.date)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                >
                  {hoverNode?.id === node.id && drag?.active ? (
                    <span className={styles.swapHint}>بدّلها</span>
                  ) : null}
                  <p className={styles.cardSubject}>{arDigits(node.subjectName)}</p>
                  <h2 className={styles.cardTitle}>{arDigits(node.title)}</h2>
                  <p className={styles.cardMeta}>
                    {clock ? `${arDigits(node.estimateMin)} دقيقة` : "بدون وقت"}
                    {node.status === "done" ? " · خلصت" : ""}
                  </p>
                  <div className={styles.cardMove}>
                    <button
                      type="button"
                      className={styles.moveBtn}
                      disabled={reschedule.isPending}
                      onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(day.date, 1) })}
                    >
                      انقل لبكرة
                    </button>
                    <button
                      type="button"
                      className={styles.moveBtn}
                      disabled={reschedule.isPending}
                      onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(day.date, -1) })}
                    >
                      انقل لأمبارح
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}

        {roadmap ? (
          <section className={styles.units} data-units="true">
            <header className={styles.unitsHead}>
              <span className={styles.unitsTitle}>المنهج</span>
              <span className={styles.unitsMeta}>
                {arCount(roadmap.overallCompleted, {
                  zero: "ولا درس",
                  one: "درس واحد",
                  two: "درسين",
                  few: "دروس",
                  many: "درس",
                })}{" "}
                من {arDigits(roadmap.overallTotal)}
              </span>
            </header>
            {roadmap.subjects.map((subject) => (
              <div key={subject.subjectId} className={styles.unitSubject}>
                <div className={styles.unitSubjectHead}>
                  <span className={styles.unitSubjectName}>{arDigits(subject.subjectName)}</span>
                  <span className={styles.unitSubjectMeta}>
                    {arDigits(subject.completedCount)} من {arDigits(subject.totalCount)} · ناقص{" "}
                    {arDigits(Math.max(0, subject.totalCount - subject.completedCount))}
                  </span>
                </div>
                <div className={styles.unitGrid}>
                  {subject.units.map((unit) => (
                    <div
                      key={unit.title}
                      className={styles.unit}
                      data-complete={unit.completedCount >= unit.totalCount && unit.totalCount > 0 ? "true" : "false"}
                    >
                      <span className={styles.unitName}>{arDigits(unit.title)}</span>
                      <span className={styles.unitCount}>
                        {unit.totalCount > 0 && unit.completedCount >= unit.totalCount
                          ? "خلصت"
                          : `ناقص ${arDigits(Math.max(0, unit.totalCount - unit.completedCount))}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {createPortal(
          <>
            {drag?.active && (
              <div className={styles.ghost} style={{ left: drag.x - 60, top: drag.y - 30 }} aria-hidden="true">
                {arDigits(drag.title)}
              </div>
            )}

            {impact && (
              <div className={styles.impact} role="status">
                <p className={styles.impactLine}>
                  {impact.kind === "swap"
                    ? "الكارتين اتبدلوا"
                    : impact.moved <= 1
                      ? "الكارت اتنقل لوحده"
                      : "الكارت اتنقل"}
                  {impact.moved > 1
                    ? `، واتحرك معاه ${arCount(impact.moved - 1, {
                        zero: "ولا كارت",
                        one: "كارت واحد",
                        two: "كارتين",
                        few: "كروت",
                        many: "كارت",
                      })} في الخطة`
                    : ""}
                  {impact.examIn !== null
                    ? `، وأقرب امتحان بعد ${arCount(impact.examIn, {
                        zero: "النهاردة",
                        one: "يوم واحد",
                        two: "يومين",
                        few: "أيام",
                        many: "يوم",
                      })}`
                    : ""}
                </p>
                <div className={styles.impactActions}>
                  <Button variant="primary" onClick={() => setImpact(null)}>
                    طبّق الباقي
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => {
                      if (impact.changeId) void undo.mutateAsync(impact.changeId);
                      setImpact(null);
                    }}
                  >
                    سيبه زي ما هو
                  </Button>
                </div>
              </div>
            )}
          </>,
          document.body,
        )}
      </div>
    );
  };

  return (
    <AppShell title="الخطة" accent="none" activeRoute="/board" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}

export default BoardScreen;
