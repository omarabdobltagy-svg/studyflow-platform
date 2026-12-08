import { CalendarClock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export type ConfirmationStatus = "confirmed" | "estimated";

export interface ConfirmationBadgeProps {
  status: ConfirmationStatus;
  label?: string;
  sourceNote?: string;
  size?: "sm" | "md";
  className?: string;
}

export function ConfirmationBadge({
  status,
  label,
  sourceNote,
  size = "md",
  className,
}: ConfirmationBadgeProps) {
  const isConfirmed = status === "confirmed";
  const resolvedLabel = label ?? (isConfirmed ? "موعد مؤكد" : "موعد تقديري");

  return (
    <span
      className={cn(
        "sf-confirmation-badge",
        size === "sm" && "min-h-6 px-2 py-0.5 text-[11px]",
        className,
      )}
      data-confirmation={status}
      title={sourceNote}
    >
      {isConfirmed ? (
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{resolvedLabel}</span>
    </span>
  );
}
