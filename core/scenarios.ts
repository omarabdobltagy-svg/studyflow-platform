import {
  CATALOG_LESSONS,
  CATALOG_SOURCES,
  CATALOG_SUBJECTS,
  CATALOG_TEACHERS,
  CURRICULUM_VERSION,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_EXAMS,
} from "./catalog";
import {
  OMAR_COVERED_LESSON_IDS,
  OMAR_HISTORY_CURRENT_LESSON_ID,
  OMAR_HISTORY_REACHED_LESSON_IDS,
  OMAR_TODAY_FOCUS,
  OMAR_OUTSTANDING_HOMEWORK,
} from "./seed/omar-progress";
import { OMAR_CAPTURED_SOURCES } from "./seed/omar-lectures";
import { QA_LECTURE_SOURCES } from "./seed/qa-lectures";
import { buildDeterministicPlan } from "./planner";
import type {
  CoreState,
  Exam,
  LessonProgressState,
  PlanMode,
  Student,
} from "./types";

export type ScenarioId =
  | "normal"
  | "empty"
  | "dayDone"
  | "unconfirmed"
  | "backlog"
  | "review_seen"
  | "review_unseen"
  | "exam10"
  | "week_away"
  | "unclear_announcement"
  | "partial_interview"
  | "mode_switch"
  | "not_understood"
  | "year_uncertain";

/**
 * Today's calendar date in the student's timezone (Africa/Cairo), as YYYY-MM-DD.
 * Everything dated in the plan hangs off this, so it must come from the clock,
 * never from a fixed string.
 */
export function cairoTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const TODAY_DEFAULT_ISO = cairoTodayIso();

/** The day the seeded world was written against. Seed dates are relative to it. */
const SEED_ANCHOR_ISO = "2026-12-15";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function shiftIsoString(value: string, deltaDays: number): string {
  const m = DATE_RE.exec(value);
  if (!m) return value;
  const base = Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  if (Number.isNaN(base)) return value;
  const moved = new Date(base + deltaDays * 86400000).toISOString().slice(0, 10);
  return moved + value.slice(10);
}

