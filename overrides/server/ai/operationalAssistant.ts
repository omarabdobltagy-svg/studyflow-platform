import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  aiApprovalProposals,
  aiPlans,
  studentActivityEvents,
  tasks,
} from "../../drizzle/schema";
import { getCalendarDaysBetween, getDateKeyInTimeZone } from "../../shared/date-time";
import { invokeLLM, invokeNvidiaLLM } from "../_core/llm";
import { getDb } from "../db";
import {
  buildStudentOperationalSnapshot,
  type StudentOperationalSnapshot,
} from "./contextManager";
import { executeOrchestratedWorkflow } from "./orchestrator";
import {
  runWithProviderPolicy,
  type AIProviderId,
} from "./providers";
import type { WorkflowStageRecord } from "./usageMonitor";

export type OperationalDiagnosticKind =
  | "schedule_conflict"
  | "overloaded_day"
  | "overdue_or_blocked"
  | "unmet_gate"
  | "missing_data";

export const OPERATIONAL_PROPOSAL_TYPES = [
  "reschedule_task",
  "reprioritize_task",
  "create_task",
  "update_task",
  "rebalance_day",
  "apply_plan_patch",
] as const;

export type OperationalProposalType = typeof OPERATIONAL_PROPOSAL_TYPES[number];
export type OperationalProposalStatus = "pending" | "approved" | "rejected" | "expired";

export const operationalProposalPayloadSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("reschedule_task"),
    taskId: z.number().int().positive(),
    dueAt: z.string().trim().min(8).max(64),
    reason: z.string().trim().max(400).optional(),
  }),
  z.object({
    kind: z.literal("reprioritize_task"),
    taskId: z.number().int().positive(),
    priority: z.enum(["low", "medium", "high"]),
    reason: z.string().trim().max(400).optional(),
  }),
  z.object({
    kind: z.literal("create_task"),
    title: z.string().trim().min(2).max(220),
    notes: z.string().trim().max(2_000).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    estimatedMinutes: z.number().int().min(5).max(480).optional(),
    dueAt: z.string().trim().min(8).max(64).optional(),
  }),
  z.object({
    kind: z.literal("update_task"),
    taskId: z.number().int().positive(),
    title: z.string().trim().min(2).max(220).optional(),
    notes: z.string().trim().max(2_000).nullable().optional(),
    category: z.string().trim().min(1).max(80).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    dueAt: z.string().trim().min(8).max(64).nullable().optional(),
    status: z.enum(["todo", "done"]).optional(),
    estimatedMinutes: z.number().int().min(5).max(480).nullable().optional(),
  }),
  z.object({
    kind: z.literal("rebalance_day"),
    fromDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    moves: z.array(z.object({
      taskId: z.number().int().positive(),
      dueAt: z.string().trim().min(8).max(64),
      priority: z.enum(["low", "medium", "high"]).optional(),
    })).min(1).max(20),
  }),
  z.object({
    kind: z.literal("apply_plan_patch"),
    planId: z.number().int().positive().optional(),
    title: z.string().trim().min(2).max(160).optional(),
    summaryAppend: z.string().trim().min(3).max(500).optional(),
    stepUpdates: z.array(z.object({
      index: z.number().int().nonnegative(),
      day: z.string().trim().max(60).optional(),
      priority: z.enum(["critical", "high", "medium", "low"]).optional(),
      scheduleState: z.enum(["scheduled", "deferred"]).optional(),
      dayIndex: z.number().int().positive().nullable().optional(),
      dateOffsetDays: z.number().int().nonnegative().nullable().optional(),
    })).max(30).optional(),
  }),
]);

export type OperationalProposalPayload = z.infer<typeof operationalProposalPayloadSchema>;

export type OperationalProposalDraft = {
  proposalType: OperationalProposalType;
  title: string;
  rationale: string;
  impactSummary: string;
  payload: OperationalProposalPayload;
};

export type OperationalDiagnosticItem = {
  id: string;
  kind: OperationalDiagnosticKind;
  severity: "high" | "medium" | "low";
  titleAr: string;
  detailAr: string;
  rationaleAr: string;
  suggestedActionLabelAr: string;
  subjectId?: string;
  taskIds?: number[];
  nodeIds?: string[];
  proposedChange?: OperationalProposalDraft;
};

export type OperationalDiagnosticsReport = {
  capturedAt: string;
  summaryAr: string;
  counts: Record<OperationalDiagnosticKind, number> & { total: number };
  items: OperationalDiagnosticItem[];
};

export type OperationalProposalRecord = {
  id: number;
  userId: number;
  conversationId: number | null;
  workflowRunId: number | null;
  proposalType: OperationalProposalType;
  title: string;
  rationale: string;
  impactSummary: string;
  payload: OperationalProposalPayload | Record<string, unknown>;
  status: OperationalProposalStatus;
  decidedAt: Date | null;
  executedResult: Record<string, unknown> | null;
  createdAt: Date;
};

export type CreateOperationalProposalInput = {
  conversationId?: number | null;
  workflowRunId?: number | null;
  proposalType: OperationalProposalType;
  title: string;
  rationale: string;
  impactSummary: string;
  payload: OperationalProposalPayload;
};

export type OperationalAssistantTurnInput = {
  userId: number;
  message: string;
  conversationId?: number | string | null;
  includeProposals?: boolean;
  preferZeroCost?: boolean;
  now?: Date;
};

export type OperationalAssistantTurnResult = {
  replyAr: string;
  providerUsed: AIProviderId;
  modelUsed: string;
  isDeterministicFallback: boolean;
  workflowRunId: number;
  workflowStatus: "completed" | "awaiting_approval" | "failed" | "blocked";
  stages: WorkflowStageRecord[];
  diagnostics: OperationalDiagnosticsReport;
  proposals: OperationalProposalRecord[];
  warnings: string[];
};

const DAY_NAMES_AR = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
];

function parseTimeToMinutes(hhmm: string): number {
  const [hh, mm] = hhmm.split(":").map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return -1;
  return hh * 60 + mm;
}

function addDaysToDateKey(dateKey: string, offsetDays: number): string {
  const base = new Date(`${dateKey}T12:00:00.000Z`);
  if (!Number.isFinite(base.getTime())) return dateKey;
  base.setUTCDate(base.getUTCDate() + offsetDays);
  return base.toISOString().slice(0, 10);
}

function toDueIsoFromDateKey(dateKey: string): string {
  return `${dateKey}T20:00:00.000Z`;
}

function parseDueDateOrThrow(raw: string): Date {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())
    ? toDueIsoFromDateKey(raw.trim())
    : raw.trim();
  const parsed = new Date(normalized);
  if (!Number.isFinite(parsed.getTime())) {
    throw new Error("تاريخ الاستحقاق المقترح غير صالح.");
  }
  return parsed;
}

function extractInsertId(result: unknown): number {
  if (Array.isArray(result) && result[0] && typeof result[0] === "object") {
    return Number((result[0] as { insertId?: unknown }).insertId ?? 0);
  }
  if (result && typeof result === "object" && "insertId" in result) {
    return Number((result as { insertId?: unknown }).insertId ?? 0);
  }
  return 0;
}

