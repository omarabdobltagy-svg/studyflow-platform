import React, { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import styles from "./DisplayFrame.module.css";

/**
 * A display on the screen, with a way to see it on the whole screen.
 *
 * The map, the day sheet, the branch card and the progress board are drawings:
 * they are worth more with room. One small control expands the display to the
 * whole screen, and the same control (or Escape) brings it back.
 *
 * The browser's own full screen is used where it exists, because a fixed
 * element is still contained by the app shell; where it does not exist, the
 * display takes the viewport with a class instead. Nothing about the display
 * itself changes: same markup, same data, same behaviour, only more room.
 */
function useWholeScreen(label: string) {
  const ref = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onChange = () => setOpen(Boolean(ref.current) && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.fullscreenElement) return; // the browser closes it itself
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("sie-display-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      document.body.classList.remove("sie-display-open");
    };
  }, [open]);

  const toggle = useCallback(async () => {
    const element = ref.current;
    // A display that was scrolled keeps that scroll when it takes the screen,
    // which reads as a cut-off first line. Full screen starts at the top.
    if (element) {
      element.scrollTop = 0;
      // Full screen gives the display room, not width: it keeps the width it
      // was drawn at, centred, and the extra space is height. Stretching the
      // seven days across a wide monitor turned each day into a wide empty box.
      element.style.setProperty("--display-natural", `${Math.round(element.getBoundingClientRect().width)}px`);
    }
    if (open) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setOpen(false);
      return;
    }
    if (element?.requestFullscreen) {
      try {
        await element.requestFullscreen();
        setOpen(true);
        return;
      } catch {
        // Some browsers refuse without a real gesture; the class path still works.
      }
    }
    setOpen(true);
  }, [open]);

  const button = (
    <button
      type="button"
      className={styles.trigger}
      onClick={() => void toggle()}
      aria-label={open ? `اقفل ${label}` : `افتح ${label} على الشاشة كلها`}
      aria-expanded={open}
      title={open ? "اقفل (Esc)" : "شاشة كاملة"}
    >
      {open ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
      <span className={styles.triggerLabel}>{open ? "اقفل" : "شاشة كاملة"}</span>
    </button>
  );

  return { ref, open, button, className: [styles.frame, open ? styles.frameOpen : ""].filter(Boolean).join(" ") };
}

/** For a screen whose display is its own root element: nothing is wrapped. */
export function useDisplayFrame({ label = "العرض" }: { label?: string } = {}) {
  const screen = useWholeScreen(label);
  return {
    open: screen.open,
    button: screen.button,
    className: screen.className,
    ref: screen.ref as React.RefObject<HTMLDivElement | null>,
  };
}

/** For a display that sits inside a screen: the frame is the element itself. */
export function DisplayFrame({
  children,
  label = "العرض",
  className = "",
}: {
  children: React.ReactNode;
  label?: string;
  className?: string;
}) {
  const screen = useWholeScreen(label);
  return (
    <div
      ref={screen.ref as React.RefObject<HTMLDivElement>}
      className={[screen.className, className].filter(Boolean).join(" ")}
      data-display-open={screen.open ? "true" : "false"}
    >
      {screen.button}
      <div className={styles.body}>{children}</div>
    </div>
  );
}
