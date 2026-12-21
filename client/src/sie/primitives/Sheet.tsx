import React, { useCallback, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AR } from "../copy/ar";
import { DUR, EASE, gsap, TRAVEL } from "../motion/motion";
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
  /** Extra class on the panel itself. A sheet that must clear the dock passes
      its own inset here instead of moving every other sheet. */
  panelClassName?: string;
  children: React.ReactNode;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  accent = "none",
  originRect = null,
  panelClassName,
  children,
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  /**
   * The panel animates from a ref callback, not from an effect.
   *
   * Radix mounts the portal's contents on its own layout effect, one render
   * after `open` flips. An effect keyed on `open` therefore runs while the
   * panel is still unmounted, finds no node, and returns: every sheet in the
   * app appeared with no motion at all. The callback ref fires exactly when the
   * node exists, which is when the tween can be built.
   */
  const introFor = useRef<HTMLElement | null>(null);

  const playIntro = useCallback(
    (panel: HTMLElement | null) => {
      if (!panel || introFor.current === panel) return;
      introFor.current = panel;
      const ov = overlayRef.current;

      if (prefersReducedMotion()) {
        // Reduced motion still gets an answer to "something opened": the
        // surface fades in over the app's state duration instead of jumping.
        gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
        return;
      }

      if (ov) gsap.fromTo(ov, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });

      if (originRect) {
        morphFromRect(panel, originRect);
      } else if (window.innerWidth >= 1024) {
        // A side sheet on the inline-end edge travels in from that edge. In RTL
        // inline-end is the left of the window, so the panel starts further
        // left; in LTR it starts further right. One direction per writing mode.
        const rtl = getComputedStyle(panel).direction === "rtl";
        gsap.fromTo(
          panel,
          { x: rtl ? -TRAVEL.panel : TRAVEL.panel, opacity: 0 },
          { x: 0, opacity: 1, duration: DUR.panel, ease: EASE.enter, clearProps: "transform" },
        );
      } else {
        gsap.fromTo(
          panel,
          { y: TRAVEL.screen * 2, opacity: 0.9 },
          { y: 0, opacity: 1, duration: DUR.panel, ease: EASE.enter, clearProps: "transform" },
        );
      }

      cascadeIn(panel);
    },
    [originRect],
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay ref={overlayRef} className={styles.overlay} />
        <Dialog.Content
          ref={(node) => {
            panelRef.current = node;
            playIntro(node);
          }}
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            panelRef.current?.focus();
          }}
          data-accent={accent}
          className={[styles.content, panelClassName].filter(Boolean).join(" ")}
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
