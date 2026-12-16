import { useEffect, type RefObject } from "react";
import { DUR, EASE, gsap, MAX_WAVE, STAGGER, TRAVEL } from "./motion";

/**
 * Screen entrance: moves up to MAX_WAVE (5) children upward (y: 24 -> 0).
 * Opacity is never animated, so content is always painted even if the script is slow or blocked.
 * Under (prefers-reduced-motion: reduce) it does nothing at all.
 */
export function useScreenEntrance(containerRef: RefObject<HTMLElement | null>, keyDep: string) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const targets = Array.from(el.querySelectorAll("[data-entrance]")).slice(0, MAX_WAVE);
    if (targets.length === 0) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        motion: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        const reduce = Boolean(context.conditions?.reduce);
        // Progressive enhancement: content is painted at opacity 1 by default.
        // Only transform animates, so a slow or blocked script can never leave an empty screen.
        if (reduce) return;
        gsap.fromTo(
          targets,
          { y: TRAVEL.screen },
          {
            y: 0,
            duration: DUR.node,
            ease: EASE.enter,
            stagger: STAGGER,
            clearProps: "transform",
          },
        );
      },
    );

    return () => {
      mm.revert();
    };
  }, [containerRef, keyDep]);
}
