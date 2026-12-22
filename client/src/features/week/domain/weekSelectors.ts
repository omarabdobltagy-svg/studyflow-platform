import type { CapturedLectureGroup, CoreBootstrapSnapshot } from "@core/types";
import { arDigits, arTitle, exactMinutesAr, formatArabicDateParts } from "@/sie/copy/ar";
import { num, tasksAr } from "@/sie/copy/format";
import { estimateStatusOf, knownMinutesOf } from "@/sie/core/estimate";
import { addDays, daysInMonth, isoOf, monthMatrix, weekOf } from "@/sie/screens/week/calendarGrid";
import type {
  DailyMomentumPoint,
  DayBucket,
  DaySummary,
  ExamAnchor,
  LectureArchiveSummary,
  LectureGroup,
  LectureItem,
  LectureLinkageState,
  MomentumSummary,
  MonthViewModel,
  PaceRelation,
  SessionBadge,
  TaskItem,
  TaskStatus,
  WeekSelectorOptions,
  WeekViewModel,
} from "./types";

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const SHORT_WEEKDAYS_BY_UTC_DAY = [
  "أحد",
  "اثنين",
  "ثلاثاء",
  "أربعاء",
  "خميس",
  "جمعة",
  "سبت",
] as const;

const SESSION_FIRST_BADGE: SessionBadge = "جلسة ١";

function isIsoDate(value: string | null | undefined): value is string {
  return typeof value === "string" && ISO_RE.test(value);
}

function shortWeekdayOf(iso: string): string {
  if (!isIsoDate(iso)) return "";
  const d = new Date(`${iso}T00:00:00Z`);
  return SHORT_WEEKDAYS_BY_UTC_DAY[d.getUTCDay()] ?? "";
}

function cleanDisplayTitle(raw: string): string {
  const stripped = raw.replace(/[\s،,—–-]+$/u, "").trim();
  return arTitle(stripped);
}

/**
 * Deterministic title normalization used for composite deduplication keys.
 * Strips Arabic diacritics/tatweel, unifies common spelling variants, and collapses spaces.
 */