function parseJsonObjectSafe(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function rowToProposalRecord(
  row: typeof aiApprovalProposals.$inferSelect,
): OperationalProposalRecord {
  const rawPayload = parseJsonObjectSafe(row.payloadJson) ?? {};
  const validated = operationalProposalPayloadSchema.safeParse(rawPayload);
  return {
    id: row.id,
    userId: row.userId,
    conversationId: row.conversationId ?? null,
    workflowRunId: row.workflowRunId ?? null,
    proposalType: row.proposalType,
    title: row.title,
    rationale: row.rationale,
    impactSummary: row.impactSummary,
    payload: validated.success ? validated.data : rawPayload,
    status: row.status,
    decidedAt: row.decidedAt ?? null,
    executedResult: parseJsonObjectSafe(row.executedResultJson),
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(String(row.createdAt)),
  };
}

function stripLegacyInfraMentions(text: string): string {
  return text
    .replace(/\bRailway\b/gi, "بيئة التشغيل")
    .replace(/منصة\s*Railway/gi, "بيئة التشغيل")
    .trim();
}

function findLightestFutureDateKey(
  todayCairo: string,
  tasksByDate: Map<string, number>,
  excludedDates: Set<string>,
  startOffset = 1,
): string {
  let bestKey = addDaysToDateKey(todayCairo, startOffset);
  let bestCount = Number.POSITIVE_INFINITY;
  for (let offset = startOffset; offset <= startOffset + 10; offset += 1) {
    const candidate = addDaysToDateKey(todayCairo, offset);
    if (excludedDates.has(candidate)) continue;
    const count = tasksByDate.get(candidate) ?? 0;
    if (count < bestCount) {
      bestCount = count;
      bestKey = candidate;
      if (count === 0) break;
    }
  }
  return bestKey;
}

/**
 * Inspects a real StudentOperationalSnapshot and detects actionable operational
 * issues: schedule conflicts, overloaded days, overdue/blocked items, unmet
 * teacher pre-lecture gates, and missing exam scopes or unrecorded frontiers.
 */
export function diagnoseStudentOperations(
  snapshot: StudentOperationalSnapshot,
  options: { now?: Date } = {},
): OperationalDiagnosticsReport {
  const refDate = options.now ?? (snapshot.capturedAt ? new Date(snapshot.capturedAt) : new Date());
  const todayCairo = getDateKeyInTimeZone(
    Number.isFinite(refDate.getTime()) ? refDate : new Date(),
    "Africa/Cairo",
  );
  const items: OperationalDiagnosticItem[] = [];

  const tasksByDate = new Map<string, StudentOperationalSnapshot["openTasks"]>();
  for (const task of snapshot.openTasks) {
    if (!task.dueDateKey) continue;
    const bucket = tasksByDate.get(task.dueDateKey) ?? [];
    bucket.push(task);
    tasksByDate.set(task.dueDateKey, bucket);
  }
  const taskCountByDate = new Map<string, number>(
    [...tasksByDate.entries()].map(([k, list]) => [k, list.length]),
  );
  const examDatesSet = new Set(snapshot.upcomingExams.map(e => e.dateKey));

  // 1. schedule_conflict
  // 1a. Overlapping teacher weekly schedule slots on the same day within 60 minutes
  const slotsByDay = new Map<
    number,
    Array<{ subjectId: string; subjectName: string; startTime: string; mins: number }>
  >();
  for (const subject of snapshot.subjects) {
    for (const slot of subject.scheduleSlots) {
      const mins = parseTimeToMinutes(slot.startTime);
      if (mins < 0) continue;
      const list = slotsByDay.get(slot.dayOfWeek) ?? [];
      list.push({
        subjectId: subject.subjectId,
        subjectName: subject.nameAr,
        startTime: slot.startTime,
        mins,
      });
      slotsByDay.set(slot.dayOfWeek, list);
    }
  }

  for (const [dayOfWeek, daySlots] of slotsByDay.entries()) {
    const sorted = [...daySlots].sort((a, b) => a.mins - b.mins);
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 1; j < sorted.length; j += 1) {
        const first = sorted[i];
        const second = sorted[j];
        if (first.subjectId === second.subjectId) continue;
        if (Math.abs(second.mins - first.mins) < 60) {
          const dayLabel = DAY_NAMES_AR[dayOfWeek] ?? `يوم ${dayOfWeek}`;
          items.push({
            id: `conflict_slots_${dayOfWeek}_${first.subjectId}_${second.subjectId}`,
            kind: "schedule_conflict",
            severity: "high",
            titleAr: `تعارض زمني بين حصتي ${first.subjectName} و${second.subjectName} يوم ${dayLabel}`,
            detailAr: `تبدأ حصة ${first.subjectName} الساعة ${first.startTime} وتبدأ حصة ${second.subjectName} الساعة ${second.startTime} في اليوم نفسه (فاصل أقل من ساعة).`,
            rationaleAr:
              "لماذا نوصي بهذا؟ تداخل أو تقارب مواعيد حصتين في الوقت نفسه يمنع حضور كلتيهما في وقتها ويؤدي إلى تراكم فجوة فورية في إحداهما.",
            suggestedActionLabelAr: "مراجعة وتعديل موعد الحصة أو تأكيد التسجيل المسجل",
            subjectId: first.subjectId,
          });
        }
      }
    }
  }

  // 1b. Competing exams on the exact same date
  const examsByDate = new Map<string, StudentOperationalSnapshot["upcomingExams"]>();
  for (const exam of snapshot.upcomingExams) {
    const list = examsByDate.get(exam.dateKey) ?? [];
    list.push(exam);
    examsByDate.set(exam.dateKey, list);
  }
  for (const [dateKey, examsOnDate] of examsByDate.entries()) {
    if (examsOnDate.length > 1) {
      const names = examsOnDate.map(e => e.title).join(" و");
      items.push({
        id: `conflict_exams_${dateKey}`,
        kind: "schedule_conflict",
        severity: "high",
        titleAr: `تعارض مواعيد امتحانات في يوم ${dateKey}`,
        detailAr: `توجد ${examsOnDate.length} امتحانات مجدولة في التاريخ نفسه (${names}).`,
        rationaleAr:
          "لماذا نوصي بهذا؟ وجود أكثر من امتحان في يوم واحد يتطلب ترحيل المهام العادية من ذلك اليوم وتقديم نطاق المراجعة مبكرًا.",
        suggestedActionLabelAr: "إعادة توزيع المهام غير العاجلة بعيدًا عن يوم الامتحان",
      });
    }
  }

  // 1c. Tasks due on an upcoming exam day (competing deadlines)
  for (const [dateKey, examsOnDate] of examsByDate.entries()) {
    const daysUntil = getCalendarDaysBetween(todayCairo, dateKey);
    if (daysUntil < 0 || daysUntil > 14) continue;
    const tasksOnExamDay = (tasksByDate.get(dateKey) ?? []).filter(
      task => !examsOnDate.some(ex => ex.subjectId && task.matchedSubjectId === ex.subjectId),
    );
    if (tasksOnExamDay.length >= 2) {
      const targetDate = findLightestFutureDateKey(
        todayCairo,
        taskCountByDate,
        examDatesSet,
        Math.max(1, daysUntil + 1),
      );
      const moves = tasksOnExamDay.slice(0, 4).map(t => ({
        taskId: t.id,
        dueAt: toDueIsoFromDateKey(targetDate),
      }));
      items.push({
        id: `conflict_exam_tasks_${dateKey}`,
        kind: "schedule_conflict",
        severity: "high",
        titleAr: `تعارض مهام مع يوم امتحان ${examsOnDate[0].title} (${dateKey})`,
        detailAr: `توجد ${tasksOnExamDay.length} مهام من مواد أخرى مستحقة في يوم الامتحان نفسه (${dateKey}).`,
        rationaleAr:
          "لماذا نوصي بهذا؟ تركيز يوم الامتحان على موضوعات الامتحان وتخفيف المهام المتنافسة يقلل الضغط دون حذف أي مهمة.",
        suggestedActionLabelAr: `اقتراح ترحيل ${moves.length} مهام إلى يوم ${targetDate}`,
        taskIds: moves.map(m => m.taskId),
        proposedChange: {
          proposalType: "rebalance_day",
          title: `ترحيل مهام متعارضة مع امتحان ${examsOnDate[0].title}`,
          rationale:
            "لماذا نوصي بهذا؟ إبقاء المهام غير المرتبطة بالامتحان في اليوم نفسه يزاحم وقت الاستعداد للامتحان.",
          impactSummary: `سيتم نقل ${moves.length} مهام من ${dateKey} إلى ${targetDate} بعد موافقتك.`,
          payload: {
            kind: "rebalance_day",
            fromDateKey: dateKey,
            moves,
          },
        },
      });
    }
  }

  // 2. overloaded_day (>4 active tasks on a single day OR exceeding custom daily capacity)
  for (const [dateKey, dayTasks] of tasksByDate.entries()) {
    const explicitMinutes = dayTasks.reduce(
      (sum, t) => sum + (t.estimatedMinutes && t.estimatedMinutes > 0 ? t.estimatedMinutes : 0),
      0,
    );
    const exceedsTaskCount = dayTasks.length > 4;
    const exceedsCustomCapacity =
      snapshot.planningMode === "custom_capacity"
      && snapshot.customDailyMinutes !== null
      && snapshot.customDailyMinutes > 0
      && explicitMinutes > snapshot.customDailyMinutes;

    if (exceedsTaskCount || exceedsCustomCapacity) {
      const targetDate = findLightestFutureDateKey(
        todayCairo,
        taskCountByDate,
        new Set([...examDatesSet, dateKey]),
        1,
      );
      const priorityRank = (p: "high" | "medium" | "low") => (p === "high" ? 3 : p === "medium" ? 2 : 1);
      const movable = [...dayTasks]
        .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
        .slice(0, Math.max(1, dayTasks.length - 3));
      const moves = movable.map(t => ({
        taskId: t.id,
        dueAt: toDueIsoFromDateKey(targetDate),
      }));

      const loadDetail = exceedsCustomCapacity
        ? `مجموع الدقائق المقدرة (${explicitMinutes} دقيقة) يتجاوز السعة اليومية المحددة (${snapshot.customDailyMinutes} دقيقة) مع ${dayTasks.length} مهام في يوم ${dateKey}.`
        : `توجد ${dayTasks.length} مهام مفتوحة في يوم ${dateKey}، وهو ما يتجاوز الحد التشغيلي الموصى به (4 مهام يوميًا).`;

      items.push({
        id: `overloaded_${dateKey}`,
        kind: "overloaded_day",
        severity: "high",
        titleAr: `ضغط مهام مرتفع في يوم ${dateKey} (${dayTasks.length} مهام)`,
        detailAr: loadDetail,
        rationaleAr:
          "لماذا نوصي بهذا؟ تكديس أكثر من 4 مهام في يوم واحد يرفع احتمال التأجيل المتسلسل؛ توزيع الفائض على يوم أخف يحافظ على ثبات التنفيذ.",
        suggestedActionLabelAr: `اقتراح تخفيف يوم ${dateKey} بنقل ${moves.length} مهام إلى ${targetDate}`,
        taskIds: dayTasks.map(t => t.id),
        proposedChange: {
          proposalType: "rebalance_day",
          title: `إعادة توزيع ${moves.length} مهام من يوم ${dateKey} المزدحم`,
          rationale:
            "لماذا نوصي بهذا؟ تقليل الحمل الزائد من اليوم المزدحم مع الإبقاء على المهام الأعلى أولوية في موعدها.",
          impactSummary: `نقل ${moves.length} مهام أقل أولوية من ${dateKey} إلى ${targetDate} (بانتظار موافقتك).`,
          payload: {
            kind: "rebalance_day",
            fromDateKey: dateKey,
            moves,
          },
        },
      });
    }
  }

  // 3. overdue_or_blocked
  if (snapshot.overdueTasks.length > 0) {
    const overdueIds = snapshot.overdueTasks.map(t => t.id);
    const sampleTitles = snapshot.overdueTasks.slice(0, 3).map(t => `«${t.title}»`).join("، ");
    const proposedChange: OperationalProposalDraft =
      snapshot.overdueTasks.length === 1
        ? {
            proposalType: "reschedule_task",
            title: `إعادة جدولة المهمة المتأخرة: ${snapshot.overdueTasks[0].title}`.slice(0, 200),
            rationale:
              "لماذا نوصي بهذا؟ المهمة تجاوزت موعدها السابق؛ إعادة جدولتها إلى اليوم تعيد إدراجها في المسار دون فقدانها.",
            impactSummary: `تحديث موعد استحقاق المهمة رقم ${snapshot.overdueTasks[0].id} إلى ${todayCairo}.`,
            payload: {
              kind: "reschedule_task",
              taskId: snapshot.overdueTasks[0].id,
              dueAt: toDueIsoFromDateKey(todayCairo),
              reason: "معالجة مهمة متأخرة عن موعدها.",
            },
          }
        : {
            proposalType: "rebalance_day",
            title: `إعادة جدولة ${snapshot.overdueTasks.length} مهام متأخرة`,
            rationale:
              "لماذا نوصي بهذا؟ توزيع المهام المتأخرة تدريجيًا على الأيام القادمة يمنع تكديسها كلها في يوم واحد.",
            impactSummary: `إعادة جدولة ${Math.min(6, snapshot.overdueTasks.length)} مهام متأخرة بدءًا من ${todayCairo}.`,
            payload: {
              kind: "rebalance_day",
              moves: snapshot.overdueTasks.slice(0, 6).map((task, idx) => ({
                taskId: task.id,
                dueAt: toDueIsoFromDateKey(addDaysToDateKey(todayCairo, Math.floor(idx / 2))),
                priority: idx === 0 ? "high" : task.priority,
              })),
            },
          };

    items.push({
      id: `overdue_tasks_${snapshot.overdueTasks.length}`,
      kind: "overdue_or_blocked",
      severity: "high",
      titleAr: `توجد ${snapshot.overdueTasks.length} مهام متأخرة عن موعدها`,
      detailAr: `المهام المتأخرة قبل تاريخ اليوم (${todayCairo}): ${sampleTitles}${snapshot.overdueTasks.length > 3 ? ` وغيرها (${snapshot.overdueTasks.length - 3})` : ""}.`,
      rationaleAr:
        "لماذا نوصي بهذا؟ بقاء المهام المتأخرة دون تاريخ محدث يشوّه أولويات اليوم؛ إعادة جدولتها يوضّح ما يجب البدء به فورًا.",
      suggestedActionLabelAr: "اقتراح إعادة جدولة المهام المتأخرة",
      taskIds: overdueIds,
      proposedChange,
    });
  }

  for (const subject of snapshot.subjects) {
    for (const branch of subject.branches) {
      for (const lesson of branch.lessons) {
        if (!lesson.blocked && lesson.canonicalState !== "blocked") continue;
        items.push({
          id: `blocked_lesson_${subject.subjectId}_${lesson.nodeId}`,
          kind: "overdue_or_blocked",
          severity: "high",
          titleAr: `درس متوقف في ${subject.nameAr}: ${lesson.title}`,
          detailAr: `الدرس «${lesson.title}» (${branch.branchTitle}) مسجل بحالة متوقف${lesson.blockerReason ? `: ${lesson.blockerReason}` : ""}.`,
          rationaleAr:
            "لماذا نوصي بهذا؟ الدروس المتوقفة تعطل التقدم المتسلسل في الفرع؛ تسجيل خطوة محددة لمعالجة سبب التوقف يفتح المسار من جديد.",
          suggestedActionLabelAr: "إنشاء مهمة لمعالجة سبب توقف الدرس",
          subjectId: subject.subjectId,
          nodeIds: [lesson.nodeId],
          proposedChange: {
            proposalType: "create_task",
            title: `معالجة توقف درس ${lesson.title} (${subject.nameAr})`.slice(0, 200),
            rationale:
              "لماذا نوصي بهذا؟ توثيق خطوة عملية لإزالة العائق المسجل قبل الانتقال لدروس لاحقة في الفرع نفسه.",
            impactSummary: `إنشاء مهمة مفتوحة ذات أولوية عالية لمعالجة توقف «${lesson.title}».`,
            payload: {
              kind: "create_task",
              title: `معالجة توقف: ${lesson.title}`.slice(0, 220),
              notes: lesson.blockerReason
                ? `سبب التوقف المسجل: ${lesson.blockerReason}. راجع النقطة المتوقفة مع المدرس أو من المصدر.`
                : "راجع سبب توقف هذا الدرس مع المدرس أو من المصدر وحدّث حالته بعد الحل.",
              category: subject.nameAr,
              priority: "high",
              dueAt: toDueIsoFromDateKey(todayCairo),
            },
          },
        });
      }
    }
  }

  // 4. unmet_gate
  for (const subject of snapshot.subjects) {
    const gatedLessons = subject.branches.flatMap(branch =>
      branch.lessons.filter(
        lesson =>
          lesson.awaitingHomework
          || lesson.awaitingExam
          || lesson.canonicalState === "awaiting_homework"
          || lesson.canonicalState === "awaiting_exam",
      ),
    );

    for (const lesson of gatedLessons) {
      const isHomework = lesson.awaitingHomework || lesson.canonicalState === "awaiting_homework";
      const gateLabel = isHomework ? "واجب ما قبل المحاضرة" : "امتحان ما قبل المحاضرة";
      items.push({
        id: `unmet_gate_${subject.subjectId}_${lesson.nodeId}_${isHomework ? "hw" : "ex"}`,
        kind: "unmet_gate",
        severity: "high",
        titleAr: `متطلب ${gateLabel} غير مكتمل في ${subject.nameAr}`,
        detailAr: `الدرس «${lesson.title}» متوقف بانتظار ${gateLabel}${subject.teacherName ? ` لدى أ. ${subject.teacherName}` : ""}.`,
        rationaleAr:
          "لماذا نوصي بهذا؟ إتمام متطلب المدرس قبل المحاضرة شرط لازم قبل فتح الدرس التالي في المسار ولا يؤلف النظام أسئلة بديلة عنه.",
        suggestedActionLabelAr: `إنشاء مهمة لإتمام ${gateLabel}`,
        subjectId: subject.subjectId,
        nodeIds: [lesson.nodeId],
        proposedChange: {
          proposalType: "create_task",
          title: `${gateLabel} (${subject.nameAr}) — ${lesson.title}`.slice(0, 200),
          rationale:
            "لماذا نوصي بهذا؟ جدولة متطلب المدرس الفعلي قبل موعد المحاضرة يمنع تراكم بوابات الانتظار.",
          impactSummary: `إنشاء مهمة عاجلة لإتمام ${gateLabel} في ${subject.nameAr}.`,
          payload: {
            kind: "create_task",
            title: `${gateLabel} — ${subject.nameAr}: ${lesson.title}`.slice(0, 220),
            notes: `أتمم ${gateLabel} الذي حدده المدرس لهذا الدرس وسجّل إكماله في StudyFlow.`,
            category: `${subject.nameAr} · متطلب المدرس`.slice(0, 80),
            priority: "high",
            dueAt: toDueIsoFromDateKey(todayCairo),
          },
        },
      });
    }

    const hasIncompleteLessons = subject.branches.some(branch =>
      branch.lessons.some(
        l => l.canonicalState !== "completed" && l.canonicalState !== "confirmed_mastery",
      ),
    );
    if (gatedLessons.length === 0 && hasIncompleteLessons) {
      const hasOpenGateTask = snapshot.openTasks.some(
        t =>
          (t.matchedSubjectId === subject.subjectId || t.category.includes(subject.nameAr))
          && /واجب|امتحان|homework|exam|متطلب/i.test(`${t.title} ${t.category}`),
      );
      if (subject.homeworkRequiredBeforeNextLecture === "yes" && !hasOpenGateTask) {
        items.push({
          id: `unmet_gate_policy_${subject.subjectId}_hw`,
          kind: "unmet_gate",
          severity: "medium",
          titleAr: `تذكير ببوابة واجب ما قبل المحاضرة في ${subject.nameAr}`,
          detailAr: `سياسة ${subject.teacherName ? `أ. ${subject.teacherName}` : "المدرس"} في ${subject.nameAr} تشترط تسليم الواجب قبل المحاضرة القادمة ولا توجد مهمة واجب مفتوحة حاليًا.`,
          rationaleAr:
            "لماذا نوصي بهذا؟ وجود شرط واجب إلزامي قبل المحاضرة يستلزم متابعة تسليم واجب المدرس الفعلي قبل الحصة القادمة.",
          suggestedActionLabelAr: "إضافة مهمة متابعة واجب المدرس",
          subjectId: subject.subjectId,
          proposedChange: {
            proposalType: "create_task",
            title: `إتمام واجب المدرس قبل المحاضرة القادمة (${subject.nameAr})`.slice(0, 200),
            rationale:
              "لماذا نوصي بهذا؟ ضمان تنفيذ واجب المدرس المسجل كشرط قبل الحصة القادمة.",
            impactSummary: `إضافة مهمة مفتوحة لمتابعة واجب ${subject.nameAr}.`,
            payload: {
              kind: "create_task",
              title: `واجب ما قبل المحاضرة — ${subject.nameAr}`.slice(0, 220),
              notes: "نفّذ الواجب الذي حدده المدرس قبل موعد المحاضرة القادمة وسجّل إكماله.",
              category: `${subject.nameAr} · متطلب المدرس`.slice(0, 80),
              priority: "high",
              dueAt: toDueIsoFromDateKey(todayCairo),
            },
          },
        });
      }
      if (subject.preLectureExamRequired === "yes" && !hasOpenGateTask) {
        items.push({
          id: `unmet_gate_policy_${subject.subjectId}_ex`,
          kind: "unmet_gate",
          severity: "medium",
          titleAr: `تذكير بامتحان ما قبل المحاضرة في ${subject.nameAr}`,
          detailAr: `سياسة ${subject.teacherName ? `أ. ${subject.teacherName}` : "المدرس"} في ${subject.nameAr} تشترط تأدية امتحان قبل المحاضرة القادمة ولا توجد مهمة مسجلة له حاليًا.`,
          rationaleAr:
            "لماذا نوصي بهذا؟ الاستعداد للامتحان المسبق لدى المدرس شرط للدخول؛ تذكيرك به يحمي تسلسل حضورك.",
          suggestedActionLabelAr: "إضافة مهمة متابعة امتحان المدرس",
          subjectId: subject.subjectId,
          proposedChange: {
            proposalType: "create_task",
            title: `تأدية امتحان المدرس قبل المحاضرة (${subject.nameAr})`.slice(0, 200),
            rationale:
              "لماذا نوصي بهذا؟ تأكيد متابعة امتحان المدرس الفعلي قبل المحاضرة القادمة.",
            impactSummary: `إضافة مهمة مفتوحة لمتابعة امتحان ${subject.nameAr}.`,
            payload: {
              kind: "create_task",
              title: `امتحان ما قبل المحاضرة — ${subject.nameAr}`.slice(0, 220),
              notes: "أتمم الامتحان المحدد لدى المدرس قبل المحاضرة القادمة وسجّل نتيجته.",
              category: `${subject.nameAr} · متطلب المدرس`.slice(0, 80),
              priority: "high",
              dueAt: toDueIsoFromDateKey(todayCairo),
            },
          },
        });
      }
    }
  }

  // 5. missing_data
  if (snapshot.subjectIds.length === 0) {
    items.push({
      id: "missing_data_no_subjects",
      kind: "missing_data",
      severity: "high",
      titleAr: "لا توجد مواد دراسية محددة في ملف الطالب",
      detailAr: "لم يتم تسجيل مواد دراسية بعد في الملف؛ لذلك لا يمكن ربط التوصيات بفروع المنهج الرسمي.",
      rationaleAr:
        "لماذا نوصي بهذا؟ تحديد المواد والمدرسين ومواضع التقدم هو الأساس الحقيقي لبناء خطة تشغيلية دون تخمين.",
      suggestedActionLabelAr: "إكمال اختيار المواد من الملف الدراسي",
    });
  }

  for (const exam of snapshot.upcomingExams) {
    const daysUntil = getCalendarDaysBetween(todayCairo, exam.dateKey);
    if (daysUntil >= 0 && daysUntil <= 14 && !exam.scopeDefined) {
      items.push({
        id: `missing_exam_scope_${exam.subjectId ?? exam.title}_${exam.dateKey}`,
        kind: "missing_data",
        severity: daysUntil <= 3 ? "high" : "medium",
        titleAr: `نطاق امتحان ${exam.title} (${exam.dateKey}) غير محدد`,
        detailAr: `يفصلنا ${daysUntil} يومًا عن امتحان ${exam.title} بتاريخ ${exam.dateKey} ولم يُسجّل له نطاق الدروس الداخلة بعد.`,
        rationaleAr:
          "لماذا نوصي بهذا؟ StudyFlow لا يخترع محتوى الامتحان من موضع المدرس أو التقديرات؛ تسجيل النطاق الفعلي يتيح تقديم دروس الامتحان بدقة.",
        suggestedActionLabelAr: "إضافة مهمة لتحديد نطاق الامتحان",
        subjectId: exam.subjectId,
        proposedChange: {
          proposalType: "create_task",
          title: `تحديد نطاق امتحان ${exam.title} (${exam.dateKey})`.slice(0, 200),
          rationale:
            "لماذا نوصي بهذا؟ توثيق الدروس الداخلة في الامتحان يفعّل أولوية الاستعداد المستندة إلى بيانات مؤكدة.",
          impactSummary: `إنشاء مهمة سريعة لتسجيل نطاق امتحان ${exam.title}.`,
          payload: {
            kind: "create_task",
            title: `تسجيل نطاق امتحان ${exam.title} (${exam.dateKey})`.slice(0, 220),
            notes: "راجع إعلان المدرسة أو المدرس وسجّل الدروس الداخلة في شاشة نطاق الامتحان.",
            category: exam.title.slice(0, 80),
            priority: daysUntil <= 3 ? "high" : "medium",
            dueAt: toDueIsoFromDateKey(todayCairo),
          },
        },
      });
    }
  }

  for (const subject of snapshot.subjects) {
    const lessons = subject.branches.flatMap(branch => branch.lessons);
    if (lessons.length > 0 && lessons.every(lesson => lesson.legacyState === "not_recorded")) {
      items.push({
        id: `missing_frontier_${subject.subjectId}`,
        kind: "missing_data",
        severity: "medium",
        titleAr: `موضع التقدم غير مسجل في ${subject.nameAr}`,
        detailAr: `جميع دروس ${subject.nameAr} (${lessons.length} درسًا) ما زالت بحالة «غير مسجل» ولم يُحدد آخر درس وصلت إليه.`,
        rationaleAr:
          "لماذا نوصي بهذا؟ دون تأكيد موضع الطالب وموضع المدرس في المادة، يتجنب المحرك تخمين المتراكم حفاظًا على دقة الخطة.",
        suggestedActionLabelAr: `تأكيد موضعك في ${subject.nameAr}`,
        subjectId: subject.subjectId,
      });
    }
  }

  const counts: OperationalDiagnosticsReport["counts"] = {
    schedule_conflict: items.filter(i => i.kind === "schedule_conflict").length,
    overloaded_day: items.filter(i => i.kind === "overloaded_day").length,
    overdue_or_blocked: items.filter(i => i.kind === "overdue_or_blocked").length,
    unmet_gate: items.filter(i => i.kind === "unmet_gate").length,
    missing_data: items.filter(i => i.kind === "missing_data").length,
    total: items.length,
  };

  const summaryAr =
    items.length === 0
      ? "الحالة التشغيلية مستقرة حاليًا: لا توجد تعارضات مواعيد أو أيام مزدحمة أو مهام متأخرة أو بوابات غير مستوفاة."
      : `رصد التشخيص التشغيلي ${items.length} ملاحظات (${counts.schedule_conflict} تعارض، ${counts.overloaded_day} يوم مزدحم، ${counts.overdue_or_blocked} متأخر/متوقف، ${counts.unmet_gate} بوابة غير مكتملة، ${counts.missing_data} بيانات ناقصة).`;

  return {
    capturedAt: snapshot.capturedAt,
    summaryAr,
    counts,
    items,
  };
}

