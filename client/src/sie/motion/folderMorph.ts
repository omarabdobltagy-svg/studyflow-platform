import { gsap } from "./motion";
import { prefersReducedMotion } from "./reducedMotion";

export type ScreenRect = { top: number; left: number; width: number; height: number };

/** The rect of the element that was tapped, so the panel can grow out of it. */
export function rectFrom(el: Element | null | undefined): ScreenRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/**
 * A folder opening: the panel starts on the card that was tapped, then settles
 * into place. Flip, not a slide, so the thing you touched is the thing that opens.
 */
export function morphFromRect(panel: HTMLElement, origin: ScreenRect | null): void {
  if (!origin || prefersReducedMotion()) return;
  const target = panel.getBoundingClientRect();
  if (!target.width || !target.height) return;
  const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
  const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
  const sx = Math.max(0.18, origin.width / target.width);
  const sy = Math.max(0.18, origin.height / target.height);
  gsap.fromTo(
    panel,
    { x: dx * 0.6, y: dy * 0.6, scaleX: Math.max(0.72, sx), scaleY: Math.max(0.72, sy), opacity: 0.7 },
    {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      duration: 0.3,
      ease: "power2.out",
      clearProps: "transform,opacity",
    },
  );
}

/** What came out of the folder: each item rises and unblurs in reading order. */
export function cascadeIn(root: HTMLElement | null, selector = "[data-stagger]"): void {
  if (!root) return;
  const items = root.querySelectorAll<HTMLElement>(selector);
  if (!items.length) return;
  if (prefersReducedMotion()) {
    gsap.set(items, { clearProps: "transform,opacity" });
    return;
  }
  // Transform + opacity only: no per-element blur, which forced a repaint per row.
  gsap.fromTo(
    items,
    { y: 14, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: 0.32,
      stagger: 0.03,
      ease: "power2.out",
      clearProps: "transform,opacity",
    },
  );
}
