import { cn } from "@/lib/utils";

type StudyOrbSceneProps = {
  className?: string;
};

/**
 * Lightweight CSS/SVG atmospheric accent replacing the legacy WebGL orb.
 * Zero canvas loops, zero GPU overhead, automatically honors reduced motion.
 */
export default function StudyOrbScene({ className = "" }: StudyOrbSceneProps) {
  return (
    <div className={cn("sf-3d-scene", className)} aria-hidden="true">
      <div className="sf-orb-atmo">
        <span className="sf-orb-atmo-halo" />
        <span className="sf-orb-atmo-ring" />
        <span className="sf-orb-atmo-ring is-inner" />
      </div>
    </div>
  );
}
