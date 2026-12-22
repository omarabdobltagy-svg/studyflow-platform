import React from "react";
import { useLocation } from "wouter";
import { ChevronLeft, CircleAlert, X } from "lucide-react";
import { isProfileDone, readProfileStep } from "../../core/profileProgress";
import styles from "./ProfileBadge.module.css";

/**
 * «أكمل ملفك» — the one thing on the home screen that says the profile is not
 * finished.
 *
 * Omar's point: every answer the profile is missing makes the assistant weaker,
 * so the notice has to be visible and audible, not tucked into settings. It
 * stays while the profile is incomplete and takes the student to the exact step
 * that is missing; it is announced (aria-live) instead of only drawn.
 */
const DISMISS_KEY = "sie:profile-badge:dismissed";
const DISMISS_EVENT = "sie:profile-badge:hide";

export function ProfileBadge({ variant = "float" }: { variant?: "float" | "inline" }) {
  const [pathname, navigate] = useLocation();
  const [hidden, setHidden] = React.useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  /* نسختين من الكارت بيعيشوا في نفس الصفحة (واحدة عايمة للتليفون والتانية في
     التدفق)، فالإخفاء لازم يسمع في الاتنين من غير ريلود. */
  React.useEffect(() => {
    const onHide = () => setHidden(true);
    window.addEventListener(DISMISS_EVENT, onHide);
    return () => window.removeEventListener(DISMISS_EVENT, onHide);
  }, []);
  /* الشريط السفلي مش واحد على كل الشاشات: `CommandDock` بينشر `--dock-h`،
     و`/canvas` بترسم شريط تاني (`_dock_`) مش بينشره — والباج بيتقاس على
     الشريط الظاهر فعلاً. عند ٩٠٠ الشريط مش ملزوق في آخر الشاشة (bottom ١١٤٦
     من ١١٨٠)، فالمسافة اللي الباج لازم يعديها = ارتفاع الشاشة − أول الشريط.
     بننشرها على `<html>` كمان لأن حشوة آخر الكارت في الكانفس بتستعملها. */
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const measure = () => {
      const dock = document.querySelector<HTMLElement>('[class*="_dock_"]');
      if (!dock) return false;
      const rect = dock.getBoundingClientRect();
      const clear = Math.max(rect.height, Math.round(window.innerHeight - rect.top));
      document.documentElement.style.setProperty("--dock-clear", `${clear}px`);
      return true;
    };
    measure();
    let tries = 0;
    const hunt = window.setInterval(() => {
      tries += 1;
      if (measure() || tries > 24) window.clearInterval(hunt);
    }, 400);
    window.addEventListener("resize", measure);
    return () => {
      window.clearInterval(hunt);
      window.removeEventListener("resize", measure);
    };
  }, [pathname]);

  const step = readProfileStep();
  if (hidden) return null;
  /* على /week شريط تذكير الملف المضمّن (ProfileCompletionNudge) بيدخل في تدفق
     الصفحة بدل البادج العايم، عشان ما يغطّيش أول يوم على أي مقاس. */
  if (variant === "float" && pathname === "/week") return null;
  /* بعد ما الملف يكمل، البادج بيودّي على الفجوات: العمق بيتعمل على مراحل. */
  if (step.done && step.gapsDone) return null;
  return (
    <button
      type="button"
      className={styles.badge}
      /* الشاشة اللي فيها خطة أسبوعية ليها كارت في آخر الصفحة، والبادج كان
         قاعد على عنوانه. الراوت بيقول للـCSS يحرّكه. */
      data-route={pathname}
      data-variant={variant}
      onClick={() => navigate(isProfileDone() ? "/profile/gaps" : "/profile")}
      aria-live="polite"
      aria-label="أكمل ملفك — فيه بيانات ناقصة بتضعّف الخطة"
    >
      <span className={styles.icon} aria-hidden="true">
        <CircleAlert size={17} strokeWidth={2} />
      </span>
      <span className={styles.text}>
        <span className={styles.label}>أكمل ملفك</span>
        <span className={styles.hint}>بياناتك الناقصة بتضعّف الخطة</span>
      </span>
      <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" className={styles.chev} />
      {/* It can be put away. A notice that cannot be dismissed is a notice the
          student learns to read around. */}
      <span
        role="button"
        tabIndex={0}
        aria-label="اخفاء التنبيه"
        className={styles.close}
        onClick={(event) => {
          event.stopPropagation();
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {
            /* storage blocked: it hides for this view */
          }
          setHidden(true);
          window.dispatchEvent(new Event(DISMISS_EVENT));
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.stopPropagation();
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {
            /* storage blocked: it hides for this view */
          }
          setHidden(true);
          window.dispatchEvent(new Event(DISMISS_EVENT));
        }}
      >
        <X size={14} strokeWidth={2} aria-hidden="true" />
      </span>
    </button>
  );
}
