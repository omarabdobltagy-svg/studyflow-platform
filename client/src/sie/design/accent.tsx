import React from "react";

export type ScreenAccent = "signal" | "amber" | "violet" | "wine" | "none";

export function ScreenFrame({
  accent,
  children,
  className = "",
}: {
  accent: ScreenAccent;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-accent={accent} data-screen-frame="true" className={className}>
      {children}
    </div>
  );
}
