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

type MoreRoute = "/curriculum" | "/week" | "/year" | "/progress" | "/ai" | "/exams" | "/changes" | "/settings" | "/teachers" | "/platforms";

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

  /* البنود بتتجمّع بعناوين، مش لستة واحدة طويلة: اللي بيسأل «إيه فاضل في
     المنصة؟» بيلاقي التخطيط والمتابعة والمساعدة في تلات بلوكات واضحة. */
  const items: {
    href: MoreRoute;
    title: string;
    desc: string;
    group: string;
    icon: React.ReactNode;
  }[] = [
    {
      href: "/week",
      group: "التخطيط",
      title: AR.nav.week,
      desc: "خطة الأسبوع كامل، يوم بيوم",
      icon: <CalendarDays size={21} strokeWidth={1.7} />,
    },
    {
      href: "/year",
      group: "التخطيط",
      title: AR.nav.year,
      desc: "خطة السنة الدراسية",
      /* «السنة» was drawn with the same stack-of-layers glyph as «الخطة كلها»,
         so the year row looked like a second copy of the board instead of the
         school year. A calendar with a range in it says the year. */
      icon: <CalendarRange size={21} strokeWidth={1.7} />,
    },
    {
      href: "/ai",
      group: "المساعدة",
      title: "المساعد",
      desc: "اسأل عن خطتك، وعدّلها بالكلام أو بصورة من خطتك",
      icon: <Sparkles size={21} strokeWidth={1.7} />,
    },

    {
      href: "/progress",
      group: "المتابعة",
      title: AR.nav.progress,
      desc: AR.nav.navItems.progressDesc,
      icon: <TrendingUp size={21} strokeWidth={1.7} />,
    },
    {
      href: "/exams",
      group: "المتابعة",
      title: AR.nav.exams,
      desc: AR.nav.navItems.examsDesc,
      icon: <CalendarCheck size={21} strokeWidth={1.7} />,
    },
    {
      href: "/teachers",
      group: "المتابعة",
      title: "متابعة المدرسين",
      desc: "قنوات المدرسين، آخر اللي نزل، وتنبيه أول ما ينزل جديد",
      icon: <BellRing size={21} strokeWidth={1.7} />,
    },
    {
      href: "/platforms",
      group: "مدرسين ومنصات",
      title: "منصاتك",
      desc: "بيانات دخول واحدة لمنصات المدرسين، وتشوف كل منصة متصلة ولا لأ",
      icon: <KeyRound size={21} strokeWidth={1.7} />,
    },
    {
      href: "/settings",
      group: "الإعدادات",
      title: AR.nav.settings,
      desc: AR.nav.navItems.settingsDesc,
      icon: <SlidersHorizontal size={21} strokeWidth={1.7} />,
    },
  ];

  /* التجميع من البنود نفسها: مفيش لستة تانية تتزامن معاها وتختلف. */
  const groups: { title: string; items: typeof items }[] = [];
  for (const item of items) {
    const bucket = groups.find((group) => group.title === item.group);
    if (bucket) bucket.items.push(item);
    else groups.push({ title: item.group, items: [item] });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={AR.nav.moreTitle}
      description={AR.nav.moreSubtitle}
      accent="none"
      panelClassName={styles.clearDock}
    >
      <nav className={styles.list} aria-label={AR.nav.moreTitle}>
        {actions.length > 0 ? <h3 className={styles.groupTitle}>محتاج منك</h3> : null}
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
        {groups.map((group) => (
          <section key={group.title} className={styles.group} aria-label={group.title}>
            <h3 className={styles.groupTitle}>{group.title}</h3>
            {group.items.map((item) => {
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
          </section>
        ))}
      </nav>
    </Sheet>
  );
}