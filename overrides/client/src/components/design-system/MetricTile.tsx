import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type MetricTileTone = "default" | "gold" | "wine" | "completed" | "warning" | "danger";

export interface MetricTileProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: MetricTileTone;
  badge?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

export function MetricTile({
  label,
  value,
  hint,
  icon,
  tone = "default",
  badge,
  loading = false,
  onClick,
  className,
}: MetricTileProps) {
  const content = (
    <>
      <div className="sf-metric-tile-top">
        <span className="sf-metric-tile-label">{label}</span>
        {icon ? (
          <span className="sf-metric-tile-icon" aria-hidden="true">
            {icon}
          </span>
        ) : (
          badge ?? null
        )}
      </div>
      {loading ? (
        <div className="sf-skeleton-shimmer h-7 w-20" aria-hidden="true" />
      ) : (
        <strong className="sf-metric-tile-value num">
          {typeof value === "number" ? value.toLocaleString("en-US") : value}
        </strong>
      )}
      {icon && badge ? <div className="mt-0.5">{badge}</div> : null}
      {hint ? <span className="sf-metric-tile-hint">{hint}</span> : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        data-tone={tone}
        className={cn("sf-metric-tile pressable cursor-pointer", className)}
      >
        {content}
      </button>
    );
  }

  return (
    <article data-tone={tone} className={cn("sf-metric-tile", className)}>
      {content}
    </article>
  );
}
