import React, { useRef } from "react";
import { DUR, EASE, gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./IconButton.module.css";

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  "aria-label": string; // mandatory Arabic label
  subtle?: boolean;
  children: React.ReactNode;
}

export function IconButton({ subtle = false, className = "", children, onPointerDown, onPointerUp, onPointerLeave, ...rest }: IconButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={ref}
      type={rest.type ?? "button"}
      className={[styles.iconBtn, subtle ? styles.subtle : "", className].filter(Boolean).join(" ")}
      onPointerDown={(e) => {
        if (!rest.disabled && ref.current && !prefersReducedMotion()) {
          gsap.to(ref.current, { scale: 0.96, duration: DUR.micro, ease: EASE.std });
        }
        onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        if (ref.current && !prefersReducedMotion()) {
          gsap.to(ref.current, { scale: 1, duration: DUR.micro, ease: EASE.std });
        }
        onPointerUp?.(e);
      }}
      onPointerLeave={(e) => {
        if (ref.current && !prefersReducedMotion()) {
          gsap.to(ref.current, { scale: 1, duration: DUR.micro, ease: EASE.std });
        }
        onPointerLeave?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
