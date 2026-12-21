import { arDigits } from "../../copy/ar";
import { g } from "../../copy/gender";
import {
  getSIECheckpointProgressBranches,
  getSIEElectiveGroups,
  getSIESubjectsForTrack,
  getSIETrack,
  getSIETracks,
  type SIESystemId,
} from "@shared/sie-catalog";
import { addCairoCalendarDays, getCairoDateKey } from "../../../lib/cairo-calendar-utils";

/**
 * The order Omar set: welcome → the details → the plan (the value) → the
 * account → completing the profile. Two of those are this flow's own steps:
 * 1 = النظام والسنة والشعبة والتخصص, 2 = الخطة والموضع. شاشة الحساب هي الخطوة
 * التالتة في الرحلة (`steps.ts`)، ومش خطوة جوه التدفق. Nothing here asks for a
 * name or a phone number: the account form owns those, and a field is asked
 * once.
 *
 * الرقم ده مكتوب مرة واحدة: `readDraft` بيحدد بيه آخر خطوة مسموحة،
 * و`StartFlow` بيحدد بيه آخر خطوة («احفظ خطتك»). كان مكتوب في الاتنين كرقم
 * سايب (٢)، وأي خطوة جديدة كانت هتتضاف في واحد وتتنسى في التاني.
 */
export const FLOW_LAST_STEP = 2;
export const FLOW_STORAGE_KEY = "sie:start:flow:v1";

export type FlowSystemId = SIESystemId | "OTHER";
export type GradeYearId = "G1" | "G2" | "G3";
export type LecturePart = "video" | "file" | "homework" | "external";
export type LectureState = { video: boolean; file: boolean; homework: boolean; external: boolean };

export type BranchStand = { lastReachedNodeId: string | null; gaps: string[] };

export type SubjectProgress = {
  unknown: boolean;
  lectures: Record<string, LectureState>;
  customTitle: string;
};

export type StartDraft = {
  step: number;
  /**
   * أين يقف في كل فرع: آخر درس وصله، والفجوات اللي عدّاها ولم يتقنها.
   * ده الموديل اللي الأونبوردنج بيسلّمه للمحرك — مفيش «وضع» ولا «متأخر».
   */
  branchStand: Record<string, BranchStand>;
  systemId: FlowSystemId | "";
  gradeYear: GradeYearId | "";
  trackId: string;
  trackText: string;
  electiveChoice: Record<string, string>;
  customSubjects: string[];
  /** The teacher each subject is actually studied with; empty means «بعدين». */
  teacherBySubject: Record<string, string>;
  /** How many days a week he studies, and how long a day he can hold. */
  studyDays: number;
  dayMinutes: number;
  progress: Record<string, SubjectProgress>;
  studentName: string;
  phone: string;
  guardianPhone: string;
  email: string;
};

export type FlowSubject = {
  key: string;
  name: string;
  core: boolean;
  catalogId: string | null;
  hasLessons: boolean;
};

export const SYSTEM_OPTIONS: Array<{ id: FlowSystemId; label: string; note: string }> = [
  { id: "EG_BACCALAUREATE", label: "البكالوريا المصرية", note: "مواد أساسية ومسار تخصصي" },
  { id: "EG_GENERAL_SECONDARY", label: "الثانوية العامة", note: "شعبة علمية أو أدبية" },
  { id: "OTHER", label: "نظام تاني", note: g("start.system.other_note") },
];

export const GRADE_YEARS: Array<{ id: GradeYearId; label: string }> = [
  { id: "G1", label: "أولى ثانوي" },
  { id: "G2", label: "تانية ثانوي" },
  { id: "G3", label: "تالتة ثانوي" },
];

export const PART_LABELS: Record<LecturePart, string> = {
  video: "فيديو الشرح",
  file: "ملف الشرح",
  homework: "الواجب",
  external: "خدتها من بره",
};

/** "خدتها من بره" covers the explanation, never the student's own homework. */
export const EXTERNAL_LABEL = "خدتها من بره";

export const PHONE_RE = /^01[0125]\d{8}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emptyLecture: LectureState = { video: false, file: false, homework: false, external: false };
export const emptyProgress: SubjectProgress = { unknown: false, lectures: {}, customTitle: "" };

export const emptyDraft: StartDraft = {
  step: 1,
  branchStand: {},
  systemId: "",
  gradeYear: "",
  trackId: "",
  trackText: "",
  electiveChoice: {},
  customSubjects: [],
  teacherBySubject: {},
  studyDays: 5,
  dayMinutes: 60,
  progress: {},
  studentName: "",
  phone: "",
  guardianPhone: "",
  email: "",
};

