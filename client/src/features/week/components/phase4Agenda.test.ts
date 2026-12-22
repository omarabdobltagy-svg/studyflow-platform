import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { computeBootstrapSnapshot } from "@core/engine";
import { createScenarioState } from "@core/scenarios";
import { buildWeekViewModel } from "../domain/weekSelectors";
import type { DayBucket, TaskItem } from "../domain/types";
import { QuietDayRow } from "./QuietDayRow";
import { TaskItemCard } from "./TaskItemCard";
import { ActiveDayBlock } from "./ActiveDayBlock";
import { WeekAgendaList } from "./WeekAgendaList";
import { UnscheduledLecturesAccordion } from "./UnscheduledLecturesAccordion";

function getNormalWeekVm() {
  const snap = computeBootstrapSnapshot(createScenarioState("normal"));
  return buildWeekViewModel(snap, snap.todayIso);
}

const noopComplete = () => {};
const noopOpen = () => {};

describe("Phase 4 — Operational Week Agenda & Collapsed 58-Lecture Archive", () => {
  it("QuietDayRow renders zero clickable buttons/accordions and shows calm text or exam badge", () => {
    const vm = getNormalWeekVm();
    const emptyDay = vm.days.find((d) => d.isEmpty);
    expect(emptyDay).toBeDefined();

    const html = renderToStaticMarkup(React.createElement(QuietDayRow, { day: emptyDay! }));
    expect(html).not.toMatch(/<button\b/i);
    expect(html).not.toMatch(/role="button"/i);
    expect(html).not.toMatch(/aria-expanded=/i);
    expect(html).toContain('data-empty-day="true"');
    expect(html).toContain("يوم هادي");

    const emptyWithExam: DayBucket = {
      ...emptyDay!,
      exams: [
        {
          id: "ex-1",
          subjectName: "الفيزياء",
          title: "امتحان الفيزياء",
          dateIso: emptyDay!.date,
          dateLabel: emptyDay!.dayMonth,
          status: "confirmed",
          daysLeft: 5,
        },
      ],
    };
    const examHtml = renderToStaticMarkup(React.createElement(QuietDayRow, { day: emptyWithExam }));
    expect(examHtml).not.toMatch(/<button\b/i);
    expect(examHtml).toContain("امتحان الفيزياء");
  });

  it("WeekAgendaList renders 7 chronological days with 0 buttons inside empty days", () => {
    const vm = getNormalWeekVm();
    const html = renderToStaticMarkup(
      React.createElement(WeekAgendaList, {
        days: vm.days,
        todayIso: vm.todayIso,
        onCompleteTask: noopComplete,
        onOpenTask: noopOpen,
      }),
    );

    const dayDates = [...html.matchAll(/data-day="(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1]);
    expect(dayDates).toHaveLength(7);
    expect(dayDates).toEqual([...dayDates].sort());

    // Ensure every empty day block has zero <button> tags inside it
    const emptyDaySegments = html.match(/<div[^>]*data-empty-day="true"[^>]*>[\s\S]*?<\/div>/g) ?? [];
    expect(emptyDaySegments.length).toBeGreaterThan(0);
    for (const seg of emptyDaySegments) {
      expect(seg).not.toMatch(/<button\b/i);
      expect(seg).not.toMatch(/aria-expanded=/i);
    }
  });

  it("ActiveDayBlock renders open for today/upcoming and collapsed by default for completed past days", () => {
    const vm = getNormalWeekVm();
    const todayBucket = vm.days.find((d) => !d.isEmpty && d.isToday);
    expect(todayBucket).toBeDefined();

    const openHtml = renderToStaticMarkup(
      React.createElement(ActiveDayBlock, {
        day: todayBucket!,
        todayIso: vm.todayIso,
        collapsed: false,
        canCollapse: false,
        onToggleCollapse: () => {},
        onCompleteTask: noopComplete,
        onOpenTask: noopOpen,
      }),
    );
    expect(openHtml).toContain("النهاردة");
    expect(openHtml).toContain('data-task-card="true"');

    // Past 100%-done day inside WeekAgendaList defaults to collapsed
    const pastDoneDay: DayBucket = {
      ...todayBucket!,
      date: "2026-12-20",
      isToday: false,
      isPast: true,
      tasks: todayBucket!.tasks.map((t) => ({ ...t, status: "done" as const })),
      summary: {
        ...todayBucket!.summary,
        doneTasks: todayBucket!.tasks.length,
        upcomingTasks: 0,
        lockedTasks: 0,
      },
    };
    const agendaHtml = renderToStaticMarkup(
      React.createElement(WeekAgendaList, {
        days: [pastDoneDay],
        todayIso: vm.todayIso,
        onCompleteTask: noopComplete,
        onOpenTask: noopOpen,
      }),
    );
    expect(agendaHtml).toContain('data-collapsed="true"');
    expect(agendaHtml).not.toContain('data-task-card="true"');
  });

  it("TaskItemCard renders done, upcoming, and locked states cleanly", () => {
    const vm = getNormalWeekVm();
    const allTasks = vm.days.flatMap((d) => d.tasks);
    const upcomingTask = allTasks.find((t) => t.status === "upcoming")!;
    const lockedTask = allTasks.find((t) => t.status === "locked")!;
    const doneTask: TaskItem = { ...upcomingTask, status: "done" };

    for (const [label, task] of [
      ["upcoming", upcomingTask],
      ["locked", lockedTask],
      ["done", doneTask],
    ] as const) {
      const html = renderToStaticMarkup(
        React.createElement(TaskItemCard, {
          task,
          onComplete: noopComplete,
          onOpen: noopOpen,
        }),
      );
      expect(html).toContain(`data-status="${label}"`);
      expect(html).toContain(task.title);
    }
  });

  it("UnscheduledLecturesAccordion renders collapsed by default with 58 lectures title and 0 mounted lecture rows", () => {
    const vm = getNormalWeekVm();
    expect(vm.lectureArchive.total).toBe(58);

    const html = renderToStaticMarkup(
      React.createElement(UnscheduledLecturesAccordion, {
        archive: vm.lectureArchive,
      }),
    );

    expect(html).toContain("محاضرات المدرسين (٥٨)");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-open="false"');
    expect(html).not.toContain('data-lectures-body="true"');
    expect(html).not.toContain('data-lecture-item="true"');
  });
});
