import { useCallback, useEffect, type RefObject } from "react";
import { DUR, EASE, gsap } from "./motion";
import { prefersReducedMotion } from "./reducedMotion";

/**
 * The signature node -> node transition (Master Prompt §4.5):
 * - Departing node scales 1 -> 0.96 & loses glow in 180ms
 * - Next node rises 0.98 -> 1 & takes glow in 240ms
 * - Connector draws scaleY 0 -> 1 in 320ms
 */
export function useNodeTransition(
  activeCardRef: RefObject<HTMLElement | null>,
  connectorRef: RefObject<HTMLElement | null>,
  activeNodeId: string | undefined,
) {
  useEffect(() => {
    const card = activeCardRef.current;
    const conn = connectorRef.current;
    if (!card || !activeNodeId) return;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.fromTo(card, { opacity: 0 }, { opacity: 1, duration: DUR.state, ease: EASE.std });
        return;
      }
      gsap.fromTo(
        card,
        { scale: 0.98, opacity: 0.85 },
        { scale: 1, opacity: 1, duration: DUR.panel, ease: EASE.enter, clearProps: "transform" },
      );
      if (conn) {
        gsap.fromTo(
          conn,
          { scaleY: 0, transformOrigin: "center top" },
          { scaleY: 1, duration: DUR.node, ease: EASE.enter, clearProps: "transform" },
        );
      }
    });

    return () => ctx.revert();
  }, [activeCardRef, connectorRef, activeNodeId]);

  const animateDeparture = useCallback(
    async (onReady: () => void) => {
      const card = activeCardRef.current;
      if (!card || prefersReducedMotion()) {
        onReady();
        return;
      }
      await gsap.to(card, {
        scale: 0.96,
        opacity: 0.4,
        boxShadow: "none",
        duration: DUR.state,
        ease: EASE.exit,
      });
      onReady();
    },
    [activeCardRef],
  );

  return { animateDeparture };
}
