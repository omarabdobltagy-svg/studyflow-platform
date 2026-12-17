import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AR, AR_CARD, arCount, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "../week/planClock";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { foldCards } from "../../motion/folderMorph";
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

/* Which day folders the student closed. Survives a reload the same way the
   palette does, and defaults to open so a new student sees their plan. */
const FOLDER_KEY = "sie-board-folders";

function readClosedDays(): string[] {
  try {
    const raw = localStorage.getItem(FOLDER_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

/* A closed lid still says what is in it: the first card's title, in the words
   the student wrote. Not a count (the count labels came off the cards on
   purpose) and not the subject name, because «التاريخ» alone reads as a date
   when it sits exactly where a date would go. */
function insideLabel(nodes: { title?: string }[]): string {
  const title = (nodes[0]?.title ?? "").trim();
  return title ? arDigits(title) : "";
}

type DragState = { nodeId: string; fromDate: string; title: string; x: number; y: number; active: boolean };

export function BoardScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { reschedule, undo } = useCoreActions();
  const rootRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  /* A touch screen has no hover and no focus, so the move actions need a real
     control of their own. One tap on the card's ⋯ opens them in place. */
  const [openMoveId, setOpenMoveId] = useState<string | null>(null);
  const [closedDays, setClosedDays] = useState<string[]>(readClosedDays);
  const cardsRef = useRef(new Map<string, HTMLDivElement>());
  const folding = useRef<string | null>(null);

  const toggleDay = useCallback((date: string) => {
    const closing = !closedDays.includes(date);
    const next = closing ? [...closedDays, date] : closedDays.filter((day) => day !== date);
    setClosedDays(next);
    try {
      localStorage.setItem(FOLDER_KEY, JSON.stringify(next));
    } catch {
      /* a private window has no storage; the folder still opens this session */
    }
    const box = cardsRef.current.get(date);
    if (!box) return;
    folding.current = date;
    foldCards(box, { to: closing ? "closed" : "open", onDone: () => { folding.current = null; } });
  }, [closedDays]);

  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<{ id: string; date: string } | null>(null);
  const [impact, setImpact] = useState<{
    changeId: string | null;
    moved: number;
    examIn: number | null;
    kind: "move" | "swap";
  } | null>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}`);

  const { metric } = useSieMetric();
  const clock = showsClock(metric);
  const roadmap = snapshot?.roadmap;
  const days = useMemo(() => snapshot?.plan.days ?? [], [snapshot]);

  /* Re-apply the closed state after a refetch rebuilds the cards, so a folder
     the student closed never opens itself again. The folder being animated is
     skipped: its height belongs to the animation until it finishes. */
  useLayoutEffect(() => {
    for (const date of closedDays) {
      if (folding.current === date) continue;
      const box = cardsRef.current.get(date);
      if (box && box.style.height !== "0px") {
        box.style.height = "0px";
        box.style.overflow = "hidden";
      }
    }
  }, [closedDays, days]);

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
        {days.map((day, index) => {
          const empty = day.nodes.length === 0;
          const closed = !empty && closedDays.includes(day.date);
          return (
          <section
            key={day.date}
            className={styles.day}
            data-day={day.date}
            data-open={closed ? "false" : "true"}
            data-hover={hoverDate === day.date ? "true" : "false"}
          >
            <header
              className={styles.dayHead}
              data-today={index === 0 ? "true" : "false"}
              data-folder={empty ? undefined : "true"}
              {...(empty ? {} : {
                role: "button",
                tabIndex: 0,
                "aria-expanded": !closed,
                "aria-label": `${day.dayLabel} — ${closed ? "افتح اليوم" : "اقفل اليوم"}`,
                onClick: () => toggleDay(day.date),
                onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    toggleDay(day.date);
                  }
                },
              })}
            >
              <span className={styles.dayTitle}>
                {empty ? null : (
                  <span className={styles.dayCaret} data-closed={closed ? "true" : "false"} aria-hidden="true">
                    ▾
                  </span>
                )}
                <span className={styles.dayLabel}>{day.dayLabel}</span>
              </span>
              <span className={styles.dayMeta}>
                {empty ? "مفيش حاجة" : closed ? insideLabel(day.nodes) : null}
              </span>
            </header>

            <div
              className={styles.cards}
              ref={(element) => {
                if (element) cardsRef.current.set(day.date, element);
                else cardsRef.current.delete(day.date);
              }}
            >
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
                  {clock || node.status === "done" ? (
                    <p className={styles.cardMeta}>
                      {clock ? `${arDigits(node.estimateMin)} دقيقة` : ""}
                      {node.status === "done" ? `${clock ? " · " : ""}خلصت` : ""}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className={styles.moveToggle}
                    aria-expanded={openMoveId === node.id}
                    aria-label="خيارات نقل البطاقة"
                    onClick={() => setOpenMoveId((current) => (current === node.id ? null : node.id))}
                  >
                    <span aria-hidden="true">⋯</span>
                  </button>
                  <div className={styles.cardMove} data-open={openMoveId === node.id ? "true" : undefined}>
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
          );
        })}

        {roadmap ? (
          <section className={styles.units} data-units="true">
            <div className={styles.unitsHero}>
              <div className={styles.heroRing}>
                <svg viewBox="0 0 104 104" className={styles.heroSvg} aria-hidden="true">
                  <circle cx="52" cy="52" r="46" className={styles.heroTrack} />
                  <circle
                    cx="52"
                    cy="52"
                    r="46"
                    className={styles.heroArc}
                    strokeDasharray={`${2 * Math.PI * 46}`}
                    strokeDashoffset={`${2 * Math.PI * 46 * (1 - (roadmap.overallTotal > 0 ? roadmap.overallCompleted / roadmap.overallTotal : 0))}`}
                  />
                </svg>
                <div className={styles.heroInside}>
                  <span className={styles.heroNum}>
                    {arDigits(
                      Math.round(
                        (roadmap.overallTotal > 0 ? roadmap.overallCompleted / roadmap.overallTotal : 0) * 100,
                      ),
                    )}
                    %
                  </span>
                </div>
              </div>
              <p className={styles.heroTotal}>
                {arDigits(roadmap.overallCompleted)} من {arDigits(roadmap.overallTotal)}
              </p>
              <p className={styles.heroLabel}>درس اتغطى من المنهج</p>
            </div>

            <div className={styles.unitsRings}>
              {roadmap.subjects.map((subject) => {
                const total = Math.max(0, subject.totalCount);
                const done = Math.max(0, Math.min(subject.completedCount, total || subject.completedCount));
                const pct = total > 0 ? done / total : 0;
                const r = 22;
                const c = 2 * Math.PI * r;
                return (
                  <div key={subject.subjectId} className={styles.unitRing}>
                    <svg viewBox="0 0 56 56" className={styles.ringSvg} aria-hidden="true">
                      <circle cx="28" cy="28" r={r} className={styles.ringTrack} />
                      <circle
                        cx="28"
                        cy="28"
                        r={r}
                        className={styles.ringArc}
                        strokeDasharray={`${c}`}
                        strokeDashoffset={`${c * (1 - pct)}`}
                      />
                    </svg>
                    <span className={styles.ringPct}>{arDigits(Math.round(pct * 100))}%</span>
                    <span className={styles.ringName}>{arDigits(subject.subjectName)}</span>
                    <div className={styles.unitMarks} aria-hidden="true">
                      {Array.from({ length: total }).map((_, i) => (
                        <span key={`mark_${i}`} className={styles.unitMark} data-done={i < done ? "true" : "false"} />
                      ))}
                    </div>
                    <span className={styles.ringMissing}>
                      ناقص {arDigits(Math.max(0, subject.totalCount - subject.completedCount))}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {createPortal(
          <>
            {drag?.active && (
              <div className={styles.ghost} style={{ left: Math.max(8, drag.x - 52), top: Math.max(8, drag.y - 104) }} aria-hidden="true">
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
