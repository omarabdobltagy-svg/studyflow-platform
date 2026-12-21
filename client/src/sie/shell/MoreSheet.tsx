import React from "react";
import {
  BellRing,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  KeyRound,
  Layers,
  MessageCircleQuestion,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useLocation } from "wouter";
import { AR, arTitle } from "../copy/ar";
import { Sheet } from "../primitives";
import styles from "./MoreSheet.module.css";

type MoreRoute = "/curriculum" | "/board" | "/week" | "/year" | "/progress" | "/ai" | "/exams" | "/changes" | "/settings" | "/teachers" | "/platforms";

export type MoreAction = {
  key: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  onSelect: () => void;
};

export function MoreSheet({
  open,
  onOpenChange,
  activeRoute,
  actions = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeRoute: string;
  actions?: MoreAction[];
}) {
  const [, setLocation] = useLocation();

  const items: {
    href: MoreRoute;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }[] = [
    {
      href: "/board",
      title: "الخطة كلها",
      desc: "كل الدروس كروت، وتنقلها بين الأيام",
      icon: <Layers size={21} strokeWidth={1.7} />,
    },
    {
      href: "/week",
      title: AR.nav.week,
      desc: "خطة الأسبوع كامل، يوم بيوم",
      icon: <CalendarDays size={21} strokeWidth={1.7} />,
    },
    {
      href: "/year",
      title: AR.nav.year,
      desc: "خطة السنة الدراسية",
      /* «السنة» was drawn with the same stack-of-layers glyph as «الخطة كلها»,
         so the year row looked like a second copy of the board instead of the
         school year. A calendar with a range in it says the year. */
      icon: <CalendarRange size={21} strokeWidth={1.7} />,
    },
    {
      href: "/ai",
      title: "المساعد",
      desc: "اسأل عن خطتك، وعدّلها بالكلام أو بصورة من خطتك",
      icon: <Sparkles size={21} strokeWidth={1.7} />,
    },

    {
      href: "/progress",
      title: AR.nav.progress,
      desc: AR.nav.navItems.progressDesc,
      icon: <TrendingUp size={21} strokeWidth={1.7} />,
    },
    {
      href: "/exams",
      title: AR.nav.exams,
      desc: AR.nav.navItems.examsDesc,
      icon: <CalendarCheck size={21} strokeWidth={1.7} />,
    },
    {
      href: "/teachers",
      title: "متابعة المدرسين",
      desc: "قنوات المدرسين، آخر اللي نزل، وتنبيه أول ما ينزل جديد",
      icon: <BellRing size={21} strokeWidth={1.7} />,
    },
    {
      href: "/platforms",
      title: "منصاتك",
      desc: "بيانات دخول واحدة لمنصات المدرسين، وتشوف كل منصة متصلة ولا لأ",
      icon: <KeyRound size={21} strokeWidth={1.7} />,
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
        {actions.map((action) => (
          <button
            key={action.key}
            type="button"
            className={styles.rowBtn}
            onClick={() => {
              onOpenChange(false);
              action.onSelect();
            }}
          >
            <span className={styles.rowMain}>
              <span className={styles.iconBox} aria-hidden="true">
                {action.icon}
              </span>
              <span className={styles.copy}>
                <span className="t-body">{action.title}</span>
                <span className="t-small">{action.desc}</span>
              </span>
            </span>
            <span className={styles.chevronBox} aria-hidden="true">
              <ChevronLeft size={19} strokeWidth={1.7} />
            </span>
          </button>
        ))}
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
                  <span className="t-body">{arTitle(item.title)}</span>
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