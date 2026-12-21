import { daysUntilExamDate } from "../shared/cairo-baccalaureate-exam-calendar";
import { CATALOG_LESSONS, CATALOG_SUBJECTS, CATALOG_TEACHERS } from "./catalog";
import { DEFAULT_REVIEW_SHARE_PCT } from "./types";
import { branchesForStudent, type ArabicBranch } from "./arabic-branches";
import { assertCalmEgyptianCopy } from "./llm";
import { selectBestSourceForLessons, toSourceRef } from "./rules";
import { OMAR_PLAN_EXCLUDED_LESSON_IDS, OMAR_PLAN_EXCLUDED_SUBJECT_IDS, isPersonalScope } from "./seed/omar-progress";
import { BRANCH_COVERS } from "./arabic-branch-covers";
import { dayCapMinutes, trimDay } from "./ai/energy-effects";
import type {
  CapOption,
  PlanCarryOver,
  PlanIntensity,
  StudyStyle,
  StudyWindow,
  Comparison,
  Exam,
  Lesson,
  LessonProgressState,
  PlanDay,
  PlanMode,
  PlanNode,
  PlanVersion,
  Student,
  StudySource,
} from "./types";

const ARABIC_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/**
 * فترات المراجعة بعد إكمال الدرس، في مكان واحد.
 *
 * الدرس المكتمل بيرجع مراجعة بعد ٧ أيام، وبعد ٣٠، وبعدها بيخرج من قايمة
 * المراجعة — مش كل أسبوع للأبد. ومراجعة فاتت (الطالب شاف الدرس وما خلصهاش)
 * ترجع بعد ٣ أيام. ومفيش مراجعة في نفس يوم الإكمال. تغيير الأرقام من هنا
 * بس، مش من جوّه الشرط.
 */
export const REVIEW_INTERVAL_DAYS: readonly number[] = [7, 30];
export const REVIEW_RETRY_DAYS = 3;

/**
 * دقايق عقدة المراجعة لو الخطة لسه ما سمتهمش. المراجعة بتتحسب بالدقايق، وعقدة
 * بدقايق صفر كانت بتعدّي من السقف كأنها مجانية — فالواقع طلع ٥٣٪ والإعداد ٣٠٪.
 */
/**
 * دقايق عقدة المراجعة: ١٥ دقيقة، مش ٤٠.
 *
 * المراجعة استرجاع مش أول مرة — الطالب اللي شاف درس ورجع له بعد أسبوع مش
 * محتاج ٤٠ دقيقة. و٤٠ كانت بتخلي السقف (٣٠٪ من اليوم = ٤٥ دقيقة) يشيل مراجعة
 * واحدة في اليوم، والطلب ٢٫٧ مراجعة في اليوم (كل درس بيتولد له مراجعتين) —
 * فالطابور كان بيكبر ١٫٦ مراجعة كل يوم ووصل ٩١ مستنية عند اليوم ٦٠. بـ١٥
 * دقيقة السقف بيشيل ٣، والطلب ٢٫٧: الإعداد بقى ممكن بدل ما يكون رقم كداب.
 */
export const REVIEW_BLOCK_MIN = 15;
/** مراجعة الشهر: ٥ دقايق — «لسه فاكر؟» مش مذاكرة تانية. */
export const REVIEW_SECOND_MIN = 5;
/** أقصى مراجعات في اليوم الواحد — عشان اليوم يفضل يوم مش قايمة مراجعات. */
export const MAX_REVIEWS_PER_DAY = 3;
/** اسم قديم للرقم نفسه، عشان أي كود لسه بيقراه ياخد نفس القيمة. */
export const DEFAULT_REVIEW_MIN = REVIEW_BLOCK_MIN;

/**
 * سقف المراجعة في اليوم نفسه.
 *
 * `reviewSharePct` إعداد الطالب (٣٠٪ افتراضيًا)، وكان بيتحسب ككتلة واحدة على
 * مدى النافذة كلها، وعقود المراجعة كانت تتقدّم قدام الدروس الجديدة في نفس
 * اليوم — فالواقع طلع ٥٣٪ من شغل الطالب. هنا السقف بيتطبق على كل يوم لوحده.
 *
 * اللي مالوش مكان **بيتأجل مش بيتشال**: بيتنقل ليوم جاي معاه مساحة، والـdueDate
 * الجديدة بتخليه «مجدول» مش «دين» — فما بيرجعش للنهاردة في البناء اللي بعده.
 * ولو النافذة كلها مليانة بيفضل في آخر يوم ومكتوب عليه إنه اتأجل. يرجع في أول
 * يوم فيه مساحة، فمفيش مراجعة تختفي من غير أثر.
 */
export function deferReviewsBeyondShare(days: PlanDay[], sharePct: number, dailyCapMin?: number): void {
  const share = Math.min(100, Math.max(0, Math.round(Number(sharePct) || 0)));
  if (share <= 0) return;
  const minutesOf = (node: PlanNode) => {
    const minutes = node.estimatedMinutes;
    return minutes && minutes > 0 ? minutes : DEFAULT_REVIEW_MIN;
  };
  const capOfDay = (day: PlanDay) =>
    Math.min(day.capMin || Number.POSITIVE_INFINITY, dailyCapMin ?? Number.POSITIVE_INFINITY);
  const budgetOf = (day: PlanDay) => Math.floor((capOfDay(day) * share) / 100);
  const reviewMinOf = (day: PlanDay) =>
    day.nodes.filter((node) => node.kind === "review").reduce((sum, node) => sum + minutesOf(node), 0);

  const deferred: PlanNode[] = [];
  for (const day of days) {
    const budget = budgetOf(day);
    let reviewMin = reviewMinOf(day);
    const reviewCount = day.nodes.filter((node) => node.kind === "review").length;
    if (reviewMin <= budget && reviewCount <= MAX_REVIEWS_PER_DAY) continue;
    /* الأحدث يتأجل الأول: الأقدم مستحق أكتر، فبيفضل في اليوم. */
    const reviews = day.nodes
      .filter((node) => node.kind === "review")
      .sort((a, b) => String(b.dueDate).localeCompare(String(a.dueDate)));
    const keep = new Set<string>();
    let kept = 0;
    for (const node of reviews) {
      const minutes = minutesOf(node);
      /* طالما اليوم فوق السقف (دقايق أو عدد)، الأحدث بيتأجل. */
      if (reviewMin > budget || kept >= MAX_REVIEWS_PER_DAY) {
        reviewMin -= minutes;
        deferred.push(node);
        continue;
      }
      kept += 1;
      keep.add(node.id);
    }
    day.nodes = day.nodes.filter((node) => node.kind !== "review" || keep.has(node.id));
    day.loadMin = day.nodes.reduce((sum, node) => sum + (node.estimatedMinutes ?? 0), 0);
  }
  if (deferred.length === 0) return;
  for (const node of deferred) {
    const minutes = minutesOf(node);
    for (const day of days) {
      const dayReviews = day.nodes.filter((n) => n.kind === "review").length;
      if (dayReviews >= MAX_REVIEWS_PER_DAY) continue;
      if (reviewMinOf(day) + minutes > budgetOf(day)) continue;
      if (day.loadMin + minutes > capOfDay(day)) continue;
      day.nodes.push({
        ...node,
        dueDate: day.date,
        movedFrom: undefined,
        reason: "مراجعة مستحقة اتأجلت يوم: اليوم اللي قبلها كان مليان.",
      });
      day.loadMin += minutes;
      break;
    }
    /* مفيش مساحة في النافذة كلها: العقدة ما بتتكدّسش على آخر يوم، بترجع
       مرشح مستحق في البناء اللي بعده (المرشح بيتولّد من حالة الدرس، مش من
       الخطة). فمفيش مراجعة بتضيع، ومفيش يوم بياخد ثمانية. */
  }
}

function daysSince(iso: string | null | undefined, todayIso: string): number | null {
  if (!iso) return null;
  /* تواريخ اليوم الكامل من الطرفين: مقارنة طابع زمني فيه ساعة مع يوم كامل
     بتاكل يوم كامل (٦ بدل ٧ لو الإكمال الساعة ٩ ص). */
  const today = Date.parse(`${todayIso.slice(0, 10)}T00:00:00Z`);
  const t = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(today)) return null;
  return Math.floor((today - t) / 86400000);
}

/**
 * الدرس ده مستحق مراجعة النهاردة؟
 *
 * المكتمل: مرتين بس — بعد ٧ أيام من الإكمال، وبعد ٣٠ يوم من المراجعة الأولى،
 * وبعدها بيخرج من القايمة. اللي اتشاف وما اكتملش: مراجعة بعد ٣ أيام. ومفيش
 * مراجعة في نفس يوم الإكمال (العمر صفر أقل من أي فترة).
 */
