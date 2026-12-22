import { describe, expect, it } from "vitest";
import type { CapturedLectureGroup, CoreBootstrapSnapshot } from "@core/types";
import { computeBootstrapSnapshot } from "@core/engine";
import { createScenarioState } from "@core/scenarios";
import { OMAR_CAPTURED_SOURCES } from "@core/seed/omar-lectures";
import {
  buildMonthViewModel,
  buildWeekViewModel,
  computeDaySummary,
  dedupeAndGroupLectures,
  normalizeTitle,
} from "./weekSelectors";

type SnapshotDay = CoreBootstrapSnapshot["plan"]["days"][number];
type SnapshotNode = SnapshotDay["nodes"][number];

function makeNode(overrides: Partial<SnapshotNode> & { id: string; title: string; dueDate: string }): SnapshotNode {
  return {
    kind: "lesson",
    subjectName: "اللغة الإنجليزية",
    lessonLabels: ["الوحدة الأولى"],
    unitName: "الوحدة الأولى",
    skillTitles: [],
    resources: [],
    estimateMin: 45,
    estimateStatus: "known",
    status: "upcoming",
    started: false,
    startedPercent: null,
    reason: {
      text: "خطوة مجدولة",
      ruleId: "test",
      source: null,
      confidence: "confirmed",
    },
    source: null,
    ...overrides,
  };
}

function makeSnapshot(days: SnapshotDay[], todayIso = "2026-12-22"): CoreBootstrapSnapshot {
  const base = computeBootstrapSnapshot(createScenarioState("normal"));
  return {
    ...base,
    todayIso,
    plan: {
      ...base.plan,
      days,
    },
  };
}

