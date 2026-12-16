import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomEase } from "gsap/CustomEase";

gsap.registerPlugin(ScrollTrigger, CustomEase);

export const DUR = { micro: 0.12, state: 0.18, panel: 0.24, node: 0.32 } as const;
export const EASE = {
  std: CustomEase.create("sie-std", "0.2,0.7,0.2,1"),
  enter: CustomEase.create("sie-enter", "0.16,1,0.3,1"),
  exit: CustomEase.create("sie-exit", "0.4,0,1,1"),
} as const;
export const TRAVEL = { micro: 8, panel: 16, screen: 24 } as const;
export const STAGGER = 0.04;
export const MAX_WAVE = 5;

export { gsap, ScrollTrigger };
