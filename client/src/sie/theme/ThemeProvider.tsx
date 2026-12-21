import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEFAULT_THEME, getTheme, isThemeId } from "./registry";
import type { ColorMode, OpticalTier, ThemeCapabilities, ThemeDefinition, ThemeId } from "./types";

/**
 * The theme provider: one place that says which theme is on, and the four
 * attributes the whole CSS system hangs off.
 *
 *   <html dir="rtl" data-theme="classic|liquid-zen" data-mode="dark|light|contrast"
 *         data-optical-tier="full|reduced|solid">
 *
 * `data-mode` and `data-palette` belong to the existing design provider
 * (design/theme.tsx) — the product already ships a mode picker and three
 * palettes, and every palette file is scoped by that attribute. This provider
 * owns the theme id and the optical tier, and mirrors the mode so a shell can
 * read all of it from one context.
 *
 * Switching a theme is a state change, never a reload: the queries and the plan
 * live above this provider, so nothing is refetched and no fingerprint moves.
 */

const THEME_KEY = "sie-theme-id";

interface ThemeCtxValue {
  themeId: ThemeId;
  theme: ThemeDefinition;
  mode: ColorMode;
  opticalTier: OpticalTier;
  capabilities: ThemeCapabilities;
  setThemeId: (next: ThemeId) => void;
}

const ThemeContext = createContext<ThemeCtxValue | null>(null);

function readStoredTheme(): ThemeId | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isThemeId(value) ? value : null;
  } catch {
    return null;
  }
}

function supportsBackdropFilter(): boolean {
  try {
    return typeof CSS !== "undefined" && (CSS.supports("backdrop-filter", "blur(1px)") || CSS.supports("-webkit-backdrop-filter", "blur(1px)"));
  } catch {
    return false;
  }
}

function media(query: string): boolean {
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/**
 * The tier the device is allowed. A phone with 4 GB or less, a browser without
 * backdrop-filter, or a student who asked for less transparency all end up on a
 * cheaper surface; the page never decides that per component.
 */
function computeCapabilities(): ThemeCapabilities {
  const deviceMemory = typeof navigator !== "undefined" && "deviceMemory" in navigator ? Number((navigator as { deviceMemory?: number }).deviceMemory ?? 0) : 0;
  const reducedTransparency = media("(prefers-reduced-transparency: reduce)");
  const backdrop = supportsBackdropFilter();
  let opticalTier: OpticalTier = "full";
  if (!backdrop || reducedTransparency) opticalTier = "solid";
  else if (deviceMemory > 0 && deviceMemory <= 4) opticalTier = "reduced";
  return {
    supportsBackdropFilter: backdrop,
    prefersReducedTransparency: reducedTransparency,
    prefersReducedMotion: media("(prefers-reduced-motion: reduce)"),
    opticalTier,
    deviceMemory,
  };
}

function applyTheme(themeId: ThemeId, tier: OpticalTier): void {
  const root = document.documentElement;
  root.dataset.theme = themeId;
  root.dataset.opticalTier = tier;
  root.dir = "rtl";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(() => {
    if (typeof document === "undefined") return DEFAULT_THEME;
    const fromDom = document.documentElement.dataset.theme;
    if (isThemeId(fromDom) && getTheme(fromDom).available) return fromDom;
    return readStoredTheme() ?? DEFAULT_THEME;
  });
  const [capabilities, setCapabilities] = useState<ThemeCapabilities>(() =>
    typeof window === "undefined"
      ? {
          supportsBackdropFilter: false,
          prefersReducedTransparency: false,
          prefersReducedMotion: false,
          opticalTier: "solid",
          deviceMemory: 0,
        }
      : computeCapabilities(),
  );
  /* The mode is the design provider's, mirrored here so a shell can read the
     whole environment from one place without a second source of truth. */
  const [mode, setMode] = useState<ColorMode>(() => {
    if (typeof document === "undefined") return "dark";
    const value = document.documentElement.dataset.mode;
    return value === "light" || value === "contrast" ? value : "dark";
  });

  useEffect(() => {
    applyTheme(themeId, capabilities.opticalTier);
  }, [themeId, capabilities.opticalTier]);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const value = root.dataset.mode;
      setMode(value === "light" || value === "contrast" ? value : "dark");
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-mode"] });
    return () => observer.disconnect();
  }, []);

  /* A phone that drops frames during scroll can be moved down a tier without
     touching the student's settings. The check runs once, after the first
     paint, so it never competes with the opening screen. */
  useEffect(() => {
    const id = window.setTimeout(() => setCapabilities(computeCapabilities()), 1500);
    return () => window.clearTimeout(id);
  }, []);

  const setThemeId = useCallback((next: ThemeId) => {
    if (!getTheme(next).available) return;
    setThemeIdState(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage refused: the choice holds for this session */
    }
  }, []);

  const value = useMemo<ThemeCtxValue>(
    () => ({ themeId, theme: getTheme(themeId), mode, opticalTier: capabilities.opticalTier, capabilities, setThemeId }),
    [themeId, mode, capabilities, setThemeId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeCtxValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