describe("weekSelectors — Phase 1 Single Source of Truth", () => {
  it("matches totalTasks, totalMinutes, doneTasks, and day summary 100% between Week and Month views for the same period", () => {
    const days: SnapshotDay[] = [
      {
        date: "2026-12-22",
        dayLabel: "النهارده",
        capMin: 120,
        loadMin: 105,
        isBuffer: false,
        examIds: [],
        nodes: [
          makeNode({
            id: "n1",
            title: "Social Media and Self-Image",
            dueDate: "2026-12-22",
            estimateMin: 45,
            estimateStatus: "known",
            status: "done",
          }),
          makeNode({
            id: "n2",
            title: "Participle Phrases",
            dueDate: "2026-12-22",
            estimateMin: 60,
            estimateStatus: "derived",
            status: "upcoming",
          }),
          makeNode({
            id: "n3",
            title: "مهمة بدون مدة معروفة",
            dueDate: "2026-12-22",
            estimateMin: 0,
            estimateStatus: "unknown",
            status: "upcoming",
          }),
        ],
      },
      {
        date: "2026-12-24",
        dayLabel: "الخميس ٢٤ ديسمبر",
        capMin: 120,
        loadMin: 35,
        isBuffer: false,
        examIds: [],
        nodes: [
          makeNode({
            id: "n4",
            title: "قواعد البيانات",
            subjectName: "البرمجة والذكاء الاصطناعي",
            dueDate: "2026-12-24",
            estimateMin: 35,
            estimateStatus: "known",
            status: "upcoming",
            prerequisiteLessonId: "PROG_L1",
            prerequisiteLessonTitle: "المدخل",
          }),
        ],
      },
    ];

    const snapshot = makeSnapshot(days, "2026-12-22");
    const range = { startIso: "2026-12-19", endIso: "2026-12-25" };

    const weekVm = buildWeekViewModel(snapshot, "2026-12-22", { range });
    const monthVm = buildMonthViewModel(snapshot, "2026-12-22", { range });

    expect(weekVm.totalTasks).toBe(4);
    expect(monthVm.totalTasks).toBe(weekVm.totalTasks);

    expect(weekVm.totalMinutes).toBe(140);
    expect(monthVm.totalMinutes).toBe(weekVm.totalMinutes);

    expect(weekVm.doneTasks).toBe(1);
    expect(monthVm.doneTasks).toBe(weekVm.doneTasks);

    expect(weekVm.doneMinutes).toBe(45);
    expect(monthVm.doneMinutes).toBe(weekVm.doneMinutes);

    // Per-day summary parity
    expect(weekVm.days.map((d) => d.summary.text)).toEqual(monthVm.days.map((d) => d.summary.text));

    // Locked status derivation
    const lockedDay = weekVm.days.find((d) => d.date === "2026-12-24");
    expect(lockedDay?.tasks[0]?.status).toBe("locked");
    expect(lockedDay?.summary.lockedTasks).toBe(1);
  });

  it("matches full-month totals against the sum of disjoint weekly slices covering the month", () => {
    const base = computeBootstrapSnapshot(createScenarioState("normal"));
    const monthVm = buildMonthViewModel(base, base.todayIso);

    const monthStart = monthVm.periodStartIso;
    const monthEnd = monthVm.periodEndIso;
    const exactMonthViaWeek = buildWeekViewModel(base, base.todayIso, {
      range: { startIso: monthStart, endIso: monthEnd },
    });

    expect(exactMonthViaWeek.totalTasks).toBe(monthVm.totalTasks);
    expect(exactMonthViaWeek.totalMinutes).toBe(monthVm.totalMinutes);
    expect(exactMonthViaWeek.doneTasks).toBe(monthVm.doneTasks);
    expect(exactMonthViaWeek.doneMinutes).toBe(monthVm.doneMinutes);
  });

  it("sorts days strictly ascending YYYY-MM-DD (Saturday -> Friday) even with unordered inputs and 5+ empty days", () => {
    // Deliberately unordered days with 5 empty days in the week (including empty Saturday)
    const days: SnapshotDay[] = [
      {
        date: "2026-12-24",
        dayLabel: "الخميس",
        capMin: 90,
        loadMin: 30,
        isBuffer: false,
        examIds: [],
        nodes: [makeNode({ id: "t_thu", title: "درس الخميس", dueDate: "2026-12-24", estimateMin: 30 })],
      },
      {
        date: "2026-12-21",
        dayLabel: "الاثنين",
        capMin: 90,
        loadMin: 40,
        isBuffer: false,
        examIds: [],
        nodes: [makeNode({ id: "t_mon", title: "درس الاثنين", dueDate: "2026-12-21", estimateMin: 40 })],
      },
    ];

    const snapshot = makeSnapshot(days, "2026-12-22");
    const weekVm = buildWeekViewModel(snapshot, "2026-12-22");

    expect(weekVm.days).toHaveLength(7);
    expect(weekVm.days.map((d) => d.date)).toEqual([
      "2026-12-19", // Saturday (empty)
      "2026-12-20", // Sunday (empty)
      "2026-12-21", // Monday (has task)
      "2026-12-22", // Tuesday / today (empty)
      "2026-12-23", // Wednesday (empty)
      "2026-12-24", // Thursday (has task)
      "2026-12-25", // Friday (empty)
    ]);

    for (let i = 1; i < weekVm.days.length; i += 1) {
      expect(weekVm.days[i - 1].date < weekVm.days[i].date).toBe(true);
    }

    const monthVm = buildMonthViewModel(snapshot, "2026-12-22");
    const flatMatrix = monthVm.matrix.flat();
    expect(flatMatrix).toHaveLength(42);
    for (let i = 1; i < flatMatrix.length; i += 1) {
      expect(flatMatrix[i - 1].date < flatMatrix[i].date).toBe(true);
    }
  });

  it("produces deterministic day summaries that never change across repeated calls", () => {
    const snapshot = makeSnapshot(
      [
        {
          date: "2026-12-22",
          dayLabel: "النهارده",
          capMin: 120,
          loadMin: 90,
          isBuffer: false,
          examIds: [],
          nodes: [
            makeNode({ id: "a", title: "درس ١", dueDate: "2026-12-22", estimateMin: 30 }),
            makeNode({ id: "b", title: "درس ٢", dueDate: "2026-12-22", estimateMin: 60 }),
          ],
        },
      ],
      "2026-12-22",
    );

    const vm1 = buildWeekViewModel(snapshot, "2026-12-22");
    const vm2 = buildWeekViewModel(snapshot, "2026-12-22");
    const dayTasks = vm1.selectedDay.tasks;

    expect(computeDaySummary(dayTasks)).toEqual(computeDaySummary(dayTasks));
    expect(vm1.selectedDay.summary.text).toBe(vm2.selectedDay.summary.text);
    expect(vm1.selectedDay.summary.text).toBe("مهمتين · ساعة و٣٠ دقيقة");
    expect(computeDaySummary([]).text).toBe("يوم هادي");
  });

  it("deduplicates repeated scheduled tasks across dates into جلسة ١ / استكمال / مراجعة with 0 duplicate titles", () => {
    const days: SnapshotDay[] = [
      {
        date: "2026-12-20",
        dayLabel: "الأحد",
        capMin: 90,
        loadMin: 45,
        isBuffer: false,
        examIds: [],
        nodes: [
          makeNode({
            id: "dup1",
            title: "Understanding Mental Health",
            lessonLabels: ["Understanding Mental Health"],
            dueDate: "2026-12-20",
          }),
        ],
      },
      {
        date: "2026-12-22",
        dayLabel: "الثلاثاء",
        capMin: 90,
        loadMin: 45,
        isBuffer: false,
        examIds: [],
        nodes: [
          makeNode({
            id: "dup2",
            title: "Understanding Mental Health",
            lessonLabels: ["Understanding Mental Health"],
            dueDate: "2026-12-22",
          }),
        ],
      },
      {
        date: "2026-12-24",
        dayLabel: "الخميس",
        capMin: 90,
        loadMin: 30,
        isBuffer: false,
        examIds: [],
        nodes: [
          makeNode({
            id: "dup3",
            kind: "review",
            title: "Understanding Mental Health",
            lessonLabels: ["Understanding Mental Health"],
            dueDate: "2026-12-24",
            estimateMin: 30,
          }),
        ],
      },
    ];

    const vm = buildWeekViewModel(makeSnapshot(days, "2026-12-22"), "2026-12-22");
    const allTasks = vm.days.flatMap((d) => d.tasks);
    const titles = allTasks.map((t) => t.title);

    expect(new Set(titles).size).toBe(titles.length);
    expect(allTasks[0].sessionBadge).toBe("جلسة ١");
    expect(allTasks[1].sessionBadge).toBe("استكمال");
    expect(allTasks[2].sessionBadge).toBe("مراجعة");
  });

  it("deduplicates all 58 real student captured lectures with 0 raw title duplicates and exact 3-way linkage partition", () => {
    const bySub = new Map<string, CapturedLectureGroup>();
    for (const src of OMAR_CAPTURED_SOURCES) {
      if (src.origin !== "student") continue;
      let grp = bySub.get(src.subjectId);
      if (!grp) {
        grp = {
          subjectId: src.subjectId,
          subjectName: src.subjectId,
          teacherNames: [],
          lectures: [],
        };
        bySub.set(src.subjectId, grp);
      }
      if (!grp.teacherNames.includes(src.teacherName)) grp.teacherNames.push(src.teacherName);
      grp.lectures.push({
        id: src.id,
        label: src.label,
        teacherName: src.teacherName,
        platform: src.platform,
        watchState: src.watchState ?? "unknown",
        openedAt: src.openedAt ?? null,
        lessonId: src.lessonIds[0] ?? null,
        lessonTitle: src.lessonIds[0] ? `درس ${src.lessonIds[0]}` : null,
        matchEvidence: src.matchEvidence ?? null,
      });
    }

    const baseSnap = computeBootstrapSnapshot(createScenarioState("normal"));
    const weekVm = buildWeekViewModel(baseSnap, baseSnap.todayIso);
    const scheduledWeekTasks = weekVm.days.flatMap((d) => d.tasks);

    const archive = dedupeAndGroupLectures([...bySub.values()], scheduledWeekTasks);

    expect(archive.total).toBe(58);
    expect(archive.scheduledInWeek + archive.linkedToCurriculum + archive.unlinked).toBe(archive.total);
    expect(archive.subtitleAr).not.toContain("اتوصل منهم بالمنهج");

    const allLectures = archive.groups.flatMap((g) => g.lectures);
    expect(allLectures).toHaveLength(58);

    const exactTitles = allLectures.map((l) => l.title);
    const normalizedTitles = allLectures.map((l) => normalizeTitle(l.title));

    expect(new Set(exactTitles).size).toBe(58);
    expect(new Set(normalizedTitles).size).toBe(58);

    // Specifically verify the known duplicate pair from omar-lectures.ts became جلسة ١ + استكمال
    const mentalHealth = allLectures.filter((l) =>
      l.rawLabel.includes("Understanding Mental Health"),
    );
    expect(mentalHealth).toHaveLength(2);
    expect(mentalHealth.map((m) => m.sessionBadge)).toEqual(["جلسة ١", "استكمال"]);
  });
});