export function readDraft(): StartDraft {
  try {
    const raw = localStorage.getItem(FLOW_STORAGE_KEY);
    if (!raw) return emptyDraft;
    const parsed = JSON.parse(raw) as Partial<StartDraft>;
    return {
      ...emptyDraft,
      ...parsed,
      step: Math.min(Math.max(Number(parsed.step) || 1, 1), FLOW_LAST_STEP),
      branchStand: parsed.branchStand ?? {},
      electiveChoice: parsed.electiveChoice ?? {},
      customSubjects: parsed.customSubjects ?? [],
      teacherBySubject: parsed.teacherBySubject ?? {},
      studyDays: Number(parsed.studyDays) || 5,
      dayMinutes: Number(parsed.dayMinutes) || 60,
      progress: parsed.progress ?? {},
    };
  } catch {
    return emptyDraft;
  }
}

/* The tab that filled the draft in. localStorage alone cannot tell a visitor's
   own answers from the ones the last student on a shared phone left behind, so
   the proof is kept where it dies with the tab: sessionStorage. */
const FLOW_SESSION_KEY = "sie:start:flow:this-session:v1";

export function saveDraft(draft: StartDraft): void {
  try {
    localStorage.setItem(FLOW_STORAGE_KEY, JSON.stringify(draft));
    sessionStorage.setItem(FLOW_SESSION_KEY, "1");
  } catch {
    /* storage blocked or full: the flow still works for this session */
  }
}