export function reviewDueOn(st: LessonProgressState, todayIso: string): boolean {
  const done = (st.reviewedAt ?? []).length;
  if (st.confirmedCompletion) {
    if (done >= REVIEW_INTERVAL_DAYS.length) return false;
    /* المراجعة التانية مش نسخة مكررة من الأولى: هي للدرس اللي الطالب قال
       عليه «مش فاهم». درس عدّى تمام بياخد مراجعة واحدة وبس. */
    if (done > 0 && !st.needsExplanation) return false;
    const lastReview = done > 0 ? st.reviewedAt![done - 1] : null;
    /* تاريخ الأساس: آخر مراجعة، أو آخر تعرّض لو لسه ما اتراجعش — وهو تاريخ
       الإكمال في السجل ده. */
    const age = daysSince(lastReview ?? st.lastExposureAt, todayIso);
    return age !== null && age >= REVIEW_INTERVAL_DAYS[done];
  }
  if (st.started) return false;
  if ((st.exposures ?? 0) < 1) return false;
  const age = daysSince(st.lastExposureAt, todayIso);
  return age !== null && age >= REVIEW_RETRY_DAYS;
}
const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function addDaysIso(iso: string, offset: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** يوم الأسبوع كرقم جافاسكريبت: الأحد ٠ … السبت ٦. */
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/**
 * أيام الراحة بتاعة الطالب، بالترتيب المصري: الجمعة الأول، وبعدها السبت، وبعدها
 * الأحد… لحد ما عدد أيام الراحة يكمّل الأسبوع.
 */
export function restWeekdaysFor(daysPerWeek: number): Set<number> {
  const ORDER = [5, 6, 0, 1, 2, 3, 4];
  return new Set(ORDER.slice(0, Math.max(0, 7 - daysPerWeek)));
}

/** أرقام عربية-هندية: أي رقم بيتحط في نص عربي بيعدي من هنا. */
export function arNum(value: number | string): string {
  return String(value).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

export function formatDayLabelAr(dateIso: string, todayIso: string): string {
  if (dateIso === todayIso) return "النهارده";
  if (dateIso === addDaysIso(todayIso, 1)) return "بكرة";
  const d = new Date(dateIso + "T00:00:00Z");
  const dow = ARABIC_DAYS[d.getUTCDay()];
  const dayNum = arNum(d.getUTCDate());
  const mon = ARABIC_MONTHS[d.getUTCMonth()];
  return `${dow} ${dayNum} ${mon}`;
}

export function formatLessonsCountAr(n: number): string {
  if (n <= 0) return "0 دروس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${n} دروس`;
  return `${n} درس`;
}

/** Minutes a named daily-cap choice resolves to for planning. Not a progress measure. */
const NAMED_CAP_MINUTES: Record<string, number> = {
  variable: 45,
  shifts: 60, // project shift / study shift / work shift
  split: 120, // two separate hours across the day
  after_school: 45,
  weekend: 90,
};

export function resolveNumericCap(cap: CapOption): number {
  if (typeof cap === "number") return cap;
  return NAMED_CAP_MINUTES[cap] ?? 45;
}

/* ---------------------------------------------------------------------------
 * The three settings the planner used to store and never read.
 *
 * planIntensity is a 1..6 knob whose middle is 3, so 3 has to be the identity:
 * every factor below is exactly 1 at 3, which is what keeps a stored account
 * planning the way it did before these lines existed. Intensity decides how
 * much of the day's budget is used and how many new steps a day may hold. It
 * never changes the budget itself: that is the student's cap, and
 * resolveNumericCap stays the only place it is resolved.
 * ------------------------------------------------------------------------- */
const INTENSITY_MINUTE_FACTOR: Record<PlanIntensity, number> = {
  1: 0.6,
  2: 0.8,
  3: 1,
  4: 1.15,
  5: 1.3,
  6: 1.5,
};

/** How many new steps a day may hold at each intensity. 3 is the plan's own 3. */
const INTENSITY_STEP_CAP: Record<PlanIntensity, number> = { 1: 1, 2: 2, 3: 3, 4: 3, 5: 4, 6: 5 };

export function clampIntensity(value: number | undefined): PlanIntensity {
  const n = Math.round(Number(value ?? 3));
  if (!Number.isFinite(n)) return 3;
  return Math.min(6, Math.max(1, n)) as PlanIntensity;
}

/**
 * The clock a study window names, in minutes from midnight. The window is when
 * he studies, so it is both where the day's steps start and a hard end: a night
 * window stops at 23:00, the same "no study after 11" his own account carries
 * as a constraint. A day's budget can never be larger than the window it has to
 * fit in.
 */
export const STUDY_WINDOW_SPAN: Record<StudyWindow, { startMin: number; endMin: number }> = {
  morning: { startMin: 8 * 60, endMin: 12 * 60 },
  afternoon: { startMin: 14 * 60, endMin: 18 * 60 },
  night: { startMin: 19 * 60, endMin: 23 * 60 },
};

export function clampReviewSharePct(value: number | undefined): number {
  const n = Math.round(Number(value ?? DEFAULT_REVIEW_SHARE_PCT));
  if (!Number.isFinite(n)) return DEFAULT_REVIEW_SHARE_PCT;
  return Math.min(100, Math.max(0, n));
}

/**
 * The minutes a day actually gets. The student's cap, the intensity he chose and
 * the window he studies in, resolved in one place: the planner builds on this
 * number and `student.effectiveCapMinutes` is kept equal to it, so the figure a
 * screen shows and the figure the plan was built from are never two answers.
 */
export function resolveEffectiveCap(student: Student): number {
  const intensity = clampIntensity(student.planIntensity);
  const window = STUDY_WINDOW_SPAN[student.studyWindow] ?? STUDY_WINDOW_SPAN.night;
  return Math.min(
    Math.round(resolveNumericCap(student.dailyMinuteCap) * INTENSITY_MINUTE_FACTOR[intensity]),
    window.endMin - window.startMin,
  );
}

/**
 * أيام المذاكرة في الأسبوع زي ما الطالب اختارها في «أيامك ووقتك» (٣–٧).
 * غيابها مش صفر: الافتراضي ستة أيام والجمعة راحة، زي باقي التطبيق.
 */
export function resolveStudyDaysPerWeek(student: Student): number {
  const raw = Math.round(Number(student.studyDaysPerWeek ?? 6));
  if (!Number.isFinite(raw)) return 6;
  return Math.min(7, Math.max(3, raw));
}

/**
 * الوقت اللي الطالب اختاره في اليوم. غيابه معناه إن مفيش وتيرة مختارة،
 * والخطة تفضل على سقفها زي ما كانت.
 */
export function resolveChosenDailyMinutes(student: Student): number | null {
  const raw = Number(student.chosenDailyMinutes ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return null;
  return Math.min(480, Math.max(15, Math.round(raw)));
}

/**
 * آخر يوم في السنة الدراسية: يوم الامتحان النهائي، ولو مش معروف آخر مايو من
 * السنة الدراسية اللي إحنا فيها. الخطة كلها لازم تخلص قبله.
 */
export function planYearEndIso(student: Student, todayIso: string): string {
  const exam = String(student.finalExamApproxDate ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(exam) && exam > todayIso) return exam;
  const year = Number(todayIso.slice(0, 4));
  const month = Number(todayIso.slice(5, 7));
  return `${month >= 9 ? year + 1 : year}-05-31`;
}

/** عدد أيام المذاكرة بين تاريخين، على وتيرة الطالب. */
export function countStudyDays(fromIso: string, toIso: string, daysPerWeek: number): number {
  const rest = restWeekdaysFor(daysPerWeek);
  let count = 0;
  let cursor = fromIso;
  let guard = 0;
  while (cursor <= toIso && guard < 600) {
    if (!rest.has(weekdayOf(cursor))) count += 1;
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }
  return count;
}

/**
 * The earlier lesson a step depends on, when the curriculum names one and it is
 * still uncovered. A covered predecessor is not a gap and is never reported as
 * one, so a null here means the step can start cleanly.
 */
export function missingPrerequisite(
  group: Lesson[],
  lessonStates: Record<string, LessonProgressState>,
): { id: string; titleAr: string } | null {
  const inGroup = new Set(group.map((l) => l.id));
  for (const lesson of group) {
    for (const pid of lesson.prerequisites ?? []) {
      if (inGroup.has(pid)) continue;
      const st = lessonStates[pid];
      const covered = Boolean(st && (st.confirmedCompletion || st.covered || (st.exposures ?? 0) >= 1));
      if (covered) continue;
      const known = CATALOG_LESSONS.find((l) => l.id === pid);
      return { id: pid, titleAr: known?.titleAr ?? pid };
    }
  }
  return null;
}

export function selectDeterministicMode(params: {
  student: Student;
  exams: Exam[];
  todayIso: string;
  adherenceVariancePct: number;
  remainingLoadMin: number;
}): { mode: PlanMode; reason: string } {
  const { student, exams, todayIso, adherenceVariancePct, remainingLoadMin } = params;
  const nearExam = exams.find((e) => {
    if (!e.date || e.confidence < 60) return false;
    const diff = daysUntilExamDate(e.date, todayIso);
    return diff >= 0 && diff <= 21;
  });

  if (nearExam && remainingLoadMin > resolveNumericCap(student.dailyMinuteCap) * 7) {
    return {
      mode: "time",
      reason: `فيه امتحان قريب لـ ${nearExam.subjectName}، فوضع الوقت يضمن إننا ما نعدّيش ميزانيتك اليومية`,
    };
  }
  if (student.dailyMinuteCap === "variable" || adherenceVariancePct > 40) {
    return {
      mode: "task",
      reason: "وقتك اليومي متغير، فوضع المهمة الواحدة أريح وأوضح ليك",
    };
  }
  return {
    mode: student.planMode,
    reason: student.planMode === "time" ? "ماشيين على وضع الوقت حسب اختيارك" : "ماشيين على وضع المهمة الواحدة حسب اختيارك",
  };
}


/**
 * Spreads the queue across the subjects that are actually in play instead of
 * letting one subject consume every day.
 *
 * The near exam carries the larger share, every subject gets at least one turn
 * inside the first cycle, and the day budget is untouched: the items are only
 * reordered, so each day still takes what it took before. That is what stops
 * the plan being a single queue sorted by urgency.
 */
/**
 * One node, one place in the plan.
 *
 * A node id names a lesson (or one part of it), so a second copy of the same id
 * on a later day is always the same work offered twice: his board showed the same
 * History lesson finished on the 17th and waiting again on the 18th. The first
 * copy wins, except that a finished copy wins over an unfinished one, so the
 * record of what he did is never the copy that gets dropped.
 */
/**
 * Inside a day, the longest thing comes first. A two-hour evening starts at its
 * sharpest, and the short items land when he is tired; the order inside a day
 * carries that intent, and nothing else about the day changes.
 */
export function orderDaysHardestFirst(days: PlanDay[]): PlanDay[] {
  return days.map((day) => ({
    ...day,
    nodes: [...day.nodes].sort((a, b) => {
      /* An exam block and an outstanding homework keep their place: the homework
         rule is that it comes before any further lesson on its day. */
      const rank = (node: PlanNode) => (node.kind === "exam" ? -1 : node.kind === "practice" ? -1 : 0);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return (b.estimatedMinutes ?? 0) - (a.estimatedMinutes ?? 0);
    }),
  }));
}

export function dedupeDays(days: PlanDay[]): PlanDay[] {
  const finished = new Set<string>();
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.status === "done") finished.add(node.id);
    }
  }
  const seen = new Set<string>();
  return days.map((day) => ({
    ...day,
    nodes: day.nodes.filter((node) => {
      if (node.kind === "exam" || node.kind === "buffer") return true;
      const isDone = node.status === "done";
      /* A finished copy elsewhere in the plan means this unfinished copy is the
         same work offered twice: drop it. */
      if (!isDone && finished.has(node.id)) return false;
      if (seen.has(node.id)) return false;
      seen.add(node.id);
      return true;
    }),
  }));
}

export function interleaveBySubject<T extends { subjectId: string }>(
  items: T[],
  weightOf: (subjectId: string) => number,
  firstSubjectId?: string,
): T[] {
  const bySubject = new Map<string, T[]>();
  for (const item of items) {
    const list = bySubject.get(item.subjectId) ?? [];
    list.push(item);
    bySubject.set(item.subjectId, list);
  }
  const subjects = [...bySubject.keys()];
  if (subjects.length <= 1) return items;

  // A cycle lists each subject as many times as its weight, so the urgent
  // subject comes round more often without ever starving the others.
  const cycle: string[] = [];
  const maxWeight = Math.max(...subjects.map((s) => Math.max(1, weightOf(s))));
  for (let round = 0; round < maxWeight; round += 1) {
    for (const subjectId of subjects) {
      if (Math.max(1, weightOf(subjectId)) > round) cycle.push(subjectId);
    }
  }
  if (firstSubjectId && cycle.includes(firstSubjectId)) {
    const at = cycle.indexOf(firstSubjectId);
    cycle.push(...cycle.splice(0, at));
  }

  const out: T[] = [];
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const subjectId of cycle) {
      const list = bySubject.get(subjectId);
      const next = list?.shift();
      if (next) {
        out.push(next);
        progressed = true;
      }
    }
  }
  return out;
}

