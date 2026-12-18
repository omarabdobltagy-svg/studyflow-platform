import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AR, AR_CARD, arCount, arDigits } from "../../copy/ar";
import { CapturedLectures } from "./CapturedLectures";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { ARABIC_BRANCHES } from "@core/arabic-branches";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "../week/planClock";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { gsap } from "../../motion/motion";
import { Button, ErrorState, Skeleton, useDisplayFrame } from "../../primitives";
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

/* A day is a folder card: a tab on its inline-start edge and a miniature of
   what is inside. Tapping it grows its own surface to the frame, which is what
   the reference does; a disclosure row cannot do that. */
type FolderNode = { id: string; title: string; subjectName?: string; estimateMin?: number; status?: string };
type OpenDay = {
  date: string;
  label: string;
  nodes: FolderNode[];
  rect: { top: number; left: number; right: number; bottom: number };
};

type DragState = { nodeId: string; fromDate: string; title: string; x: number; y: number; active: boolean };

/* Branches that are known to be waiting on him, with the one line each. */
const arabicWaiting = ARABIC_BRANCHES.filter((branch) => branch.waiting);

export function BoardScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { reschedule, undo } = useCoreActions();
  const rootRef = useRef<HTMLDivElement>(null);
  const display = useDisplayFrame({ label: "كارت الفرع" });
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  /* A touch screen has no hover and no focus, so the move actions need a real
     control of their own. One tap on the card's ⋯ opens them in place. */
  const [openMoveId, setOpenMoveId] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  /* The panel is the full frame from the first frame; only its clip travels,
     from the card's own rectangle to the frame. Nothing reflows, which is what
     keeps a backdrop blur affordable while the surface moves. */
  /* The surface is the frame, laid out once at full size, then an inverse
     transform puts it exactly over the folder card and animates to identity.
     Layout never changes during the move, so nothing re-rasterises per frame.
     The transform is cleared on landing: a backdrop filter inside a transformed
     ancestor samples the wrong backdrop, so the glass only becomes real glass
     once the surface rests in plain layout. */
  const baseOf = (panel: HTMLElement, rect: OpenDay["rect"]) => {
    const pr = panel.getBoundingClientRect();
    return {
      sx: (rect.right - rect.left) / Math.max(1, pr.width),
      sy: (rect.bottom - rect.top) / Math.max(1, pr.height),
      dx: rect.left - pr.left,
      dy: rect.top - pr.top,
    };
  };

  const place = (panel: HTMLElement, base: { sx: number; sy: number; dx: number; dy: number }, p: number) => {
    const sx = base.sx + (1 - base.sx) * p;
    const sy = base.sy + (1 - base.sy) * p;
    const dx = base.dx * (1 - p);
    const dy = base.dy * (1 - p);
    panel.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
  };

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !openDay) return;
    const base = baseOf(panel, openDay.rect);
    if (prefersReducedMotion()) {
      panel.style.transform = "";
      return;
    }
    place(panel, base, 0);
    /* A backdrop blur re-filters the whole frame every time the clip moves, so
       the glass is switched off for the 340ms of travel and switched on when
       the surface comes to rest. The board behind is already dimmed by then,
       so the blur arriving is not visible as a change. */
    panel.dataset.animating = "1";
    panel.dataset.travelling = "1";
    const obj = { p: 0 };
    gsap.to(obj, {
      p: 1,
      // Long enough that the eye follows the surface rather than seeing a cut.
      duration: 0.52,
      ease: "power3.out",
      onUpdate: () => place(panel, base, obj.p),
      onComplete: () => {
        delete panel.dataset.animating;
        delete panel.dataset.travelling;
        /* Land in real layout. With the transform gone the backdrop filter has
           a backdrop to sample again, which is what makes it read as glass
           rather than a tint. */
        panel.style.transform = "";
      },
    });
    if (dimRef.current) gsap.fromTo(dimRef.current, { opacity: 0 }, { opacity: 1, duration: 0.42, ease: "power2.out" });
  }, [openDay]);

  const closeDay = useCallback(() => {
    const panel = panelRef.current;
    const current = openDay;
    if (!panel || !current || closing.current) return;
    closing.current = true;
    const done = () => { closing.current = false; setOpenDay(null); };
    if (prefersReducedMotion()) { done(); return; }
    const base = baseOf(panel, current.rect);
    place(panel, base, 1);
    panel.dataset.animating = "1";
    panel.dataset.travelling = "1";
    const obj = { p: 1 };
    gsap.to(obj, { p: 0, duration: 0.42, ease: "power3.in", onUpdate: () => place(panel, base, obj.p), onComplete: done });
    if (dimRef.current) gsap.to(dimRef.current, { opacity: 0, duration: 0.24, ease: "power2.in" });
  }, [openDay]);

  const openFolder = useCallback((date: string, label: string, nodes: FolderNode[], element: HTMLElement) => {
    const r = element.getBoundingClientRect();
    setOpenDay({ date, label, nodes, rect: { top: r.top, left: r.left, right: r.right, bottom: r.bottom } });
  }, []);

  useEffect(() => {
    if (!openDay) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeDay(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openDay, closeDay]);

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
      <div ref={(element) => { rootRef.current = element; display.ref.current = element; }} className={[styles.board, display.className].filter(Boolean).join(" ")}>
      {display.button}
        {days.map((day, index) => {
          const empty = day.nodes.length === 0;
          return (
            <section key={day.date} className={styles.day} data-day={day.date} data-empty={empty ? "true" : "false"}>
              <button
                type="button"
                className={styles.folderCard}
                data-today={index === 0 ? "true" : "false"}
                disabled={empty}
                aria-label={empty ? `${day.dayLabel} — مفيش حاجة` : `${day.dayLabel} — افتح اليوم`}
                onClick={(event) => openFolder(day.date, day.dayLabel, day.nodes, event.currentTarget)}
              >
                <span className={styles.folderTop}>
                  <span className={styles.dayLabel}>{day.dayLabel}</span>
                  {empty ? <span className={styles.dayMeta}>مفيش حاجة</span> : null}
                </span>
                {empty ? null : (
                  <span className={styles.preview} aria-hidden="true">
                    {day.nodes.slice(0, 3).map((node) => (
                      <span key={node.id} className={styles.previewRow}>
                        <span className={styles.previewDot} />
                        <span className={styles.previewText}>{arDigits(node.title)}</span>
                      </span>
                    ))}
                    {/* The preview shows three lines; the rest of the day is
                        named rather than hidden, so the day's count on the card
                        is never smaller than the day. */}
                    {day.nodes.length > 3 ? (
                      <span className={styles.previewRow}>
                        <span className={styles.previewDot} />
                        <span className={styles.previewText}>
                          +{arDigits(day.nodes.length - 3)} كمان
                        </span>
                      </span>
                    ) : null}
                  </span>
                )}
              </button>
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
                    {/* Some of those completions are his own account, not a capture.
                        Saying so is the difference between a fact and a badge. */}
                    {subject.coverageTotal ? (
                      <span className={styles.ringStated}>
                        النصوص: {arDigits(subject.coverageCompleted ?? 0)} من {arDigits(subject.coverageTotal)}
                      </span>
                    ) : null}
                    {subject.statedCount ? (
                      <span className={styles.ringStated}>
                        قال إنه خلصه: <bdi>{arDigits(subject.statedCount)}</bdi>
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {snapshot?.capturedLectures?.length ? (
          <CapturedLectures groups={snapshot.capturedLectures} />
        ) : null}

        {openDay
          ? createPortal(
              <>
                <div ref={dimRef} className={styles.dim} onClick={closeDay} aria-hidden="true" />
                <div className={styles.panelLayer}>
                <div
                  ref={panelRef}
                  className={styles.panel}
                  data-size={openDay.nodes.length === 1 ? "compact" : "full"}
                  role="dialog"
                  aria-modal="true"
                  aria-label={openDay.label}
                >
                  <span className={styles.panelTab} aria-hidden="true" />
                  <div className={styles.panelInner}>
                  <div className={styles.panelHead}>
                    <span className={styles.panelTitle}>{openDay.label}</span>
                    <button type="button" className={styles.panelClose} onClick={closeDay}>
                      اقفل
                    </button>
                  </div>
                  <div className={styles.panelBody}>
                    {/* One line, and only when this day carries Arabic: a branch
                        that contributes nothing says which one and why, so a
                        missing branch is not mistaken for a finished one. */}
                    {openDay.nodes.some((node) => node.subjectName === "اللغة العربية") ? (
                      <p className={styles.branchWait}>
                        {arabicWaiting.map((branch) => `${branch.name} مستني: ${branch.waiting}`).join(" · ")}
                      </p>
                    ) : null}
                    {openDay.nodes.map((node) => (
                      <article key={node.id} className={styles.panelCard} data-node={node.id}>
                        <p className={styles.cardSubject}>{arDigits(node.subjectName ?? "")}</p>
                        <h2 className={styles.cardTitle}>{arDigits(node.title)}</h2>
                        {clock || node.status === "done" ? (
                          <p className={styles.cardMeta}>
                            {clock ? `${arDigits(node.estimateMin ?? 0)} دقيقة` : ""}
                            {node.status === "done" ? `${clock ? " · " : ""}خلصت` : ""}
                          </p>
                        ) : null}
                        {/* The cards live in here now, so the move actions come with them. */}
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
                            onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(openDay.date, 1) })}
                          >
                            انقل لبكرة
                          </button>
                          <button
                            type="button"
                            className={styles.moveBtn}
                            disabled={reschedule.isPending}
                            onClick={() => void reschedule.mutateAsync({ nodeId: node.id, targetDate: shiftDay(openDay.date, -1) })}
                          >
                            انقل لأمبارح
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                  </div>
                </div>
                </div>
              </>,
              document.body,
            )
          : null}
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