/** True only when the draft on this device was filled in in this tab. */
export function draftIsFromThisSession(): boolean {
  try {
    return sessionStorage.getItem(FLOW_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(FLOW_STORAGE_KEY);
    sessionStorage.removeItem(FLOW_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function catalogTracks(systemId: FlowSystemId | "") {
  if (systemId !== "EG_BACCALAUREATE" && systemId !== "EG_GENERAL_SECONDARY") return [];
  return getSIETracks(systemId);
}

export function electiveGroupsFor(trackId: string) {
  return getSIEElectiveGroups(trackId);
}

/** The subjects the student actually studies, in catalog order then electives. */
export function resolveSubjects(draft: StartDraft): FlowSubject[] {
  if (draft.systemId === "OTHER") {
    return draft.customSubjects
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ key: name, name, core: false, catalogId: null, hasLessons: false }));
  }

  const track = draft.trackId ? getSIETrack(draft.trackId) : undefined;
  if (!track) return [];

  const required = getSIESubjectsForTrack(track.trackId).map((subject) => ({
    key: subject.subjectId,
    name: subject.nameAr,
    core: true,
    catalogId: subject.subjectId,
    hasLessons: getSIECheckpointProgressBranches(subject.subjectId).length > 0,
  }));

  const electives: FlowSubject[] = [];
  getSIEElectiveGroups(track.trackId).forEach((group, index) => {
    const chosen = draft.electiveChoice[String(index)];
    /* الشاشة بتكتب `id` والمادة بتتقرا بـ`subjectId` — بنطابق الاتنين عشان
       مادة التخصص ماتسقطش من الخطة. */
    const subject = group.find(
      (item) => item.subjectId === chosen || (item as unknown as { id?: string }).id === chosen,
    );
    if (!subject) return;
    electives.push({
      key: subject.subjectId,
      name: subject.nameAr,
      core: false,
      catalogId: subject.subjectId,
      hasLessons: getSIECheckpointProgressBranches(subject.subjectId).length > 0,
    });
  });

  return [...required, ...electives];
}

/**
 * A track that names an elective group expects exactly one of them: the
 * ministry structure is three core subjects plus the track's own specialization.
 * A student who leaves it unchosen studies a curriculum with a hole in it, so the
 * track step does not close without it.
 */
export function requiredElectiveGroups(draft: StartDraft): { id: string; nameAr: string }[][] {
  if (!draft.trackId) return [];
  return getSIEElectiveGroups(draft.trackId)
    .filter((group) => group.length > 1)
    .map((group) => group.map((subject) => ({ id: subject.subjectId, nameAr: subject.nameAr })));
}

/** The elective the track still expects and has not been given, if any. */
export function missingElectiveGroup(draft: StartDraft): { id: string; nameAr: string }[] | null {
  for (const group of requiredElectiveGroups(draft)) {
    const chosen = Object.values(draft.electiveChoice).some((id) => group.some((subject) => subject.id === id));
    if (!chosen) return group;
  }
  return null;
}

export function progressFor(draft: StartDraft, key: string): SubjectProgress {
  return draft.progress[key] ?? emptyProgress;
}

export function lectureStateOf(value: SubjectProgress, nodeId: string): LectureState {
  return value.lectures[nodeId] ?? emptyLecture;
}

export function touchedLectureIds(value: SubjectProgress): string[] {
  return Object.entries(value.lectures)
    .filter(([, state]) => state.video || state.file || state.homework)
    .map(([nodeId]) => nodeId);
}

export function isProgressAnswered(value: SubjectProgress, subject: FlowSubject): boolean {
  if (value.unknown) return true;
  if (subject.hasLessons) return touchedLectureIds(value).length > 0;
  return value.customTitle.trim().length > 0;
}

/** What is still missing on a step. Empty means the step is complete. */
export function stepIssues(draft: StartDraft, step: number): string[] {
  const issues: string[] = [];

  if (step === 1) {
    if (!draft.systemId) issues.push(g("start.issue.pick_system"));
    if (!draft.gradeYear) issues.push(g("start.issue.pick_year"));
    if (draft.systemId === "OTHER") {
      if (draft.trackText.trim().length < 2) issues.push(g("start.issue.type_track"));
    } else if (draft.systemId && !draft.trackId) {
      issues.push(g("start.issue.pick_branch"));
    } else if (draft.trackId && missingElectiveGroup(draft)) {
      issues.push(g("start.issue.pick_elective"));
    }
  }

  /* الخطوة ٢ هي الخطة نفسها، مفيش أسئلة فيها. «واقف فين» في إكمال الملف،
     وكل فرع فيها اختياري. */
  return issues;
}

/**
 * Arabic counted nouns: 1 takes the singular, 2 the dual, 3-10 the plural,
 * and 11+ goes back to the singular accusative.
 */
export function countPhrase(count: number, one: string, two: string, few: string, many: string): string {
  if (count === 1) return one;
  if (count === 2) return two;
  if (count >= 3 && count <= 10) return `${arDigits(count)} ${few}`;
  return `${arDigits(count)} ${many}`;
}

/** The noun form alone, for captions that already print the number above them. */
export function countNounForm(count: number, one: string, two: string, few: string, many: string): string {
  if (count === 1) return one;
  if (count === 2) return two;
  if (count >= 3 && count <= 10) return few;
  return many;
}

/** Where the student stands in a subject, read from the marks we inferred. */
export function frontierLecture(subject: FlowSubject, value: SubjectProgress) {
  const lectures = subjectLectures(subject);
  let found: { lecture: CatalogLecture; index: number } | null = null;
  // A plain loop, so the compiler can see that `found` is really assigned.
  for (let index = 0; index < lectures.length; index += 1) {
    const lecture = lectures[index];
    if (isLectureMarked(lectureStateOf(value, lecture.nodeId))) found = { lecture, index };
  }
  return found;
}

/**
 * One tap replaces the questionnaire: everything before the lecture is taken,
 * the lecture itself is taken without its homework, and anything after is
 * untouched. Corrections the student already made further ahead are kept.
 */
export function inferFromPosition(
  subject: FlowSubject,
  nodeId: string,
  previous: SubjectProgress,
): SubjectProgress {
  const lectures = subjectLectures(subject);
  const at = lectures.findIndex((lecture) => lecture.nodeId === nodeId);
  if (at < 0) return previous;
  const next: Record<string, LectureState> = {};
  lectures.forEach((lecture, index) => {
    if (index < at) next[lecture.nodeId] = { video: true, file: true, homework: true, external: false };
    else if (index === at) next[lecture.nodeId] = { video: true, file: true, homework: false, external: false };
    else if (previous.lectures[lecture.nodeId]?.external) next[lecture.nodeId] = { ...emptyLecture, external: true };
  });
  return { ...previous, unknown: false, lectures: next };
}

/** "خدت الدرس ده": covered outside the platform, homework still his. */
export function markTakenOutside(value: SubjectProgress, nodeId: string): SubjectProgress {
  const current = value.lectures[nodeId] ?? emptyLecture;
  const next: LectureState = current.external
    ? { ...emptyLecture }
    : { video: false, file: false, homework: false, external: true };
  const lectures = { ...value.lectures };
  if (next.external) lectures[nodeId] = next;
  else delete lectures[nodeId];
  return { ...value, unknown: false, lectures };
}

/** The one sentence the screen leads with. */
export function positionSentence(subject: FlowSubject, value: SubjectProgress): { headline: string; meta: string } | null {
  const branches = subjectBranches(subject);
  if (branches.length === 0) return null;
  const frontier = frontierLecture(subject, value);
  if (!frontier) return null;
  const branch = branches.find((item) => item.lectures.some((lecture) => lecture.nodeId === frontier.lecture.nodeId));
  const inBranch = branch ? branch.lectures.findIndex((lecture) => lecture.nodeId === frontier.lecture.nodeId) : 0;
  const remaining = branch ? branch.lectures.length - inBranch - 1 : 0;
  const headline = g("start.headline.standing", null, {
    label: frontier.lecture.lectureLabel,
    title: frontier.lecture.title,
  });
  const meta = remaining > 0
    ? `فاضل ${countPhrase(remaining, "محاضرة واحدة", "محاضرتين", "محاضرات", "محاضرة")} في ${branch?.branchTitle ?? subject.name}`
    : `دي آخر محاضرة في ${branch?.branchTitle ?? subject.name}`;
  return { headline, meta };
}

export type PlanItem = {
  id: string;
  dayKey: string;
  subjectKey: string;
  subjectName: string;
  lessonTitle: string;
  lectureLabel: string;
  kind: LecturePart | "next" | "start" | "external";
  title: string;
  minutes: number;
  priority: "high" | "medium";
  reason: string;
};

export type PlanDay = {
  key: string;
  weekday: string;
  dayMonth: string;
  isRest: boolean;
  items: PlanItem[];
};

export type WeekPlan = {
  days: PlanDay[];
  items: PlanItem[];
  subjectCount: number;
  totalMinutes: number;
  missingCount: number;
  paceNote: string;
  aheadSubjects: string[];
  behindSubjects: string[];
};

const WEEKDAYS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

function dayParts(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return {
    weekday: WEEKDAYS[date.getUTCDay()] ?? "",
    dayMonth: `${arDigits(date.getUTCDate())} ${MONTHS[date.getUTCMonth()] ?? ""}`,
    isFriday: date.getUTCDay() === 5,
  };
}

export type CatalogLecture = {
  nodeId: string;
  title: string;
  branchId: string;
  branchTitle: string;
  lectureLabel: string;
};

/** Every lecture of a subject in catalog order, with a stable lecture label. */
export function subjectLectures(subject: FlowSubject): CatalogLecture[] {
  if (!subject.catalogId) return [];
  const flat: CatalogLecture[] = [];
  for (const branch of getSIECheckpointProgressBranches(subject.catalogId)) {
    for (const choice of branch.choices) {
      flat.push({
        nodeId: choice.nodeId,
        title: choice.title,
        branchId: branch.branchId,
        branchTitle: branch.branchTitle,
        lectureLabel: `محاضرة ${flat.length + 1}`,
      });
    }
  }
  return flat;
}

export function subjectBranches(subject: FlowSubject) {
  return subjectLectures(subject).reduce<Array<{ branchId: string; branchTitle: string; lectures: CatalogLecture[] }>>(
    (groups, lecture) => {
      const group = groups.find((item) => item.branchId === lecture.branchId);
      if (group) group.lectures.push(lecture);
      else groups.push({ branchId: lecture.branchId, branchTitle: lecture.branchTitle, lectures: [lecture] });
      return groups;
    },
    [],
  );
}

export function missingParts(state: LectureState): LecturePart[] {
  const parts: LecturePart[] = [];
  if (!state.video && !state.external) parts.push("video");
  if (!state.file && !state.external) parts.push("file");
  if (!state.homework) parts.push("homework");
  return parts;
}

export function isLectureMarked(state: LectureState): boolean {
  return state.video || state.file || state.homework || state.external;
}

export type LectureStatus = {
  kind: "empty" | "on" | "ahead" | "behind";
  label: string;
  aheadCount: number;
  behindCount: number;
  missing: LecturePart[];
  reached: number;
  total: number;
};

const PART_NAMES: Record<LecturePart, string> = {
  video: "فيديو الشرح",
  file: "ملف الشرح",
  homework: "الواجب",
  external: "خدتها من بره",
};

export function missingPhrase(parts: LecturePart[]): string {
  if (parts.length === 0) return "";
  return `ناقصك ${parts.map((part) => PART_NAMES[part]).join(" و")}`;
}

/**
 * The platform reads the marks and names the state itself: on track, ahead of
 * the platform (lectures taken outside), or behind by a number of lectures.
 */
export function lecturesStatus(lectures: CatalogLecture[], value: SubjectProgress): LectureStatus {
  const states = lectures.map((lecture) => lectureStateOf(value, lecture.nodeId));
  const reachedIdx = states.reduce((last, state, index) => (isLectureMarked(state) ? index : last), -1);
  const reached = reachedIdx + 1;
  const aheadCount = states.filter((state) => state.external).length;
  const behindCount = states.slice(0, reached).filter((state) => missingParts(state).length > 0).length;
  const missing = Array.from(
    new Set(states.slice(0, reached).flatMap((state) => missingParts(state))),
  ) as LecturePart[];

  if (reached === 0) {
    return { kind: "empty", label: "لسه مبدئتش", aheadCount, behindCount, missing, reached, total: lectures.length };
  }
  if (aheadCount > 0) {
    return { kind: "ahead", label: "سابق المنصة", aheadCount, behindCount, missing, reached, total: lectures.length };
  }
  if (behindCount > 0) {
    return {
      kind: "behind",
      label:
        behindCount === 1
          ? missingPhrase(missing)
          : `متأخر ${countPhrase(behindCount, "محاضرة واحدة", "محاضرتين", "محاضرات", "محاضرة")}`,
      aheadCount,
      behindCount,
      missing,
      reached,
      total: lectures.length,
    };
  }
  return { kind: "on", label: "ماشي بالترتيب", aheadCount, behindCount, missing, reached, total: lectures.length };
}

/** Subject-level reading: the ahead branch is named, the gap is spelled out. */
export function subjectStatus(subject: FlowSubject, value: SubjectProgress): LectureStatus | null {
  const branches = subjectBranches(subject);
  if (branches.length === 0) return null;
  const readings = branches.map((branch) => ({
    branchTitle: branch.branchTitle,
    status: lecturesStatus(branch.lectures, value),
  }));
  const ahead = readings.find((item) => item.status.kind === "ahead");
  const behind = readings.find((item) => item.status.kind === "behind");
  const on = readings.find((item) => item.status.kind === "on");
  const empty = readings.every((item) => item.status.kind === "empty");

  if (empty) {
    return { kind: "empty", label: "لسه مبدئتش", aheadCount: 0, behindCount: 0, missing: [], reached: 0, total: 0 };
  }
  if (ahead) {
    const parts = Array.from(new Set(ahead.status.missing)) as LecturePart[];
    return {
      kind: "ahead",
      label: `سابق المنصة في ${ahead.branchTitle}${parts.length > 0 ? `، ${missingPhrase(parts)}` : ""}`,
      aheadCount: ahead.status.aheadCount,
      behindCount: ahead.status.behindCount,
      missing: parts,
      reached: ahead.status.reached,
      total: ahead.status.total,
    };
  }
  if (behind) {
    const label =
      behind.status.behindCount === 1
        ? behind.status.label
        : `${behind.status.label} في ${behind.branchTitle}`;
    return { ...behind.status, label };
  }
  return on ? on.status : readings[0].status;
}

const PART_MINUTES: Record<LecturePart | "next", number> = { video: 45, file: 20, homework: 30, external: 40, next: 50 };

/**
 * The week is built from what is missing, not from "the next lecture".
 * For every subject the touched lectures are read in catalog order: whatever
 * is unchecked in the most recent three lectures comes first, then the lecture
 * after the frontier. A student ahead of the platform does not get new platform
 * lectures pushed at him; his external revision takes that slot instead.
 */
export function buildWeekPlan(draft: StartDraft): WeekPlan {
  const today = getCairoDateKey(new Date());
  const dayKeys = Array.from({ length: 7 }, (_, index) => addCairoCalendarDays(today, index));
  const days: PlanDay[] = dayKeys.map((key) => {
    const parts = dayParts(key);
    return { key, weekday: parts.weekday, dayMonth: parts.dayMonth, isRest: parts.isFriday, items: [] };
  });

  const subjects = resolveSubjects(draft);
  const items: PlanItem[] = [];
  let missingCount = 0;

  subjects.forEach((subject) => {
    const value = progressFor(draft, subject.key);
    const lectures = subjectLectures(subject);

    if (lectures.length === 0) {
      const title = value.customTitle.trim()
        ? `اللي بعد «${value.customTitle.trim()}»`
        : `بداية ${subject.name} — أول محاضرة`;
      items.push({
        id: `${subject.key}-start`,
        dayKey: "",
        subjectKey: subject.key,
        subjectName: subject.name,
        lessonTitle: title,
        lectureLabel: "بداية",
        kind: "start",
        title,
        minutes: 45,
        priority: "high",
        reason: "مفيش فهرس للمادة، فالبداية من وصفك.",
      });
      return;
    }

    const touched = touchedLectureIds(value);
    const frontierIndex = lectures.reduce((last, lecture, index) => (touched.includes(lecture.nodeId) ? index : last), -1);

    // Every lecture he already reached that still has something missing, nearest
    // to his position first; the week holds at most six of them per subject.
    const backlog: PlanItem[] = [];
    const gapLectures = lectures
      .slice(0, frontierIndex + 1)
      .filter((lecture) => missingParts(lectureStateOf(value, lecture.nodeId)).length > 0)
      .slice(-3);
    for (const lecture of gapLectures) {
      if (backlog.length >= 6) break;
      const state = lectureStateOf(value, lecture.nodeId);
      for (const part of missingParts(state)) {
        if (backlog.length >= 6) break;
        backlog.push({
          id: `${subject.key}-${lecture.nodeId}-${part}`,
          dayKey: "",
          subjectKey: subject.key,
          subjectName: subject.name,
          lessonTitle: lecture.title,
          lectureLabel: lecture.lectureLabel,
          kind: part,
          title: `${PART_LABELS[part]} — ${lecture.title}`,
          minutes: PART_MINUTES[part],
          priority: "high",
          reason: g("start.missing_from_started", null, { label: lecture.lectureLabel }),
        });
      }
    }
    missingCount += backlog.length;
    items.push(...backlog);

    const nextLecture = lectures[frontierIndex + 1] ?? lectures[0];
    if (nextLecture) {
      items.push({
        id: `${subject.key}-${nextLecture.nodeId}-next`,
        dayKey: "",
        subjectKey: subject.key,
        subjectName: subject.name,
        lessonTitle: nextLecture.title,
        lectureLabel: nextLecture.lectureLabel,
        kind: "next",
        title: `${nextLecture.lectureLabel} — ${nextLecture.title}`,
        minutes: PART_MINUTES.next,
        priority: backlog.length > 0 ? "medium" : "high",
        reason: frontierIndex < 0 ? "بداية المادة من أول محاضرة." : `بعد ${lectures[frontierIndex].lectureLabel}.`,
      });
    }
  });

  const studyDays = days.filter((day) => !day.isRest);
  items.forEach((item, index) => {
    const day = studyDays[index % studyDays.length];
    item.dayKey = day.key;
    day.items.push(item);
  });

  const aheadSubjects: string[] = [];
  const behindSubjects: string[] = [];
  for (const subject of subjects) {
    const status = subjectStatus(subject, progressFor(draft, subject.key));
    if (!status) continue;
    if (status.kind === "ahead") aheadSubjects.push(subject.name);
    if (status.kind === "behind") behindSubjects.push(subject.name);
  }

  const paceNote =
    aheadSubjects.length > 0
      ? `سابق المنصة في ${aheadSubjects.join(" و")}: الخطة بتبدأ بالناقص اللي سايبه وراك.`
      : behindSubjects.length > 0
        ? `وراك نواقص في ${behindSubjects.join(" و")}: الخطة بتبدأ بيها قبل أي محاضرة جديدة.`
        : "ماشي بالترتيب: الناقص الأول، وبعده المحاضرة الجاية.";

  return {
    days,
    items,
    subjectCount: subjects.length,
    totalMinutes: items.reduce((total, item) => total + item.minutes, 0),
    missingCount,
    paceNote,
    aheadSubjects,
    behindSubjects,
  };
}

/**
 * Where the teacher has reached, always with its source.
 *
 * Source order: (a) the teacher's own announcement read from following, then
 * (b) the highest lecture the platform has open. When neither exists the screen
 * says so; a number is never invented.
 */
export function teacherFrontierSentence(subject: FlowSubject): string {
  const announced = teacherAnnouncedFrontier(subject);
  if (announced) return `المستر نزّل لحد ${announced}`;
  const open = platformOpenFrontier(subject);
  if (open) return `المنصة فاتحة لحد ${open}`;
  return "مفيش مصدر بيقول المستر وقف عند فين";
}

/** (a) A teacher announcement. No announcement feed is wired into this flow yet. */
function teacherAnnouncedFrontier(_subject: FlowSubject): string | null {
  return null;
}

/** (b) The highest lecture open on the platform. The catalog does not carry it yet. */
function platformOpenFrontier(_subject: FlowSubject): string | null {
  return null;
}
