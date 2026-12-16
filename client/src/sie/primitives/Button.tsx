import React, { useEffect, useRef } from "react";
import { DUR, EASE, gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./Button.module.css";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "quiet" | "editorialCta";
  loading?: boolean;
  fullWidth?: boolean;
  children: React.ReactNode;
}

export function Button({
  variant = "primary",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  children,
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  ...rest
}: ButtonProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const dotsRef = useRef<HTMLSpanElement>(null);
  const lockedWidthRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!loading || !dotsRef.current) return;
    if (prefersReducedMotion()) return;
    const items = Array.from(dotsRef.current.children);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        items,
        { opacity: 0.3 },
        {
          opacity: 1,
          duration: DUR.panel,
          ease: EASE.std,
          stagger: 0.08,
          repeat: 3, // max 3 cycles then stays static
          yoyo: true,
        },
      );
    });
    return () => ctx.revert();
  }, [loading]);

  if (loading && btnRef.current && !lockedWidthRef.current) {
    lockedWidthRef.current = `${Math.ceil(btnRef.current.getBoundingClientRect().width)}px`;
  } else if (!loading) {
    lockedWidthRef.current = undefined;
  }

  const handleDown: React.PointerEventHandler<HTMLButtonElement> = (e) => {
    if (!disabled && !loading && btnRef.current && !prefersReducedMotion()) {
      gsap.to(btnRef.current, { scale: 0.98, duration: DUR.micro, ease: EASE.std });
    }
    onPointerDown?.(e);
  };

  const handleRelease: React.PointerEventHandler<HTMLButtonElement> = (e) => {
    if (btnRef.current && !prefersReducedMotion()) {
      gsap.to(btnRef.current, { scale: 1, duration: DUR.micro, ease: EASE.std });
    }
    onPointerUp?.(e);
  };

  return (
    <button
      ref={btnRef}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      style={lockedWidthRef.current ? { minWidth: lockedWidthRef.current } : undefined}
      className={[styles.btn, styles[variant], fullWidth ? styles.full : "", className].filter(Boolean).join(" ")}
      onPointerDown={handleDown}
      onPointerUp={handleRelease}
      onPointerLeave={(e) => {
        if (btnRef.current && !prefersReducedMotion()) {
          gsap.to(btnRef.current, { scale: 1, duration: DUR.micro, ease: EASE.std });
        }
        onPointerLeave?.(e);
      }}
      {...rest}
    >
      {loading ? (
        <span ref={dotsRef} className={styles.dots} aria-hidden="true">
          <span className={styles.dot} />
          <span className={styles.dot} />
          <span className={styles.dot} />
        </span>
      ) : (
        children
      )}
    </button>
  );
}