export function normalizeTitle(raw: string): string {
  return raw
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/الوجب/g, "الواجب")
    .replace(/[\s،,—–-]+$/u, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isReviewLike(raw: string, kind?: string): boolean {
  if (kind === "review") return true;
  const norm = normalizeTitle(raw);
  return norm.includes("مراجعه") || norm.includes("review") || norm.includes("revision");
}

function enumerateIsoRange(startIso: string, endIso: string): string[] {
  const [from, to] = startIso <= endIso ? [startIso, endIso] : [endIso, startIso];
  const dates: string[] = [];
  let cursor = from;
  // Cap at 400 days to protect against malformed ranges.
  for (let guard = 0; guard < 400 && cursor <= to; guard += 1) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function sortIsoAscending(dates: readonly string[]): string[] {
  return [...dates].sort((a, b) => a.localeCompare(b));
}

function daysBetweenIso(fromIso: string, toIso: string): number | null {
  if (!isIsoDate(fromIso) || !isIsoDate(toIso)) return null;
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return null;
  return Math.round((toMs - fromMs) / 86400000);
}

function formatCompactDuration(minutes: number): string | null {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return exactMinutesAr(minutes);
}

function deriveTaskStatus(
  node: CoreBootstrapSnapshot["plan"]["days"][number]["nodes"][number],
): TaskStatus {
  if (node.status === "done") return "done";
  if (Boolean(node.prerequisiteLessonId) || Boolean(node.source?.locked)) return "locked";
  return "upcoming";
}

/**
 * Single deterministic day summary generator used by Week view, Month view,
 * and every day header. Guaranteed invariant order: `{tasksCount} · {formattedDuration}`.
 */
export function computeDaySummary(tasks: readonly TaskItem[]): DaySummary {
  let doneTasks = 0;
  let upcomingTasks = 0;
  let lockedTasks = 0;
  let totalMinutes = 0;
  let doneMinutes = 0;
  let unknownDurationCount = 0;

  for (const task of tasks) {
    if (task.status === "done") doneTasks += 1;
    else if (task.status === "locked") lockedTasks += 1;
    else upcomingTasks += 1;

    if (task.estimateStatus === "unknown" || task.knownMinutes <= 0) {
      unknownDurationCount += 1;
    } else {
      totalMinutes += task.knownMinutes;
      if (task.status === "done") doneMinutes += task.knownMinutes;
    }
  }

  const totalTasks = tasks.length;
  const formattedTasks = totalTasks > 0 ? tasksAr(totalTasks) : "يوم هادي";
  const formattedDuration = totalMinutes > 0 ? formatCompactDuration(totalMinutes) : null;

  const text =
    totalTasks === 0
      ? "يوم هادي"
      : formattedDuration
        ? `${formattedTasks} · ${formattedDuration}`
        : formattedTasks;

  return {
    totalTasks,
    doneTasks,
    upcomingTasks,
    lockedTasks,
    totalMinutes,
    doneMinutes,
    unknownDurationCount,
    formattedTasks,
    formattedDuration,
    text,
  };
}

function buildExamAnchors(
  snapshot: CoreBootstrapSnapshot | null | undefined,
  todayIso: string,
): { all: ExamAnchor[]; byId: Map<string, ExamAnchor>; byDate: Map<string, ExamAnchor[]> } {
  const all: ExamAnchor[] = [];
  const byId = new Map<string, ExamAnchor>();
  const byDate = new Map<string, ExamAnchor[]>();

  const rawExams = snapshot?.exams ?? [];
  for (const exam of rawExams) {
    const confirmed = exam.confirmed && exam.dateStatus === "confirmed" && Boolean(exam.dateIso);
    const daysLeft = exam.dateIso ? daysBetweenIso(todayIso, exam.dateIso) : null;
    const anchor: ExamAnchor = {
      id: exam.id,
      subjectName: arTitle(exam.subjectName),
      title: arTitle(
        exam.type === "final"
          ? `امتحان ${exam.subjectName}`
          : exam.type === "monthly"
            ? `اختبار شهري · ${exam.subjectName}`
            : `اختبار ${exam.subjectName}`,
      ),
      dateIso: isIsoDate(exam.dateIso) ? exam.dateIso : null,
      dateLabel: arTitle(exam.dateLabel),
      status: confirmed ? "confirmed" : "estimated",
      daysLeft,
    };
    all.push(anchor);
    byId.set(anchor.id, anchor);
    if (anchor.dateIso) {
      const list = byDate.get(anchor.dateIso) ?? [];
      list.push(anchor);
      byDate.set(anchor.dateIso, list);
    }
  }

  // Fallback to roadmap exams if snapshot.exams was empty
  if (all.length === 0 && snapshot?.roadmap?.exams?.length) {
    for (const exam of snapshot.roadmap.exams) {
      const confirmed = exam.confirmed && exam.confidence === "confirmed" && Boolean(exam.date);
      const dateIso = isIsoDate(exam.date) ? exam.date : null;
      const anchor: ExamAnchor = {
        id: exam.id,
        subjectName: arTitle(exam.subjectName),
        title: arTitle(exam.title),
        dateIso,
        dateLabel: arTitle(exam.dateLabel),
        status: confirmed ? "confirmed" : "estimated",
        daysLeft: dateIso ? daysBetweenIso(todayIso, dateIso) : exam.daysLeft,
      };
      all.push(anchor);
      byId.set(anchor.id, anchor);
      if (dateIso) {
        const list = byDate.get(dateIso) ?? [];
        list.push(anchor);
        byDate.set(dateIso, list);
      }
    }
  }

  all.sort((a, b) => {
    if (a.dateIso && b.dateIso) return a.dateIso.localeCompare(b.dateIso);
    if (a.dateIso) return -1;
    if (b.dateIso) return 1;
    return a.id.localeCompare(b.id);
  });

  return { all, byId, byDate };
}

function buildMomentumSummary(snapshot: CoreBootstrapSnapshot | null | undefined): MomentumSummary {
  const raw = snapshot?.progress?.daily14 ?? [];
  const points: DailyMomentumPoint[] = [...raw]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((point) => ({
      date: point.date,
      dayShort: point.dayShort || shortWeekdayOf(point.date),
      estimatedMin: Math.max(0, Math.round(point.estimatedMin ?? 0)),
      actualMin: Math.max(0, Math.round(point.actualMin ?? 0)),
      isToday: Boolean(point.isToday),
    }));

  const total14 = points.reduce((sum, p) => sum + p.actualMin, 0);
  const averageDailyMin = points.length > 0 ? Math.round(total14 / points.length) : 0;

  const recent7 = points.slice(-7);
  const previous7 = points.slice(0, Math.max(0, points.length - 7));
  const recent7Min = recent7.reduce((sum, p) => sum + p.actualMin, 0);
  const previous7Min = previous7.reduce((sum, p) => sum + p.actualMin, 0);

  let paceRelation: PaceRelation = "starting";
  if (recent7Min === 0 && previous7Min === 0) {
    paceRelation = "starting";
  } else if (previous7Min === 0 && recent7Min > 0) {
    paceRelation = "higher";
  } else {
    const ratio = recent7Min / Math.max(1, previous7Min);
    if (ratio >= 1.1) paceRelation = "higher";
    else if (ratio <= 0.85) paceRelation = "lower";
    else paceRelation = "steady";
  }

  const comparisonTextAr =
    averageDailyMin > 0
      ? `متوسطك اليومي ${num(averageDailyMin)} د`
      : "لسه مفيش دقايق متسجّلة في آخر ١٤ يوم";

  return {
    points,
    averageDailyMin,
    recent7Min,
    previous7Min,
    paceRelation,
    comparisonTextAr,
  };
}

function buildPulseSentence(
  totalTasks: number,
  doneTasks: number,
  paceRelation: PaceRelation,
  mode: "week" | "month",
): string {
  const scopeWord = mode === "month" ? "الشهر ده" : "الأسبوع ده";
  if (totalTasks === 0) {
    return mode === "month" ? "مفيش مهام متخططة في الشهر ده" : "مفيش مهام متخططة في الأسبوع ده";
  }
  if (doneTasks >= totalTasks) {
    return mode === "month"
      ? `قفّلت كل مهام الشهر (${tasksAr(doneTasks)})`
      : `قفّلت كل مهام الأسبوع (${tasksAr(doneTasks)})`;
  }
  const paceTail =
    paceRelation === "higher"
      ? "إيقاعك أعلى من الأسبوع اللي فات"
      : paceRelation === "lower"
        ? "وتيرة أهدى من الأسبوع اللي فات"
        : paceRelation === "steady"
          ? "إيقاعك ثابت على وتيرتك"
          : `لسه بتبدأ ${scopeWord}`;

  if (doneTasks === 0) {
    return `${tasksAr(totalTasks)} في ${scopeWord} · ${paceTail}`;
  }
  return `أنجزت ${num(doneTasks)} من ${tasksAr(totalTasks)} · ${paceTail}`;
}

function formatPeriodLabel(
  mode: "week" | "month",
  periodStartIso: string,
  periodEndIso: string,
  year: number,
  month: number,
): string {
  if (mode === "month") {
    const monthName = formatArabicDateParts(isoOf(year, month, 1))
      .dayMonth.replace(/^[٠-٩0-9]+\s+/, "");
    return `${monthName} ${arDigits(year)}`;
  }
  const from = formatArabicDateParts(periodStartIso).dayMonth;
  const to = formatArabicDateParts(periodEndIso).dayMonth;
  const dayOf = (dayMonth: string) => dayMonth.replace(/\s.*$/, "");
  const monthOf = (dayMonth: string) => dayMonth.replace(/^\S+\s+/, "");
  return monthOf(from) === monthOf(to)
    ? `${dayOf(from)} – ${dayOf(to)} ${monthOf(to)}`
    : `${from} – ${to}`;
}

function mapRawNodeToTaskItem(
  node: CoreBootstrapSnapshot["plan"]["days"][number]["nodes"][number],
  fallbackDate: string,
): TaskItem {
  const estimateStatus = estimateStatusOf(node);
  const knownMinutes = knownMinutesOf(node);
  const rawTitle = node.title ?? "";
  const lessonLabels = node.lessonLabels ?? [];
  const lessonKey =
    lessonLabels.length > 0
      ? normalizeTitle(lessonLabels[0])
      : normalizeTitle(node.unitName ?? node.subjectName);

  return {
    id: node.id,
    rawTitle,
    normalizedTitle: normalizeTitle(rawTitle),
    title: cleanDisplayTitle(rawTitle),
    sessionBadge: null,
    subjectName: arTitle(node.subjectName),
    kind: node.kind,
    status: deriveTaskStatus(node),
    rawStatus: node.status,
    estimateMin: node.estimateMin,
    estimateStatus,
    knownMinutes,
    formattedDuration: formatCompactDuration(knownMinutes),
    teacherName: node.source?.teacherName ? arTitle(node.source.teacherName) : null,
    sourceId: node.source?.id ?? null,
    sourceLabel: node.source?.label ? cleanDisplayTitle(node.source.label) : null,
    platform: node.source?.platform ?? null,
    openedAt: node.source?.openedAt ?? null,
    lessonKey,
    lessonLabels: lessonLabels.map((label) => arTitle(label)),
    unitName: node.unitName ? arTitle(node.unitName) : null,
    skillTitles: (node.skillTitles ?? []).map((title) => arTitle(title)),
    resources: (node.resources ?? []).map((res) => ({
      kind: res.kind,
      title: cleanDisplayTitle(res.title),
      teacherName: res.teacherName ? arTitle(res.teacherName) : null,
    })),
    method: node.method
      ? {
          methodId: node.method.methodId,
          nameAr: arTitle(node.method.nameAr),
          whyAr: arTitle(node.method.whyAr),
          steps: (node.method.steps ?? []).map((st) => ({
            id: st.id,
            order: st.order,
            label: arTitle(st.label),
            hint: st.hint ? arTitle(st.hint) : "",
            minutes: st.minutes,
            done: Boolean(st.done),
          })),
        }
      : null,
    reasonText: node.reason?.text ? arTitle(node.reason.text) : null,
    prerequisiteLessonId: node.prerequisiteLessonId ?? null,
    prerequisiteLessonTitle: node.prerequisiteLessonTitle ? arTitle(node.prerequisiteLessonTitle) : null,
    movedFrom: node.movedFrom ?? null,
    started: Boolean(node.started),
    startedPercent: node.startedPercent ?? null,
    dueDate: isIsoDate(node.dueDate) ? node.dueDate : fallbackDate,
  };
}

/**
 * Deduplicates repeated scheduled task titles across a period using composite key
 * (`lessonKey + normalizedTitle`), converting repeated appearances into session progression
 * («جلسة ١» / «استكمال» / «مراجعة») so 0 duplicate titles remain inside the period.
 */
function dedupePeriodTasks(buckets: DayBucket[]): DayBucket[] {
  const flat: { bucketIdx: number; taskIdx: number; task: TaskItem; compositeKey: string }[] = [];
  buckets.forEach((bucket, bucketIdx) => {
    bucket.tasks.forEach((task, taskIdx) => {
      const compositeKey = `${task.lessonKey}::${task.normalizedTitle}`;
      flat.push({ bucketIdx, taskIdx, task, compositeKey });
    });
  });

  const byComposite = new Map<string, typeof flat>();
  for (const entry of flat) {
    const list = byComposite.get(entry.compositeKey) ?? [];
    list.push(entry);
    byComposite.set(entry.compositeKey, list);
  }

  const nextTasksByBucket: TaskItem[][] = buckets.map((bucket) =>
    bucket.tasks.map((task) => ({ ...task })),
  );

  for (const entries of byComposite.values()) {
    if (entries.length <= 1) continue;
    entries.forEach((entry, index) => {
      const target = nextTasksByBucket[entry.bucketIdx][entry.taskIdx];
      const baseTitle = cleanDisplayTitle(target.rawTitle);
      if (index === 0) {
        target.sessionBadge = SESSION_FIRST_BADGE;
        target.title = `${baseTitle} — جلسة ${num(1)}`;
      } else if (isReviewLike(target.rawTitle, target.kind)) {
        target.sessionBadge = "مراجعة";
        target.title = index === 1 ? `${baseTitle} — مراجعة` : `${baseTitle} — مراجعة ${num(index)}`;
      } else {
        target.sessionBadge = "استكمال";
        target.title = index === 1 ? `${baseTitle} — استكمال` : `${baseTitle} — استكمال ${num(index)}`;
      }
    });
  }

  // Final guard: ensure 0 raw title collisions across distinct lessonKeys too.
  const byDisplay = new Map<string, { bucketIdx: number; taskIdx: number }[]>();
  nextTasksByBucket.forEach((tasks, bucketIdx) => {
    tasks.forEach((task, taskIdx) => {
      const norm = normalizeTitle(task.title);
      const list = byDisplay.get(norm) ?? [];
      list.push({ bucketIdx, taskIdx });
      byDisplay.set(norm, list);
    });
  });

  for (const entries of byDisplay.values()) {
    if (entries.length <= 1) continue;
    entries.forEach((pos, index) => {
      const target = nextTasksByBucket[pos.bucketIdx][pos.taskIdx];
      if (index === 0) {
        target.sessionBadge = target.sessionBadge ?? SESSION_FIRST_BADGE;
        target.title = `${target.title} — جلسة ${num(1)}`;
      } else {
        target.sessionBadge = target.sessionBadge ?? "استكمال";
        target.title = index === 1 ? `${target.title} — استكمال` : `${target.title} — استكمال ${num(index)}`;
      }
    });
  }

  return buckets.map((bucket, idx) => {
    const tasks = nextTasksByBucket[idx];
    return {
      ...bucket,
      tasks,
      isEmpty: tasks.length === 0,
      summary: computeDaySummary(tasks),
    };
  });
}

function buildPeriodBuckets(
  snapshot: CoreBootstrapSnapshot | null | undefined,
  targetDates: readonly string[],
  inMonthSet: ReadonlySet<string>,
  todayIso: string,
  examLookup: ReturnType<typeof buildExamAnchors>,
): DayBucket[] {
  const sortedDates = sortIsoAscending(targetDates);
  const planDayByDate = new Map(
    (snapshot?.plan?.days ?? []).map((day) => [day.date, day]),
  );

  const initialBuckets: DayBucket[] = sortedDates.map((date) => {
    const planDay = planDayByDate.get(date);
    const parts = formatArabicDateParts(date);
    const dayNumber = Number(date.slice(8, 10)) || 1;
    const tasks = (planDay?.nodes ?? []).map((node) => mapRawNodeToTaskItem(node, date));

    const examSet = new Map<string, ExamAnchor>();
    for (const examId of planDay?.examIds ?? []) {
      const found = examLookup.byId.get(examId);
      if (found) examSet.set(found.id, found);
    }
    for (const exam of examLookup.byDate.get(date) ?? []) {
      examSet.set(exam.id, exam);
    }

    return {
      date,
      weekday: parts.weekday,
      weekdayShort: shortWeekdayOf(date),
      dayNumber,
      dayNumberAr: arDigits(dayNumber),
      dayMonth: parts.dayMonth,
      fullLabel: parts.full,
      isToday: date === todayIso,
      isPast: isIsoDate(todayIso) ? date < todayIso : false,
      isEmpty: tasks.length === 0,
      isBuffer: Boolean(planDay?.isBuffer),
      inMonth: inMonthSet.has(date),
      tasks,
      exams: [...examSet.values()],
      summary: computeDaySummary(tasks),
    };
  });

  return dedupePeriodTasks(initialBuckets);
}

/**
 * Classifies captured teacher lectures into:
 * - `scheduledInWeek`: already represented in the active week's plan
 * - `linkedToCurriculum`: linked to a ministry curriculum lesson & ready to schedule
 * - `unlinked`: not yet tied to a curriculum lesson
 *
 * Also deduplicates repeated titles via composite key (`lessonId + normalizedTitle`)
 * and disambiguates generic raw platform labels so 0 duplicate titles appear.
 */
export function dedupeAndGroupLectures(
  capturedGroups: readonly CapturedLectureGroup[],
  scheduledWeekTasks: readonly TaskItem[] = [],
): LectureArchiveSummary {
  const scheduledSourceIds = new Set<string>();
  const scheduledLessonNorms = new Set<string>();
  const scheduledTitleNorms = new Set<string>();

  for (const task of scheduledWeekTasks) {
    if (task.sourceId) scheduledSourceIds.add(task.sourceId);
    if (task.sourceLabel) scheduledTitleNorms.add(normalizeTitle(task.sourceLabel));
    if (task.lessonKey) scheduledLessonNorms.add(task.lessonKey);
    for (const label of task.lessonLabels) {
      scheduledLessonNorms.add(normalizeTitle(label));
    }
  }

  type FlatLecture = LectureItem & { groupOrder: number; itemOrder: number; compositeKey: string };
  const flat: FlatLecture[] = [];

  capturedGroups.forEach((group, groupOrder) => {
    group.lectures.forEach((lecture, itemOrder) => {
      const normalized = normalizeTitle(lecture.label);
      const lessonNorm = lecture.lessonTitle ? normalizeTitle(lecture.lessonTitle) : null;

      let linkage: LectureLinkageState;
      if (
        scheduledSourceIds.has(lecture.id) ||
        scheduledTitleNorms.has(normalized) ||
        (lessonNorm !== null && scheduledLessonNorms.has(lessonNorm))
      ) {
        linkage = "scheduledInWeek";
      } else if (lecture.lessonId) {
        linkage = "linkedToCurriculum";
      } else {
        linkage = "unlinked";
      }

      const compositeKey = `${lecture.lessonId ?? "__unlinked__"}::${normalized}`;
      flat.push({
        id: lecture.id,
        rawLabel: lecture.label,
        normalizedTitle: normalized,
        title: cleanDisplayTitle(lecture.label),
        sessionBadge: null,
        subjectId: group.subjectId,
        subjectName: arTitle(group.subjectName),
        teacherName: arTitle(lecture.teacherName),
        platform: lecture.platform,
        watchState: lecture.watchState,
        openedAt: lecture.openedAt,
        lessonId: lecture.lessonId,
        lessonTitle: lecture.lessonTitle ? arTitle(lecture.lessonTitle) : null,
        linkage,
        groupOrder,
        itemOrder,
        compositeKey,
      });
    });
  });

  // Pass 1: Composite key (`lessonId + normalizedTitle`) session progression
  const byComposite = new Map<string, FlatLecture[]>();
  for (const item of flat) {
    const list = byComposite.get(item.compositeKey) ?? [];
    list.push(item);
    byComposite.set(item.compositeKey, list);
  }

  for (const list of byComposite.values()) {
    if (list.length <= 1) continue;
    const ordered = [...list].sort((a, b) => {
      const dateA = a.openedAt ?? "9999-99-99";
      const dateB = b.openedAt ?? "9999-99-99";
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      return a.itemOrder - b.itemOrder;
    });
    ordered.forEach((item, index) => {
      const base = cleanDisplayTitle(item.rawLabel);
      if (index === 0) {
        item.sessionBadge = SESSION_FIRST_BADGE;
        item.title = `${base} — جلسة ${num(1)}`;
      } else if (isReviewLike(item.rawLabel)) {
        item.sessionBadge = "مراجعة";
        item.title = index === 1 ? `${base} — مراجعة` : `${base} — مراجعة ${num(index)}`;
      } else {
        item.sessionBadge = "استكمال";
        item.title = index === 1 ? `${base} — استكمال` : `${base} — استكمال ${num(index)}`;
      }
    });
  }

  // Pass 2: Cross-lesson raw platform label collision -> attach parent curriculum lesson title
  const byNormalizedDisplay = new Map<string, FlatLecture[]>();
  for (const item of flat) {
    const key = normalizeTitle(item.title);
    const list = byNormalizedDisplay.get(key) ?? [];
    list.push(item);
    byNormalizedDisplay.set(key, list);
  }

  for (const list of byNormalizedDisplay.values()) {
    if (list.length <= 1) continue;
    for (const item of list) {
      if (item.lessonTitle) {
        item.title = `${cleanDisplayTitle(item.lessonTitle)} — ${item.title}`;
      }
    }
  }

  // Pass 3: Absolute guarantee of 0 duplicate titles across the entire list
  const finalSeen = new Map<string, FlatLecture[]>();
  for (const item of flat) {
    const key = normalizeTitle(item.title);
    const list = finalSeen.get(key) ?? [];
    list.push(item);
    finalSeen.set(key, list);
  }

  for (const list of finalSeen.values()) {
    if (list.length <= 1) continue;
    list.forEach((item, index) => {
      if (index === 0) {
        item.sessionBadge = item.sessionBadge ?? SESSION_FIRST_BADGE;
        item.title = `${item.title} — جلسة ${num(1)}`;
      } else {
        item.sessionBadge = item.sessionBadge ?? "استكمال";
        item.title = index === 1 ? `${item.title} — استكمال` : `${item.title} — استكمال ${num(index)}`;
      }
    });
  }

  // Re-group in original subject order
  const groupsMap = new Map<string, LectureGroup>();
  for (const group of capturedGroups) {
    groupsMap.set(group.subjectId, {
      subjectId: group.subjectId,
      subjectName: arTitle(group.subjectName),
      teacherNames: group.teacherNames.map((name) => arTitle(name)),
      lectures: [],
      totalCount: 0,
      scheduledInWeekCount: 0,
      linkedToCurriculumCount: 0,
      unlinkedCount: 0,
    });
  }

  let scheduledInWeek = 0;
  let linkedToCurriculum = 0;
  let unlinked = 0;

  for (const item of flat) {
    const { groupOrder: _g, itemOrder: _i, compositeKey: _c, ...cleanItem } = item;
    const targetGroup = groupsMap.get(cleanItem.subjectId);
    if (!targetGroup) continue;
    targetGroup.lectures.push(cleanItem);
    targetGroup.totalCount += 1;
    if (cleanItem.linkage === "scheduledInWeek") {
      targetGroup.scheduledInWeekCount += 1;
      scheduledInWeek += 1;
    } else if (cleanItem.linkage === "linkedToCurriculum") {
      targetGroup.linkedToCurriculumCount += 1;
      linkedToCurriculum += 1;
    } else {
      targetGroup.unlinkedCount += 1;
      unlinked += 1;
    }
  }

  const total = scheduledInWeek + linkedToCurriculum + unlinked;
  const linkedTotal = scheduledInWeek + linkedToCurriculum;
  const subtitleParts: string[] = [];
  if (scheduledInWeek > 0) {
    subtitleParts.push(`${num(scheduledInWeek)} في جدول الأسبوع`);
  }
  if (linkedToCurriculum > 0) {
    subtitleParts.push(`${num(linkedToCurriculum)} مربوطة بدروسك`);
  } else if (linkedTotal > 0 && scheduledInWeek === 0) {
    subtitleParts.push(`${num(linkedTotal)} مربوطة بدروسك`);
  }
  subtitleParts.push(`${num(unlinked)} غير مصنّفة`);

  return {
    groups: [...groupsMap.values()],
    total,
    scheduledInWeek,
    linkedToCurriculum,
    unlinked,
    subtitleAr: subtitleParts.join(" · "),
  };
}

function sumBucketTotals(buckets: readonly DayBucket[]): {
  totalTasks: number;
  doneTasks: number;
  totalMinutes: number;
  doneMinutes: number;
} {
  let totalTasks = 0;
  let doneTasks = 0;
  let totalMinutes = 0;
  let doneMinutes = 0;
  for (const bucket of buckets) {
    totalTasks += bucket.summary.totalTasks;
    doneTasks += bucket.summary.doneTasks;
    totalMinutes += bucket.summary.totalMinutes;
    doneMinutes += bucket.summary.doneMinutes;
  }
  return { totalTasks, doneTasks, totalMinutes, doneMinutes };
}

function resolveAnchorDates(
  snapshot: CoreBootstrapSnapshot | null | undefined,
  selectedIso: string | null | undefined,
): { todayIso: string; anchorIso: string } {
  const todayIso = isIsoDate(snapshot?.todayIso)
    ? snapshot!.todayIso
    : isIsoDate(snapshot?.plan?.days?.[0]?.date)
      ? snapshot!.plan.days[0].date
      : "2026-12-22";
  const anchorIso = isIsoDate(selectedIso) ? selectedIso : todayIso;
  return { todayIso, anchorIso };
}

function pickUpcomingExams(allExams: readonly ExamAnchor[], todayIso: string): {
  nearestExam: ExamAnchor | null;
  upcomingExams: ExamAnchor[];
} {
  const upcoming = allExams.filter((exam) => !exam.dateIso || exam.dateIso >= todayIso);
  const pool = upcoming.length > 0 ? upcoming : [...allExams];
  return {
    nearestExam: pool[0] ?? null,
    upcomingExams: pool.slice(0, 4),
  };
}

export function buildWeekViewModel(
  snapshot: CoreBootstrapSnapshot | null | undefined,
  selectedIso?: string | null,
  options?: WeekSelectorOptions,
): WeekViewModel {
  const { todayIso, anchorIso } = resolveAnchorDates(snapshot, selectedIso);
  const targetDates = options?.range
    ? enumerateIsoRange(options.range.startIso, options.range.endIso)
    : weekOf(anchorIso);
  const inMonthSet = new Set(targetDates);
  const examLookup = buildExamAnchors(snapshot, todayIso);
  const days = buildPeriodBuckets(snapshot, targetDates, inMonthSet, todayIso, examLookup);

  const periodStartIso = days[0]?.date ?? anchorIso;
  const periodEndIso = days[days.length - 1]?.date ?? anchorIso;
  const totals = sumBucketTotals(days);
  const momentum = buildMomentumSummary(snapshot);
  const { nearestExam, upcomingExams } = pickUpcomingExams(examLookup.all, todayIso);
  const scheduledWeekTasks = days.flatMap((day) => day.tasks);
  const lectureArchive = dedupeAndGroupLectures(
    snapshot?.capturedLectures ?? [],
    scheduledWeekTasks,
  );

  const selectedDay = days.find((d) => d.date === anchorIso) ?? days[0];
  const hasArabicInWeek = scheduledWeekTasks.some((task) => task.subjectName.includes("العربية"));

  const [year, month] = anchorIso.split("-").map(Number);

  return {
    mode: "week",
    todayIso,
    selectedIso: selectedDay?.date ?? anchorIso,
    periodStartIso,
    periodEndIso,
    periodLabelAr: formatPeriodLabel("week", periodStartIso, periodEndIso, year, month),
    isCurrentPeriod: todayIso >= periodStartIso && todayIso <= periodEndIso,
    days,
    selectedDay,
    totalTasks: totals.totalTasks,
    doneTasks: totals.doneTasks,
    totalMinutes: totals.totalMinutes,
    doneMinutes: totals.doneMinutes,
    formattedTotalDuration: formatCompactDuration(totals.totalMinutes),
    pulseSentenceAr: buildPulseSentence(totals.totalTasks, totals.doneTasks, momentum.paceRelation, "week"),
    nearestExam,
    upcomingExams,
    momentum,
    lectureArchive,
    hasArabicInWeek,
  };
}

export function buildMonthViewModel(
  snapshot: CoreBootstrapSnapshot | null | undefined,
  selectedIso?: string | null,
  options?: WeekSelectorOptions,
): MonthViewModel {
  const { todayIso, anchorIso } = resolveAnchorDates(snapshot, selectedIso);
  const year = Number(anchorIso.slice(0, 4)) || Number(todayIso.slice(0, 4));
  const month = Number(anchorIso.slice(5, 7)) || Number(todayIso.slice(5, 7));
  const examLookup = buildExamAnchors(snapshot, todayIso);

  const rawMatrix = monthMatrix(year, month);
  const matrixFlatDates = rawMatrix.flat().map((cell) => cell.iso);
  const monthStartIso = isoOf(year, month, 1);
  const monthEndIso = isoOf(year, month, daysInMonth(year, month));

  let activeDates: string[];
  let inMonthSet: Set<string>;
  let days: DayBucket[];
  let matrix: DayBucket[][];

  if (options?.range) {
    activeDates = enumerateIsoRange(options.range.startIso, options.range.endIso);
    inMonthSet = new Set(activeDates);
    days = buildPeriodBuckets(snapshot, activeDates, inMonthSet, todayIso, examLookup);
    const matrixBuckets = buildPeriodBuckets(
      snapshot,
      matrixFlatDates,
      new Set(rawMatrix.flat().filter((c) => c.inMonth).map((c) => c.iso)),
      todayIso,
      examLookup,
    );
    matrix = [];
    for (let r = 0; r < 6; r += 1) matrix.push(matrixBuckets.slice(r * 7, r * 7 + 7));
  } else {
    activeDates = enumerateIsoRange(monthStartIso, monthEndIso);
    inMonthSet = new Set(activeDates);
    const matrixBuckets = buildPeriodBuckets(snapshot, matrixFlatDates, inMonthSet, todayIso, examLookup);
    // Compute in-month buckets from the same pipeline so totals match any exact range query
    days = buildPeriodBuckets(snapshot, activeDates, inMonthSet, todayIso, examLookup);
    const inMonthByDate = new Map(days.map((d) => [d.date, d]));
    const syncedMatrixBuckets = matrixBuckets.map((cell) => inMonthByDate.get(cell.date) ?? cell);
    matrix = [];
    for (let r = 0; r < 6; r += 1) matrix.push(syncedMatrixBuckets.slice(r * 7, r * 7 + 7));
  }

  const periodStartIso = days[0]?.date ?? monthStartIso;
  const periodEndIso = days[days.length - 1]?.date ?? monthEndIso;
  const totals = sumBucketTotals(days);
  const momentum = buildMomentumSummary(snapshot);
  const { nearestExam, upcomingExams } = pickUpcomingExams(examLookup.all, todayIso);

  // Classify captured lectures consistently against the selected week
  const selectedWeekDates = weekOf(anchorIso);
  const selectedWeekBuckets = buildPeriodBuckets(
    snapshot,
    selectedWeekDates,
    new Set(selectedWeekDates),
    todayIso,
    examLookup,
  );
  const lectureArchive = dedupeAndGroupLectures(
    snapshot?.capturedLectures ?? [],
    selectedWeekBuckets.flatMap((d) => d.tasks),
  );

  const selectedDay =
    days.find((d) => d.date === anchorIso) ??
    matrix.flat().find((d) => d.date === anchorIso) ??
    days[0];

  return {
    mode: "month",
    year,
    month,
    todayIso,
    selectedIso: selectedDay?.date ?? anchorIso,
    periodStartIso,
    periodEndIso,
    periodLabelAr: formatPeriodLabel("month", periodStartIso, periodEndIso, year, month),
    isCurrentPeriod: todayIso >= periodStartIso && todayIso <= periodEndIso,
    days,
    matrix,
    selectedDay,
    totalTasks: totals.totalTasks,
    doneTasks: totals.doneTasks,
    totalMinutes: totals.totalMinutes,
    doneMinutes: totals.doneMinutes,
    formattedTotalDuration: formatCompactDuration(totals.totalMinutes),
    pulseSentenceAr: buildPulseSentence(totals.totalTasks, totals.doneTasks, momentum.paceRelation, "month"),
    nearestExam,
    upcomingExams,
    momentum,
    lectureArchive,
  };
}
