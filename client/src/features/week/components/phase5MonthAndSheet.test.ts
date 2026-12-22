import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { computeBootstrapSnapshot } from "@core/engine";
import { createScenarioState } from "@core/scenarios";
import { buildMonthViewModel } from "../domain/weekSelectors";
import type { MonthViewModel, TaskItem } from "../domain/types";
import { MonthGridView } from "./MonthGridView";
import { MonthSelectedDayPanel } from "./MonthSelectedDayPanel";
import { TaskDetailSheet } from "./TaskDetailSheet";

function getNormalMonthVm(): MonthViewModel {
  const snap = computeBootstrapSnapshot(createScenarioState("normal"));
  return buildMonthViewModel(snap, snap.todayIso);
}

const noop = () => {};

describe("Phase 5 — Clean Month View & Tactile TaskDetailSheet", () => {
  it("MonthGridView renders 7 RTL weekday headers, 42 gridcells, max 3 dots + overflow indicator, and 0 date inputs", () => {
    const vm = getNormalMonthVm();
    const baseTask = vm.days.flatMap((d) => d.tasks)[0];
    expect(baseTask).toBeDefined();

    // Inject 5 tasks + 1 confirmed exam on selected day to verify max 3 dots + "+٢" & exam indicator
    const fiveTasks: TaskItem[] = Array.from({ length: 5 }, (_, idx) => ({
      ...baseTask!,
      id: `t-${idx}`,
      title: `مهمة ${idx + 1}`,
      status: idx === 0 ? "done" : "upcoming",
    }));
    const enrichedMatrix = vm.matrix.map((row) =>
      row.map((cell) =>
        cell.date === vm.selectedIso
          ? {
              ...cell,
              tasks: fiveTasks,
              exams: [
                {
                  id: "ex-1",
                  subjectName: "الفيزياء",
                  title: "امتحان الفيزياء",
                  dateIso: cell.date,
                  dateLabel: cell.dayMonth,
                  status: "confirmed" as const,
                  daysLeft: 0,
                },
              ],
            }
          : cell,
      ),
    );
    const enrichedVm: MonthViewModel = { ...vm, matrix: enrichedMatrix };

    const html = renderToStaticMarkup(
      React.createElement(MonthGridView, {
        viewModel: enrichedVm,
        onSelectDay: noop,
      }),
    );

    expect(html.match(/role="columnheader"/g)).toHaveLength(7);
    expect(html.match(/role="gridcell"/g)).toHaveLength(42);
    expect(html).not.toMatch(/type="date"/i);
    expect(html).not.toContain("data-week-rhythm");
    expect(html).toContain('data-has-exam="confirmed"');
    expect(html).toContain('data-more-tasks="true"');
    expect(html).toContain("+٢");

    // Selected cell should contain at most 3 dots (max 3 + overflow sign)
    const selectedCellMatch = html.match(
      /<button[^>]*aria-selected="true"[^>]*>[\s\S]*?<\/button>/,
    );
    expect(selectedCellMatch).not.toBeNull();
    const dotCountInSelectedCell = (selectedCellMatch![0].match(/data-state="/g) ?? []).length;
    expect(dotCountInSelectedCell).toBe(3);
  });

  it("MonthGridView + MonthSelectedDayPanel show the selected day in exactly 2 places total", () => {
    const vm = getNormalMonthVm();
    const combinedHtml = renderToStaticMarkup(
      React.createElement(
        "div",
        null,
        React.createElement(MonthGridView, {
          viewModel: vm,
          onSelectDay: noop,
        }),
        React.createElement(MonthSelectedDayPanel, {
          day: vm.selectedDay,
          todayIso: vm.todayIso,
          onCompleteTask: noop,
          onOpenTask: noop,
        }),
      ),
    );

    // Place 1: single selected gridcell
    expect(combinedHtml.match(/aria-selected="true"/g)).toHaveLength(1);
    // Place 2: single selected day panel below grid
    expect(combinedHtml.match(/data-month-selected-day="/g)).toHaveLength(1);
    // Inside panel: reuses ActiveDayBlock + TaskItemCard with a single day header (no 3rd repeat)
    expect(combinedHtml.match(/data-active-day="true"/g)).toHaveLength(1);
    expect(combinedHtml).not.toContain("الجاي");
    expect(combinedHtml).not.toContain("الشهر كامل");
  });

  it("TaskDetailSheet renders upcoming, done, and locked preview modes accurately", () => {
    const vm = getNormalMonthVm();
    const allTasks = vm.days.flatMap((d) => d.tasks);
    const upcomingTask = allTasks.find((t) => t.status === "upcoming")!;
    const lockedTask = allTasks.find((t) => t.status === "locked")!;
    const doneTask: TaskItem = { ...upcomingTask, status: "done" };

    const upcomingHtml = renderToStaticMarkup(
      React.createElement(TaskDetailSheet, {
        task: upcomingTask,
        mode: "sheet",
        open: true,
        onClose: noop,
        onComplete: noop,
        onReopen: noop,
      }),
    );
    expect(upcomingHtml).toContain('data-task-detail-sheet="mobile"');
    expect(upcomingHtml).toContain('data-drag-handle="true"');
    expect(upcomingHtml).toContain('data-complete-task-btn="true"');
    expect(upcomingHtml).toContain("خلصت");
    expect(upcomingHtml).toContain(upcomingTask.title);

    const doneHtml = renderToStaticMarkup(
      React.createElement(TaskDetailSheet, {
        task: doneTask,
        mode: "inline",
        open: true,
        onClose: noop,
        onComplete: noop,
        onReopen: noop,
      }),
    );
    expect(doneHtml).toContain('data-task-detail-sheet="desktop"');
    expect(doneHtml).toContain('data-task-done-indicator="true"');
    expect(doneHtml).toContain('data-reopen-task-btn="true"');
    expect(doneHtml).toContain("تراجع");

    const lockedHtml = renderToStaticMarkup(
      React.createElement(TaskDetailSheet, {
        task: lockedTask,
        mode: "sheet",
        open: true,
        onClose: noop,
        onComplete: noop,
        onReopen: noop,
        onGoToPrerequisite: noop,
      }),
    );
    expect(lockedHtml).toContain('data-locked-preview="true"');
    expect(lockedHtml).toContain('data-goto-prereq="true"');
    if (lockedTask.prerequisiteLessonTitle) {
      expect(lockedHtml).toContain(lockedTask.prerequisiteLessonTitle);
    }
  });
});
