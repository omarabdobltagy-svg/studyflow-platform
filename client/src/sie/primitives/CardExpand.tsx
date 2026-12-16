import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { AR } from "../copy/ar";
import { gsap } from "../motion/motion";
import { cascadeIn, type ScreenRect } from "../motion/folderMorph";
import { prefersReducedMotion } from "../motion/reducedMotion";
import styles from "./CardExpand.module.css";

/**
 * The card opens itself. The panel starts exactly on the card that was tapped
 * (same rect, same radius, same surface) and grows into the detail in place;
 * closing sends it back to that rect instead of sliding a sheet from the bottom.
 */
export function CardExpand({
  open,
  originRect,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  originRect: ScreenRect | null;
  title: string;
  description: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setClosing(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const overlay = overlayRef.current;
    if (!panel || !overlay) return;
    if (prefersReducedMotion()) {
      gsap.fromTo([overlay, panel], { opacity: 0 }, { opacity: 1, duration: 0.18 });
      return;
    }
    gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power2.out" });
    const target = panel.getBoundingClientRect();
    if (originRect && target.width && target.height) {
      const dx = originRect.left - target.left;
      const dy = originRect.top - target.top;
      const sx = Math.max(0.2, originRect.width / target.width);
      const sy = Math.max(0.2, originRect.height / target.height);
      gsap.fromTo(
        panel,
        { x: dx, y: dy, scaleX: sx, scaleY: sy, borderRadius: 20 },
        { x: 0, y: 0, scaleX: 1, scaleY: 1, borderRadius: 26, duration: 0.46, ease: "power3.out", clearProps: "transform,borderRadius" },
      );
    }
    cascadeIn(panel);
  }, [open, originRect]);

  useEffect(() => {
    if (!closing) return;
    const panel = panelRef.current;
    const overlay = overlayRef.current;
    if (!panel || !overlay || !originRect || prefersReducedMotion()) {
      setClosing(false);
      onClose();
      return;
    }
    const target = panel.getBoundingClientRect();
    const dx = originRect.left - target.left;
    const dy = originRect.top - target.top;
    const sx = Math.max(0.2, originRect.width / target.width);
    const sy = Math.max(0.2, originRect.height / target.height);
    const tl = gsap.timeline({ onComplete: () => { setClosing(false); onClose(); } });
    tl.to(panel, { x: dx, y: dy, scaleX: sx, scaleY: sy, opacity: 0.4, duration: 0.3, ease: "power2.in" }, 0);
    tl.to(overlay, { opacity: 0, duration: 0.26 }, 0.04);
    return () => {
      tl.kill();
    };
  }, [closing, originRect, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        ref={overlayRef}
        className={styles.overlay}
        onClick={() => setClosing(true)}
        aria-hidden="true"
      />
      <div ref={panelRef} className={styles.panel} role="dialog" aria-modal="true" aria-label={title}>
        <div className={styles.head}>
          <div className={styles.headText}>
            <h2 className="t-h3" data-stagger>{title}</h2>
            <p className="t-meta" data-meta="true" data-stagger style={{ color: "var(--text-muted)", margin: 0 }}>
              {description}
            </p>
          </div>
          <button type="button" className={styles.close} aria-label={AR.nav.close} title={AR.nav.close} onClick={() => setClosing(true)}>
            <X size={20} strokeWidth={1.7} />
          </button>
        </div>
        <div className={styles.body}>{children}</div>
      </div>
    </>,
    document.body,
  );
}

export default CardExpand;