/** Move every date in the seeded state so the seed describes the day it was created. */
function shiftSeedDates<T>(value: T, deltaDays: number, skipKeys: string[] = []): T {
  if (deltaDays === 0) return value;
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return shiftIsoString(node, deltaDays);
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = skipKeys.includes(k) ? v : walk(v);
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function makeBaseStudent(overrides: Partial<Student> = {}): Student {
  const enrolled = CATALOG_SUBJECTS.map((s) => s.id);
  return {
    id: "student_bac_eng_cs_1",
    trackId: "BAC_ENG_CS",
    trackNameAr: "البكالوريا المصرية — الهندسة وعلوم الحاسب",
    enrolledSubjectIds: enrolled,
    /* خريطة وزارة التربية والتعليم 2026-2027: امتحانات الترم الثاني 22–27 مايو
       2027، والعام الدراسي ينتهي 24 يونيو 2027. محاولة الطالب الأولى في مايو،
       لكن يوم الامتحان نفسه لسه مش منشور في مرسوم — فالنطاق تقريبي. */
    finalExamApproxDate: "2027-05-22",
    finalExamConfirmed: false,
    /* A new student starts on the clock, not on a single step: a plan that fills
       a real evening is what the product is for, and one task a day was the first
       impression the app gave. Task mode stays available in Settings. */
    dailyMinuteCap: 150,
    effectiveCapMinutes: 150,
    planIntensity: 3,
    planMode: "mix",
    studyWindow: "night",
    /* A new student starts on «جديد + مراجعة»: spaced review is what makes the
       difference before an exam, and a plan that only ever moves forward leaves
       what he covered in November untouched until the paper. */
    studyStyle: "new_plus_review",
    reviewSharePct: 30,
    timezone: "Africa/Cairo",
    constraints: [
      {
        id: "con_focus_night",
        kind: "focus_window",
        label: "التركيز يقل بعد الساعة 11 بالليل",
        maxHourLocal: 23,
        source: "إعدادات الطالب",
        confidence: 95,
        created_at: "2026-12-01T10:00:00.000Z",
        version: 1,
      },
    ],
    /* مفيش مدرس بيتولد مع الحساب: الطالب هو اللي بيختار، و«المدرسين» على
       حساب جديد بتبقى فاضية لحد ما يختار. */
    teacherBySubject: {},
    interviewCompleted: true,
    interviewStep: 6,
    history: [],
    source: "نموذج الطالب الأولي",
    confidence: 90,
    created_at: "2026-12-01T10:00:00.000Z",
    version: 1,
    ...overrides,
  };
}

function emptyLessonStates(): Record<string, LessonProgressState> {
  const rec: Record<string, LessonProgressState> = {};
  for (const l of CATALOG_LESSONS) {
    rec[l.id] = {
      lessonId: l.id,
      exposures: 0,
      covered: false,
      confirmedCompletion: false,
      lastExposureAt: null,
      lastSourceId: null,
      confidence: 80,
      needsExplanation: false,
      failedSourceIds: [],
    };
  }
  return rec;
}

export function createScenarioState(scenario: ScenarioId = "normal", todayIso: string = cairoTodayIso()): CoreState {
  // Every state names the lesson list it was built against, so a stored plan can
  // be recognised as older than the catalog and rebuilt on load.
  const state = buildScenarioState(scenario, todayIso);
  state.curriculumVersion = CURRICULUM_VERSION;
  return state;
}

function buildScenarioState(scenario: ScenarioId, todayIso: string): CoreState {
  const student = makeBaseStudent();
  const lessonStates = emptyLessonStates();
  let exams: Exam[] = structuredClone(INITIAL_EXAMS);
  let announcements = structuredClone(INITIAL_ANNOUNCEMENTS);
  const questions: CoreState["questions"] = [];
  const decisions: CoreState["decisions"] = [];
  let recentAbsentDates: string[] = [];
  let thinForWindowDays: number | undefined;
  let actualDurations = [42, 45, 38, 45, 40, 44, 41];

  // Mark realistic foundational progress for "normal" state
  const markDone = (ids: string[]) => {
    for (const id of ids) {
      lessonStates[id] = {
        ...lessonStates[id],
        exposures: 2,
        covered: true,
        confirmedCompletion: true,
        lastExposureAt: "2026-12-13T18:00:00.000Z",
        confidence: 92,
      };
    }
  };

  if (scenario === "empty") {
    student.interviewCompleted = false;
    student.interviewStep = 0;
    return {
      schemaVersion: 2,
      isSeed: true,
      scenarioName: scenario,
      todayIso,
      student,
      lessonStates,
      sources: structuredClone(CATALOG_SOURCES),
      announcements: [],
      exams,
      evidences: [],
      decisions: [],
      questions: [],
      memoryItems: [],
      currentPlan: {
        version: 0,
        mode: student.planMode,
        generatedAt: new Date().toISOString(),
        days: [],
        droppedNodeTitles: [],
      },
      planHistory: {},
      previousStatesForUndo: {},
      processedIdempotencyKeys: {},
      replanCountTodayBySubject: {},
      recentAbsentDates: [],
      adherenceVariancePct: 12,
      actualSessionDurationsMin: [],
      weeksTracked: 1,
    };
  }

  // Only the source-selection scenarios carry the QA lecture fixtures; every
  // other scenario shows a board with no invented lecture on it at all.
  // His captured platform lectures travel with his state: the catalog itself
  // holds no lecture of its own any more.
  const baseSources = () => [...structuredClone(CATALOG_SOURCES), ...structuredClone(OMAR_CAPTURED_SOURCES)];
  let sources = baseSources();
  const withQaLectures = () => {
    sources = [...baseSources(), ...structuredClone(QA_LECTURE_SOURCES)];
  };

  if (scenario === "review_seen") {
    withQaLectures();
    // Student saw ARB_U1_L1..L3 once, exam in 9 days (2026-12-24) -> should pick 40m combined review node!
    for (const id of ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"]) {
      lessonStates[id] = {
        ...lessonStates[id],
        exposures: 1,
        covered: false,
        confirmedCompletion: false,
        lastExposureAt: "2026-12-08T17:00:00.000Z",
        lastSourceId: "SRC_ARB_U1_LEC60",
        confidence: 88,
      };
    }
    markDone(["PROG_U1_L1", "ENG_U1_SA_T1", "HIS_U1_L1"]);
  } else if (scenario === "review_unseen") {
    withQaLectures();
    // Student NEVER saw ARB_U1_L1..L3, even though review exists -> MUST pick 60m lecture!
    markDone(["PROG_U1_L1", "ENG_U1_SA_T1", "HIS_U1_L1"]);
  } else if (scenario === "exam10") {
    // Exam in 10 days (2026-12-25) from announcement (probable), load compressed cleanly with 24h buffer
    markDone(["PROG_U1_L1", "ENG_U1_SA_T1"]);
    exams = [
      {
        id: "EXAM_ARB_10D",
        type: "monthly",
        subjectId: "ARB_G2_BAC",
        subjectName: "اللغة العربية",
        lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
        date: "2026-12-25",
        dateLabel: "الجمعة 25 ديسمبر (متوقع من إعلان المدرس)",
        confirmed: false,
        dateSource: "إعلان قناة بسطتهالك — محتاج تأكيد نهائي",
        source: "قناة أ. محمد صلاح — تليجرام",
        confidence: 72,
        created_at: "2026-12-15T06:00:00.000Z",
        version: 1,
      },
      ...INITIAL_EXAMS.slice(1),
    ];
    thinForWindowDays = 10;
  } else if (scenario === "backlog" || scenario === "week_away") {
    markDone(["ARB_U1_L1", "PROG_U1_L1", "ENG_U1_SA_T1", "HIS_U1_L1"]);
    recentAbsentDates =
      scenario === "week_away"
        ? ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"]
        : ["2026-12-12", "2026-12-13", "2026-12-14"];
    thinForWindowDays = 5;
  } else if (scenario === "mode_switch") {
    student.planMode = "task" as PlanMode;
    markDone(["PROG_U1_L1", "ENG_U1_SA_T1"]);
  } else if (scenario === "not_understood") {
    withQaLectures();
    markDone(["PROG_U1_L1", "ENG_U1_SA_T1"]);
    lessonStates["ARB_U1_L1"] = {
      ...lessonStates["ARB_U1_L1"],
      exposures: 1,
      needsExplanation: true,
      failedSourceIds: ["SRC_ARB_U1_LEC60"],
    };
  } else if (scenario === "partial_interview") {
    student.interviewCompleted = false;
    student.interviewStep = 3;
    student.dailyMinuteCap = 30;
    student.effectiveCapMinutes = 30;
  } else if (scenario === "year_uncertain") {
    student.finalExamConfirmed = false;
    markDone(["ARB_U1_L1", "PROG_U1_L1", "ENG_U1_SA_T1", "HIS_U1_L1"]);
  } else {
    // normal, dayDone, unconfirmed, unclear_announcement
    markDone(OMAR_COVERED_LESSON_IDS);
    markDone(OMAR_HISTORY_REACHED_LESSON_IDS);
    // The lesson he is on now is started, not finished: it stays on the board.
    lessonStates[OMAR_HISTORY_CURRENT_LESSON_ID] = {
      ...lessonStates[OMAR_HISTORY_CURRENT_LESSON_ID],
      exposures: 1,
      covered: false,
      confirmedCompletion: false,
      confidence: 60,
    };
    // Mark ARB_U1_L2 seen once so combined review vs next lesson surfaces naturally
    lessonStates["ARB_U1_L2"].exposures = 1;
    lessonStates["ARB_U1_L3"].exposures = 1;
  }

  if (scenario === "unconfirmed" || scenario === "unclear_announcement") {
    questions.push({
      id: "Q_ANN_PROG_DATE",
      kind: "announcement_date",
      targetId: "ANN_PROG_UNCLEAR_DATE",
      text: "م. خالد أشرف أعلن تأجيل حصة تطبيقات الويب للأسبوع الجاي من غير يوم محدد — تحب نسجلها إمتى؟",
      contextLabel: "إعلان من جروب تليجرام برمجة بكالوريا",
      choices: [
        { id: "set_2026-12-20", label: "الحد 20 ديسمبر" },
        { id: "set_2026-12-22", label: "التلات 22 ديسمبر" },
        { id: "unsure", label: "مش متأكد" },
      ],
      askedAt: "2026-12-15T07:00:00.000Z",
    });
  }

  const built = buildDeterministicPlan({
    student,
    lessonStates,
    sources,
    exams,
    todayIso,
    nextVersion: 1,
    thinForWindowDays,
    /* One account, one rule. The first plan and every rebuild after it have to
       be built by the same function with the same flags: a settings change was
       rebuilding the demo plan with a different seed rule and losing lessons. */
    isSeed: true,
    todayFocusLessonId: scenario === "normal" ? OMAR_TODAY_FOCUS.lessonId : undefined,
    homework: scenario === "normal" ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    scheduleCoverageOnly:
      scenario === "review_seen" || scenario === "review_unseen" || scenario === "not_understood",
  });

  // For dayDone scenario: mark today's scheduled nodes completed so Workflow renders "خلصت اللي عليك النهارده"
  if (scenario === "dayDone" && built.plan.days[0]) {
    for (const node of built.plan.days[0].nodes) {
      node.status = "done";
      for (const lid of node.linkedLessonIds) {
        lessonStates[lid] = {
          ...lessonStates[lid],
          exposures: lessonStates[lid].exposures + 1,
          covered: true,
          confirmedCompletion: true,
        };
      }
    }
  }

  if (scenario === "backlog" || scenario === "week_away") {
    const droppedText =
      built.plan.droppedNodeTitles.length > 0
        ? `خففنا ${built.plan.droppedNodeTitles.slice(0, 2).join(" و")} عشان الخطة تفضل على قد وقتك اليومي`
        : "وزّعنا الحمل بهدوء على الأيام الجاية عشان مفيش يوم يزيد عن ميزانيتك";
    decisions.unshift({
      id: `dec_init_${scenario}`,
      authority: "autonomous",
      eventId: `evt_init_${scenario}`,
      eventType: "student.absent",
      inputs: { absentDays: recentAbsentDates.length, dropped: built.plan.droppedNodeTitles },
      ruleFired: "RULE_REPLAN_THIN_BEFORE_STACK",
      summary:
        scenario === "week_away"
          ? "رتّبنا خطة أخف من غير تراكم بعد الغياب، وخطوة النهارده جاهزة"
          : "الخطة اتوزعت على الأيام الجاية عشان تناسب ميزانيتك من غير ضغط",
      reason: droppedText,
      nodeId: built.plan.days[0]?.nodes[0]?.id,
      previousPlanVersion: 1,
      newPlanVersion: 1,
      undoUntil: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      source: "محرك التخطيط التلقائي",
      confidence: 92,
      created_at: new Date().toISOString(),
      version: 1,
    });
  }

  // In day-to-day normal/exam10 scenarios keep initial decisions explaining current plan state
  if (scenario === "exam10") {
    decisions.unshift({
      id: "dec_initial_plan",
      authority: "autonomous",
      eventId: "evt_initial_plan",
      eventType: "exam.scheduled",
      inputs: { examId: exams[0]?.id },
      ruleFired: "RULE_EXAM_PROBABILISTIC_FIT",
      summary: "رتّبنا الخطة على 10 أيام قبل امتحان العربي مع يوم احتياطي قبله",
      reason:
        built.plan.days[0]?.nodes[0]?.reason ??
        "الأولوية للدروس اللي تغطي الامتحان القريب في حدود ميزانيتك",
      nodeId: built.plan.days[0]?.nodes[0]?.id,
      previousPlanVersion: 1,
      newPlanVersion: 1,
      undoUntil: null,
      source: "محرك القرار",
      confidence: 90,
      created_at: "2026-12-15T06:00:00.000Z",
      version: 1,
    });
  }

  // No seeded history for a real account: the change log only ever shows what
  // the student or the engine actually did in this account.

  const memoryItems: CoreState["memoryItems"] = [
    {
      id: "mem_cap",
      category: "preference",
      label: "الميزانية اليومية للمذاكرة",
      valueSummary: `${student.effectiveCapMinutes} دقيقة في اليوم (${student.planMode === "time" ? "بالوقت" : "بالمهمة"})`,
      recordedAt: student.created_at,
      expiresAt: null,
      confidence: 95,
      deletable: false,
    },
    {
      id: "mem_window",
      category: "constraint",
      label: "وقت التركيز المفضل",
      valueSummary:
        student.studyWindow === "morning"
          ? "الصبح — مع راحة بعد 11 بالليل"
          : student.studyWindow === "afternoon"
            ? "بعد الضهر — مع راحة بعد 11 بالليل"
            : "بالليل — من غير مذاكرة بعد 11 بالليل",
      recordedAt: student.created_at,
      expiresAt: null,
      confidence: 95,
      deletable: false,
    },
    {
      id: "mem_ann_text",
      category: "announcement_text",
      label: "نص إعلان تأجيل حصة تطبيقات الويب",
      valueSummary: "محتفظ بيه للرجوع له 90 يوم وبعدها يفضل الملخص بس",
      recordedAt: "2026-12-14T15:00:00.000Z",
      expiresAt: "2027-03-14T15:00:00.000Z",
      confidence: 42,
      deletable: true,
    },
  ];

  // Guarantee year_uncertain displays explicit low-confidence pacing fallback
  if (scenario === "year_uncertain") {
    exams = exams.map((e) => ({ ...e, confirmed: false, confidence: 40, date: null, dateLabel: "لسه ما اتأكدش" }));
  }

  const state: CoreState = {
    schemaVersion: 2,
    isSeed: true,
    scenarioName: scenario,
    // He is in a History review this afternoon, not at the top of the Arabic book.
    todayFocus: scenario === "normal" ? OMAR_TODAY_FOCUS : null,
    todayIso,
    student,
    lessonStates,
    sources,
    announcements,
    exams,
    evidences: [
      {
        id: "ev_hist_1",
        lessonId: "PROG_U1_L1",
        studentConfirmation: true,
        actualTimeSpentMin: 42,
        quizResultPct: null,
        absentDay: false,
        understood: true,
        source: "سجل الجلسات السابقة",
        confidence: 90,
        created_at: "2026-12-12T18:00:00.000Z",
        version: 1,
      },
    ],
    decisions,
    questions,
    memoryItems,
    currentPlan: built.plan,
    planHistory: { [built.plan.version]: structuredClone(built.plan) },
    previousStatesForUndo: {},
    processedIdempotencyKeys: {},
    replanCountTodayBySubject: {},
    recentAbsentDates,
    adherenceVariancePct: scenario === "backlog" ? 28 : 14,
    actualSessionDurationsMin: actualDurations,
    weeksTracked: 2,
  };

  // The seed was written against a fixed day; move its world to the real today,
  // then rebuild the plan so exam and announcement dates line up again.
  const delta = daysBetweenIso(SEED_ANCHOR_ISO, todayIso);
  if (delta === 0) return state;
  const shifted = shiftSeedDates(state, delta, ["todayIso", "currentPlan", "planHistory"]);
  const rebuilt = buildDeterministicPlan({
    student: shifted.student,
    lessonStates: shifted.lessonStates,
    sources: shifted.sources,
    exams: shifted.exams,
    todayIso,
    nextVersion: shifted.currentPlan.version,
    existingCompletedToday: [],
    existingPinnedDates: {},
    thinForWindowDays: scenario === "exam10" ? 10 : undefined,
    todayFocusLessonId: scenario === "normal" ? OMAR_TODAY_FOCUS.lessonId : undefined,
    homework: scenario === "normal" ? OMAR_OUTSTANDING_HOMEWORK : undefined,
    scheduleCoverageOnly:
      scenario === "review_seen" || scenario === "review_unseen" || scenario === "not_understood",
  });
  shifted.currentPlan = rebuilt.plan;
  shifted.planHistory = { [rebuilt.plan.version]: structuredClone(rebuilt.plan) };
  return shifted;
}
