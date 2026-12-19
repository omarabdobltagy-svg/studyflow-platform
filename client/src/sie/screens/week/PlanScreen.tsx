import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { STUDY_PLATFORMS } from "@shared/platforms";
import { addDays } from "./calendarGrid";
import { AddTaskSheet, TaskMenuSheet, type DayOption, type LessonPick } from "./TaskSheets";
import { CanvasBoard, type CanvasNode, type CanvasSubject, type CanvasWeekDay } from "../canvas2/CanvasBoard";
import { RailBoard } from "../canvas2/RailBoard";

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

  /* The phone keeps the board it already has; a tablet and a desktop get the
     track. Same day, same snapshot, two shapes. */
  const [wideScreen, setWideScreen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 640));
  useEffect(() => {
    const onResize = () => setWideScreen(window.innerWidth > 640);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /* A step that needs a lesson he has not covered yet says so, once, in front
     of the first node. The snapshot the client receives carries no lesson
     prerequisite link yet, so there is nothing to draw: the block appears only
     when the data proves it, and an empty tag is never drawn. */
  const blocker = null as { title: string; dateLabel: string | null; nodeId: string | null } | null;

  const [addOpen, setAddOpen] = useState(false);
  const [menuNode, setMenuNode] = useState<{ id: string; title: string } | null>(null);

  const addAll = async (tasks: Array<{ title: string; subjectId: string; minutes: number; date: string; lessonId: string | null }>) => {
    for (const task of tasks) {
      await actions.addTask.mutateAsync(task);
    }
    window.setTimeout(() => {
      document.querySelector('[aria-label^="خيارات"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 140);
  };

  const tomorrowIso = addDays(snapshot?.todayIso ?? dateIso, 1);

  if (isLoading) {
    return <div style={{ minHeight: "100dvh", background: "#08090B" }} />;
  }

  if (isError || !snapshot) {
    return (
      <div style={{ minHeight: "100dvh", background: "#08090B", color: "#F2F5F8", padding: 24 }}>
        <p>{error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"}</p>
        <button type="button" onClick={() => void refetch()}>
          جرّب تاني
        </button>
      </div>
    );
  }

  return (
    <>
      {wideScreen ? (
        <RailBoard
          dateIso={dateIso}
          todayIso={snapshot.todayIso}
          hasPlan={hasPlan}
          nodes={nodes}
          tomorrow={tomorrow}
          subjects={subjects}
          exam={exam}
          weekDays={weekDays}
          platform={platform}
          coverage={coverage}
          updatedAt={snapshot.plan.generatedAt}
          blocker={blocker}
          onComplete={(nodeId, minutes) => actions.completeNode.mutate({ nodeId, actualMin: minutes })}
          onReopen={(nodeId) => actions.reopenNode.mutate({ nodeId })}
          onManage={(node) => setMenuNode({ id: node.id, title: node.title })}
          onAdd={() => setAddOpen(true)}
          onShiftDay={(delta) => setLocation(delta === 0 ? "/horizon" : `/horizon?date=${addDays(dateIso, delta)}`)}
        />
      ) : (
      <CanvasBoard
        dateIso={dateIso}
        todayIso={snapshot.todayIso}
        hasPlan={hasPlan}
        nodes={nodes}
        tomorrow={tomorrow}
        subjects={subjects}
        exam={exam}
        weekDays={weekDays}
        platform={platform}
        coverage={coverage}
        updatedAt={snapshot.plan.generatedAt}
        onComplete={(nodeId, minutes) => actions.completeNode.mutate({ nodeId, actualMin: minutes })}
        onReopen={(nodeId) => actions.reopenNode.mutate({ nodeId })}
        onManage={(node) => setMenuNode({ id: node.id, title: node.title })}
        onAdd={() => setAddOpen(true)}
        onShiftDay={(delta) => setLocation(delta === 0 ? "/horizon" : `/horizon?date=${addDays(dateIso, delta)}`)}
      />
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
