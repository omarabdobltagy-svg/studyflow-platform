import React, { useEffect, useRef, useState } from "react";
import { Bell, BookOpen, CalendarRange, Home, Settings2, Sparkles, TrendingUp } from "lucide-react";
import type { ShellProps } from "../types";
import styles from "./SpatialGlassShell.module.css";

/**
 * The liquid-zen shell.
 *
 * Three floating control surfaces, and nothing else:
 * - a minimal top pill (calendar, reminders, settings) that takes no space,
 * - a liquid dock of four destinations at the bottom,
 * - a detached orb for the assistant, sitting apart from the dock.
 *
 * The content is the same content the classic shell renders: this file never
 * knows which screen is inside it, which is what lets a theme change the frame
 * without touching a single feature.
 *
 * Glass lives here and only here. Cards and rows inside the scroll area are
 * opaque by rule, because a blurred list is what makes a cheap Android phone
 * drop frames.
 */

const DESTINATIONS = [
  { key: "/horizon", label: "اليوم", Icon: Home },
  { key: "/week", label: "الخطة", Icon: CalendarRange },
  { key: "/curriculum", label: "المنهج", Icon: BookOpen },
  { key: "/progress", label: "التقدم", Icon: TrendingUp },
] as const;

export function SpatialGlassShell({ activeRoute, onNavigate, onOpenAssistant, children }: ShellProps) {
  const [receded, setReceded] = useState(false);
  const frame = useRef<number | null>(null);
  const lastY = useRef(0);

  /* Dock Recede: transform only, measured in a passive listener and applied on
     the next frame. Height, width and backdrop-filter are never animated — that
     is the difference between a dock that glides and a dock that stutters. */
  useEffect(() => {
    function onScroll() {
      if (frame.current !== null) return;
      frame.current = window.requestAnimationFrame(() => {
        frame.current = null;
        const y = window.scrollY;
        const delta = y - lastY.current;
        if (Math.abs(delta) < 6) return;
        lastY.current = y;
        setReceded(delta > 0 && y > 48);
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    };
  }, []);

  const isActive = (key: string) =>
    activeRoute === key || (key === "/horizon" && (activeRoute === "/" || activeRoute === "/horizon"));

  return (
    <div className={styles.frame}>
      <header className={styles.topPill}>
        <button type="button" className={styles.pillButton} aria-label="التقويم" onClick={() => onNavigate("/year")}>
          <CalendarRange size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button type="button" className={styles.pillButton} aria-label="التذكيرات" onClick={() => onNavigate("/settings")}>
          <Bell size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button type="button" className={styles.pillButton} aria-label="الإعدادات" onClick={() => onNavigate("/settings")}>
          <Settings2 size={18} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </header>

      <main className={styles.content}>{children}</main>

      <div className={styles.controls} data-receded={receded ? "true" : "false"}>
        <nav className={styles.dock} aria-label="التنقل الأساسي">
          {DESTINATIONS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              className={styles.dockItem}
              data-active={isActive(key) ? "true" : "false"}
              aria-current={isActive(key) ? "page" : undefined}
              onClick={() => onNavigate(key)}
            >
              <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              <span className={styles.dockLabel}>{label}</span>
            </button>
          ))}
        </nav>
        <button type="button" className={styles.orb} aria-label="المساعد" onClick={onOpenAssistant}>
          <Sparkles size={21} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default SpatialGlassShell;
