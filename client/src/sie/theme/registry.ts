import type { ThemeDefinition, ThemeId } from "./types";
import { SpatialGlassShell } from "./shells/SpatialGlassShell";

/**
 * The themes this build can show.
 *
 * `classic` is the whole product as it is today: the dock, the cards, the
 * palette files. It is the default and its shell is the app shell that already
 * exists, so choosing it changes nothing on screen.
 *
 * `liquid-zen` carries its own shell (floating dock, detached orb, top pill)
 * and its own token file. Choosing it re-frames the screens; it does not
 * rewrite them: the screens themselves still render the same content.
 */
export const THEMES: Record<ThemeId, ThemeDefinition> = {
  classic: {
    id: "classic",
    labelAr: "مِحور الكلاسيكي",
    Shell: null,
    layoutMode: "boxed-cards",
    navigationPattern: "fixed-bottom-bar",
    detailPresentation: "full-page-route",
    maxActiveGlassLayers: 0,
    available: true,
  },
  "liquid-zen": {
    id: "liquid-zen",
    labelAr: "Liquid Zen",
    Shell: SpatialGlassShell,
    layoutMode: "editorial-stream",
    navigationPattern: "floating-liquid-dock",
    detailPresentation: "contextual-glass-sheet",
    maxActiveGlassLayers: 3,
    available: true,
  },
};

export const DEFAULT_THEME: ThemeId = "classic";

export const THEME_IDS: ThemeId[] = ["classic", "liquid-zen"];

export function isThemeId(value: unknown): value is ThemeId {
  return value === "classic" || value === "liquid-zen";
}

/** The themes the settings row may offer: shipped ones only. */
export function availableThemes(): ThemeDefinition[] {
  return THEME_IDS.map((id) => THEMES[id]).filter((theme) => theme.available);
}

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES[id] ?? THEMES[DEFAULT_THEME];
}
