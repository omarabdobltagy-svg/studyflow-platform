import React from "react";
import { BarChart3, CalendarDays, Compass, Layers, Menu } from "lucide-react";
import { Link } from "wouter";
import { AR } from "../copy/ar";
import styles from "./BottomBar.module.css";

export type BottomNavKey = "workflow" | "week" | "year" | "progress" | "more";

export interface BottomBarProps {
  active: BottomNavKey;
  onMoreClick: () => void;
}

export function BottomBar({ active, onMoreClick }: BottomBarProps) {
  const navItems: {
    key: Exclude<BottomNavKey, "more">;
    href: string;
    label: string;
    icon: React.ReactNode;
  }[] = [
    { key: "workflow", href: "/", label: AR.nav.workflow, icon: <Compass size={20} strokeWidth={1.7} /> },
    { key: "week", href: "/week", label: AR.nav.week, icon: <CalendarDays size={20} strokeWidth={1.7} /> },
    { key: "year", href: "/year", label: AR.nav.year, icon: <Layers size={20} strokeWidth={1.7} /> },
    { key: "progress", href: "/progress", label: AR.nav.progress, icon: <BarChart3 size={20} strokeWidth={1.7} /> },
  ];

  return (
    <nav className={styles.bar} aria-label={AR.nav.navLabelBottom}>
      {navItems.map((item) => {
        const isActive = active === item.key;

        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={[styles.item, isActive ? styles.active : ""].filter(Boolean).join(" ")}
          >
            <span className={styles.iconSlot} aria-hidden="true">
              {item.icon}
              {isActive && <span className={styles.activeDot} />}
            </span>
            <span className={styles.label}>{item.label}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={onMoreClick}
        aria-haspopup="dialog"
        aria-current={active === "more" ? "page" : undefined}
        className={[styles.item, active === "more" ? styles.active : ""].filter(Boolean).join(" ")}
      >
        <span className={styles.iconSlot} aria-hidden="true">
          <Menu size={20} strokeWidth={1.7} />
          {active === "more" && <span className={styles.activeDot} />}
        </span>
        <span className={styles.label}>{AR.nav.more}</span>
      </button>
    </nav>
  );
}