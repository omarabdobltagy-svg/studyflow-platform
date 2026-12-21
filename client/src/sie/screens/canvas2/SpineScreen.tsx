import React, { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { MethodPickerSheet } from "./MethodPickerSheet";
import { isDemoMode } from "../../core/demo";
import { AR_LESSON, arCount, arDigits, arTitle, hoursAr } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import { subjectShortName } from "../../copy/subjects";
import type { CanvasNode } from "./CanvasBoard";
import type { BranchItem } from "./Station";
import { Spine } from "./Spine";
import { NodeSheet } from "./NodeSheet";
import { MoreControl } from "../../shell/MoreControl";
import { CoverageField, WeekActivity, type Day } from "../canvas/CanvasScreen";
import { num } from "../../copy/format";
import styles from "./SpineScreen.module.css";

/**
 * المحور — the plan as one vertical line.
 *
 * One column, top to bottom: the finished stations above, the station he is on
 * in the middle of the screen, the next ones below it, and the hop's own text
 * between every two stations. The panels are closed on a phone: the line is the
 * screen, and the numbers on it come from the snapshot, not from the layout.
 */


/** The two canvas cards appear in their compact form from a tablet up. */
function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const [on, setOn] = React.useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const on2 = () => setOn(mq.matches);
    mq.addEventListener("change", on2);
    return () => mq.removeEventListener("change", on2);
  }, [query]);
  return on;
}

