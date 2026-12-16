import React, { useEffect, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AR } from "../copy/ar";
import { DUR, EASE, gsap } from "../motion/motion";
import { cascadeIn, morphFromRect, type ScreenRect } from "../motion/folderMorph";
import { prefersReducedMotion } from "../motion/reducedMotion";
import { IconButton } from "./IconButton";
import styles from "./Sheet.module.css";

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string; // always rendered cleanly for a11y
  accent?: "signal" | "amber" | "violet" | "wine" | "none";
  /** The card that was tapped. The panel grows out of it instead of sliding in. */
  originRect?: ScreenRect | null;
  children: React.ReactNode;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  accent = "none",
  originRect = null,
  children,
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !panelRef.current || !overlayRef.current) return;
    const panel = panelRef.current;
    const ov = overlayRef.current;
    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.fromTo([ov, panel], { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
        return;
      }
      gsap.fromTo(ov, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
      if (originRect) {
        morphFromRect(panel, originRect);
      } else {
        const isDesktop = window.innerWidth >= 1024;
        gsap.fromTo(
          panel,
          isDesktop ? { x: -24, opacity: 0 } : { y: "100%", opacity: 0.9 },
          { x: 0, y: 0, opacity: 1, duration: DUR.panel, ease: EASE.enter, clearProps: "transform" },
        );
      }
      cascadeIn(panel);
    });
    return () => ctx.revert();
  }, [open, originRect]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay ref={overlayRef} className={styles.overlay} />
        <Dialog.Content
          ref={panelRef}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            panelRef.current?.focus();
          }}
          data-accent={accent}
          className={styles.content}
        >
          <div className={styles.handleWrap} aria-hidden="true">
            <span className={styles.handle} />
          </div>
          <div className={styles.header}>
            <div>
              <Dialog.Title className="t-h3">{title}</Dialog.Title>
              <Dialog.Description className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                {description}
              </Dialog.Description>
            </div>
            <IconButton aria-label={AR.nav.close} title={AR.nav.close} subtle onClick={() => onOpenChange(false)}>
              <X size={24} strokeWidth={1.5} />
            </IconButton>
          </div>
          <div className={styles.body}>{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
