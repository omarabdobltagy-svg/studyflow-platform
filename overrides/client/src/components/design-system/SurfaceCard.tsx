import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SurfaceCardVariant =
  | "default"
  | "elevated"
  | "interactive"
  | "wine"
  | "gold"
  | "subtle";

export type SurfaceCardPadding = "none" | "sm" | "md" | "lg";

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside";
  variant?: SurfaceCardVariant;
  padding?: SurfaceCardPadding;
  children: ReactNode;
}

const PADDING_CLASS: Record<SurfaceCardPadding, string> = {
  none: "",
  sm: "p-3.5 sm:p-4",
  md: "p-4 sm:p-5",
  lg: "p-5 sm:p-6",
};

const VARIANT_CLASS: Record<SurfaceCardVariant, string> = {
  default: "sf-card",
  elevated: "sf-card sf-card-elevated",
  interactive: "sf-card sf-card-interactive",
  wine: "sf-card sf-card-wine",
  gold: "sf-card sf-card-gold",
  subtle: "sf-card sf-card-subtle",
};

export function SurfaceCard({
  as: Tag = "section",
  variant = "default",
  padding = "md",
  className,
  children,
  ...props
}: SurfaceCardProps) {
  return (
    <Tag
      className={cn(VARIANT_CLASS[variant], PADDING_CLASS[padding], className)}
      {...props}
    >
      {children}
    </Tag>
  );
}
