import React from "react";
import { useLocation } from "wouter";
import { CircleAlert } from "lucide-react";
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
export function ProfileBadge() {
  const [, navigate] = useLocation();
  const step = readProfileStep();
  /* بعد ما الملف يكمل، البادج بيودّي على الفجوات: العمق بيتعمل على مراحل. */
  if (step.done && step.gapsDone) return null;
  return (
    <button
      type="button"
      className={styles.badge}
      onClick={() => navigate(isProfileDone() ? "/profile/gaps" : "/profile")}
      aria-live="polite"
      aria-label="أكمل ملفك — فيه بيانات ناقصة بتضعّف الخطة"
    >
      <CircleAlert size={16} strokeWidth={1.9} aria-hidden="true" />
      <span>أكمل ملفك</span>
      <span className={styles.hint}>بياناتك الناقصة بتضعّف الخطة</span>
    </button>
  );
}
