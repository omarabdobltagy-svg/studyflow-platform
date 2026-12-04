import { describe, expect, it } from "vitest";
import { getTodayTaskRows } from "./today-tasks";

describe("today task selection and ordering", () => {
  it("uses the Cairo calendar day rather than the UTC date", () => {
    const rows = [
      { id: 1, dueAt: "2026-12-03T22:30:00.000Z", status: "todo", priority: "medium" },
      { id: 2, dueAt: "2026-12-03T20:30:00.000Z", status: "todo", priority: "medium" },
      { id: 3, dueAt: "2026-12-04T21:30:00.000Z", status: "todo", priority: "medium" },
    ];

    expect(getTodayTaskRows(rows, "2026-12-04").map(row => row.id)).toEqual([1, 3]);
  });

  it("returns every task for the day without applying an eight-item limit", () => {
    const rows = Array.from({ length: 24 }, (_, id) => ({
      id,
      dueAt: "2026-12-04T10:00:00.000Z",
      status: "todo",
      priority: "medium",
    }));

    expect(getTodayTaskRows(rows, "2026-12-04")).toHaveLength(24);
  });

  it("orders open tasks by priority then due time and leaves completed tasks last", () => {
    const rows = [
      { id: "late-low", dueAt: "2026-12-04T16:00:00Z", status: "todo", priority: "low" },
      { id: "done-high", dueAt: "2026-12-04T08:00:00Z", status: "done", priority: "high" },
      { id: "late-high", dueAt: "2026-12-04T15:00:00Z", status: "todo", priority: "high" },
      { id: "early-high", dueAt: "2026-12-04T07:00:00Z", status: "todo", priority: "high" },
      { id: "medium", dueAt: "2026-12-04T06:00:00Z", status: "todo", priority: "medium" },
    ];

    expect(getTodayTaskRows(rows, "2026-12-04").map(row => row.id)).toEqual([
      "early-high",
      "late-high",
      "medium",
      "late-low",
      "done-high",
    ]);
  });

  it("ignores missing and invalid due dates", () => {
    const rows = [
      { id: 1, dueAt: null, status: "todo" },
      { id: 2, dueAt: "not-a-date", status: "todo" },
      { id: 3, dueAt: "2026-12-04T10:00:00Z", status: "todo" },
    ];

    expect(getTodayTaskRows(rows, "2026-12-04").map(row => row.id)).toEqual([3]);
  });
});
