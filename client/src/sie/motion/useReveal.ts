import { useEffect, type RefObject } from "react";
import { DUR, EASE, gsap, TRAVEL } from "./motion";

/**
 * Section reveal driven by ScrollTrigger (`once: true`, trigger attached to section itself).
 * Disables ScrollTrigger completely when `(prefers-reduced-motion: reduce)` matches.
 */
export function useReveal(sectionRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        reduce: "(prefers-reduced-motion: reduce)",
        motion: "(prefers-reduced-motion: no-preference)",
      },
      (context) => {
        if (context.conditions?.reduce) {
          return;
        }
        gsap.fromTo(
          el,
          { y: TRAVEL.panel },
          {
            y: 0,
            duration: DUR.panel,
            ease: EASE.enter,
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              once: true,
            },
          },
        );
      },
    );

    return () => {
      mm.revert();
    };
  }, [sectionRef]);
}