/**
 * المراجعة اللي بتغطي كذا درس خطوة واحدة، مش خطوة لكل درس.
 *
 * التعليق في scheduledGroups بيوعد بالقاعدة دي، ومسار المراجعات اللي بيدور على
 * الدروس اللي اتشافت كان بيعمل عقدة لكل درس — فتلات دروس بتطلع تلات عقد بـ١٢٠
 * دقيقة بدل عقدة واحدة بـ٤٠. الدمج هنا على الخطة النهائية، فبيغطي المسارين،
 * وبشروط ثلاثة: المصدر مراجعة متعددة بتغطية ٨٠٪ أو أكتر، وأكتر من عقدة بتشاور
 * عليه، وكل درس بيغطيه المصدر موجود في العقد اللي بتتدمج. أي شرط ما يتحققش،
 * مفيش دمج — كل درس يفضل في عقدته.
 */
export function mergeBundledReviews(days: PlanDay[], sources: StudySource[]): void {
  const bySource = new Map<string, { source: StudySource; entries: { day: PlanDay; node: PlanNode }[] }>();
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.kind !== "review" || !node.selectedSourceId) continue;
      const source = sources.find((src) => src.id === node.selectedSourceId);
      if (!source) continue;
      if (source.kind !== "review" || source.lessonIds.length < 2 || source.coverageRatio < 0.8) continue;
      const entry = bySource.get(source.id) ?? { source, entries: [] };
      entry.entries.push({ day, node });
      bySource.set(source.id, entry);
    }
  }

  for (const { source, entries } of bySource.values()) {
    if (entries.length < 2) continue;
    const covered = source.lessonIds;
    const labels = new Map<string, string>();
    for (const { node } of entries) {
      (node.linkedLessonIds ?? []).forEach((id, index) => {
        const label = node.lessonLabels?.[index];
        if (label && !labels.has(id)) labels.set(id, label);
      });
    }
    /* كل درس في العقد اللي بتتدمج لازم يكون المصدر بيغطيه. المصدر ممكن يغطي
       درس تالت مش في الخطة (مساحة المراجعات اليومية أقل من عدد الدروس) — ده
       مش سبب لمنع الدمج، الدمج بيعرض الدروس اللي الطالب هيعملها فعلًا. */
    const linked = entries.flatMap(({ node }) => node.linkedLessonIds ?? []);
    if (!linked.every((id) => covered.includes(id))) continue;

    const [first, ...rest] = entries;
    const mergedIds = new Set(linked);
    const ordered = covered.filter((id) => mergedIds.has(id));
    first.node.linkedLessonIds = ordered;
    first.node.lessonLabels = ordered.map((id) => labels.get(id) ?? id);
    first.node.title = assertCalmEgyptianCopy(`مراجعة ${formatLessonsCountAr(ordered.length)}`);
    if (source.durationKnown !== false && source.actualDurationMin > 0) {
      first.node.estimatedMinutes = source.actualDurationMin;
    }
    for (const { day, node } of rest) {
      day.nodes = day.nodes.filter((candidate) => candidate !== node);
      day.loadMin = Math.max(0, day.loadMin - (node.estimatedMinutes ?? 0));
    }
  }
}

/**
 * رقم منطق التوليد. **يتزوّد يدويًا كل مرة منطق بناء الخطة يتغيّر** (ترتيب،
 * توزيع، تغطية، قواعد اختيار) — مش كل مرة الكتالوج يتغيّر (ده
 * CURRICULUM_VERSION).
 *
 * الخطة متخزّنة لكل حساب، فمن غير الرقم ده الحساب القديم بيفضل على خطته
 * المتولّدة بالمنطق القديم للأبد: الإصلاح بيوصل للحسابات الجديدة بس. أي حساب
 * متخزّن بـ`plannerVersion` أقل من الرقم ده بيتعاد توليده عند أول تحميل،
 * وتقدّمه بينتقل معاه بالـid (وشوف `archivedLessonStates` للدروس اللي خرجت من
 * الكتالوج: بتتحفظ مش بتتمسح).
 *
 * ٢ = خريطة بنود الفرع (BRANCH_COVERS): النص الواحد مبقاش بيتخطط مرتين.
 * ٣ = سطر إعادة التوليد في «التغييرات» بقى مشتقًا من النسخة، مش محفوظًا.
 * ٤ = الخطة بقت تمشي لحد آخر السنة (يوم الامتحان) على وتيرة الطالب: كل درس
     له يوم، والأيام اللي مش من أيام مذاكرته مابتاخدش دروس.
 *
 * **كل زيادة هنا بتعيد توليد خطة كل مستخدم على المنصة.** ارفعه لما التغيير
 * يستاهل إن خطة الطالب تتبني من الأول — مش مع كل تعديل صغير في الترتيب أو
 * النصوص.
 */
export const PLANNER_VERSION = 4;

