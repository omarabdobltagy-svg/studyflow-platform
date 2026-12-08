import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type CanonicalLessonProgressStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "blocked"
  | "awaiting_homework"
  | "awaiting_exam"
  | "confirmed_mastery";

export type LegacyLessonProgressStatus =
  | "not_recorded"
  | "not_watched"
  | "watched_only"
  | "studied"
  | "needs_review";

export type OperationalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "expired"
  | "running"
  | "queued"
  | "failed"
  | "awaiting_approval"
  | "blocked_missing_credentials"
  | "connected"
  | "configured_readonly"
  | "not_configured"
  | "disconnected"
  | "error"
  | "requires_authorization"
  | "ready"
  | "partial"
  | "active"
  | "paused"
  | "todo"
  | "done";

export type StudyFlowStatus =
  | CanonicalLessonProgressStatus
  | LegacyLessonProgressStatus
  | OperationalStatus;

export type StatusTone =
  | "neutral"
  | "gold"
  | "completed"
  | "warning"
  | "danger"
  | "wine"
  | "mastery";

export const STATUS_BADGE_META: Record<StudyFlowStatus, { label: string; tone: StatusTone }> = {
  // Canonical 7-state lesson progress model
  not_started: { label: "لم يبدأ", tone: "neutral" },
  in_progress: { label: "قيد الدراسة", tone: "gold" },
  completed: { label: "مكتمل", tone: "completed" },
  blocked: { label: "متوقف", tone: "danger" },
  awaiting_homework: { label: "بانتظار الواجب", tone: "warning" },
  awaiting_exam: { label: "بانتظار الاختبار", tone: "wine" },
  confirmed_mastery: { label: "إتقان مؤكد", tone: "mastery" },

  // Legacy lesson states
  not_recorded: { label: "غير مسجل", tone: "neutral" },
  not_watched: { label: "لم يُشاهد", tone: "neutral" },
  watched_only: { label: "مشاهدة فقط", tone: "gold" },
  studied: { label: "مكتمل", tone: "completed" },
  needs_review: { label: "يحتاج مراجعة", tone: "warning" },

  // AI proposals, workflows, integrations & jobs
  pending: { label: "بانتظار الموافقة", tone: "warning" },
  approved: { label: "تم الاعتماد", tone: "completed" },
  rejected: { label: "مرفوض", tone: "danger" },
  expired: { label: "منتهي الصلاحية", tone: "neutral" },
  running: { label: "قيد التنفيذ", tone: "gold" },
  queued: { label: "في الانتظار", tone: "neutral" },
  failed: { label: "تعذّر التنفيذ", tone: "danger" },
  awaiting_approval: { label: "بانتظار موافقتك", tone: "warning" },
  blocked_missing_credentials: { label: "يتطلب مفتاح خدمة", tone: "danger" },
  connected: { label: "متصل", tone: "completed" },
  configured_readonly: { label: "قراءة فقط", tone: "gold" },
  not_configured: { label: "غير مهيأ", tone: "neutral" },
  disconnected: { label: "غير متصل", tone: "neutral" },
  error: { label: "خطأ", tone: "danger" },
  requires_authorization: { label: "يتطلب تفويضًا", tone: "warning" },
  ready: { label: "جاهز", tone: "completed" },
  partial: { label: "جزئي", tone: "warning" },
  active: { label: "نشط", tone: "completed" },
  paused: { label: "متوقف مؤقتًا", tone: "neutral" },
  todo: { label: "مفتوحة", tone: "gold" },
  done: { label: "منجزة", tone: "completed" },
};

export interface StatusBadgeProps {
  status: StudyFlowStatus;
  label?: string;
  size?: "sm" | "md";
  dot?: boolean;
  icon?: ReactNode;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  size = "md",
  dot = true,
  icon,
  className,
}: StatusBadgeProps) {
  const meta = STATUS_BADGE_META[status] ?? { label: String(status), tone: "neutral" as StatusTone };
  return (
    <span
      className={cn(
        "sf-status-pill",
        size === "sm" && "min-h-6 px-2 py-0.5 text-[11px]",
        className,
      )}
      data-status={status}
      data-tone={meta.tone}
    >
      {icon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      ) : (
        dot && <span className="sf-status-pill-dot" aria-hidden="true" />
      )}
      <span>{label ?? meta.label}</span>
    </span>
  );
}
