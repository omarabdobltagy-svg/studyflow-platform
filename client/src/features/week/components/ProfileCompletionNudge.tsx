import React, { useEffect, useState } from "react";
import { ChevronLeft, CircleAlert, X } from "lucide-react";
import { useLocation } from "wouter";
import { isProfileDone, readProfileStep } from "@/sie/core/profileProgress";
import styles from "./ProfileCompletionNudge.module.css";

const DISMISS_KEY = "sie:profile-badge:dismissed";
const DISMISS_EVENT = "sie:profile-badge:hide";

/**
 * In-flow, dismissible profile completion reminder for `/week`.
 * Never uses fixed/absolute positioning so overlap with Day 1 is guaranteed 0px.
 */
export function ProfileCompletionNudge({
  interviewCompleted = true,
}: {
  interviewCompleted?: boolean;
}) {
  const [, navigate] = useLocation();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onHide = () => setDismissed(true);
    window.addEventListener(DISMISS_EVENT, onHide);
    return () => window.removeEventListener(DISMISS_EVENT, onHide);
  }, []);

  const step = readProfileStep();
  const profileIncomplete = !step.done || !step.gapsDone;
  const needsSetup = profileIncomplete || !interviewCompleted;

  if (dismissed || !needsSetup) return null;

  const targetRoute =
    !interviewCompleted && !isProfileDone()
      ? "/welcome"
      : isProfileDone()
        ? "/profile/gaps"
        : "/profile";

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* storage blocked: dismissed for this session */
    }
    setDismissed(true);
    window.dispatchEvent(new Event(DISMISS_EVENT));
  };

  return (
    <aside
      className={styles.nudge}
      data-profile-nudge="true"
      aria-label="تذكير بإكمال الملف"
    >
      <button
        type="button"
        className={styles.action}
        onClick={() => navigate(targetRoute)}
      >
        <span className={styles.icon} aria-hidden="true">
          <CircleAlert size={17} strokeWidth={2} />
        </span>
        <span className={styles.copy}>
          <span className={styles.title}>أكمل ملفك</span>
          <span className={styles.hint}>
            {!interviewCompleted
              ? "الخطة مبنية على اللي عندك — كمّل بياناتك عشان تبقى أدق"
              : "بياناتك الناقصة بتخلي الخطة أدق"}
          </span>
        </span>
        <ChevronLeft size={16} strokeWidth={2} className={styles.chev} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.dismissBtn}
        onClick={handleDismiss}
        aria-label="إخفاء تذكير إكمال الملف"
      >
        <X size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </aside>
  );
}
