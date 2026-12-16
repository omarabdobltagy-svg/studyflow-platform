import React, { useEffect, useRef } from "react";
import * as Switch from "@radix-ui/react-switch";
import { DUR, EASE, gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./Toggle.module.css";

export function Toggle({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const thumbRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    // In RTL flex-start sits at right; checked slides -14px left cleanly
    const xOffset = checked ? -14 : 0;
    if (prefersReducedMotion()) {
      gsap.set(thumb, { x: xOffset });
      return;
    }
    gsap.to(thumb, { x: xOffset, duration: DUR.micro, ease: EASE.std });
  }, [checked]);

  return (
    <span className={styles.wrap}>
      <Switch.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-label={ariaLabel}
        className={styles.track}
      >
        <Switch.Thumb ref={thumbRef} className={styles.thumb} />
      </Switch.Root>
    </span>
  );
}