export function buildDeterministicPlan(params: {
  student: Student;
  lessonStates: Record<string, LessonProgressState>;
  sources: StudySource[];
  exams: Exam[];
  todayIso: string;
  nextVersion: number;
  existingCompletedToday?: PlanNode[];
  existingPinnedDates?: Record<string, string>; // lessonId -> preserved manual dueDate
  /**
   * Steps an earlier day planned and did not finish. The plan carries them into
   * today instead of rebuilding itself without them.
   */
  carryOver?: PlanNode[];
  thinForWindowDays?: number; // when backlog / tight exam forces dropping optional depth
  pinnedFirstNodeSubjectId?: string;
  /** The lesson he is on today. It is planned first, whatever catalog order says. */
  todayFocusLessonId?: string;
  /** طاقة كل يوم: بتحدد طول اليوم نفسه، مش بس الطريقة. */
  energyByDate?: Record<string, number>;
  /**
   * Scenario-only: keep the Arabic book texts schedulable. Arabic now schedules
   * its thirteen lectures, and the texts are coverage; the two review-selection
   * scenarios predate that and exist to test review bundling over book lessons.
   */
  scheduleCoverageOnly?: boolean;
  /** Outstanding graded work with no due date. The never-entered one goes first. */
  homework?: Array<{ id: string; label: string; marks: number; entered: boolean }>;
  /** True only while the account still holds the demo: its own exclusions apply there. */
  isSeed?: boolean;
}): {
  plan: PlanVersion;
  comparisons: Record<string, Comparison>;
  questionsNeeded: { nodeId: string; lessonId: string; subjectName: string }[];
} {
  const {
    student,
    lessonStates,
    sources,
    exams,
    todayIso,
    nextVersion,
    existingCompletedToday = [],
    existingPinnedDates = {},
    carryOver = [],
    isSeed = false,
    thinForWindowDays,
  } = params;

  const intensity = clampIntensity(student.planIntensity);
  const studyWindow = STUDY_WINDOW_SPAN[student.studyWindow] ?? STUDY_WINDOW_SPAN.night;
  const studyStyle: StudyStyle = student.studyStyle ?? "new_plus_review";
  const reviewSharePct = clampReviewSharePct(student.reviewSharePct);
  /* The cap is the student's, bounded by the intensity he chose and by the
     window he studies in: 300 minutes do not fit in a four-hour evening. */
  const cap = resolveEffectiveCap(student);
  const maxAllowedDailyMin = Math.min(Math.floor(cap * 1.25), cap + 15);
  const newStepCap = INTENSITY_STEP_CAP[intensity];

  // The horizon: the rest of the school year, not three weeks. Stretched by an
  // exam inside 14 days, and never past the final exam date.
  const maxExamOffset = exams
    .filter((e) => e.date && e.confidence >= 60)
    .map((e) => daysUntilExamDate(e.date as string, todayIso))
    .filter((diff) => diff >= 0 && diff <= 14)
    .reduce((mx, diff) => Math.max(mx, diff), 0);
  const MIN_HORIZON_DAYS = 14;
  /* سقف الأفق: السنة الدراسية كلها. الخطة كانت بتتقص عند ٢١ يوم والباقي من
     المنهج بيتشال من غير تاريخ — ١٣٦ درس في ٣ مواد كان ٥٦ منهم بس إلهم يوم،
     والسنة كانت بتتعرض بشهرين محتوى وتمانية فاضيين. */
  const MAX_HORIZON_DAYS = 400;
  /* الوتيرة اللي الطالب اختارها بنفسه في «أيامك ووقتك». */
  const studyDaysPerWeek = resolveStudyDaysPerWeek(student);
  const chosenDailyMin = resolveChosenDailyMinutes(student);
  const restWeekdays = restWeekdaysFor(studyDaysPerWeek);
  const isRestIso = (iso: string) => restWeekdays.has(weekdayOf(iso));
  const yearEndIso = planYearEndIso(student, todayIso);
  const yearSpanDays = Math.max(1, daysUntilExamDate(yearEndIso, todayIso) + 1);
  const horizonDays = Math.max(
    MIN_HORIZON_DAYS,
    Math.min(
      MAX_HORIZON_DAYS,
      Math.max(
        yearSpanDays,
        thinForWindowDays ? thinForWindowDays + 1 : MIN_HORIZON_DAYS,
        maxExamOffset + 1,
      ),
    ),
  );

  const mode = student.planMode;
  const enrolledSet = new Set(student.enrolledSubjectIds);

  // Eligible lessons in curriculum prerequisite order
  const subjectOrder = new Map(CATALOG_SUBJECTS.map((s, idx) => [s.id, idx]));
  /* These exclusions are one student's own choices (he paused English). They
     belong to the demo; a real account plans every subject it enrolled in. */
  const excluded = new Set(isSeed ? OMAR_PLAN_EXCLUDED_LESSON_IDS : []);
  // A whole subject can be paused: it still counts in coverage, it just never
  // becomes a task.
  const excludedSubjects = new Set(isSeed ? OMAR_PLAN_EXCLUDED_SUBJECT_IDS : []);
  /* Arabic is not planned from the catalogue any more. Its lectures are not a
     sequence of work: the book's branches are, and his position in each branch
     decides what comes next. So the catalogue's Arabic lessons are dropped here
     and the branches supply the items, in their own order, from their cursors.
     A branch with no known position, or whose next item is in doubt, supplies
     nothing at all: absence of a position is not position zero. */
  /* A branch cursor is a fact about one student. For everybody else the Arabic
     lessons come from the catalogue like every other subject, so no one is
     scheduled into the middle of a book he never opened. */
  /* الفرع بيتحرك من مؤشر الطالب نفسه. طالب جديد مالوش مؤشر، ومعنى كده إنه في
     أول الكتاب — مش إنه واقف عند مؤشر حد تاني ولا إن المادة تتشال من خطته. */
  const personalScope = isPersonalScope(student.personalScope, isSeed);
  const arabicBranches: ArabicBranch[] = branchesForStudent(personalScope);
  const branchLessons = arabicBranches.flatMap((branch) => {
    if (branch.unsettled) return [];
    /* عمر: مؤشر مش معروف = مش بنخطط له الفرع ده (غياب الموقف مش موقف صفر).
       غيره: البداية هي أول بند في الفرع. */
    const startIndex = branch.cursor
      ? branch.items.findIndex((entry) => entry.title === branch.cursor)
      : personalScope
        ? -2
        : -1;
    if (startIndex < -1) return [];
    if (branch.cursor && startIndex < 0) return [];
    return branch.items.slice(startIndex + 1).map((entry, offset) => {
      const lesson: Lesson = {
        id: entry.id,
        subjectId: "ARB_G2_BAC",
        chapterTitle: branch.name,
        titleAr: `${branch.name}: ${entry.title}`,
        order: offset + 1,
        prerequisites: [],
        sourceIds: [],
        /* Provenance travels with the item: a compiled branch list is weaker
           evidence than the printed index, and the confidence says so. */
        source: branch.source,
        confidence: branch.confidence === "printed" ? 90 : 70,
        created_at: "2026-12-17T00:00:00.000Z",
        version: 1,
      };
      return lesson;
    });
  });

  const branchLessonIds = new Set(branchLessons.map((lesson) => lesson.id));
  /* A subject can be enrolled and still have nothing to plan: its branch index
     was never loaded (the physics and chemistry rows in the SIE list carry
     `curriculumAvailable: false`), so it contributes no lesson at all. That is
     decided here, before a single item is built, instead of being filtered out
     of the board afterwards: a subject with no lessons never enters the plan's
     subject rotation, and its id is named on the plan so a screen can say the
     index is not loaded rather than showing an empty branch. */
  const lessonsBySubject = new Map<string, number>();
  for (const lesson of [...CATALOG_LESSONS, ...branchLessons]) {
    if (!enrolledSet.has(lesson.subjectId)) continue;
    if (excludedSubjects.has(lesson.subjectId)) continue;
    lessonsBySubject.set(lesson.subjectId, (lessonsBySubject.get(lesson.subjectId) ?? 0) + 1);
  }
  const emptySubjectIds = [...enrolledSet].filter((subjectId) => (lessonsBySubject.get(subjectId) ?? 0) === 0);
  const allCandidateLessons = [...CATALOG_LESSONS, ...branchLessons]
    .filter(
      (l) =>
        enrolledSet.has(l.subjectId) &&
        (lessonsBySubject.get(l.subjectId) ?? 0) > 0 &&
        !excludedSubjects.has(l.subjectId) &&
        !excluded.has(l.id) &&
        /* The Arabic catalogue stays out: only the branch items above speak for
           Arabic, so a lesson that is neither a branch item nor another subject
           is not a candidate. */
        /* العربي من الفروع ومن كتالوج D1 مع بعض، والنص بيتخطط مرة واحدة.
           صف الوحدة اللي بند فرعه في الخطة بيتشال (BRANCH_COVERS بالـid)،
           والباقي بيدخل: ٩ صفوف U4–U6 مالهاش بند فرع، و١٠ قصص، فالكتالوج
           بيفضل متاح بدل ما المادة تخلص الـ١٩ بند وتسبت لحد مايو. */
        (l.subjectId !== "ARB_G2_BAC" ||
          !BRANCH_COVERS[l.id]) &&
        /* English unit one is behind him: the platform shows 33 of its 35 pages
           opened and the only recorded grades are that unit's (16 attempts, best
           96%). So the plan resumes at the start of unit two instead of
           re-teaching unit one, and it is a lesson-level rule, not a subject
           one: the subject is planned. */
        !(isSeed && l.subjectId === "ENG1_G2_BAC" && l.id.startsWith("ENG_U1_")) &&
        // A coverage-only lesson is what a lecture covered, never a task of its own.
        // Arabic is the exception: the بسطتهالك lectures are what a student
        // actually opens, and for a student with no personal position they are
        // schedulable items of their own (named by number, with no claim about
        // what they explain when that is not captured).
        (params.scheduleCoverageOnly === true ||
          !l.coverageOnly ||
          (l.subjectId === "ARB_G2_BAC" && !personalScope)) &&
        !lessonStates[l.id]?.confirmedCompletion,
    )
    .sort((a, b) => {
    const aNeeds = lessonStates[a.id]?.needsExplanation ? 0 : 1;
    const bNeeds = lessonStates[b.id]?.needsExplanation ? 0 : 1;
    if (aNeeds !== bNeeds) return aNeeds - bNeeds;
    // A lesson he already began comes before one he has not touched: starting
    // the next chapter while half of this one is open is how work gets lost.
    const aStarted = lessonStates[a.id]?.started ? 0 : 1;
    const bStarted = lessonStates[b.id]?.started ? 0 : 1;
    if (aStarted !== bStarted) return aStarted - bStarted;
    // Prerequisite gaps / earlier order outrank optional depth
    const aOpt = a.optionalDepth ? 1 : 0;
    const bOpt = b.optionalDepth ? 1 : 0;
    if (aOpt !== bOpt) return aOpt - bOpt;
    if (a.order !== b.order) return a.order - b.order;
    return (subjectOrder.get(a.subjectId) ?? 0) - (subjectOrder.get(b.subjectId) ?? 0);
  });

  // Prioritize subjects with exams within 14 days
  const urgentSubjects = new Set(
    exams
      .filter((e) => {
        if (!e.date || e.confidence < 60) return false;
        const diff = daysUntilExamDate(e.date, todayIso);
        return diff >= 0 && diff <= 14;
      })
      .map((e) => e.subjectId),
  );

  /* الترتيب بين المواد: اللي الطالب متأخر فيه أكتر، وبعده الأقرب امتحانًا.
     المقارنة القديمة كانت `a.order - b.order` على مستوى الدرس كله، فالدرس رقم
     ١ في مادة كان بياخد أول الخطة كلها ويدفن مادة تانية ليها دروس ناقصة أكتر.
     الأرقام هنا كلها من الحالة نفسها: عدد الدروس الباقية فعلًا لكل مادة، وأقرب
     امتحان ليها بتاريخ معروف. مادة ملها امتحان بتاريخ معروف مابتترتبش بيه —
     بتاخد آخر الترتيب في المعيار ده، مش رقم مخترع. */
  const remainingBySubject = new Map<string, number>();
  for (const lesson of allCandidateLessons) {
    remainingBySubject.set(lesson.subjectId, (remainingBySubject.get(lesson.subjectId) ?? 0) + 1);
  }
  const nearestExamDays = new Map<string, number>();
  for (const exam of exams) {
    if (!exam.date || exam.confidence < 60) continue;
    const diff = daysUntilExamDate(exam.date, todayIso);
    if (diff < 0) continue;
    nearestExamDays.set(exam.subjectId, Math.min(nearestExamDays.get(exam.subjectId) ?? Infinity, diff));
  }
  /* «متأخر» مش «لسه ما اتعملش»: اللي فات يومه واترحّل هو المتأخر فعلًا. */
  const overdueBySubject = new Map<string, number>();
  for (const node of params.carryOver ?? []) {
    overdueBySubject.set(node.subjectId, (overdueBySubject.get(node.subjectId) ?? 0) + 1);
  }
  const subjectRank = rankSubjectsByLateness({
    overdue: overdueBySubject,
    remaining: remainingBySubject,
    nearestExamDays,
    urgent: urgentSubjects,
    catalogIndex: subjectOrder,
  });
  allCandidateLessons.sort((a, b) => {
    const left = subjectRank.get(a.subjectId) ?? Number.MAX_SAFE_INTEGER;
    const right = subjectRank.get(b.subjectId) ?? Number.MAX_SAFE_INTEGER;
    if (left !== right) return left - right;
    /* جوه المادة نفسها: ترتيب المنهج زي ما هو. */
    return a.order - b.order;
  });

  if (process.env.PLAN_DEBUG) {
    const counts: Record<string, number> = {};
    for (const l of allCandidateLessons) counts[l.subjectId] = (counts[l.subjectId] ?? 0) + 1;
    console.log("candidates per subject:", JSON.stringify(counts));
  }

  // Group lessons that share a single high-coverage compressed review (never create 3 nodes when 1 review covers all 3)
  const scheduledGroups: Lesson[][] = [];
  const consumedLessonIds = new Set<string>();

  for (const lesson of allCandidateLessons) {
    if (consumedLessonIds.has(lesson.id)) continue;
    const st = lessonStates[lesson.id];
    const exposures = st?.exposures ?? 0;

    // Look for a multi-lesson compressed review if seen once before
    if (exposures >= 1) {
      const bundleReview = sources.find(
        (s) =>
          s.kind === "review" &&
          !s.locked &&
          s.coverageRatio >= 0.8 &&
          s.lessonIds.length > 1 &&
          s.lessonIds.includes(lesson.id),
      );
      if (bundleReview) {
        const bundleLessons = bundleReview.lessonIds
          .map((lid) => allCandidateLessons.find((x) => x.id === lid))
          .filter((x): x is Lesson => Boolean(x) && !consumedLessonIds.has(x!.id));
        if (bundleLessons.length > 1) {
          bundleLessons.forEach((bl) => consumedLessonIds.add(bl.id));
          scheduledGroups.push(bundleLessons);
          continue;
        }
      }
    }

    consumedLessonIds.add(lesson.id);
    scheduledGroups.push([lesson]);
  }

  // Convert groups to logical pre-split items via rules.ts
  interface RawPlannedItem {
    group: Lesson[];
    subjectId: string;
    subjectName: string;
    kind: PlanNode["kind"];
    title: string;
    minutes: number;
    reasonText: string;
    reasonRuleId: string;
    reasonSource: string;
    confidence: number;
    sourceId: string | null;
    status: PlanNode["status"];
    optionalDepth: boolean;
    pinnedDate?: string;
    comparison?: Comparison;
    prerequisiteLessonId?: string | null;
    prerequisiteLessonTitle?: string | null;
  }

  const comparisons: Record<string, Comparison> = {};
  const questionsNeeded: { nodeId: string; lessonId: string; subjectName: string }[] = [];
  const rawItems: RawPlannedItem[] = [];

  for (const group of scheduledGroups) {
    const primary = group[0];
    const subName = CATALOG_SUBJECTS.find((s) => s.id === primary.subjectId)?.nameAr ?? primary.subjectId;
    const res = selectBestSourceForLessons({
      lessons: group,
      student,
      allSources: sources,
      teachers: CATALOG_TEACHERS,
      lessonStates,
      exams,
      todayIso,
    });

    const nodeKind: PlanNode["kind"] =
      res.chosen?.kind === "review" ? "review" : "lesson";

    const title =
      group.length > 1
        ? `مراجعة ${primary.chapterTitle} (${formatLessonsCountAr(group.length)})`
        : primary.titleAr;

    const status: PlanNode["status"] = res.needsExplanationQuestion
      ? "needs_explanation"
      : "upcoming";

    rawItems.push({
      group,
      subjectId: primary.subjectId,
      subjectName: subName,
      kind: nodeKind,
      title: assertCalmEgyptianCopy(title),
      // A captured lecture with no reported duration is not a zero-minute task.
      minutes: res.chosen && res.chosen.durationKnown !== false ? res.chosen.actualDurationMin : 30,
      reasonText: assertCalmEgyptianCopy(res.reasonText),
      reasonRuleId: res.reasonRuleId,
      reasonSource: res.reasonSource,
      confidence: res.confidence,
      sourceId: res.chosen?.id ?? null,
      status,
      optionalDepth: group.every((l) => Boolean(l.optionalDepth)),
      pinnedDate: existingPinnedDates[primary.id],
      comparison: res.comparison,
    });
  }

  if (process.env.PLAN_DEBUG) {
    const counts: Record<string, number> = {};
    for (const it of rawItems) counts[it.subjectId] = (counts[it.subjectId] ?? 0) + 1;
    console.log("rawItems per subject:", JSON.stringify(counts), "windowCap", (thinForWindowDays ?? 7) * cap);
  }

  // Thin out optional depth BEFORE stacking when exam/window capacity requires it
  const windowDays = thinForWindowDays ?? 7;
  const totalWindowCap = windowDays * cap;
  let runningEst = rawItems.reduce((acc, it) => acc + it.minutes, 0);
  const droppedNodeTitles: string[] = [];

  const keptItems: RawPlannedItem[] = [];
  // Keep urgent/core items first; drop optionalDepth tail if over capacity
  for (let i = rawItems.length - 1; i >= 0; i--) {
    const it = rawItems[i];
    if (runningEst > totalWindowCap && it.optionalDepth && !urgentSubjects.has(it.subjectId)) {
      runningEst -= it.minutes;
      droppedNodeTitles.push(it.title);
    } else {
      keptItems.unshift(it);
    }
  }

  /* «ناقص من قبل»: a step whose curriculum predecessor is still uncovered says
     so on the step itself, so the board can name what is missing instead of
     offering work he cannot start cleanly. */
  for (const item of rawItems) {
    const missing = missingPrerequisite(item.group, lessonStates);
    item.prerequisiteLessonId = missing?.id ?? null;
    item.prerequisiteLessonTitle = missing?.titleAr ?? null;
  }

  /* «جديد + مراجعة»: the day keeps a share of its minutes for what was already
     covered. Reviews come from lessons he has met and finished a first pass on,
     the one he met longest ago first, and they are queued ahead of new ground so
     every day fills its review share before it takes more. */
  const dueForReview = (st: LessonProgressState): boolean => reviewDueOn(st, todayIso);
  const reviewNodes: PlanNode[] = [];
  const reviewTargetMin = studyStyle === "new_plus_review" ? Math.round((cap * reviewSharePct) / 100) : 0;
  if (studyStyle === "new_plus_review" && reviewSharePct > 0) {
    const lessonById = new Map<string, Lesson>([...CATALOG_LESSONS, ...branchLessons].map((l) => [l.id, l]));
    const reviewBudgetMin = Math.round((horizonDays * cap * reviewSharePct) / 100);
    const maxReviews = Math.max(1, Math.ceil(reviewBudgetMin / REVIEW_BLOCK_MIN));

    const candidates = Object.values(lessonStates)
      .filter((st): st is LessonProgressState => Boolean(st))
      .filter(dueForReview)
      .filter((st) => {
        const lesson = lessonById.get(st.lessonId);
        if (!lesson) return false;
        if (!enrolledSet.has(lesson.subjectId)) return false;
        if (excludedSubjects.has(lesson.subjectId)) return false;
        if (excluded.has(lesson.id)) return false;
        return true;
      })
      .sort((a, b) => String(a.lastExposureAt ?? "").localeCompare(String(b.lastExposureAt ?? "")))
      .slice(0, maxReviews);

    /* A lesson he has already met is reviewed, not taught again: its fresh copy
       leaves the queue and the review takes its place. */
    const reviewedLessonIds = new Set(candidates.map((st) => st.lessonId));
    for (let i = keptItems.length - 1; i >= 0; i -= 1) {
      if (keptItems[i].group.some((lesson) => reviewedLessonIds.has(lesson.id))) keptItems.splice(i, 1);
    }

    /* المراجعة اللي بتغطي كذا درس خطوة واحدة، مش خطوة لكل درس: نفس الأربعين
       دقيقة بيتفرج عليها مرة. المرشحين اللي وقع عليهم نفس مصدر المراجعة
       المتعددة بيتجمعوا في عقدة واحدة — وبشرط إن كل درس بيغطيه المصدر يكون
       منهم. لو المصدر بيغطي درس لسه ما اتعملش، أو درس واحد بس، أو التغطية
       أقل من ٨٠٪، مفيش دمج. */
    const resolved: { lesson: Lesson; res: ReturnType<typeof selectBestSourceForLessons> }[] = [];
    for (const st of candidates) {
      const lesson = lessonById.get(st.lessonId);
      if (!lesson) continue;
      const res = selectBestSourceForLessons({
        lessons: [lesson],
        student,
        allSources: sources,
        teachers: CATALOG_TEACHERS,
        lessonStates,
        exams,
        todayIso,
      });
      resolved.push({ lesson, res });
    }

    type ReviewGroup = { lessons: Lesson[]; res: ReturnType<typeof selectBestSourceForLessons>; sourceId: string | null };
    const grouped: ReviewGroup[] = [];
    const bySource = new Map<string, { lessons: Lesson[]; res: ReturnType<typeof selectBestSourceForLessons> }>();
    for (const item of resolved) {
      const chosen = item.res.chosen;
      const mergeable =
        Boolean(chosen) &&
        chosen!.kind === "review" &&
        chosen!.lessonIds.length > 1 &&
        chosen!.coverageRatio >= 0.8;
      if (!mergeable) {
        grouped.push({ lessons: [item.lesson], res: item.res, sourceId: null });
        continue;
      }
      const key = chosen!.id;
      const existing = bySource.get(key);
      if (existing) {
        existing.lessons.push(item.lesson);
        continue;
      }
      const group = { lessons: [item.lesson], res: item.res };
      bySource.set(key, group);
      grouped.push({ ...group, sourceId: key });
    }

    /* الشرط الأخير قبل الدمج: المصدر ما بيغطيش درس برة المجموعة. */
    const reviewGroups: ReviewGroup[] = [];
    for (const group of grouped) {
      if (!group.sourceId) {
        reviewGroups.push(group);
        continue;
      }
      const source = sources.find((src) => src.id === group.sourceId);
      const merged = new Set(group.lessons.map((lesson) => lesson.id));
      const coversAll = (source?.lessonIds ?? []).every((id) => merged.has(id));
      if (coversAll && group.lessons.length > 1) {
        reviewGroups.push(group);
        continue;
      }
      for (const lesson of group.lessons) {
        reviewGroups.push({ lessons: [lesson], res: group.res, sourceId: null });
      }
    }

    for (const group of reviewGroups) {
      const lesson = group.lessons[0];
      const res = group.res;
      const bundled = group.lessons.length > 1;
      const nodeId = bundled ? `node_review_bundle_${group.sourceId}` : `node_review_${lesson.id}`;
      const chosenSource = res.chosen;
      if (res.comparison) comparisons[nodeId] = { ...res.comparison, nodeId };
      reviewNodes.push({
        id: nodeId,
        kind: "review",
        title: assertCalmEgyptianCopy(
          bundled ? `مراجعة ${lesson.chapterTitle} (${formatLessonsCountAr(group.lessons.length)})` : `مراجعة ${lesson.titleAr}`,
        ),
        subjectId: lesson.subjectId,
        subjectName: CATALOG_SUBJECTS.find((s) => s.id === lesson.subjectId)?.nameAr ?? lesson.subjectId,
        linkedLessonIds: group.lessons.map((entry) => entry.id),
        lessonLabels: group.lessons.map((entry) => entry.titleAr),
        estimatedMinutes:
          chosenSource && chosenSource.durationKnown !== false
            ? chosenSource.actualDurationMin
            : (lessonStates[lesson.id]?.reviewedAt ?? []).length === 0
              ? REVIEW_BLOCK_MIN
              : REVIEW_SECOND_MIN,
        dueDate: "",
        status: "upcoming",
        reason: assertCalmEgyptianCopy(res.reasonText),
        reasonRuleId: res.reasonRuleId,
        reasonSource: res.reasonSource,
        selectedSourceId: chosenSource?.id ?? null,
        comparison: res.comparison ? { ...res.comparison, nodeId } : undefined,
        source: chosenSource?.source ?? res.reasonSource,
        confidence: res.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: false,
        prerequisiteLessonId: null,
        prerequisiteLessonTitle: null,
      });
    }
  }

  // Split long nodes in TIME mode, preserve full items in TASK mode
  const finalNodesQueue: PlanNode[] = [];
  for (const item of keptItems) {
    const baseId = `node_${item.group.map((l) => l.id).join("_")}`;
    const lessonsLabels = item.group.map((l) => l.titleAr);
    /* اسم الوحدة من الكتالوج، مش اسم الدرس: الكارت كان بيكتب «الوحدة:» وتحتها
       عنوان الدرس، فالوحدة والدرس كانوا نفس الكلمة. */
    const unitName =
      CATALOG_LESSONS.find((l) => l.id === item.group[0]?.id)?.chapterTitle ?? null;
    const chosenSource = item.sourceId ? sources.find((s) => s.id === item.sourceId) ?? null : null;

    if (mode === "time" && item.minutes > cap) {
      const part1Min = cap;
      const part2Min = Math.max(10, item.minutes - cap);
      const id1 = `${baseId}_p1`;
      const id2 = `${baseId}_p2`;

      if (item.comparison) {
        comparisons[id1] = { ...item.comparison, nodeId: id1 };
        comparisons[id2] = { ...item.comparison, nodeId: id2 };
      }
      finalNodesQueue.push({
        id: id1,
        kind: item.kind,
        title: `${item.title} — الجزء\u00A01`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        unitName,
        estimatedMinutes: part1Min,
        partIndex: 1,
        partTotal: 2,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id1 } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
      finalNodesQueue.push({
        id: id2,
        kind: item.kind,
        title: `${item.title} — الجزء\u00A02`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        unitName,
        estimatedMinutes: Math.min(maxAllowedDailyMin, part2Min),
        partIndex: 2,
        partTotal: 2,
        dueDate: item.pinnedDate ?? addDaysIso(todayIso, 1),
        status: item.status,
        reason: `${item.reasonText} (تكميل الجزء التاني في ميزانية يومك)`,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id2 } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
    } else {
      if (item.comparison) {
        comparisons[baseId] = { ...item.comparison, nodeId: baseId };
      }
      if (item.status === "needs_explanation") {
        questionsNeeded.push({
          nodeId: baseId,
          lessonId: item.group[0].id,
          subjectName: item.subjectName,
        });
      }
      finalNodesQueue.push({
        id: baseId,
        kind: item.kind,
        title: item.title,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        unitName,
        estimatedMinutes: item.minutes,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: baseId } : undefined,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth,
      });
    }
  }

  /* A prerequisite rides on the node it was computed for, so every row the
     client receives says which earlier lesson is still open, when one is. */
  const prerequisiteByLesson = new Map<string, { id: string | null; title: string | null }>();
  for (const item of keptItems) {
    prerequisiteByLesson.set(item.group[0].id, {
      id: item.prerequisiteLessonId ?? null,
      title: item.prerequisiteLessonTitle ?? null,
    });
  }
  for (const node of finalNodesQueue) {
    const primary = node.linkedLessonIds[0];
    const prereq = primary ? prerequisiteByLesson.get(primary) : undefined;
    node.prerequisiteLessonId = prereq?.id ?? null;
    node.prerequisiteLessonTitle = prereq?.title ?? null;
  }
  /* Reviews go ahead of new ground in the queue, so each day takes its review
     share first and fills the rest with the next new lesson. */
  finalNodesQueue.unshift(...reviewNodes);

  // Create 7–15 day horizon covering upcoming exams within 14 days and their 24h buffer days
  const days: PlanDay[] = [];
  for (let d = 0; d < horizonDays; d++) {
    const date = addDaysIso(todayIso, d);
    const examsOnDay = exams.filter((e) => e.date === date && e.confidence >= 60);
    const examsTomorrow = exams.filter((e) => e.date === addDaysIso(date, 1) && e.confidence >= 60);
    const isBuffer = examsTomorrow.length > 0 && d > 0;
    const nodes: PlanNode[] = d === 0 ? [...existingCompletedToday] : [];

    // Put buffer consolidation node before exam (0 new lectures in last 24h)
    if (isBuffer) {
      const targetExam = examsTomorrow[0];
      nodes.push({
        id: `node_buffer_${targetExam.id}_${date}`,
        kind: "buffer",
        title: `تثبيت خفيف قبل امتحان ${targetExam.subjectName}`,
        subjectId: targetExam.subjectId,
        subjectName: targetExam.subjectName,
        linkedLessonIds: targetExam.lessonIds,
        lessonLabels: targetExam.lessonIds
          .map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid)
          .slice(0, 3),
        estimatedMinutes: Math.min(30, cap),
        dueDate: date,
        status: "upcoming",
        reason: "آخر 24 ساعة قبل الامتحان للتثبيت بس، من غير أي شرح جديد",
        reasonRuleId: "RULE_24H_EXAM_FREEZE",
        reasonSource: targetExam.dateSource,
        selectedSourceId: null,
        source: targetExam.dateSource,
        confidence: targetExam.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });
    }

    // Add scheduled exam node markers on exam day
    for (const ex of examsOnDay) {
      nodes.push({
        id: `node_exam_${ex.id}`,
        kind: "exam",
        title: `امتحان ${ex.type === "monthly" ? "شهري" : "مقرر"}: ${ex.subjectName}`,
        subjectId: ex.subjectId,
        subjectName: ex.subjectName,
        linkedLessonIds: ex.lessonIds,
        lessonLabels: ex.lessonIds
          .map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid)
          .slice(0, 3),
        estimatedMinutes: Math.min(45, cap),
        dueDate: date,
        status: "upcoming",
        reason: ex.confirmed
          ? `امتحان مؤكد من: ${ex.dateSource}`
          : `امتحان متوقع (${ex.dateLabel}) — المصدر: ${ex.dateSource}`,
        reasonRuleId: "RULE_EXAM_MILESTONE",
        reasonSource: ex.dateSource,
        selectedSourceId: null,
        source: ex.dateSource,
        confidence: ex.confidence,
        created_at: new Date().toISOString(),
        version: nextVersion,
      });
    }

    days.push({
      date,
      dayLabel: formatDayLabelAr(date, todayIso),
      capMin: cap,
      loadMin: nodes.reduce((s, n) => s + n.estimatedMinutes, 0),
      /* هدف اليوم بعدد المهام جنب سقف الوقت: اللي يخلص الأول يوقف اليوم. */
      goalSteps: nodes.length,
      nodes,
      isBuffer,
      examIds: examsOnDay.map((e) => e.id),
      rest: isRestIso(date),
    });
  }

  /* Days that received work deferred from an earlier day carry a little more
     than their budget: the debt lands on the day, it is not quietly spread over
     a week the student never sees. */
  const deferredExtra = new Map<string, number>();

  /* الهدف اليومي: وتيرة الطالب اللي اختارها، ولو مش مختارة بنوزّع المنهج كله
     بالتساوي على أيام السنة المتاحة. السقف حد أقصى، والدين هو اللي يعدّيه. */
  const pendingMinutes = finalNodesQueue.reduce((sum, node) => sum + (node.estimatedMinutes || 0), 0);
  const examWindowDays = maxExamOffset >= 1 ? maxExamOffset + 1 : 0;
  const neededPerDay = examWindowDays > 0 ? Math.ceil(pendingMinutes / examWindowDays) : 0;
  const studyDaysLeftInYear = Math.max(1, countStudyDays(todayIso, yearEndIso, studyDaysPerWeek));
  const evenSpreadMin = Math.max(1, Math.ceil(pendingMinutes / studyDaysLeftInYear));
  /* الوتيرة المختارة سقف لليوم، والتوزيع المتساوي هو الهدف: منهج محتاج ٣٨
     دقيقة في اليوم مايتحطش ٦٠ عشان الطالب "يقدر" — كده السنة تخلص في مارس
     وتسيب أبريل ومايو فاضيين. ولو الامتحان قرب، الضغط بياخد الأولوية. */
  const paceCeiling = chosenDailyMin ?? maxAllowedDailyMin;
  const requiredPerStudyDay = Math.max(neededPerDay, evenSpreadMin);
  const dayBudget = Math.min(maxAllowedDailyMin, Math.max(1, Math.min(paceCeiling, requiredPerStudyDay)));


  // Place manually pinned items onto their exact days first (respecting student.rescheduled)
  const unpinned: PlanNode[] = [];
  for (const node of finalNodesQueue) {
    const lessonId = node.linkedLessonIds[0];
    const pinnedDate = existingPinnedDates[lessonId];
    if (pinnedDate) {
      const targetDay = days.find((d) => d.date === pinnedDate);
      // A pin holds a day, not a promise to overload it: an exam block or a day
      // that is already full is not a valid target, so the node goes back to the
      // allocator, which places it on the nearest day that actually fits.
      /* A day that missed its work carries it tomorrow, and it carries it even
         when tomorrow is already full: deferring it again is how a plan turns
         into a wish. The day may grow past its budget up to a hard ceiling of
         seven items, and the calendar marks it heavy so the student sees the
         debt instead of meeting it by surprise. */
      const roomOnDay = targetDay ? targetDay.loadMin + node.estimatedMinutes <= maxAllowedDailyMin : false;
      const belowCeiling = targetDay ? targetDay.nodes.length < 7 : false;
      const examOnDay = targetDay ? targetDay.examIds.length > 0 : false;
      if (targetDay && !targetDay.isBuffer && !examOnDay && (roomOnDay || belowCeiling)) {
        node.dueDate = targetDay.date;
        targetDay.nodes.push(node);
        targetDay.loadMin += node.estimatedMinutes;
        deferredExtra.set(targetDay.date, 60);
        continue;
      }
    }
    unpinned.push(node);
  }

  /* What the earlier days planned and did not finish. Today takes it first, up
     to the day's ceiling: a step that slipped is not pushed behind new ground,
     and a day that cannot hold all of it carries the rest to the next day that
     can. Nothing is dropped. */
  const carriedOpen = prepareCarryOver(carryOver, lessonStates, todayIso);
  const carriedIds = new Set(carriedOpen.map((node) => node.id));
  for (let i = unpinned.length - 1; i >= 0; i -= 1) {
    if (carriedIds.has(unpinned[i].id)) unpinned.splice(i, 1);
  }
  const carriedLater: PlanNode[] = [];
  const today = days[0];
  /* The 24h exam freeze outranks the debt: a subject with an exam today or
     tomorrow takes no new lesson, carried or fresh. */
  const frozenToday = (node: PlanNode) =>
    exams.some(
      (e) =>
        e.subjectId === node.subjectId &&
        e.confidence >= 60 &&
        today !== undefined &&
        (e.date === today.date || e.date === addDaysIso(today.date, 1)),
    );
  for (const node of carriedOpen) {
    const todayOpenSteps = today ? today.nodes.filter((n) => n.status !== "done").length : 99;
    const fitsToday =
      Boolean(today) &&
      !today!.isBuffer &&
      today!.examIds.length === 0 &&
      !frozenToday(node) &&
      todayOpenSteps < 7 &&
      today!.loadMin + node.estimatedMinutes <= Math.max(maxAllowedDailyMin, cap);
    if (today && fitsToday) {
      node.dueDate = today.date;
      today.nodes.push(node);
      today.loadMin += node.estimatedMinutes;
    } else {
      carriedLater.push(node);
    }
  }

  // The queue is interleaved by subject before it is placed, so consecutive days
  // rotate through the subjects in play instead of one subject taking the week.
  const orderedQueue = interleaveBySubject(
    unpinned,
    (subjectId) => (urgentSubjects.has(subjectId) ? 3 : 1),
    params.todayFocusLessonId
      ? CATALOG_LESSONS.find((l) => l.id === params.todayFocusLessonId)?.subjectId
      : undefined,
  );
  unpinned.length = 0;
  unpinned.push(...orderedQueue);
  /* Carried work that did not fit on today goes to the front of the queue: it is
     the oldest work in the plan, and it keeps the day it first slipped from. */
  unpinned.unshift(...carriedLater);
  if (process.env.PLAN_DEBUG) {
    console.log("focus:", params.todayFocusLessonId, "first three:", orderedQueue.slice(0, 3).map((n) => n.id).join(","));
    console.log("dropped:", droppedNodeTitles.length, JSON.stringify(droppedNodeTitles.slice(0, 8)));
  }

  // Homework goes on the day after today, before any further lesson: it has no
  // due date of its own, so nothing else would ever bring it forward.
  if (params.homework && params.homework.length > 0) {
    const ordered = [...params.homework].sort((a, b) => Number(a.entered) - Number(b.entered));
    const homeworkNodes: PlanNode[] = ordered.map((hw) => ({
      id: `node_hw_${hw.id}`,
      kind: "practice",
      title: `${hw.label} · ${hw.marks} درجة`,
      subjectId: "PROG_AI_G2_BAC",
      subjectName: "البرمجة والذكاء الاصطناعي",
      // A homework covers the lesson its lecture teaches, so completing it has
      // to move coverage. Without this link the first step of a new plan (an
      // outstanding homework) recorded minutes and no lesson, so the student
      // read "0 of 118" after finishing their first thing.
      linkedLessonIds: homeworkLessonLink(hw.id, "PROG_AI_G2_BAC"),
      lessonLabels: [hw.label],
      estimatedMinutes: 30,
      dueDate: "",
      status: "upcoming",
      reason: hw.entered
        ? `واجب مفتوح من برمجتهالك (${hw.marks} درجة) — مفيش له موعد تسليم`
        : `واجب من برمجتهالك (${hw.marks} درجة) — لسه ما اتعملش، وده أول واحد نبدأ بيه`,
      reasonRuleId: "RULE_HOMEWORK_OUTSTANDING",
      reasonSource: "برمجتهالك",
      selectedSourceId: null,
      source: "برمجتهالك",
      confidence: 90,
      created_at: new Date().toISOString(),
      version: nextVersion,
    } as PlanNode));
    // Only the never-entered one jumps the queue: it goes on the day after
    // today. The rest wait their turn behind the lessons rather than taking the
    // week, because a homework list is not the plan.
    const [first, ...rest] = homeworkNodes;
    if (first) unpinned.splice(Math.min(1, unpinned.length), 0, first);
    unpinned.push(...rest);
  }

  // Allocate unpinned nodes respecting:
  // - Task mode: max 1 study node per day (never stacked)
  // - Time mode: cap + <= 1.25x ceiling & max 3 new nodes/day & no two sources for same lesson on same day
  // - Never schedule new lecture inside 24h before an exam on that subject
  let cursor = 0;
  for (const node of unpinned) {
    let placed = false;
    for (let attempt = 0; attempt < days.length; attempt++) {
      const dayIdx = (cursor + attempt) % days.length;
      const day = days[dayIdx];
      if (dayIdx < cursor) continue; // keep chronological forward order

      // Check 24h exam freeze on this subject
      const nextDayHasExamForSubj = exams.some(
        (e) =>
          e.subjectId === node.subjectId &&
          e.confidence >= 60 &&
          (e.date === day.date || e.date === addDaysIso(day.date, 1)),
      );
      if (nextDayHasExamForSubj && node.kind === "lesson") continue;

      // Never two nodes touching the exact same primary lesson on the same day
      const sameLessonAlreadyOnDay = day.nodes.some(
        (existing) =>
          existing.kind !== "buffer" &&
          existing.linkedLessonIds.some((lid) => node.linkedLessonIds.includes(lid)),
      );
      if (sameLessonAlreadyOnDay) continue;

      const activeDayNewNodes = day.nodes.filter((n) => n.kind === "lesson" || n.kind === "review").length;
      // The day's minute budget holds in both modes. Task mode promises one task
      // a day, not a licence to stack a lesson on top of a 45-minute exam block:
      // a day that is already carrying an exam is full.
      const proposedLoad = day.loadMin + node.estimatedMinutes;
      const extra = deferredExtra.get(day.date) ?? 0;
      const hardCap = (day.nodes.filter((n) => n.status !== "done").length === 0
        ? Math.max(dayBudget, cap)
        : dayBudget) + extra;
      if (proposedLoad > hardCap) continue;
      /* يوم الراحة في وتيرة الطالب ماياخدش درس جديد. امتحان يومه بيفضل في
         مكانه، بس الشغل الجديد بيروح لأقرب يوم مذاكرة. */
      if (day.isBuffer || day.rest) continue;
      /* In «جديد + مراجعة» a day stops taking review once its review share is
         met, and spends the rest of its budget on new ground. */
      if (node.kind === "review" && reviewTargetMin > 0) {
        const reviewMinOnDay = day.nodes
          .filter((n) => n.kind === "review" && n.status !== "done")
          .reduce((sum, n) => sum + (n.estimatedMinutes ?? 0), 0);
        if (reviewMinOnDay >= reviewTargetMin) continue;
      }
      const lessonCap = extra > 0 ? Math.max(4, newStepCap) : newStepCap;
      if (mode === "task") {
        if (activeDayNewNodes >= 1) continue;
      } else if (activeDayNewNodes >= lessonCap) continue;

      node.dueDate = day.date;
      day.nodes.push(node);
      day.loadMin += node.estimatedMinutes;
      if (mode === "task") cursor = dayIdx + 1;
      placed = true;
      break;
    }

    // If unplaced inside 7-day window because of tight caps, place in next non-buffer day after tail
    if (!placed) {
      const tailIdx = days.findIndex(
        (d, idx) => idx >= cursor && !d.isBuffer && !d.rest && d.loadMin + node.estimatedMinutes <= dayBudget,
      );
      if (tailIdx >= 0) {
        node.dueDate = days[tailIdx].date;
        days[tailIdx].nodes.push(node);
        days[tailIdx].loadMin += node.estimatedMinutes;
      }
    }
  }

  /* مفيش درس من غير يوم. أي عقدة مالقيتش مكان جوه السنة بتاخد يوم بعد آخر
     يوم في الخطة، بدل ما تختفي من غير تاريخ. */
  const leftover = unpinned.filter((node) => !node.dueDate);
  if (leftover.length > 0) {
    let cursorDate = days[days.length - 1]?.date ?? todayIso;
    let guard = 0;
    for (const node of leftover) {
      do {
        cursorDate = addDaysIso(cursorDate, 1);
        guard += 1;
      } while (isRestIso(cursorDate) && guard < 200);
      if (guard >= 200) break;
      node.dueDate = cursorDate;
      const last = days[days.length - 1];
      if (last && last.date === cursorDate) {
        last.nodes.push(node);
        last.loadMin += node.estimatedMinutes;
      } else {
        days.push({
          date: cursorDate,
          dayLabel: formatDayLabelAr(cursorDate, todayIso),
          capMin: cap,
          loadMin: node.estimatedMinutes,
          goalSteps: 1,
          nodes: [node],
          isBuffer: false,
          examIds: [],
          rest: false,
        });
      }
    }
  }

  // Promote first non-done node on today (or earliest non-done node) to "active" unless overdue/needs_explanation
  let activeAssigned = false;
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.status === "done" || node.kind === "buffer" || node.kind === "exam") continue;
      if (!activeAssigned) {
        if (node.status !== "needs_explanation") {
          node.status = "active";
        }
        activeAssigned = true;
      } else if (node.status === "active") {
        node.status = "upcoming";
      }
    }
  }

  /* الطاقة = طول اليوم كمان، مش الطريقة بس. اليوم اللي طاقته معروفة بيتقصّر
     على سقفه، والكروت اللي مادخلتش بتتنقل لبكرة بسبب مسجّل — والطالب يشوفها. */
  const energyMap = params.energyByDate ?? {};
  const unscheduled: { id: string; title: string; minutes: number; fromDate: string }[] = [];
  /* النقل بيفضل جوه نافذة أقرب امتحان: يوم بعد الامتحان مش مكان لدين
     النهاردة، والبند اللي مفيش له مكان بيتقال للطالب بدل ما يتخبّى. */
  /* النقل مابيعدّيش بعد بكرة، سواء فيه امتحان بعيد أو لأ: دين النهاردة مش
     حاجة تُدفن بعد أسبوعين. اللي مش لاقي مكان في اليومين الجايين بيتقال
     للطالب باسمه بدل ما يتخبّى. */
  const spreadWindowEnd = addDaysIso(params.todayIso, 2);
  const capOf = (day: PlanDay) => {
    const energy = energyMap[day.date];
    return energy ? dayCapMinutes({ energy: energy as 1 | 2 | 3, capMin: day.capMin }) : day.capMin;
  };
  const relabel = (offset: number) =>
    offset === 1
      ? "اتنقلت لبكرة: طاقة النهاردة محدودة، فاليوم اتقصّر على وقته."
      : offset === 2
        ? "اتنقلت لبعد بكرة: طاقة النهاردة محدودة، والنهاردة وبكرة مليانين."
        : `اتنقلت لليوم اللي بعده بـ${offset} أيام: طاقة النهاردة محدودة والأيام اللي قبل كده مليانة.`;

  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    const dayCap = capOf(day);
    if (day.loadMin <= dayCap) {
      day.capMin = dayCap;
      continue;
    }
    const probe = day.nodes.map((node) => ({ ...node, estimateMin: node.estimatedMinutes }));
    const trimmed = trimDay(probe, dayCap);
    const keptIds = new Set(trimmed.kept.map((node) => node.id));
    const kept = day.nodes.filter((node) => keptIds.has(node.id));
    const moved = day.nodes.filter((node) => !keptIds.has(node.id));
    day.nodes = kept;
    day.capMin = dayCap;
    day.loadMin = kept.reduce((sum, node) => sum + (node.estimatedMinutes || 0), 0);

    /* الدين بيتوزّع، مايتراكمش. كل يوم جاي بياخد لحد سقفه بس، والباقي
       بيكمّل للي بعده — ويوم مستحيل مش بيتبني في سر الطالب. */
    for (const node of moved) {
      const minutes = node.estimatedMinutes || 0;
      let placed = false;
      for (let j = i + 1; j < days.length; j += 1) {
        const target = days[j];
        if (target.date > spreadWindowEnd) break;
        if (target.rest) continue;
        const targetCap = capOf(target);
        if (target.loadMin + minutes <= targetCap) {
          target.nodes = [
            { ...node, dueDate: target.date, reason: relabel(j - i), reasonRuleId: "RULE_ENERGY_TRIMMED" } as PlanNode,
            ...target.nodes,
          ];
          target.loadMin += minutes;
          placed = true;
          break;
        }
      }
      /* مفيش يوم فيه مكان لحد آخر الخطة: مش بنحطّ ٢٤٠ دقيقة على يوم سقفه
         ١٥٠، ومش بنخبّي الحاجة في آخر الخطة. البند بيخرج من الخطة ويتقال
         للطالب صريح — الصدق أرحم من يوم مستحيل. */
      if (!placed) {
        unscheduled.push({ id: node.id, title: node.title, minutes, fromDate: day.date });
      }
    }
  }

  /* One lesson, one place. A node whose lessons are all already recorded as
     finished is dropped from the plan: a lesson that is done must never come
     back tomorrow as fresh work, whatever route put it in the queue. */
  const orderedDays = orderDaysHardestFirst(dedupeDays(days));
  /* المراجعة المتعددة عقدة واحدة — على الخطة النهائية، قبل ما تتقرا. */
  mergeBundledReviews(orderedDays, sources);
  /* A prerequisite that the plan itself puts on an earlier day is not a gap. */
  stampPrerequisites(orderedDays, lessonStates);
  /* The window is stamped last, on the days as they will be read: a step's clock
     follows the order the student actually sees. */
  stampWindowSlots(orderedDays, studyWindow);
  /* سقف المراجعة آخر خطوة، على الأيام زي ما الطالب هيقراها: أي خطوة بعدها
     بتضيف عقد من غير ما تعرف السقف. */
  deferReviewsBeyondShare(orderedDays, reviewSharePct, cap);

  /* صفر درس برّه الخطة.
     بعد كل خطوات التوزيع والتقليم، أي درس لسه من غير عقدة بياخد مكانه في أقرب
     يوم مذاكرة فاضي، والأيام بتتوازن بالحمل. الدرس اللي مفيش له مكان خالص
     بيتحط على آخر يوم مذاكرة قبل الامتحان — الظهور متأخر أرحم من درس مضمون
     في الامتحان ومش في خطة الطالب. */
  const placedLessonIds = new Set<string>();
  for (const day of orderedDays) {
    for (const node of day.nodes) {
      placedLessonIds.add(node.id.replace(/^node_/, ""));
      for (const id of node.linkedLessonIds ?? []) placedLessonIds.add(id);
    }
  }
  /* عقدة تعليمية محتاجة مكان لو حتي درس واحد من دروسها مش في الخطة. عقدة
     مراجعة اتدمجت في باقة دروسها كلها موجودة، فهي مش ناقصة. */
  const orphans = unpinned.filter((node) => {
    const linked = node.linkedLessonIds ?? [];
    if (linked.length > 0) return !linked.every((id) => placedLessonIds.has(id));
    return !placedLessonIds.has(node.id.replace(/^node_/, ""));
  });
  if (orphans.length > 0) {
    /* التوزيع على طول السنة، مش على أول أيام بس: الترتيب بالحمل الأقل كان
       بيرمي كل الزيادة على أول أسبوع (١٠ بنود في ٧ أيام وأونبوردنج بيقول رقم
       تاني). بنختار كل يوم بنسبة موقعه في السنة. */
    const studyDays = orderedDays.filter((day) => !day.rest && !day.isBuffer && day.date <= yearEndIso);
    const room = studyDays.filter((day) => day.loadMin < maxAllowedDailyMin);
    const pool = room.length > 0 ? room : studyDays;
    for (let i = 0; i < orphans.length; i += 1) {
      const node = orphans[i];
      const at = Math.floor(((i + 0.5) * pool.length) / orphans.length);
      const day = pool[Math.min(pool.length - 1, Math.max(0, at))];
      if (!day) break;
      node.dueDate = day.date;
      day.nodes.push(node);
      day.loadMin += node.estimatedMinutes ?? 0;
      placedLessonIds.add(node.id.replace(/^node_/, ""));
    }
  }

  const carriedInPlan = orderedDays.flatMap((day) => day.nodes.filter((node) => Boolean(node.movedFrom)));
  const carryOverSummary: PlanCarryOver = {
    count: carriedInPlan.length,
    minutes: carriedInPlan.reduce((sum, node) => sum + (node.estimatedMinutes ?? 0), 0),
    nodeIds: carriedInPlan.map((node) => node.id),
    titles: carriedInPlan.slice(0, 6).map((node) => node.title),
    oldestMovedFrom:
      carriedInPlan
        .map((node) => String(node.movedFrom))
        .sort()
        .at(0) ?? null,
  };

  return {
    plan: {
      version: nextVersion,
      mode,
      generatedAt: new Date().toISOString(),
      days: orderedDays,
      carryOver: carryOverSummary,
      /* مادة ليها خطوة في الخطة مش فاضية، حتى لو مفيش ليها دروس في الكتالوج
         (العربي بيتخطط من فروعه، وفروعه ممكن تكون بلا موضع معروف). القايمة
         كانت بتتحسب من الكتالوج لوحده، فكانت بتقول «العربي فاضي» وفيه ٣ دروس
         عربي في الطابور. */
      emptySubjects: emptySubjectIds.filter(
        (subjectId) => !orderedDays.some((day) => day.nodes.some((node) => node.subjectId === subjectId)),
      ),
      energyUnscheduled: unscheduled,
      droppedNodeTitles,
    },
    comparisons,
    questionsNeeded,
  };
}

