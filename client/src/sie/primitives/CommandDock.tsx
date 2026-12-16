import React, { useEffect, useRef } from "react";
import { BarChart3, CalendarDays, Compass, Layers, Menu, Play } from "lucide-react";
import { Link } from "wouter";
import { AR } from "../copy/ar";
import { gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./CommandDock.module.css";

export type DockNavKey = "workflow" | "week" | "year" | "progress" | "more";

const ITEMS: Array<{
  key: Exclude<DockNavKey, "more">;
  href: string;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: "workflow", href: "/", label: AR.nav.workflow, icon: <Compass size={21} strokeWidth={1.7} /> },
  { key: "week", href: "/week", label: AR.nav.week, icon: <CalendarDays size={21} strokeWidth={1.7} /> },
  { key: "year", href: "/year", label: AR.nav.year, icon: <Layers size={21} strokeWidth={1.7} /> },
  { key: "progress", href: "/progress", label: AR.nav.progress, icon: <BarChart3 size={21} strokeWidth={1.7} /> },
];

/**
 * Floating Command Dock: the only navigation surface. Glass over the dark
 * background, one sliding indicator that travels to the active item, labels
 * under the icons on a phone and a tooltip on hover on a desktop.
 */
export function CommandDock({
  active,
  onMoreClick,
  onPrimary,
  primaryLabel,
}: {
  active: DockNavKey;
  onMoreClick: () => void;
  onPrimary?: () => void;
  primaryLabel?: string;
}) {
  const dockRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const dock = dockRef.current;
    const indicator = indicatorRef.current;
    if (!dock || !indicator) return;

    const place = (animate: boolean) => {
      const target = dock.querySelector<HTMLElement>('[data-active="true"]');
      if (!target) return;
      const dockRect = dock.getBoundingClientRect();
      const itemRect = target.getBoundingClientRect();
      const x = itemRect.left - dockRect.left;
      if (!animate || prefersReducedMotion()) {
        gsap.set(indicator, { x, width: itemRect.width });
        return;
      }
      gsap.to(indicator, { x, width: itemRect.width, duration: 0.42, ease: "power3.out" });
    };

    place(false);
    const raf = window.requestAnimationFrame(() => place(true));
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [active]);

  // A desktop dock magnifies: the item under the pointer grows, its neighbours
  // a little less. One quickTo per item, cleaned up on unmount.
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock || prefersReducedMotion()) return;
    const nodes = Array.from(dock.querySelectorAll<HTMLElement>("[data-dock-item]"));
    if (!nodes.length) return;
    const setters = nodes.map((el) => gsap.quickTo(el, "scale", { duration: 0.24, ease: "power3.out" }));
    const lift = (index: number | null) => {
      nodes.forEach((_, i) => {
        const distance = index === null ? 9 : Math.abs(i - index);
        setters[i](index === null ? 1 : distance === 0 ? 1.14 : distance === 1 ? 1.05 : 1);
      });
    };
    const cleanups = nodes.map((el, i) => {
      const on = () => lift(i);
      const off = () => lift(null);
      el.addEventListener("pointerenter", on);
      el.addEventListener("pointerleave", off);
      el.addEventListener("focus", on);
      el.addEventListener("blur", off);
      return () => {
        el.removeEventListener("pointerenter", on);
        el.removeEventListener("pointerleave", off);
        el.removeEventListener("focus", on);
        el.removeEventListener("blur", off);
      };
    });
    return () => cleanups.forEach((fn) => fn());
  }, []);

  const renderItem = (item: (typeof ITEMS)[number]) => {
    const isActive = active === item.key;
    return (
      <Link
        key={item.key}
        href={item.href}
        data-dock-item
        data-active={isActive ? "true" : "false"}
        aria-current={isActive ? "page" : undefined}
        className={[styles.item, isActive ? styles.itemActive : ""].filter(Boolean).join(" ")}
      >
        <span className={styles.icon} aria-hidden="true">
          {item.icon}
        </span>
        <span className={styles.label}>{item.label}</span>
        <span className={styles.tip} role="tooltip">
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <nav className={styles.dock} aria-label={AR.nav.navLabelBottom} ref={dockRef}>
      <span className={styles.indicator} ref={indicatorRef} aria-hidden="true" />
      {ITEMS.slice(0, 2).map(renderItem)}
      {onPrimary && (
        <button
          type="button"
          data-dock-item
          className={styles.primary}
          aria-label={primaryLabel ?? "ابدأ"}
          onClick={onPrimary}
        >
          <Play size={20} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
      {ITEMS.slice(2).map(renderItem)}
      <button
        type="button"
        onClick={onMoreClick}
        data-active={active === "more" ? "true" : "false"}
        aria-haspopup="dialog"
        aria-current={active === "more" ? "page" : undefined}
        className={[styles.item, active === "more" ? styles.itemActive : ""].filter(Boolean).join(" ")}
      >
        <span className={styles.icon} aria-hidden="true">
          <Menu size={21} strokeWidth={1.7} />
        </span>
        <span className={styles.label}>{AR.nav.more}</span>
        <span className={styles.tip} role="tooltip">
          {AR.nav.more}
        </span>
      </button>
    </nav>
  );
}

export default CommandDock;
