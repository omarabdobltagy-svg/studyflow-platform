import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export type EmptyStateTone = "default" | "warning" | "danger" | "gold";

export interface EmptyStateCardProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  tone?: EmptyStateTone;
  compact?: boolean;
  className?: string;
}

export function EmptyStateCard({
  title,
  description,
  icon,
  action,
  tone = "default",
  compact = false,
  className,
}: EmptyStateCardProps) {
  return (
    <section
      data-tone={tone}
      className={cn("sf-empty-state", compact && "is-compact", className)}
    >
      <span className="sf-empty-state-icon" aria-hidden="true">
        {icon ?? <Inbox className="size-5" />}
      </span>
      <div className="grid max-w-md gap-1.5">
        <h3 className="text-sm font-bold text-foreground sm:text-base">{title}</h3>
        {description ? (
          <p className="text-xs leading-6 text-muted-foreground sm:text-sm">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </section>
  );
}