/**
 * ترتيب المواد في الخطة: اللي الطالب متأخر فيه أكتر، وبعده الأقرب امتحانًا.
 *
 * المقارنة القديمة كانت على `lesson.order` على مستوى الدرس، فالدرس رقم ١ في
 * مادة بياخد أول الخطة كلها ويدفن مادة تانية ليها دروس ناقصة أكتر. القاعدة هنا
 * من الحالة نفسها: عدد الدروس الباقية فعلًا لكل مادة، وأقرب امتحان ليها بتاريخ
 * معروف. مادة ملها امتحان بتاريخ معروف مابتترتبش بيه (بتاخد آخر الترتيب في
 * المعيار ده)، ومادة مش في الكتالوج بتاخد آخر الترتيب في معياره — مفيش رقم
 * مخترع ومفيش ترتيب ثابت بيدفن حد.
 *
 * المخرج: `subjectId → رقم الترتيب` (الأصغر الأول).
 */
export function rankSubjectsByLateness(input: {
  /** خطوات فات يومها واترحّلت — التعريف الحقيقي لـ«متأخر». */
  overdue: Map<string, number>;
  remaining: Map<string, number>;
  nearestExamDays: Map<string, number>;
  urgent: Set<string>;
  catalogIndex: Map<string, number>;
}): Map<string, number> {
  const ids = new Set<string>([
    ...input.overdue.keys(),
    ...input.remaining.keys(),
    ...input.urgent,
    ...input.catalogIndex.keys(),
  ]);
  const ranked = [...ids].sort((a, b) => {
    const urgentDiff = (input.urgent.has(a) ? 0 : 1) - (input.urgent.has(b) ? 0 : 1);
    if (urgentDiff !== 0) return urgentDiff;
    /* المترحّل قبل الباقي: درس فات يومه متأخر فعلًا، ودرس لسه ما اتعملش مش متأخر. */
    const overdueDiff = (input.overdue.get(b) ?? 0) - (input.overdue.get(a) ?? 0);
    if (overdueDiff !== 0) return overdueDiff;
    const remainingDiff = (input.remaining.get(b) ?? 0) - (input.remaining.get(a) ?? 0);
    if (remainingDiff !== 0) return remainingDiff;
    const examDiff =
      (input.nearestExamDays.get(a) ?? Number.MAX_SAFE_INTEGER) -
      (input.nearestExamDays.get(b) ?? Number.MAX_SAFE_INTEGER);
    if (examDiff !== 0) return examDiff;
    return (input.catalogIndex.get(a) ?? Number.MAX_SAFE_INTEGER) - (input.catalogIndex.get(b) ?? Number.MAX_SAFE_INTEGER);
  });
  return new Map(ranked.map((id, index) => [id, index]));
}