function buildDeterministicAssistantReply(input: {
  message: string;
  snapshot: StudentOperationalSnapshot;
  diagnostics: OperationalDiagnosticsReport;
  queuedProposals: OperationalProposalDraft[];
}): string {
  const { message, snapshot, diagnostics, queuedProposals } = input;
  const lines: string[] = [];
  const lower = message.toLocaleLowerCase("ar");

  const nextLessonHints: string[] = [];
  for (const subject of snapshot.subjects) {
    const nextLesson = subject.branches
      .flatMap(b => b.lessons)
      .find(l => l.canonicalState !== "completed" && l.canonicalState !== "confirmed_mastery");
    if (nextLesson) {
      nextLessonHints.push(`${subject.nameAr}: «${nextLesson.title}»`);
    }
  }

  const asksAboutPriority = /أولوي|ابدأ|أبدأ|خطت|الجاي|القادم|مهم|اليوم|priority|next/i.test(lower);
  const asksAboutProblems = /تعارض|ضغط|زحمة|مشكلة|متأخر|عائق|متوقف|ناقص|conflict|overload|missing|gate|واجب|امتحان/i.test(lower);

  if (asksAboutPriority && !asksAboutProblems) {
    lines.push("ملخص الأولوية التشغيلية الحالية بناءً على بياناتك الفعلية:");
  } else if (asksAboutProblems) {
    lines.push("نتائج الفحص التشغيلي لمسارك الدراسي:");
  } else {
    lines.push("تقرير المساعد التشغيلي لوضعك الدراسي الحالي:");
  }

  lines.push(
    `• المهام المفتوحة: ${snapshot.openTasks.length} (منها ${snapshot.overdueTasks.length} متأخرة) · المهام المكتملة: ${snapshot.completedTaskCount}.`,
  );

  if (snapshot.activePlanSummary.hasPlan) {
    lines.push(
      `• الخطة النشطة: ${snapshot.activePlanSummary.title || "خطة المذاكرة"} (${snapshot.activePlanSummary.stepCount} خطوة، المؤجل: ${snapshot.activePlanSummary.deferredCount}).`,
    );
  } else {
    lines.push("• لا توجد خطة مولّدة نشطة محفوظة حاليًا.");
  }

  if (snapshot.upcomingExams.length > 0) {
    const nearest = snapshot.upcomingExams[0];
    lines.push(
      `• أقرب امتحان مسجل: ${nearest.title} بتاريخ ${nearest.dateKey} (${nearest.scopeDefined ? "النطاق محدد" : "النطاق غير محدد بعد"}).`,
    );
  }

  if (nextLessonHints.length > 0) {
    lines.push(`• الدروس التالية غير المكتملة: ${nextLessonHints.slice(0, 4).join(" | ")}.`);
  }

  if (diagnostics.items.length > 0) {
    lines.push("");
    lines.push("أهم الملاحظات المكتشفة وسبب التوصية:");
    for (const item of diagnostics.items.slice(0, 5)) {
      lines.push(`- [${item.severity === "high" ? "أولوية عالية" : "متابعة"}] ${item.titleAr}: ${item.detailAr}`);
      lines.push(`  ${item.rationaleAr}`);
    }
  } else {
    lines.push("");
    lines.push("• لم تُرصد تعارضات زمنية أو أيام مزدحمة أو عوائق متوقفة في بياناتك الحالية.");
  }

  if (queuedProposals.length > 0) {
    lines.push("");
    lines.push(
      `تم تجهيز ${queuedProposals.length} مقترحات تعديل بانتظار موافقتك الصريحة (لن يتم تعديل مهامك أو خطتك تلقائيًا قبل الاعتماد):`,
    );
    for (const proposal of queuedProposals) {
      lines.push(`- ${proposal.title} — ${proposal.impactSummary}`);
    }
  }

  return stripLegacyInfraMentions(lines.join("\n"));
}

