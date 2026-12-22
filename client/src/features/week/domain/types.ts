import type { NodeKind, NodeStatus } from "@core/types";
import type { EstimateStatus } from "@/sie/core/estimate";

export type WeekViewMode = "week" | "month";

export type TaskStatus = "done" | "upcoming" | "locked";

export type ExamAnchorStatus = "confirmed" | "estimated";

export type LectureLinkageState = "scheduledInWeek" | "linkedToCurriculum" | "unlinked";

export type SessionBadge = "جلسة ١" | "استكمال" | "مراجعة" | null;

export interface TaskResource {
  kind: "lecture" | "video" | "file";
  title: string;
  teacherName?: string | null;
}

export interface TaskMethodStep {
  id: string;
  order: number;
  label: string;
  hint: string;
  minutes: number;
  done: boolean;
}

export interface TaskMethodSummary {
  methodId: string;
  nameAr: string;
  whyAr: string;
  steps: TaskMethodStep[];
}

export interface TaskItem {
  id: string;
  rawTitle: string;
  normalizedTitle: string;
  title: string;
  sessionBadge: SessionBadge;
  subjectName: string;
  kind: NodeKind;
  status: TaskStatus;
  rawStatus: NodeStatus;
  estimateMin: number;
  estimateStatus: EstimateStatus;
  knownMinutes: number;
  formattedDuration: string | null;
  teacherName: string | null;
  sourceId: string | null;
  sourceLabel: string | null;
  platform: string | null;
  openedAt: string | null;
  lessonKey: string;
  lessonLabels: string[];
  unitName: string | null;
  skillTitles: string[];
  resources: TaskResource[];
  method: TaskMethodSummary | null;
  reasonText: string | null;
  prerequisiteLessonId: string | null;
  prerequisiteLessonTitle: string | null;
  movedFrom: string | null;
  started: boolean;
  startedPercent: number | null;
  dueDate: string;
}

export interface ExamAnchor {
  id: string;
  subjectName: string;
  title: string;
  dateIso: string | null;
  dateLabel: string;
  status: ExamAnchorStatus;
  daysLeft: number | null;
}

export interface DaySummary {
  totalTasks: number;
  doneTasks: number;
  upcomingTasks: number;
  lockedTasks: number;
  totalMinutes: number;
  doneMinutes: number;
  unknownDurationCount: number;
  formattedTasks: string;
  formattedDuration: string | null;
  text: string;
}

export interface DayBucket {
  date: string;
  weekday: string;
  weekdayShort: string;
  dayNumber: number;
  dayNumberAr: string;
  dayMonth: string;
  fullLabel: string;
  isToday: boolean;
  isPast: boolean;
  isEmpty: boolean;
  isBuffer: boolean;
  inMonth: boolean;
  tasks: TaskItem[];
  exams: ExamAnchor[];
  summary: DaySummary;
}

export interface LectureItem {
  id: string;
  rawLabel: string;
  normalizedTitle: string;
  title: string;
  sessionBadge: SessionBadge;
  subjectId: string;
  subjectName: string;
  teacherName: string;
  platform: string;
  watchState: "opened" | "completed" | "unknown";
  openedAt: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
  linkage: LectureLinkageState;
}

export interface LectureGroup {
  subjectId: string;
  subjectName: string;
  teacherNames: string[];
  lectures: LectureItem[];
  totalCount: number;
  scheduledInWeekCount: number;
  linkedToCurriculumCount: number;
  unlinkedCount: number;
}

export interface LectureArchiveSummary {
  groups: LectureGroup[];
  total: number;
  scheduledInWeek: number;
  linkedToCurriculum: number;
  unlinked: number;
  subtitleAr: string;
}

export interface DailyMomentumPoint {
  date: string;
  dayShort: string;
  estimatedMin: number;
  actualMin: number;
  isToday: boolean;
}

export type PaceRelation = "higher" | "steady" | "lower" | "starting";

export interface MomentumSummary {
  points: DailyMomentumPoint[];
  averageDailyMin: number;
  recent7Min: number;
  previous7Min: number;
  paceRelation: PaceRelation;
  comparisonTextAr: string;
}

export interface WeekSelectorOptions {
  /** Optional explicit inclusive ISO date range for cross-view parity checks. */
  range?: {
    startIso: string;
    endIso: string;
  };
}

interface PeriodViewModelBase {
  todayIso: string;
  selectedIso: string;
  periodStartIso: string;
  periodEndIso: string;
  periodLabelAr: string;
  isCurrentPeriod: boolean;
  days: DayBucket[];
  selectedDay: DayBucket;
  totalTasks: number;
  doneTasks: number;
  totalMinutes: number;
  doneMinutes: number;
  formattedTotalDuration: string | null;
  pulseSentenceAr: string;
  nearestExam: ExamAnchor | null;
  upcomingExams: ExamAnchor[];
  momentum: MomentumSummary;
  lectureArchive: LectureArchiveSummary;
}

export interface WeekViewModel extends PeriodViewModelBase {
  mode: "week";
  hasArabicInWeek: boolean;
}

export interface MonthViewModel extends PeriodViewModelBase {
  mode: "month";
  year: number;
  month: number;
  matrix: DayBucket[][];
}
