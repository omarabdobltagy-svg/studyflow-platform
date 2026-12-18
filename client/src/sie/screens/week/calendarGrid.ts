/**
 * Month-grid maths for the week calendar, kept pure so the dates can be
 * checked without a browser. Weeks start on Saturday (Egypt), the grid is
 * always six rows so the calendar never jumps in height between months, and
 * every date is handled as a plain YYYY-MM-DD string in UTC to keep it free of
 * timezone drift.
 */

/* One set of day names for the whole app, from copy/ar. The grid used to say
   «أحد / ثلاثاء» while the week strip said «الحد / التلات»: the same seven days
   in two vocabularies, and one of them missing its hamza. */
import { AR_WEEKDAYS } from "../../copy/ar";

export const AR_WEEKDAY_SHORT = [
  AR_WEEKDAYS[6],
  AR_WEEKDAYS[0],
  AR_WEEKDAYS[1],
  AR_WEEKDAYS[2],
  AR_WEEKDAYS[3],
  AR_WEEKDAYS[4],
  AR_WEEKDAYS[5],
];

export type GridCell = {
  iso: string;
  day: number;
  inMonth: boolean;
  month: number;
  year: number;
};

export type GridRow = GridCell[];

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isoOf(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 0 = Saturday … 6 = Friday, the column the first of the month lands in. */
export function firstWeekdayOffset(year: number, month: number): number {
  const dow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = Sunday
  return (dow + 1) % 7;
}

export function monthMatrix(year: number, month: number): GridRow[] {
  const lead = firstWeekdayOffset(year, month);
  const total = daysInMonth(year, month);
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const prevTotal = daysInMonth(prevYear, prevMonth);

  const cells: GridCell[] = [];
  for (let i = lead - 1; i >= 0; i -= 1) {
    const day = prevTotal - i;
    cells.push({ iso: isoOf(prevYear, prevMonth, day), day, inMonth: false, month: prevMonth, year: prevYear });
  }
  for (let day = 1; day <= total; day += 1) {
    cells.push({ iso: isoOf(year, month, day), day, inMonth: true, month, year });
  }
  let next = 1;
  while (cells.length < 42) {
    cells.push({ iso: isoOf(nextYear, nextMonth, next), day: next, inMonth: false, month: nextMonth, year: nextYear });
    next += 1;
  }

  const rows: GridRow[] = [];
  for (let r = 0; r < 6; r += 1) rows.push(cells.slice(r * 7, r * 7 + 7));
  return rows;
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const zero = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zero / 12), month: (zero % 12) + 1 };
}

/** The Saturday-to-Friday week that contains `iso`. */
export function weekOf(iso: string): string[] {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const offset = (date.getUTCDay() + 1) % 7;
  const start = new Date(date.getTime() - offset * 86400000);
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(start.getTime() + i * 86400000);
    return isoOf(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
  });
}

export function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d) + delta * 86400000);
  return isoOf(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}