/** «محاضرة 6» in a platform homework id maps to the sixth lesson of the subject. */
function homeworkLessonLink(homeworkId: string, subjectId: string): string[] {
  const m = /_L(\d+)_/.exec(homeworkId);
  const lecture = m ? Number(m[1]) : NaN;
  if (!Number.isFinite(lecture) || lecture < 1) return [];
  const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subjectId && !l.coverageOnly).sort(
    (a, b) => a.order - b.order,
  );
  const lesson = lessons[lecture - 1];
  return lesson ? [lesson.id] : [];
}

/**
 * The steps an earlier day planned and did not finish, ready to be carried.
 *
 * A node is the same work as long as its lessons are the same, so a carried
 * node keeps its id and only moves day; the plan's own dedupe then drops the
 * fresh copy of that lesson instead of offering the same work twice. Work that
 * is now recorded as finished is dropped: a completion outranks a debt, and a
 * manual task or a homework is written back from its own list, so neither is
 * carried here.
 */
function prepareCarryOver(
  nodes: PlanNode[],
  lessonStates: Record<string, LessonProgressState>,
  todayIso?: string,
): PlanNode[] {
  const out: PlanNode[] = [];
  const seen = new Set<string>();
  const ordered = [...nodes].sort((a, b) =>
    String(a.movedFrom ?? a.dueDate ?? "").localeCompare(String(b.movedFrom ?? b.dueDate ?? "")),
  );
  for (const node of ordered) {
    if (node.kind === "buffer" || node.kind === "exam") continue;
    if (node.id.startsWith("node_manual_") || node.id.startsWith("node_hw_")) continue;
    if (seen.has(node.id)) continue;
    /* عقدة معاها يوم في المستقبل مش دين — دي مجدولة. المراجعة اللي اتأجلت
       كانت بترجع تاني يوم لبكرة من هنا: الـdueDate بتاعها المستقبلي كان
       بيتقري كأنه «فات يومه». اللي فات يومه فعلًا ليه dueDate في الماضي أو
       النهاردة، وهو اللي بيترحّل. */
    if (todayIso && node.dueDate && node.dueDate > todayIso) continue;
    const lessons = node.linkedLessonIds ?? [];
    if (lessons.length > 0 && lessons.every((id) => lessonStates[id]?.confirmedCompletion)) continue;
    const movedFrom = node.movedFrom ?? node.dueDate;
    if (!movedFrom) continue;
    seen.add(node.id);
    out.push({ ...structuredClone(node), status: "upcoming", movedFrom, dueDate: "" });
  }
  return out;
}

