import React, { useState } from "react";
import { useLocation, useSearch } from "wouter";
import type { CoreBootstrapSnapshot } from "@core/types";
import { MessageCircleQuestion, MoreHorizontal } from "lucide-react";
import { MoreSheet, type MoreAction } from "./MoreSheet";

/**
 * The «المزيد» control, in one place. The dock carries the five places a
 * student lives in; everything else (the term map, the changes, a question the
 * plan is waiting on) lives behind this one chip. It used to be drawn by the
 * shell only, which left the canvas — the screen the student lands on — with no
 * way to reach those at all, and a second header on every other screen.
 */
export function MoreControl({
  snapshot,
  activeRoute,
  className,
  label = "المزيد",
}: {
  snapshot: CoreBootstrapSnapshot | undefined;
  activeRoute: string;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const pendingQ = snapshot?.pendingQuestion;

  const actions: MoreAction[] = pendingQ
    ? [
        {
          key: "ai_question",
          title: "سؤال محتاج إجابة",
          desc: pendingQ.text,
          icon: <MessageCircleQuestion size={21} strokeWidth={1.7} />,
          onSelect: () => {
            const params = new URLSearchParams(search);
            params.set("q", pendingQ.id);
            setLocation(`/?${params.toString()}`);
          },
        },
      ]
    : [];

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        aria-label={label || "المزيد"}
      >
        {label || <MoreHorizontal size={18} strokeWidth={1.9} aria-hidden="true" />}
      </button>
      <MoreSheet open={open} onOpenChange={setOpen} activeRoute={activeRoute} actions={actions} />
    </>
  );
}