export async function listOperationalProposals(
  userId: number,
  status?: OperationalProposalStatus,
): Promise<OperationalProposalRecord[]> {
  const db = await getDb();
  if (!db) return [];

  const condition = status
    ? and(eq(aiApprovalProposals.userId, userId), eq(aiApprovalProposals.status, status))
    : eq(aiApprovalProposals.userId, userId);

  const rows = await db
    .select()
    .from(aiApprovalProposals)
    .where(condition)
    .orderBy(desc(aiApprovalProposals.createdAt), desc(aiApprovalProposals.id))
    .limit(100);

  return rows.map(rowToProposalRecord);
}

export async function createOperationalProposal(
  userId: number,
  input: CreateOperationalProposalInput,
): Promise<OperationalProposalRecord> {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة حاليًا.");

  const title = input.title.trim().slice(0, 200);
  const rationale = input.rationale.trim();
  const impactSummary = input.impactSummary.trim().slice(0, 500);
  if (title.length < 2) throw new Error("عنوان المقترح قصير جدًا.");
  if (rationale.length < 3) throw new Error("سبب المقترح مطلوب.");

  const validatedPayload = operationalProposalPayloadSchema.parse(input.payload);
  if (validatedPayload.kind !== input.proposalType) {
    throw new Error("نوع المقترح لا يطابق بنية البيانات المرسلة.");
  }

  const now = new Date();
  const payloadJson = JSON.stringify(validatedPayload);

  const insertResult = await db.insert(aiApprovalProposals).values({
    userId,
    conversationId: input.conversationId ?? null,
    workflowRunId: input.workflowRunId ?? null,
    proposalType: input.proposalType,
    title,
    rationale,
    impactSummary: impactSummary || title,
    payloadJson,
    status: "pending",
    createdAt: now,
  });

  const insertId = extractInsertId(insertResult);
  if (insertId > 0) {
    const rows = await db
      .select()
      .from(aiApprovalProposals)
      .where(and(eq(aiApprovalProposals.id, insertId), eq(aiApprovalProposals.userId, userId)))
      .limit(1);
    if (rows[0]) {
      return rowToProposalRecord(rows[0]);
    }
  }

  return {
    id: insertId,
    userId,
    conversationId: input.conversationId ?? null,
    workflowRunId: input.workflowRunId ?? null,
    proposalType: input.proposalType,
    title,
    rationale,
    impactSummary: impactSummary || title,
    payload: validatedPayload,
    status: "pending",
    decidedAt: null,
    executedResult: null,
    createdAt: now,
  };
}