/** The word a station's row carries instead of its full lesson title. */
const KIND_WORD: Record<string, string> = {
  lesson: "مهمة",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

function kindWord(node: { kind?: string }): string {
  if (node.kind && KIND_WORD[node.kind]) return KIND_WORD[node.kind];
  return "مهمة";
}

/** «تدريب · برمجة» — a row label short enough for the panel, never cut. */
function rowLabel(node: CanvasNode, stationNo: number): string {
  return `${kindWord(node)} · ${subjectShortName(node.subjectName)} · ${arDigits(stationNo)}`;
}

/** «١٠:١٥ ص» — the hour the plan was last rebuilt, in Cairo time. */
function clockAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  const [hh, mm] = parts.split(":");
  const hour = Number(hh);
  const suffix = hour < 12 ? "ص" : "م";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${arDigits(twelve)}:${arDigits(mm)} ${suffix}`;
}

/** «س ح ن ث ر خ ج» — the first letter of the day, under its own column. */
const DAY_LETTER: Record<number, string> = { 6: "س", 0: "ح", 1: "ن", 2: "ث", 3: "ر", 4: "خ", 5: "ج" };

function dayLetter(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return DAY_LETTER[date.getUTCDay()] ?? "";
}

export function SpineScreen({ onAdd }: { onAdd?: () => void }) {
  const { data: snapshot, isLoading, isError, error } = useBootstrap();
  const actions = useCoreActions();
  const [energyError, setEnergyError] = React.useState<string | null>(null);
  /* بعد ما يجاوب، السؤال مبيختفيش: بيتحول لشيب بيعرض إجابته وبيفتح الاختيارات تاني. */
  const [energyOpen, setEnergyOpen] = React.useState(false);
  const search = useSearch();
  /* The miss signal used to write and show nothing: the step stayed silent. The
     state lives here so the card can say it out loud even before the write
     comes back, and the note says what happened. */
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [missNote, setMissNote] = useState<string | null>(null);
  /* The toast after a completion carries its own undo: the step is one tap
     away from where it was. */
  /* The toast only needs the step's id and its name: the sheet hands over its
     own node type, and the undo is the same reopen call for both. */
  const [undoNode, setUndoNode] = useState<{ id: string; title: string } | null>(null);
  const [sheetNode, setSheetNode] = useState<CanvasNode | null>(null);
  const [methodNode, setMethodNode] = useState<CanvasNode | null>(null);

  const days = snapshot?.plan.days ?? [];
  const wanted = new URLSearchParams(search).get("date");
  const dateIso = wanted || days[0]?.date || snapshot?.todayIso || "";
  const day = days.find((candidate) => candidate.date === dateIso) ?? null;

  const nodes = useMemo<CanvasNode[]>(
    () =>
      (day?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        started: node.started,
        lessonLabels: node.lessonLabels,
        /* اسم الوحدة من الكتالوج: من غيره الكارت بيحط اسم الدرس في خانة
           الوحدة، فالسطرين بيقولوا نفس الكلمة. */
        unitName: node.unitName,
        skillTitles: node.skillTitles,
        resources: node.resources,
        /* The plan's own sentence about why this step is here: the card prints
           it as its description, so it travels with the node. */
        reason: node.reason ? { text: node.reason.text } : null,
        dueDate: node.dueDate,
        method: node.method ?? null,
        source: node.source
          ? {
              label: node.source.label,
              teacherName: node.source.teacherName,
              platform: node.source.platform,
              openedAt: node.source.openedAt ?? null,
            }
          : null,
      })),
    [day],
  );

  /* محطة بكرة على المسار: العرض بس. من غير كارت ومن غير أي فعل، والـ
     activeIndex مش بيتحسب عليها، فالنهاردة تفضل هي اللي شغالة. */
  const peekNodes = useMemo<CanvasNode[]>(() => {
    const today = snapshot?.todayIso ?? day?.date ?? "";
    const out: CanvasNode[] = [];
    for (const later of days) {
      if (later.date <= today) continue;
      for (const node of later.nodes ?? []) {
        out.push({
          id: node.id,
          title: node.title,
          subjectName: node.subjectName,
          estimateMin: node.estimateMin,
          status: "upcoming",
          kind: node.kind,
          lessonLabels: node.lessonLabels,
          unitName: node.unitName,
          reason: null,
          dueDate: later.date,
          method: null,
          source: null,
        } as CanvasNode);
        if (out.length >= 3) return out;
      }
    }
    return out;
  }, [days, day?.date, snapshot?.todayIso]);

  /* The station he is on, picked exactly as the wide canvas picks it: the first
     one that is not finished, and a finished day opens on its last station
     instead of on nothing. One rule for every width. */
  const [pickedId, setPickedId] = useState<string | null>(null);
  /* إعلان واحد مخفي (aria-live) لتغيّر الحالة بس: الدرس اللي اتفتح، والدرس اللي
     اتكمّل. مفيش إعلان عن سكرول ولا زووم ولا حركة فوكس — المتصفح بيعملها لوحده
     (§11.4). */
  const [live, setLive] = useState("");
  const announcedIndex = React.useRef<number | null>(null);
  /* Below 1024 the two panels are drawers, the way the reference draws them: the
     canvas keeps the whole width and a button opens each panel over it. */
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const activeIndex = useMemo(() => {
    /* A row of «المسار» takes the canvas to that subject's step; until one is
       tapped the line stays on the step he is actually on. */
    if (pickedId) {
      const at = nodes.findIndex((node) => node.id === pickedId);
      if (at >= 0) return at;
    }
    const open = nodes.findIndex((node) => node.status !== "done");
    if (open >= 0) return open;
    return Math.max(0, nodes.length - 1);
  }, [nodes, pickedId]);

  React.useEffect(() => {
    if (announcedIndex.current === null) {
      announcedIndex.current = activeIndex;
      return;
    }
    if (announcedIndex.current === activeIndex) return;
    announcedIndex.current = activeIndex;
    const node = nodes[activeIndex];
    if (!node) return;
    setLive(`${kindWord(node)} ${arDigits(activeIndex + 1)} اتفتح`);
  }, [activeIndex, nodes]);


  /* The study steps are not a branch any more: the server sends them on the
     node itself, and the card draws them as its own panel. */
  const branches = useMemo(() => new Map<string, BranchItem[]>(), []);

  const week = useMemo(() => {
    const recorded = snapshot?.progress.daily14 ?? [];
    return recorded.slice(-7).map((day) => ({ date: day.date, minutes: Math.max(0, day.actualMin ?? 0) }));
  }, [snapshot]);
  const weekMax = Math.max(1, ...week.map((day) => day.minutes));
  const subjects = snapshot?.progress.bySubject ?? [];
  const coveredLessons = subjects.reduce((sum, row) => sum + (row.coveredLessons ?? 0), 0);
  const totalLessons = subjects.reduce((sum, row) => sum + (row.totalLessons ?? 0), 0);
  const coveredPct = totalLessons > 0 ? Math.round((coveredLessons / totalLessons) * 100) : 0;

  const compactCards = useMinWidth(820);
  /* Below 1024 the two panels are drawers. A closed drawer must leave the page
     completely — not just slide off-screen where its links stay tabbable and
     its × stays in the accessibility tree. */
  const drawerMode = !useMinWidth(1024);
  const leftOpen = drawer === "left";
  const rightOpen = drawer === "right";
  const subjectCount = snapshot?.progress.bySubject?.length ?? 0;
  /* One task without a real duration and the header reports the count only. */
  const allTimed = nodes.length > 0 && nodes.every((node) => node.estimateMin > 0);
  const totalMin = nodes.reduce((sum, node) => sum + (node.estimateMin > 0 ? node.estimateMin : 0), 0);
  const meta = snapshot
    ? `${arDigits(subjectCount)} مواد · ${arDigits(nodes.length)} مهام${allTimed ? ` · ${hoursAr(totalMin)} متوقعة` : ""}`
    : "";

  if (isLoading) {
    /* شاشة فاضية ثانيتين = تطبيق ميت. نسخة باهتة من نفس الشكل: نفس ارتفاع
       الهيدر ونفس ارتفاع الكروت، فالانتقال للبيانات مش بيقفز (CLS = ٠). */
    return (
      <div className={styles.screen} data-hz-screen aria-busy="true">
        <header className={styles.header}>
          <span className={styles.skelTitle} data-skeleton />
          <span className={styles.skelMeta} data-skeleton />
        </header>
        <div className={styles.skelList}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={styles.skelCard} data-skeleton />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !snapshot) {
    return (
      <div className={styles.screen} data-hz-screen>
        <header className={styles.header}>
          <h1 className={styles.title}>خطة النهاردة</h1>
        </header>
        <div className={styles.empty}>
          <p className={styles.emptyText}>
            {error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.screen} data-hz-screen>
      <p className={styles.liveRegion} role="status" aria-live="polite" aria-atomic="true" data-live-region>
        {live}
      </p>
      <header className={styles.header}>
        {/* باب الأقسام من المحور: الشيت كان بيتفتح من الشل بس، والمحور مالوش
            شل، فمكانش فيه أي طريق ليه من الشاشة اللي بيفتحها الطالب. */}
        <MoreControl snapshot={snapshot} activeRoute="/" className={styles.moreChip} />
        <h1 className={styles.title}>خطة النهاردة</h1>
        <p className={styles.meta}>{meta}</p>
        {/* The canvas does not sit inside AppShell, so it carries the guest
            badge itself: under the header line, on the title's own edge. */}
        {isDemoMode() ? (
          <p className={styles.demoBadge} role="note">
            حساب تجريبي — البيانات دي مش بتاعتك
          </p>
        ) : null}
        {/* The day's energy, asked once, answered with one tap: it decides which
            method the engine picks, so it is a control on the screen, not a line
            buried in the snapshot. */}
        {(() => {
          const settings = snapshot?.settings as
            | { energyOptions?: { level: number; minutes: number }[]; energyByDate?: Record<string, number> }
            | undefined;
          const todayKey = new Date().toLocaleDateString("en-CA");
          const answeredLevel = settings?.energyByDate?.[todayKey];
          const asking = snapshot?.pendingQuestion?.kind === "energy_checkin";
          if (!asking && !answeredLevel) return null;
          if (!asking && !energyOpen) {
            const words: Record<number, string> = { 1: "واطية", 2: "متوسطة", 3: "عالية" };
            return (
              <div className={styles.energyBar} data-energy-bar>
                <span className={styles.energyAsk}>طاقتي النهاردة: {words[answeredLevel!] ?? "—"}</span>
                <button type="button" className={styles.energyChip} onClick={() => setEnergyOpen(true)}>
                  <span className={styles.energyWord}>غيّر</span>
                </button>
              </div>
            );
          }
          return (
          <div className={styles.energyBar} data-energy-bar>
            <span className={styles.energyAsk}>طاقتك النهاردة؟</span>
            {(() => {
              const options = (snapshot.settings as { energyOptions?: { level: number; minutes: number }[] })
                .energyOptions ?? [];
              /* النسبة من نفس أرقام المحرك: دقايق الاختيار على أطول اختيار.
                 مقرّبة لأقرب ١٠ عشان تتقرا: ٤٠٪ / ٧٠٪ / ١٠٠٪. */
              const ceiling = Math.max(...options.map((option) => option.minutes), 1);
              return ([
                { level: 1 as const, label: "واطية" },
                { level: 2 as const, label: "متوسطة" },
                { level: 3 as const, label: "عالية" },
              ]).map((choice) => {
                const minutes = options.find((option) => option.level === choice.level)?.minutes;
                const pct = typeof minutes === "number" ? Math.round((minutes / ceiling) * 10) * 10 : null;
                return (
                  <button
                    key={choice.level}
                    type="button"
                    className={styles.energyChip}
                    disabled={actions.checkinEnergy.isPending}
                    onClick={() => {
                      setEnergyError(null);
                      actions.checkinEnergy.mutateAsync({ level: choice.level }).catch((err: unknown) => {
                        setEnergyError(err instanceof Error ? err.message.split("|")[0] : "مش قادرين نحفظ طاقتك دلوقتي");
                      });
                    }}
                  >
                    {/* النسبة هي أول حاجة العين تشوفها، والدقايق جنبها بخط أصغر. */}
                    <span className={styles.energyPct}>{pct === null ? "—" : `${num(pct)}٪`}</span>
                    <span className={styles.energyTrack} aria-hidden="true">
                      <span className={styles.energyFill} style={{ width: `${pct ?? 0}%` }} />
                    </span>
                    <span className={styles.energyWord}>{choice.label}</span>
                    {typeof minutes === "number" ? (
                      <span className={styles.energyMin}>{hoursAr(minutes)}</span>
                    ) : null}
                  </button>
                );
              });
            })()}
          </div>
          );
        })()}
        {/* The two drawers' handles: the panels are off-canvas below 1024, and
            these are the only way in. */}
        <div className={styles.drawerBar}>
          <button
            type="button"
            className={styles.drawerBtn}
            aria-expanded={drawer === "right"}
            aria-controls="hz-right-panel"
            onClick={() => setDrawer(drawer === "right" ? null : "right")}
          >
            المسار
          </button>
          <button
            type="button"
            className={styles.drawerBtn}
            aria-expanded={drawer === "left"}
            aria-controls="hz-left-panel"
            onClick={() => setDrawer(drawer === "left" ? null : "left")}
          >
            النشاط
          </button>
        </div>
      </header>

      {drawer ? (
        <div className={styles.drawerScrim} onClick={() => setDrawer(null)} aria-hidden="true" />
      ) : null}
      <div className={styles.body} data-body>
        <aside
          className={styles.leftPanel}
          data-left-panel
          id="hz-left-panel"
          data-open={leftOpen ? "true" : undefined}
          inert={drawerMode && !leftOpen}
          aria-hidden={drawerMode && !leftOpen ? true : undefined}
        >
          <button type="button" className={styles.drawerClose} aria-label="إغلاق" onClick={() => setDrawer(null)}>
            ×
          </button>
          <section className={styles.panel} data-week-panel>
            <h2 className={styles.panelTitle}>نشاط الأسبوع</h2>
            {compactCards ? (
              /* The same week card the canvas carries, in its tablet form. */
              <WeekActivity
                days={snapshot.plan.days ?? []}
                daily={(snapshot.progress.daily14 ?? []) as Day[]}
                compact
              />
            ) : (
              <>
                <p className={styles.weekTotal}>{`${arDigits(week.reduce((sum, day) => sum + day.minutes, 0))} دقيقة`}</p>
                <span className={styles.bars} aria-hidden="true">
                  {week.map((day) => (
                    <React.Fragment key={day.date}>
                      <span
                        className={styles.bar}
                        data-today={day.date === snapshot.todayIso ? "true" : undefined}
                        style={{ height: `${Math.max(6, Math.round((day.minutes / weekMax) * 100))}%` }}
                      />
                      <span className={styles.barDay}>{dayLetter(day.date)}</span>
                    </React.Fragment>
                  ))}
                </span>
                <p className={styles.panelMeta}>آخر ٧ أيام</p>
              </>
            )}
          </section>
          <section className={styles.panel} data-steps-panel>
            <ul className={styles.stepsList}>
              {nodes.map((node, index) => (
                <li
                  key={node.id}
                  className={styles.stepRow}
                  data-active={node.id === nodes[activeIndex]?.id ? "true" : undefined}
                  role="button"
                  tabIndex={0}
                  onClick={() => setPickedId(node.id)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    setPickedId(node.id);
                  }}
                >
                  <span className={styles.stepTitle}>{rowLabel(node, index + 1)}</span>
                  {node.estimateMin > 0 ? (
                    <span className={styles.stepMeta}>{durationAr(node.estimateMin)}</span>
                  ) : null}
                  <span className={styles.stepChevron} aria-hidden="true">‹</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {missNote ? (
          <p className={styles.missNote} role="status">
            {missNote}
            {undoNode ? (
              <button
                type="button"
                className={styles.undoBtn}
                onClick={() => {
                  actions.reopenNode.mutate({ nodeId: undoNode.id });
                  setMissNote(`رجّعنا «${arTitle(undoNode.title)}» — لسه ما خلصتش.`);
                  setUndoNode(null);
                }}
              >
                تراجع
              </button>
            ) : null}
          </p>
        ) : null}

        <NodeSheet
          node={sheetNode}
          active={Boolean(sheetNode && nodes[activeIndex] && sheetNode.id === nodes[activeIndex].id)}
          index={sheetNode ? nodes.findIndex((n) => n.id === sheetNode.id) + 1 : undefined}
          open={Boolean(sheetNode)}
          onOpenChange={(open) => {
            if (!open) setSheetNode(null);
          }}
          completing={actions.completeNode.isPending}
          onComplete={(node) => {
            actions.completeNode.mutate({ nodeId: node.id, actualMin: (node.estimateMin > 0 ? node.estimateMin : 0) });
            setSheetNode(null);
            setMissNote(`علّمنا «${arTitle(node.title)}» إنها خلصت.`);
            setLive(`تم إكمال ${kindWord(node)} ${arDigits(nodes.findIndex((n) => n.id === node.id) + 1)}`);
            setUndoNode(node);
          }}
          onReopen={(node) => {
            actions.reopenNode.mutate({ nodeId: node.id });
            setSheetNode(null);
            setMissNote(`رجّعنا «${arTitle(node.title)}» — لسه ما خلصتش.`);
            setUndoNode(null);
          }}
        />

        <div className={styles.center} data-center>
      <div className={styles.scroll} data-scroll>
        <div className={styles.spineWrap} data-spine-wrap>
          {nodes.length > 0 ? (
            <Spine
              nodes={[...nodes, ...peekNodes]}
              todayIso={snapshot?.todayIso ?? day?.date ?? ""}
              activeIndex={activeIndex}
              /* The card's own button carries the same toast as the sheet: the
                 step he pressed is the step the note names, and it can be put
                 back from the same line. */
              onComplete={(node) => {
                /* In the demo the press saves nothing, so the line says that
                   instead of claiming a write that never happened. */
                if (isDemoMode()) {
                  setMissNote("وضع التجربة — التعليم مش بيتحفظ. سجّل حسابك عشان يتحفظ.");
                  setUndoNode(null);
                  return;
                }
                actions.completeNode.mutate({ nodeId: node.id, actualMin: (node.estimateMin > 0 ? node.estimateMin : 0) });
                setMissNote(`علّمنا «${arTitle(node.title)}» إنها خلصت.`);
                setUndoNode(node);
              }}
              onMiss={(node) => {
                setMissedIds((prev) => (prev.includes(node.id) ? prev : [...prev, node.id]));
                setMissNote(`علّمنا «${arTitle(node.title)}» إنها محتاجة مراجعة — هتفضل في مكانها.`);
                actions.markMissed.mutate({ nodeId: node.id, cause: "not_understood" });
              }}
              missedIds={missedIds}
              onOpen={(node) => setSheetNode(node)}
              branches={branches}
              onToggleStep={(nodeId, stepId, done) => actions.toggleMethodStep.mutate({ nodeId, stepId, done })}
              onChangeMethod={(node) => setMethodNode(node)}
              methodBusy={actions.toggleMethodStep.isPending || actions.setNodeMethod.isPending}
            />
          ) : (
            <div className={styles.empty}>
              <p className={styles.emptyText}>مفيش خطة النهاردة</p>
              {onAdd ? (
                <button type="button" className={styles.emptyAction} onClick={onAdd}>
                  اعمل خطة
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

        </div>

        <MethodPickerSheet node={methodNode} onClose={() => setMethodNode(null)} />

        <aside
          className={styles.rightPanel}
          data-right-panel
          id="hz-right-panel"
          data-open={rightOpen ? "true" : undefined}
          inert={drawerMode && !rightOpen}
          aria-hidden={drawerMode && !rightOpen ? true : undefined}
        >
          <button type="button" className={styles.drawerClose} aria-label="إغلاق" onClick={() => setDrawer(null)}>
            ×
          </button>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>المسار</h2>
            <ul className={styles.tree}>
              {subjects.map((row) => (
                <li
                  key={row.subjectName}
                  className={styles.treeRow}
                  data-on={row.subjectName === nodes[activeIndex]?.subjectName ? "true" : undefined}
                  onClick={() => {
                    const first = nodes.find((node) => node.subjectName === row.subjectName);
                    if (first) setPickedId(first.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    const first = nodes.find((node) => node.subjectName === row.subjectName);
                    if (first) setPickedId(first.id);
                  }}
                >
                  <span className={styles.treeName}>{row.subjectName}</span>
                  {/* Same words as the wide canvas, never a fraction, and never
                      a numerator bigger than the whole. */}
                  {(row.coveredLessons ?? 0) > 0 ? (
                    <span className={styles.treeCount}>
                      {`· ${arCount(Math.min(row.coveredLessons ?? 0, row.totalLessons ?? 0), AR_LESSON)}`}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>تغطية المنهج</h2>
            {compactCards ? (
              /* The funnel itself is the card: no progress bar comes back. */
              <>
                <p className={styles.covDesc}>محسوبة من الدروس اللي اتغطت بأدلة مسجلة.</p>
                <div className={styles.covField}>
                  <CoverageField covered={coveredLessons} total={totalLessons} />
                </div>
                <div className={styles.covNum}>
                  <span className={styles.covPct}>{`${arDigits(coveredPct)}%`}</span>
                  <span className={styles.covFrac}>{`${arDigits(coveredLessons)} من ${arDigits(totalLessons)} مهمة`}</span>
                </div>
                <p className={styles.covSub}>تغطية المنهج بأدلة مسجلة</p>
              </>
            ) : (
              <>
                <p className={styles.coverageNum}>{`${arDigits(coveredPct)}%`}</p>
                <span className={styles.coverageTrack} aria-hidden="true">
                  <span className={styles.coverageFill} style={{ width: `${coveredPct}%` }} />
                </span>
              </>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export default SpineScreen;
