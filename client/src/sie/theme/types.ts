/**
 * The contracts a theme has to satisfy.
 *
 * A theme is not a colour file: it is a shell (how the page is framed), a set
 * of token files (what the page is painted with), and the layout decisions the
 * shell makes. Everything else — the planner, the data, the routes — lives
 * above this and never reads a theme.
 *
 * `classic` is the theme the product ships today. `liquid-zen` is the second
 * one the spec asks for; until its shell exists it is a name in the type and a
 * disabled entry in the registry, never a half-painted screen.
 */

export type ThemeId = "classic" | "liquid-zen";

/** How bright the product is. `contrast` is the classic theme's third ground. */
export type ColorMode = "dark" | "light" | "contrast";

/** How much of the expensive glass the device is allowed to paint. */
export type OpticalTier = "full" | "reduced" | "solid";

export interface ThemeCapabilities {
  supportsBackdropFilter: boolean;
  prefersReducedTransparency: boolean;
  prefersReducedMotion: boolean;
  /** Protects weak Android phones without asking the student anything. */
  opticalTier: OpticalTier;
  /** deviceMemory in GB where the browser reports it; 0 when it does not. */
  deviceMemory: number;
}

/** What every shell receives. The shell never knows which screen is inside. */
export interface ShellProps {
  activeRoute: string;
  onNavigate: (route: string) => void;
  onOpenAssistant: () => void;
  children: React.ReactNode;
}

export interface ThemeDefinition {
  id: ThemeId;
  labelAr: string;
  /** Null while the theme is declared but not shipped: the picker hides it. */
  Shell: React.ComponentType<ShellProps> | null;
  layoutMode: "boxed-cards" | "editorial-stream";
  navigationPattern: "fixed-bottom-bar" | "floating-liquid-dock";
  detailPresentation: "full-page-route" | "contextual-glass-sheet";
  /** How many glass surfaces may stack. 3 is the ceiling in liquid-zen. */
  maxActiveGlassLayers: number;
  /** False until the shell and its tokens land: the settings row is disabled. */
  available: boolean;
}
