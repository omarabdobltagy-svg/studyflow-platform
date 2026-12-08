import { cn } from "@/lib/utils";

export interface RouteSkeletonProps {
  variant?: "page" | "cards" | "list";
  cards?: number;
  label?: string;
  className?: string;
}

export function RouteSkeleton({
  variant = "page",
  cards = 3,
  label = "جارٍ تحميل المساحة الدراسية…",
  className,
}: RouteSkeletonProps) {
  const count = Math.max(1, Math.min(8, cards));

  if (variant === "list") {
    return (
      <div
        className={cn("sf-route-skeleton", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
      >
        <span className="sr-only">{label}</span>
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="sf-skeleton-shimmer h-16 w-full" aria-hidden="true" />
        ))}
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div
        className={cn("sf-route-skeleton", className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
      >
        <span className="sr-only">{label}</span>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {Array.from({ length: count }).map((_, index) => (
            <div key={index} className="sf-skeleton-shimmer h-36 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn("sf-route-skeleton", className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      <div className="sf-skeleton-shimmer h-36 w-full" aria-hidden="true" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="sf-skeleton-shimmer h-28 w-full" />
        ))}
      </div>
      <div className="sf-skeleton-shimmer h-56 w-full" aria-hidden="true" />
    </div>
  );
}
