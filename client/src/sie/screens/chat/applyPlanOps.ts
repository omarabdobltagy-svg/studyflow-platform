import type { CapOption, CoreBootstrapSnapshot, PlanIntensity, PlanMode } from "@core/types";
import { parseCapOption } from "@core/types";
import { coreApiClient } from "../../core/client";
import type { PlanOp } from "../../core/chatClient";

/**
 * The student's tap, carried out.
 *
 * The model only ever proposed these; this file is the only place a change
 * reaches his plan, and it is called from one button he pressed. Every op is
 * checked against the snapshot before it is sent — an op that names an exam or
 * a subject the account does not hold is reported as failed rather than
 * written.
 */

function makeKey(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface ApplyOutcome {
  applied: number;
  failed: string[];
}

export async function applyPlanOps(options: {
  ops: PlanOp[];
  decisions: Record<number, "accept" | "reject">;
  snapshot: CoreBootstrapSnapshot;
}): Promise<ApplyOutcome> {
  const { ops, decisions, snapshot } = options;
  const accepted = ops.filter((_op, index) => decisions[index] !== "reject");
  const failed: string[] = [];
  let applied = 0;

  /* The settings call is one call for every setting op: three round trips would
     rebuild the plan three times and leave two intermediate plans on his screen. */
  const settingsPatch: { capMin?: CapOption; intensity?: PlanIntensity; mode?: PlanMode } = {};
  for (const op of accepted) {
    const cap = op.op === "cap" ? parseCapOption(op.capMin) : null;
    if (cap) settingsPatch.capMin = cap;
    if (op.op === "intensity" && typeof op.intensity === "number" && op.intensity >= 1 && op.intensity <= 6) {
      settingsPatch.intensity = Math.round(op.intensity) as PlanIntensity;
    }
    if (op.op === "mode" && (op.mode === "task" || op.mode === "time")) settingsPatch.mode = op.mode;
  }
  if (settingsPatch.capMin !== undefined || settingsPatch.intensity !== undefined || settingsPatch.mode !== undefined) {
    try {
      await coreApiClient.updateSettings(settingsPatch, makeKey("chat_settings"));
      applied += 1;
    } catch {
      failed.push("إعدادات الخطة");
    }
  }

  for (const op of accepted) {
    if (op.op === "exam_date") {
      const exam = snapshot.exams.find((entry) => entry.id === op.examId);
      const dateIso = typeof op.dateIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(op.dateIso) ? op.dateIso : null;
      if (!exam || !dateIso) {
        failed.push(`تاريخ امتحان ${op.subject ?? ""}`.trim());
        continue;
      }
      try {
        await coreApiClient.setExamDate(exam.id, dateIso, makeKey("chat_exam"));
        applied += 1;
      } catch {
        failed.push(`تاريخ امتحان ${exam.subjectName}`);
      }
    }

    if (op.op === "task") {
      const subject = snapshot.settings.teachers.find((entry) => entry.subjectName === op.subject);
      const dateIso = typeof op.dateIso === "string" ? op.dateIso : "";
      const minutes = typeof op.minutes === "number" ? Math.min(240, Math.max(10, Math.round(op.minutes))) : 30;
      const inPlan = snapshot.plan.days.some((day) => day.date === dateIso);
      if (!subject || !inPlan || !op.title) {
        failed.push(`مهمة «${op.title ?? ""}»`.trim());
        continue;
      }
      try {
        await coreApiClient.addTask(
          { title: op.title, subjectId: subject.subjectId, minutes, date: dateIso },
          makeKey("chat_task"),
        );
        applied += 1;
      } catch {
        failed.push(`مهمة «${op.title}»`);
      }
    }
  }

  return { applied, failed };
}
