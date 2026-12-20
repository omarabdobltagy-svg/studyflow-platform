import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { bootMark } from "../../../lib/bootMarks";
import { STUDY_PLATFORMS } from "@shared/platforms";
import { addDays } from "./calendarGrid";
import { AddTaskSheet, TaskMenuSheet, type DayOption, type LessonPick } from "./TaskSheets";
import type { CanvasNode, CanvasSubject, CanvasWeekDay } from "../canvas2/CanvasBoard";
import { HorizonScreen } from "../canvas2/HorizonScreen";
import { CanvasScreen } from "../canvas/CanvasScreen";
import styles from "./PlanScreen.module.css";
import { SkeletonStall } from "../../shell/SkeletonStall";

/** Which screen is mounted. One of the two, never both: a hidden branch left
    interactive controls in the page at 0×0, and a screen reader or an
    automation tool found the hidden copy before the visible one. */
function useWideCanvas(): boolean {
  const query = "(min-width: 1280px)";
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

/**
 * المحور — the board, full bleed.
 *
 * This screen is the canvas and nothing else: no shell, no dock, no column. The
 * board owns the window at every width, and the phone is a window onto it. The
 * add-task sheet and the row menu still open over it, because adding a task is
 * the one thing he does from here.
 *
 * The palette is forced to the instrument dark while the board is on screen: a
 * canvas is drawn on near-black, and it must not depend on a theme switch.
 */
export default function PlanScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();

  /* A canvas is ink on near-black. The board paints itself, so the palette is
     set for as long as it is mounted and the page gets its ground back after. */
  useEffect(() => {
    const root = document.documentElement;
    const before = { palette: root.dataset.palette, theme: root.dataset.theme };
    root.dataset.palette = "instrument";
    root.dataset.theme = "dark";
    return () => {
      if (before.palette) root.dataset.palette = before.palette;
      else delete root.dataset.palette;
      if (before.theme) root.dataset.theme = before.theme;
      else delete root.dataset.theme;
    };
  }, []);

  /* The plan is today by default; a date from the calendar opens that day on
     the same board instead of a second day view. */
  const search = useSearch();
  const wanted = new URLSearchParams(search).get("date");
  const days = snapshot?.plan.days ?? [];
  /* The board opens on the day he asked for. A day outside the plan is still a
     day he can stand on: the arrows move the date, and the board says the day
     has nothing planned instead of quietly refusing to move. */
  const dateIso = wanted || days[0]?.date || snapshot?.todayIso || "";
  const today = days.find((day) => day.date === dateIso) ?? null;
  const hasPlan = today !== null;

  const nodes = useMemo<CanvasNode[]>(
    () =>
      (today?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        started: node.started,
        /* The same fields the narrow column keeps: the wide board's card says
           the same thing as the phone's, so the plan's own sentence and the
           due date travel with the node at every width. */
        lessonLabels: node.lessonLabels,
        reason: node.reason ? { text: node.reason.text } : null,
        dueDate: node.dueDate,
        source: node.source
          ? {
              label: node.source.label,
              teacherName: node.source.teacherName,
              platform: node.source.platform,
              openedAt: node.source.openedAt ?? null,
            }
          : null,
      })),
    [today],
  );

  const tomorrow = useMemo(() => {
    const nextIso = addDays(dateIso, 1);
    const day = days.find((candidate) => candidate.date === nextIso);
    const list = day?.nodes ?? [];
    return {
      iso: nextIso,
      total: list.length,
      minutes: list.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0),
      firstTitle: list[0]?.title ?? null,
    };
  }, [days, dateIso]);

  /* The four subjects, with what the progress screen already counts. */
  const subjects = useMemo<CanvasSubject[]>(
    () =>
      (snapshot?.progress.bySubject ?? []).map((row) => ({
        name: row.subjectName,
        covered: row.coveredLessons ?? 0,
        total: row.totalLessons ?? 0,
      })),
    [snapshot],
  );

  const coverage = useMemo(
    () =>
      subjects.reduce(
        (sum, subject) => ({ covered: sum.covered + subject.covered, total: sum.total + subject.total }),
        { covered: 0, total: 0 },
      ),
    [subjects],
  );

  /* The nearest exam the plan itself holds. */
  const exam = useMemo(() => {
    const from = snapshot?.todayIso ?? "";
    for (const day of days) {
      if (day.date < from) continue;
      for (const node of day.nodes) {
        if (node.kind === "exam") return { title: node.title.replace(/^امتحان[^:]*:\s*/, ""), date: day.date };
      }
    }
    return null;
  }, [days, snapshot?.todayIso]);

  /* The week's bars are what he actually studied, not what the plan asked for:
     the plan gives every day the same five steps, so planned minutes drew seven
     identical bars. These come from progress.daily14 (the minutes recorded per
     day), so a day he did not study draws an empty column. */
  const weekDays = useMemo<CanvasWeekDay[]>(() => {
    const recorded = snapshot?.progress.daily14 ?? [];
    const lastSeven = recorded.slice(-7);
    if (lastSeven.length > 0) {
      return lastSeven.map((day) => ({
        date: day.date,
        minutes: Math.max(0, day.actualMin ?? 0),
        count: 0,
      }));
    }
    return Array.from({ length: 7 }, (_, index) => ({ date: addDays(dateIso, index), minutes: 0, count: 0 }));
  }, [snapshot, dateIso]);

  /* The platform whose lectures he has captured most of, named the way the
     teachers screen names it. */
  const platform = useMemo(() => {
    const groups = snapshot?.capturedLectures ?? [];
    const biggest = [...groups].sort((a, b) => b.lectures.length - a.lectures.length)[0];
    if (!biggest) return null;
    const named = STUDY_PLATFORMS.find((entry) => entry.subjectId === biggest.subjectId);
    const opened = biggest.lectures
      .filter((lecture) => lecture.openedAt)
      .sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)));
    return {
      name: named?.nameAr ?? biggest.subjectName,
      total: biggest.lectures.length,
      lastAt: opened[0]?.openedAt ? String(opened[0].openedAt).slice(0, 10) : null,
    };
  }, [snapshot]);

  /* «من المنهج» reads the same roadmap the curriculum screen reads. */
  const lessons = useMemo<LessonPick[]>(() => {
    const out: LessonPick[] = [];
    for (const subject of snapshot?.roadmap?.subjects ?? []) {
      for (const unit of subject.units ?? []) {
        for (const lesson of unit.lessons ?? []) {
          if (lesson.completed || lesson.covered) continue;
          out.push({
            id: lesson.id,
            title: lesson.title,
            subjectId: subject.subjectId,
            subjectName: subject.subjectName,
            minutes: Math.max(15, lesson.estimatedMinutes || 30),
          });
        }
      }
    }
    return out;
  }, [snapshot]);

  const dayOptions = useMemo<DayOption[]>(
    () =>
      (snapshot?.plan.days ?? []).map((day) => ({
        date: day.date,
        label: day.dayLabel,
        isToday: day.date === snapshot?.todayIso,
      })),
    [snapshot],
  );

  /* One screen at every width. There used to be a second component below 640,
     which meant the plan had two shapes and a fix in one never reached the
     other. */

  /* A step that needs a lesson he has not covered yet says so, once, in front
     of the first node. The snapshot the client receives carries no lesson
     prerequisite link yet, so there is nothing to draw: the block appears only
     when the data proves it, and an empty tag is never drawn. */
  const blocker = null as { title: string; dateLabel: string | null; nodeId: string | null } | null;

  const [addOpen, setAddOpen] = useState(false);
  const [menuNode, setMenuNode] = useState<{ id: string; title: string } | null>(null);
  const wideCanvas = useWideCanvas();

  const addAll = async (tasks: Array<{ title: string; subjectId: string; minutes: number; date: string; lessonId: string | null }>) => {
    for (const task of tasks) {
      await actions.addTask.mutateAsync(task);
    }
    window.setTimeout(() => {
      document.querySelector('[aria-label^="خيارات"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 140);
  };

  const renderedOnce = React.useRef(false);
  const tomorrowIso = addDays(snapshot?.todayIso ?? dateIso, 1);
  if (snapshot && !renderedOnce.current) {
    renderedOnce.current = true;
    bootMark("render");
  }

  if (isLoading) {
    /* شاشة فاضية لحد ما الخطة توصل = تطبيق ميت. الشكل نفسه، باهت: نفس
       الأعمدة ونفس ارتفاعات الكروت، فمفيش قفزة لما البيانات تجي. */
    return (
      <div className={styles.skelScreen + " bs-skeleton"} aria-busy="true" data-skeleton>
        <span className={styles.skelHead} data-skeleton />
        <div className={styles.skelCol}>
          <span className={styles.skelCard} data-skeleton />
          <span className={styles.skelRow} data-skeleton />
          <span className={styles.skelRow} data-skeleton />
          <span className={styles.skelRow} data-skeleton />
        </div>
        <div className={styles.skelCol}>
          <span className={styles.skelBig} data-skeleton />
          <span className={styles.skelCard} data-skeleton />
          <span className={styles.skelCard} data-skeleton />
          <span className={styles.skelCard} data-skeleton />
        </div>
        <div className={styles.skelCol}>
          <span className={styles.skelCard} data-skeleton />
          <span className={styles.skelRow} data-skeleton />
          <span className={styles.skelRow} data-skeleton />
        </div>
        <SkeletonStall />
      </div>
    );
  }

  if (isError || !snapshot) {
    /* The failure used to be one bare line in the corner of an empty screen,
       which reads as broken rather than as a state. It is a card in the middle
       of the screen now: what happened, that it is not his fault, and a button
       he can actually hit. */
    return (
      <div className={styles.bootFail} role="alert" data-plan-error>
        <div className={styles.bootFailCard}>
          <p className={styles.bootFailTitle}>
            {error instanceof Error && error.message ? error.message : "ما قدرناش نحمّل خطتك دلوقتي"}
          </p>
          <p className={styles.bootFailNote}>ده مش من عندك — جرّب تاني بعد شوية.</p>
          <button type="button" className={styles.bootFailBtn} onClick={() => void refetch()}>
            جرّب تاني
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* One route, one screen at a time: the canvas with its two panels from
          820 up, the line alone below it. The switch is the media query, not a
          width read in the component. */}
      {wideCanvas ? (
        <div className={styles.wideOnly}>
          <CanvasScreen />
        </div>
      ) : (
        <div className={styles.narrowOnly}>
          <HorizonScreen onAdd={() => setAddOpen(true)} />
        </div>
      )}

      <AddTaskSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        lessons={lessons}
        days={dayOptions}
        todayIso={snapshot.todayIso}
        busy={actions.addTask.isPending}
        onAdd={(tasks) => void addAll(tasks)}
      />

      <TaskMenuSheet
        open={menuNode !== null}
        onOpenChange={(next) => {
          if (!next) setMenuNode(null);
        }}
        taskTitle={menuNode?.title ?? ""}
        busy={actions.renameTask.isPending || actions.moveTask.isPending || actions.deleteTask.isPending}
        onRename={(title) => {
          if (!menuNode) return;
          actions.renameTask.mutate({ nodeId: menuNode.id, title }, { onSuccess: () => setMenuNode(null) });
        }}
        onMoveTomorrow={() => {
          if (!menuNode) return;
          actions.moveTask.mutate({ nodeId: menuNode.id, date: tomorrowIso }, { onSuccess: () => setMenuNode(null) });
        }}
        onDelete={() => {
          if (!menuNode) return;
          actions.deleteTask.mutate({ nodeId: menuNode.id }, { onSuccess: () => setMenuNode(null) });
        }}
      />
    </>
  );
}
