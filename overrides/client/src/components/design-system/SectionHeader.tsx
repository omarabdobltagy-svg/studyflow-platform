import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  action?: ReactNode;
  headingLevel?: "h1" | "h2" | "h3" | "h4";
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  badge,
  action,
  headingLevel: Heading = "h2",
  className,
}: SectionHeaderProps) {
  return (
    <header className={cn("sf-section-header", className)}>
      <div className="sf-section-header-copy">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <div className="sf-section-header-title-row">
          <Heading className="text-base font-bold text-foreground sm:text-lg">{title}</Heading>
          {badge ?? null}
        </div>
        {description ? (
          <p className="max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="sf-section-header-actions">{action}</div> : null}
    </header>
  );
}
