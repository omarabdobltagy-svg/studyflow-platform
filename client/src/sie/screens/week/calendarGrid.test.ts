import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysInMonth, firstWeekdayOffset, monthMatrix, weekOf } from "./calendarGrid";

describe("month grid", () => {
  it("knows month lengths including a leap February", () => {
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it("starts the week on Saturday", () => {
    // 2026-12-01 is a Tuesday, so it lands in the fourth column (Sat, Sun, Mon, Tue).
    expect(firstWeekdayOffset(2026, 12)).toBe(3);
    // 2026-08-01 is a Saturday.
    expect(firstWeekdayOffset(2026, 8)).toBe(0);
  });

  it("builds six full rows that cover the month exactly once", () => {
    for (const [y, m] of [
      [2026, 12],
      [2027, 1],
      [2026, 2],
      [2028, 2],
    ] as const) {
      const rows = monthMatrix(y, m);
      expect(rows).toHaveLength(6);
      rows.forEach((row) => expect(row).toHaveLength(7));
      const inMonth = rows.flat().filter((c) => c.inMonth);
      expect(inMonth).toHaveLength(daysInMonth(y, m));
      expect(inMonth[0].day).toBe(1);
      expect(inMonth[inMonth.length - 1].day).toBe(daysInMonth(y, m));
      // dates are contiguous across the whole grid
      const flat = rows.flat();
      for (let i = 1; i < flat.length; i += 1) {
        expect(addDays(flat[i - 1].iso, 1)).toBe(flat[i].iso);
      }
    }
  });

  it("puts 2026-12-16 in the December 2026 grid, in the right column", () => {
    const rows = monthMatrix(2026, 12);
    const cell = rows.flat().find((c) => c.iso === "2026-12-16");
    expect(cell?.inMonth).toBe(true);
    expect(cell?.day).toBe(16);
    // 2026-12-16 is a Wednesday: column index 4 counting Saturday as 0.
    expect(rows.flat().indexOf(cell!)).toBe(firstWeekdayOffset(2026, 12) + 15);
    expect(rows.flat()[firstWeekdayOffset(2026, 12) + 15].iso).toBe("2026-12-16");
  });

  it("moves months across year boundaries", () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(addMonths(2026, 6, -18)).toEqual({ year: 2024, month: 12 });
  });

  it("returns the Saturday-to-Friday week around a date", () => {
    const week = weekOf("2026-12-16");
    expect(week).toHaveLength(7);
    expect(week[0]).toBe("2026-12-12");
    expect(week[6]).toBe("2026-12-18");
    expect(week).toContain("2026-12-16");
  });
});