/**
 * Clears a prerequisite that the plan itself has already scheduled earlier.
 * What survives is the real gap: a predecessor no day holds and nothing has
 * covered, which is the only thing «ناقص من قبل» may name.
 */
function stampPrerequisites(days: PlanDay[], lessonStates: Record<string, LessonProgressState>): void {
  const firstDayOf = new Map<string, number>();
  days.forEach((day, index) => {
    for (const node of day.nodes) {
      for (const lessonId of node.linkedLessonIds ?? []) {
        if (!firstDayOf.has(lessonId)) firstDayOf.set(lessonId, index);
      }
    }
  });
  days.forEach((day, index) => {
    for (const node of day.nodes) {
      const prerequisiteId = node.prerequisiteLessonId ?? null;
      if (!prerequisiteId) continue;
      const st = lessonStates[prerequisiteId];
      const covered = Boolean(st && (st.confirmedCompletion || st.covered || (st.exposures ?? 0) >= 1));
      const placedOn = firstDayOf.get(prerequisiteId);
      if (covered || (placedOn !== undefined && placedOn < index)) {
        node.prerequisiteLessonId = null;
        node.prerequisiteLessonTitle = null;
      }
    }
  });
}

/**
 * Where each step starts inside the day's study window. The window is a real
 * boundary: a step that would run past its end gets no clock rather than a time
 * the student cannot keep, which is what makes a heavy day visible as heavy.
 */
function stampWindowSlots(days: PlanDay[], window: { startMin: number; endMin: number }): void {
  for (const day of days) {
    day.windowStartMin = window.startMin;
    day.windowEndMin = window.endMin;
    let offset = 0;
    for (const node of day.nodes) {
      const start = window.startMin + offset;
      node.plannedStartMin = start + (node.estimatedMinutes ?? 0) <= window.endMin ? start : null;
      offset += node.estimatedMinutes ?? 0;
    }
  }
}
