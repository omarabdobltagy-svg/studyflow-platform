import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { gsap } from "gsap";
import { DUR, EASE } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";

export type SieTheme = "dark" | "light" | "contrast";

interface ThemeCtxValue {
  theme: SieTheme;
  setTheme: (next: SieTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeCtxValue | null>(null);
const STORAGE_KEY = "sie-theme";

function readStoredTheme(): SieTheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" || val === "contrast" ? val : null;
  } catch {
    return null;
  }
}

/**
 * The one place a theme's browser chrome colour is written down. index.html's
 * pre-paint script and manifest.webmanifest carry the same three values: dark is
 * the obsidian ground, light the sand ground, contrast pure black.
 */
export const THEME_COLOR: Record<SieTheme, string> = {
  dark: "#0B0E14",
  light: "#F5F0EA",
  contrast: "#000000",
};

function applyThemeToDom(theme: SieTheme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark" || theme === "contrast");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore storage quota */
  }
}

export function SieThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<SieTheme>(() => {
    if (typeof document === "undefined") return "dark";
    // A choice saved on this device wins over the markup default (index.html ships data-theme="dark").
    const stored = readStoredTheme();
    if (stored) return stored;
    const ds = document.documentElement.dataset.theme;
    if (ds === "light" || ds === "dark" || ds === "contrast") return ds;
    return "dark";
  });

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: SieTheme) => {
      if (next === theme) return;
      if (prefersReducedMotion()) {
        setThemeState(next);
        return;
      }
      // Subtle 180ms surface cross-fade overlay (no harsh flash)
      const prevBg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#14171A";
      const veil = document.createElement("div");
      veil.setAttribute("aria-hidden", "true");
      veil.style.position = "fixed";
      veil.style.inset = "0";
      veil.style.pointerEvents = "none";
      veil.style.zIndex = "9999";
      veil.style.backgroundColor = prevBg;
      veil.style.opacity = "0.55";
      document.body.appendChild(veil);

      setThemeState(next);
      gsap.to(veil, {
        opacity: 0,
        duration: DUR.state,
        ease: EASE.std,
        onComplete: () => {
          veil.remove();
        },
      });
    },
    [theme],
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [setTheme, theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useSieTheme(): ThemeCtxValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useSieTheme must be used inside SieThemeProvider");
  return ctx;
}
