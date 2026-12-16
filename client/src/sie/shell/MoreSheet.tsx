import React from "react";
import {
  CalendarCheck,
  FolderOpen,
  ChevronLeft,
  History,
  SlidersHorizontal,
} from "lucide-react";
import { useLocation } from "wouter";
import { AR } from "../copy/ar";
import { Sheet } from "../primitives";
import styles from "./MoreSheet.module.css";

type MoreRoute = "/curriculum" | "/exams" | "/changes" | "/settings";

export function MoreSheet({
  open,
  onOpenChange,
  activeRoute,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeRoute: string;
}) {
  const [, setLocation] = useLocation();

  const items: {
    href: MoreRoute;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      href: "/exams",
      title: AR.nav.exams,
      desc: AR.nav.navItems.examsDesc,
      icon: <CalendarCheck size={21} strokeWidth={1.7} />,
    },
    {
      href: "/changes",
      title: AR.nav.changes,
      desc: AR.nav.navItems.changesDesc,
      icon: <History size={21} strokeWidth={1.7} />,
    },
    {
      href: "/settings",
      title: AR.nav.settings,
      desc: AR.nav.navItems.settingsDesc,
      icon: <SlidersHorizontal size={21} strokeWidth={1.7} />,
    },
  ];

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={AR.nav.moreTitle}
      description={AR.nav.moreSubtitle}
      accent="none"
    >
      <nav className={styles.list} aria-label={AR.nav.moreTitle}>
        {items.map((item) => {
          const isActive = activeRoute === item.href;

          return (
            <button
              key={item.href}
              type="button"
              className={[styles.rowBtn, isActive ? styles.rowActive : ""].filter(Boolean).join(" ")}
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                onOpenChange(false);
                setLocation(item.href);
              }}
            >
              <span className={styles.rowMain}>
                <span className={styles.iconBox} aria-hidden="true">
                  {item.icon}
                </span>
                <span className={styles.copy}>
                  <span className="t-body">{item.title}</span>
                  <span className="t-small">{item.desc}</span>
                </span>
              </span>
              <span className={styles.chevronBox} aria-hidden="true">
                <ChevronLeft size={19} strokeWidth={1.7} />
              </span>
            </button>
          );
        })}
      </nav>
    </Sheet>
  );
}