/**
 * Executes a pending approval proposal inside a single DB transaction:
 * mutates `tasks` or `aiPlans` ONLY after verifying userId ownership and
 * `status === "pending"`, marks the proposal approved, and logs an audit event.
 */
export async function approveOperationalProposal(
  userId: number,
  proposalId: number,
): Promise<{
  proposal: OperationalProposalRecord;
  executedResult: Record<string, unknown>;
}> {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة حاليًا.");

  return db.transaction(async tx => {
    const rows = await tx
      .select()
      .from(aiApprovalProposals)
      .where(and(eq(aiApprovalProposals.id, proposalId), eq(aiApprovalProposals.userId, userId)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new Error("المقترح غير موجود أو لا تملك صلاحية اعتماده.");
    }
    if (row.status !== "pending") {
      throw new Error(`لا يمكن اعتماد مقترح تمت معالجته مسبقًا (${row.status}).`);
    }

    const rawPayload = parseJsonObjectSafe(row.payloadJson);
    const parsed = operationalProposalPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      throw new Error("بيانات المقترح غير صالحة للتنفيذ.");
    }
    const payload = parsed.data;
    if (payload.kind !== row.proposalType) {
      throw new Error("تعارض بين نوع المقترح وبيانات التنفيذ.");
    }

    const now = new Date();
    let executedResult: Record<string, unknown> = {};

    if (payload.kind === "create_task") {
      const dueAt = payload.dueAt ? parseDueDateOrThrow(payload.dueAt) : null;
      const insertRes = await tx.insert(tasks).values({
        userId,
        title: payload.title.slice(0, 220),
        notes: payload.notes ?? null,
        category: payload.category ?? "عام",
        priority: payload.priority ?? "medium",
        estimatedMinutes: payload.estimatedMinutes ?? null,
        status: "todo",
        dueAt,
      });
      const createdTaskId = extractInsertId(insertRes);
      executedResult = {
        action: "create_task",
        createdTaskId,
        title: payload.title,
        dueAt: dueAt?.toISOString() ?? null,
      };
    } else if (payload.kind === "reschedule_task") {
      const dueAt = parseDueDateOrThrow(payload.dueAt);
      const existing = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)))
        .limit(1);
      if (!existing[0]) {
        throw new Error("المهمة المحددة غير موجودة أو لا تملك تعديلها.");
      }
      await tx
        .update(tasks)
        .set({ dueAt })
        .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)));
      executedResult = {
        action: "reschedule_task",
        taskId: payload.taskId,
        dueAt: dueAt.toISOString(),
      };
    } else if (payload.kind === "reprioritize_task") {
      const existing = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)))
        .limit(1);
      if (!existing[0]) {
        throw new Error("المهمة المحددة غير موجودة أو لا تملك تعديلها.");
      }
      await tx
        .update(tasks)
        .set({ priority: payload.priority })
        .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)));
      executedResult = {
        action: "reprioritize_task",
        taskId: payload.taskId,
        priority: payload.priority,
      };
    } else if (payload.kind === "update_task") {
      const existing = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)))
        .limit(1);
      if (!existing[0]) {
        throw new Error("المهمة المحددة غير موجودة أو لا تملك تعديلها.");
      }
      const patch: Partial<typeof tasks.$inferInsert> = {};
      if (payload.title !== undefined) patch.title = payload.title.slice(0, 220);
      if (payload.notes !== undefined) patch.notes = payload.notes;
      if (payload.category !== undefined) patch.category = payload.category;
      if (payload.priority !== undefined) patch.priority = payload.priority;
      if (payload.estimatedMinutes !== undefined) patch.estimatedMinutes = payload.estimatedMinutes;
      if (payload.dueAt !== undefined) {
        patch.dueAt = payload.dueAt === null ? null : parseDueDateOrThrow(payload.dueAt);
      }
      if (payload.status !== undefined) {
        patch.status = payload.status;
        patch.completedAt = payload.status === "done" ? now : null;
      }
      if (Object.keys(patch).length > 0) {
        await tx
          .update(tasks)
          .set(patch)
          .where(and(eq(tasks.id, payload.taskId), eq(tasks.userId, userId)));
      }
      executedResult = {
        action: "update_task",
        taskId: payload.taskId,
        updatedFields: Object.keys(patch),
      };
    } else if (payload.kind === "rebalance_day") {
      const updatedTaskIds: number[] = [];
      for (const move of payload.moves) {
        const dueAt = parseDueDateOrThrow(move.dueAt);
        const existing = await tx
          .select({ id: tasks.id })
          .from(tasks)
          .where(and(eq(tasks.id, move.taskId), eq(tasks.userId, userId)))
          .limit(1);
        if (!existing[0]) {
          throw new Error(`المهمة رقم ${move.taskId} غير موجودة أو لا تملك تعديلها.`);
        }
        await tx
          .update(tasks)
          .set({
            dueAt,
            ...(move.priority ? { priority: move.priority } : {}),
          })
          .where(and(eq(tasks.id, move.taskId), eq(tasks.userId, userId)));
        updatedTaskIds.push(move.taskId);
      }
      executedResult = {
        action: "rebalance_day",
        updatedTaskIds,
        movedCount: updatedTaskIds.length,
      };
    } else if (payload.kind === "apply_plan_patch") {
      const targetPlanRows = payload.planId
        ? await tx
            .select()
            .from(aiPlans)
            .where(and(eq(aiPlans.id, payload.planId), eq(aiPlans.userId, userId)))
            .limit(1)
        : await tx
            .select()
            .from(aiPlans)
            .where(eq(aiPlans.userId, userId))
            .orderBy(desc(aiPlans.createdAt), desc(aiPlans.id))
            .limit(1);

      const targetPlan = targetPlanRows[0];
      if (!targetPlan) {
        throw new Error("لا توجد خطة محفوظة لتطبيق التعديل عليها.");
      }

      const planObj = parseJsonObjectSafe(targetPlan.planJson);
      if (!planObj || !Array.isArray(planObj.steps)) {
        throw new Error("تنسيق الخطة المحفوظة لا يقبل التعديل الآلي.");
      }

      const nextSteps = [...planObj.steps];
      let updatedStepsCount = 0;
      for (const stepPatch of payload.stepUpdates ?? []) {
        if (stepPatch.index < 0 || stepPatch.index >= nextSteps.length) continue;
        const currentStep =
          nextSteps[stepPatch.index] && typeof nextSteps[stepPatch.index] === "object"
            ? (nextSteps[stepPatch.index] as Record<string, unknown>)
            : null;
        if (!currentStep) continue;
        nextSteps[stepPatch.index] = {
          ...currentStep,
          ...(stepPatch.day !== undefined ? { day: stepPatch.day } : {}),
          ...(stepPatch.priority !== undefined ? { priority: stepPatch.priority } : {}),
          ...(stepPatch.scheduleState !== undefined ? { scheduleState: stepPatch.scheduleState } : {}),
          ...(stepPatch.dayIndex !== undefined ? { dayIndex: stepPatch.dayIndex } : {}),
          ...(stepPatch.dateOffsetDays !== undefined ? { dateOffsetDays: stepPatch.dateOffsetDays } : {}),
        };
        updatedStepsCount += 1;
      }

      const nextTitle = payload.title ? payload.title.slice(0, 180) : targetPlan.title;
      const existingSummary = typeof planObj.summary === "string" ? planObj.summary : "";
      const nextSummary = payload.summaryAppend
        ? `${existingSummary}\n\n${payload.summaryAppend}`.trim().slice(0, 1_500)
        : existingSummary;

      const updatedPlanObj = {
        ...planObj,
        title: nextTitle,
        ...(nextSummary ? { summary: nextSummary } : {}),
        steps: nextSteps,
      };

      await tx
        .update(aiPlans)
        .set({
          title: nextTitle,
          planJson: JSON.stringify(updatedPlanObj),
        })
        .where(and(eq(aiPlans.id, targetPlan.id), eq(aiPlans.userId, userId)));

      executedResult = {
        action: "apply_plan_patch",
        planId: targetPlan.id,
        updatedStepsCount,
      };
    }

    const executedResultJson = JSON.stringify(executedResult);
    await tx
      .update(aiApprovalProposals)
      .set({
        status: "approved",
        decidedAt: now,
        executedResultJson,
      })
      .where(and(eq(aiApprovalProposals.id, proposalId), eq(aiApprovalProposals.userId, userId)));

    await tx.insert(studentActivityEvents).values({
      userId,
      eventType: "ai.proposal.approved",
      entityType: "ai_approval_proposal",
      entityId: String(proposalId),
      summary: `تم اعتماد وتنفيذ المقترح: ${row.title}`.slice(0, 500),
      metadataJson: JSON.stringify({
        proposalId,
        proposalType: row.proposalType,
        executedResult,
      }).slice(0, 8_000),
    });

    const proposal: OperationalProposalRecord = {
      ...rowToProposalRecord(row),
      status: "approved",
      decidedAt: now,
      executedResult,
    };

    return { proposal, executedResult };
  });
}

