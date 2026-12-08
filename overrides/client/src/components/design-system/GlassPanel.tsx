import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type GlassPanelIntensity = "soft" | "strong";
export type GlassPanelAccent = "none" | "gold" | "wine";
export type GlassPanelPadding = "none" | "sm" | "md" | "lg";

export interface GlassPanelProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside" | "header";
  intensity?: GlassPanelIntensity;
  accent?: GlassPanelAccent;
  padding?: GlassPanelPadding;
  children: ReactNode;
}

const PADDING_CLASS: Record<GlassPanelPadding, string> = {
  none: "",
  sm: "p-3.5 sm:p-4",
  md: "p-4 sm:p-6",
  lg: "p-6 sm:p-8",
};

const ACCENT_CLASS: Record<GlassPanelAccent, string> = {
  none: "",
  gold: "sf-glass-gold",
  wine: "sf-glass-wine",
};

export function GlassPanel({
  as: Tag = "section",
  intensity = "soft",
  accent = "none",
  padding = "md",
  className,
  children,
  ...props
}: GlassPanelProps) {
  return (
    <Tag
      className={cn(
        intensity === "strong" ? "sf-glass-strong" : "sf-glass",
        ACCENT_CLASS[accent],
        PADDING_CLASS[padding],
        "min-w-0",
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}
