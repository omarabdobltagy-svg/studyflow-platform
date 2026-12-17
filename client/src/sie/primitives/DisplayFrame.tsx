import React, { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import styles from "./DisplayFrame.module.css";

/**
 * A display on the screen, with a way to see it on the whole screen.
 *
 * The map, the day sheet, the branch card and the progress board are drawings:
 * they are worth more with room. This wraps one of them and adds a single small
 * control that expands it to the viewport, closes on Escape or on the same
 * control, and disappears when the page is printed. It changes nothing about the
 * display itself: same markup, same data, same behaviour, only more space.
 */
/**
 * The same control, for a screen whose display is already the screen's own root
 * element: nothing is wrapped, the root simply gains the full-screen class and
 * renders the button as its first child.
 */
export function useDisplayFrame({ label = "العرض" }: { label?: string } = {}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const button = (
    <button
      type="button"
      className={styles.trigger}
      onClick={() => setOpen((value) => !value)}
      aria-label={open ? `اقفل ${label}` : `افتح ${label} على الشاشة كلها`}
      aria-expanded={open}
      title={open ? "اقفل (Esc)" : "شاشة كاملة"}
    >
      {open ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
      <span className={styles.triggerLabel}>{open ? "اقفل" : "شاشة كاملة"}</span>
    </button>
  );

  return {
    open,
    button,
    className: [styles.frame, open ? styles.frameOpen : ""].filter(Boolean).join(" "),
  };
}

export function DisplayFrame({
  children,
  label = "العرض",
  className = "",
}: {
  children: React.ReactNode;
  /** What this display is, read by a screen reader when the control is focused. */
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    // The page behind must not scroll while the display owns the screen.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={[styles.frame, open ? styles.frameOpen : "", className].filter(Boolean).join(" ")}
      data-display-open={open ? "true" : "false"}
    >
      <button
        type="button"
        className={styles.trigger}
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? `اقفل ${label}` : `افتح ${label} على الشاشة كلها`}
        aria-expanded={open}
        title={open ? "اقفل (Esc)" : "شاشة كاملة"}
      >
        {open ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        <span className={styles.triggerLabel}>{open ? "اقفل" : "شاشة كاملة"}</span>
      </button>
      <div className={styles.body}>{children}</div>
    </div>
  );
}
