/**
 * What the platforms themselves say about Omar's work, read on 17 December
 * 2026. These are the numbers the progress screen is allowed to print, and
 * they are here rather than derived because no capture in the state carries
 * them: برمجتهالك reports video counts, and انجلشاوي reports attempts and
 * averages, neither of which the lesson list holds.
 *
 * Nothing here is estimated. A platform that could not be read has no numbers
 * at all, which is why Arabic carries only a waiting note.
 */
export type PlatformFacts = {
  programming: {
    videosTotal: number;
    videosDone: number;
    pending: Array<{ label: string; marks: number; entered: boolean }>;
    pendingMarks: number;
    platform: string;
    code: string;
  };
  english: {
    attempts: number;
    averagePct: number;
    bestPct: number;
    lastAttemptIso: string;
    pagesOpened: number;
    pagesTotal: number;
    openUnstudiedUnits: number[];
    platform: string;
    code: string;
  };
  arabic: { waiting: true; platform: string; noteAr: string };
  history: { lectures: number; noteAr: string };
};

export const OMAR_PLATFORM_FACTS: PlatformFacts = {
  programming: {
    videosTotal: 17,
    videosDone: 8,
    pending: [
      { label: "كويز محاضرة 5", marks: 50, entered: false },
      { label: "واجب النظري — محاضرة 6", marks: 45, entered: false },
      { label: "واجب محاضرة 8", marks: 100, entered: true },
      { label: "واجب محاضرة 9", marks: 80, entered: true },
      { label: "واجب محاضرة 10", marks: 80, entered: true },
    ],
    pendingMarks: 355,
    platform: "برمجتهالك",
    code: "BT-985940",
  },
  english: {
    attempts: 16,
    averagePct: 81,
    bestPct: 96,
    lastAttemptIso: "2026-10-10",
    pagesOpened: 33,
    pagesTotal: 35,
    openUnstudiedUnits: [2, 3, 4],
    platform: "انجلشاوي",
    code: "2721633078",
  },
  arabic: {
    waiting: true,
    platform: "بسطتهالك",
    noteAr: "المنصة واقعة، مفيش أي بيانات مسجّلة",
  },
  history: { lectures: 5, noteAr: "من كلام عمر نفسه، مش من منصة" },
};