/**
 * Marks a pending proposal as rejected with ZERO mutations to `tasks` or `aiPlans`.
 */
export async function rejectOperationalProposal(
  userId: number,
  proposalId: number,
  reason?: string,
): Promise<OperationalProposalRecord> {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة حاليًا.");

  const rows = await db
    .select()
    .from(aiApprovalProposals)
    .where(and(eq(aiApprovalProposals.id, proposalId), eq(aiApprovalProposals.userId, userId)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new Error("المقترح غير موجود أو لا تملك صلاحية رفضه.");
  }
  if (row.status !== "pending") {
    throw new Error(`لا يمكن رفض مقترح تمت معالجته مسبقًا (${row.status}).`);
  }

  const now = new Date();
  const executedResult = {
    rejected: true,
    reason: reason?.trim().slice(0, 400) || null,
  };

  await db
    .update(aiApprovalProposals)
    .set({
      status: "rejected",
      decidedAt: now,
      executedResultJson: JSON.stringify(executedResult),
    })
    .where(and(eq(aiApprovalProposals.id, proposalId), eq(aiApprovalProposals.userId, userId)));

  try {
    await db.insert(studentActivityEvents).values({
      userId,
      eventType: "ai.proposal.rejected",
      entityType: "ai_approval_proposal",
      entityId: String(proposalId),
      summary: `تم رفض المقترح دون أي تعديل على المهام أو الخطة: ${row.title}`.slice(0, 500),
      metadataJson: JSON.stringify({
        proposalId,
        proposalType: row.proposalType,
        reason: executedResult.reason,
      }).slice(0, 8_000),
    });
  } catch {
    // Non-blocking audit event
  }

  return {
    ...rowToProposalRecord(row),
    status: "rejected",
    decidedAt: now,
    executedResult,
  };
}

/**
 * Runs a single operational assistant turn using real StudentOperationalSnapshot,
 * orchestrated stages, external LLM (when configured) or zero-cost deterministic
 * reasoning, and queues pending `aiApprovalProposals` without mutating student data.
 */
export async function runOperationalAssistantTurn(
  input: OperationalAssistantTurnInput,
): Promise<OperationalAssistantTurnResult> {
  const message = input.message.trim();
  if (!message) {
    throw new Error("نص السؤال أو الطلب مطلوب.");
  }

  const includeProposals = input.includeProposals !== false;
  const numericConversationId =
    typeof input.conversationId === "number" && Number.isInteger(input.conversationId) && input.conversationId > 0
      ? input.conversationId
      : null;

  const warnings: string[] = [];

  const workflowResult = await executeOrchestratedWorkflow<
    OperationalAssistantTurnInput,
    {
      replyAr: string;
      diagnostics: OperationalDiagnosticsReport;
      proposals: OperationalProposalRecord[];
      isDeterministicFallback: boolean;
      warnings: string[];
    }
  >({
    userId: input.userId,
    workflowType: "operational_assistant_turn",
    input,
    inputSummary: message.slice(0, 500),
    steps: [
      {
        stage: "planning",
        role: "planner",
        detailAr: "تحميل اللقطة التشغيلية الحقيقية للطالب من قاعدة البيانات",
        run: async ctx => {
          const snapshot = await buildStudentOperationalSnapshot(ctx.userId, { now: input.now });
          ctx.state.snapshot = snapshot;
          return {
            detailAr: `تم تجميع حالة ${snapshot.subjects.length} مادة و${snapshot.openTasks.length} مهمة مفتوحة`,
          };
        },
      },
      {
        stage: "reasoning",
        role: "analyst",
        detailAr: "فحص التعارضات والأيام المزدحمة والمهام المتأخرة والبوابات والبيانات الناقصة",
        run: async ctx => {
          const snapshot = ctx.state.snapshot as StudentOperationalSnapshot;
          const diagnostics = diagnoseStudentOperations(snapshot, { now: input.now });
          ctx.state.diagnostics = diagnostics;
          return {
            detailAr: diagnostics.summaryAr.slice(0, 400),
          };
        },
      },
      {
        stage: "execution",
        role: "executor",
        detailAr: "توليد الرد التشغيلي عبر المزوّد المتاح أو المحرك الحتمي المحلي",
        run: async ctx => {
          const snapshot = ctx.state.snapshot as StudentOperationalSnapshot;
          const diagnostics = ctx.state.diagnostics as OperationalDiagnosticsReport;
          const candidateDrafts = includeProposals
            ? diagnostics.items
                .map(item => item.proposedChange)
                .filter((draft): draft is OperationalProposalDraft => Boolean(draft))
                .slice(0, 3)
            : [];
          ctx.state.candidateDrafts = candidateDrafts;

          const providerExec = await runWithProviderPolicy<string>({
            requirements: {
              preferZeroCost: input.preferZeroCost,
            },
            executeExternal: async provider => {
              const systemPrompt = [
                "أنت المساعد التشغيلي داخل StudyFlow. مهمتك تحليل البيانات التشغيلية الفعلية للطالب فقط والإجابة بالعربية الواضحة.",
                "لا تخترع دروسًا أو اختبارات أو مواعيد أو نسب إتقان، ولا تنصح بتعديل تلقائي بدون موافقة الطالب.",
                "اشرح دائمًا سبب الأولوية والتوصيات بوضوح (لماذا نوصي بهذا؟).",
              ].join("\n");
              const compactContext = {
                studentName: snapshot.studentName,
                planningMode: snapshot.planningMode,
                openTaskCount: snapshot.openTasks.length,
                overdueTasks: snapshot.overdueTasks.slice(0, 5).map(t => ({
                  id: t.id,
                  title: t.title,
                  dueDateKey: t.dueDateKey,
                  priority: t.priority,
                })),
                upcomingExams: snapshot.upcomingExams.slice(0, 5),
                activePlanSummary: snapshot.activePlanSummary,
                diagnostics: diagnostics.items.slice(0, 6).map(d => ({
                  kind: d.kind,
                  severity: d.severity,
                  titleAr: d.titleAr,
                  detailAr: d.detailAr,
                  rationaleAr: d.rationaleAr,
                })),
                proposedChangesCount: candidateDrafts.length,
              };

              const params = {
                maxTokens: 1_200,
                messages: [
                  { role: "system" as const, content: systemPrompt },
                  {
                    role: "user" as const,
                    content: `سؤال الطالب: ${message}\n\nالبيانات التشغيلية:\n${JSON.stringify(compactContext)}`,
                  },
                ],
              };

              const res =
                provider.id === "nvidia_nim"
                  ? await invokeNvidiaLLM(params)
                  : await invokeLLM(params);
              const content = res.choices?.[0]?.message?.content;
              const text = typeof content === "string"
                ? content
                : Array.isArray(content)
                  ? content.map(c => ("text" in c && typeof c.text === "string" ? c.text : "")).join("\n")
                  : "";
              if (!text.trim()) {
                throw new Error("استجابة فارغة من المزوّد الخارجي.");
              }
              return stripLegacyInfraMentions(text);
            },
            executeDeterministic: () =>
              buildDeterministicAssistantReply({
                message,
                snapshot,
                diagnostics,
                queuedProposals: candidateDrafts,
              }),
          });

          ctx.recordProviderUsage({
            providerId: providerExec.providerUsed,
            modelId: providerExec.modelUsed,
          });
          ctx.state.replyAr = providerExec.data;
          ctx.state.isDeterministicFallback = providerExec.isDeterministicFallback;
          warnings.push(...providerExec.warnings);
          return {
            detailAr: `صيغت الإجابة عبر ${providerExec.providerUsed}`,
          };
        },
      },
      {
        stage: "validation",
        role: "validator",
        detailAr: "حفظ مقترحات الموافقة المعلقة دون تنفيذ أي تعديل مباشر على المهام أو الخطط",
        run: async ctx => {
          const candidateDrafts = (ctx.state.candidateDrafts ?? []) as OperationalProposalDraft[];
          const persistedProposals: OperationalProposalRecord[] = [];
          const db = await getDb();

          if (includeProposals && candidateDrafts.length > 0) {
            if (!db) {
              warnings.push("قاعدة البيانات غير متاحة حاليًا؛ تعذّر حفظ مقترحات الموافقة في السجل.");
            } else {
              const existingPending = await listOperationalProposals(ctx.userId, "pending");
              const existingKeys = new Set(
                existingPending.map(p => `${p.proposalType}::${p.title}`),
              );
              for (const draft of candidateDrafts) {
                const dedupKey = `${draft.proposalType}::${draft.title.trim().slice(0, 200)}`;
                if (existingKeys.has(dedupKey)) {
                  const matched = existingPending.find(
                    p => `${p.proposalType}::${p.title}` === dedupKey,
                  );
                  if (matched) persistedProposals.push(matched);
                  continue;
                }
                const created = await createOperationalProposal(ctx.userId, {
                  conversationId: numericConversationId,
                  workflowRunId: ctx.runId,
                  ...draft,
                });
                existingKeys.add(dedupKey);
                persistedProposals.push(created);
              }
            }
          }

          ctx.state.proposals = persistedProposals;
          if (persistedProposals.length > 0) {
            ctx.requestHumanApproval(
              `تم إنشاء ${persistedProposals.length} مقترح تعديل بانتظار موافقة الطالب الصريحة.`,
            );
          }
          return {
            requiresHumanApproval: persistedProposals.length > 0,
            detailAr:
              persistedProposals.length > 0
                ? `حُفظ ${persistedProposals.length} مقترحات بحالة pending بانتظار الاعتماد`
                : "لم يلزم إنشاء مقترحات تعديل جديدة",
          };
        },
      },
      {
        stage: "human_approval",
        role: "validator",
        detailAr: "بانتظار موافقة الطالب قبل تنفيذ أي تعديل على المهام أو الخطة",
        run: async ctx => {
          const proposals = (ctx.state.proposals ?? []) as OperationalProposalRecord[];
          if (proposals.length > 0) {
            return {
              requiresHumanApproval: true,
              detailAr: `بانتظار قرار الطالب بشأن ${proposals.length} مقترحات معلّقة.`,
            };
          }
          return {
            detailAr: "اكتملت الجلسة دون تعديلات معلّقة.",
          };
        },
      },
    ],
    buildOutput: ctx => ({
      replyAr: String(ctx.state.replyAr ?? ""),
      diagnostics: ctx.state.diagnostics as OperationalDiagnosticsReport,
      proposals: (ctx.state.proposals ?? []) as OperationalProposalRecord[],
      isDeterministicFallback: Boolean(ctx.state.isDeterministicFallback),
      warnings,
    }),
    summarizeOutput: out => out.replyAr.slice(0, 500),
  });

  if (!workflowResult.ok || !workflowResult.output) {
    throw new Error(workflowResult.error || "تعذّر تشغيل المساعد التشغيلي.");
  }

  return {
    replyAr: workflowResult.output.replyAr,
    providerUsed: workflowResult.providerId,
    modelUsed: workflowResult.modelId,
    isDeterministicFallback: workflowResult.output.isDeterministicFallback,
    workflowRunId: workflowResult.runId,
    workflowStatus: workflowResult.status,
    stages: workflowResult.stages,
    diagnostics: workflowResult.output.diagnostics,
    proposals: workflowResult.output.proposals,
    warnings: workflowResult.output.warnings,
  };
}
