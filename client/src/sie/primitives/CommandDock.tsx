import React, { useEffect, useRef } from "react";
import { BarChart3, CalendarDays, Compass, GraduationCap, Menu, Settings } from "lucide-react";
import { Link } from "wouter";
import { AR } from "../copy/ar";
import { gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./CommandDock.module.css";

export type DockNavKey = "canvas" | "week" | "progress" | "teachers" | "settings" | "more";

const ITEMS: Array<{
  key: Exclude<DockNavKey, "more">;
  href: string;
  label: string;
  icon: React.ReactNode;
}> = [
  /* «المحور» is today's plan: one dock item, one job. The canvas lives at "/"
     and is reached from the logo, not from a second plan tab. */
  { key: "canvas", href: "/horizon", label: AR.nav.workflow, icon: <Compass size={21} strokeWidth={1.7} /> },
  { key: "week", href: "/week", label: AR.nav.week, icon: <CalendarDays size={21} strokeWidth={1.7} /> },
  { key: "progress", href: "/progress", label: AR.nav.progress, icon: <BarChart3 size={21} strokeWidth={1.7} /> },
  { key: "teachers", href: "/teachers", label: AR.nav.teachers, icon: <GraduationCap size={21} strokeWidth={1.7} /> },
  { key: "settings", href: "/settings", label: AR.nav.settings, icon: <Settings size={21} strokeWidth={1.7} /> },
];

/**
 * Floating Command Dock: the only navigation surface. Glass over the dark
 * background, one sliding indicator that travels to the active item, labels
 * under the icons on a phone and a tooltip on hover on a desktop.
 */
export function CommandDock({
  active,
  calendarLabel,
  onMoreClick,
}: {
  active: DockNavKey;
  /** The calendar item names the view on screen: اليوم / الأسبوع / الشهر. */
  calendarLabel?: string;
  /** Only the dev showcase passes this; the app navigates from the dock itself. */
  onMoreClick?: () => void;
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

  /* The dock is the one thing every screen has to clear, and its height is not
     a constant: the type floor moved it from 108 to 126. So it measures itself
     and publishes --dock-h, instead of every padding guessing a number. */
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const publish = () =>
      document.documentElement.style.setProperty("--dock-h", `${Math.round(el.getBoundingClientRect().height)}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  /* One owner of "which calendar view he left on": the calendar screen itself.
     The dock asks for the calendar, and the calendar opens the way he left it,
     so the two can never disagree about it. */
  const dockCalendarHref = "/week";

  const renderItem = (item: (typeof ITEMS)[number]) => {
    const isActive = active === item.key;
    /* The calendar item says the view on screen, so the dock, the page title and
       the switch all use one word: اليوم / الأسبوع / الشهر. */
    const label = item.key === "week" && calendarLabel ? calendarLabel : item.label;
    return (
      <Link
        key={item.key}
        href={item.key === "week" ? dockCalendarHref : item.href}
        data-dock-item
        data-active={isActive ? "true" : "false"}
        aria-current={isActive ? "page" : undefined}
        /* The visible label and the tooltip carry the same word, so the link's
           accessible name was «المحور المحور». One explicit name fixes it. */
        aria-label={label}
        className={[styles.item, isActive ? styles.itemActive : ""].filter(Boolean).join(" ")}
      >
        <span className={styles.icon} aria-hidden="true">
          {item.icon}
        </span>
        <span className={styles.label}>{label}</span>
        <span className={styles.tip} aria-hidden="true">
          {label}
        </span>
      </Link>
    );
  };

  return (
    <>
      {/* Content keeps scrolling behind the dock; this fade keeps it from being
          legible at the edge. Full width, transparent at the top, page colour
          at the bottom, and nothing to show when nothing is under it. */}
      <div className={styles.mask} aria-hidden="true" />
      <nav className={styles.dock} aria-label={AR.nav.navLabelBottom} ref={dockRef}>
      <span className={styles.indicator} ref={indicatorRef} aria-hidden="true" />
      {ITEMS.map(renderItem)}
      {onMoreClick ? (
      <button
        type="button"
        onClick={onMoreClick}
        data-active={active === "more" ? "true" : "false"}
        aria-haspopup="dialog"
        aria-current={active === "more" ? "page" : undefined}
        aria-label={AR.nav.more}
        className={[styles.item, active === "more" ? styles.itemActive : ""].filter(Boolean).join(" ")}
      >
        <span className={styles.icon} aria-hidden="true">
          <Menu size={21} strokeWidth={1.7} />
        </span>
        <span className={styles.label}>{AR.nav.more}</span>
        <span className={styles.tip} aria-hidden="true">
          {AR.nav.more}
        </span>
      </button>
      ) : null}
      </nav>
    </>
  );
}

export default CommandDock;
