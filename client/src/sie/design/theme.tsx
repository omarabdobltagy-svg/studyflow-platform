import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { DUR, EASE } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import { DEFAULT_PALETTE, isSiePalette, type SiePalette } from "./palettes";

/** The mode is how bright the app is; the palette is what colour it is made of. */
export type SieMode = "dark" | "light" | "contrast";
/** Kept as the old name so screens that only care about brightness still work. */
export type SieTheme = SieMode;

interface ThemeCtxValue {
  mode: SieMode;
  theme: SieMode;
  palette: SiePalette;
  setMode: (next: SieMode) => void;
  setTheme: (next: SieMode) => void;
  setPalette: (next: SiePalette) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeCtxValue | null>(null);

const MODE_KEY = "sie-theme";
const PALETTE_KEY = "sie-palette";

function readStoredMode(): SieMode | null {
  try {
    const val = localStorage.getItem(MODE_KEY);
    return val === "light" || val === "dark" || val === "contrast" ? val : null;
  } catch {
    return null;
  }
}

function readStoredPalette(): SiePalette | null {
  try {
    const val = localStorage.getItem(PALETTE_KEY);
    return isSiePalette(val) ? val : null;
  } catch {
    return null;
  }
}

function systemMode(): SieMode {
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/**
 * The three grounds, for the browser chrome. The live value is read from --bg
 * after the palette is applied; these are the pre-paint fallbacks that
 * index.html carries too, so the first frame is never the wrong colour.
 */
export const THEME_COLOR: Record<SieMode, string> = {
  dark: "#131210",
  light: "#F2EDE4",
  contrast: "#000000",
};

function applyToDom(mode: SieMode, palette: SiePalette): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.dataset.palette = palette;
  root.classList.toggle("dark", mode === "dark" || mode === "contrast");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const live = getComputedStyle(root).getPropertyValue("--bg").trim();
    meta.setAttribute("content", live || THEME_COLOR[mode]);
  }
}

export function SieThemeProvider({ children }: { children: React.ReactNode }) {
  // A choice saved on this device wins. With nothing saved the mode follows the
  // system, and keeps following it until the student picks one.
  const [modeOverridden, setModeOverridden] = useState<boolean>(false);
  const [mode, setModeState] = useState<SieMode>(() => {
    /* ثيم واحد: الغامق. القيمة القديمة المحفوظة على الجهاز بتتمسح، ومفيش
       شاشة بتقرا إعداد ثيم تاني. */
    try {
      localStorage.removeItem(MODE_KEY);
    } catch {
      /* التخزين مقفول: مفيش حاجة نمسحها */
    }
    const stored = null;
    if (stored) return stored;
    if (typeof document === "undefined") return "dark";
    const ds = document.documentElement.dataset.theme;
    if (ds === "light" || ds === "dark" || ds === "contrast") return ds;
    /* ثيم واحد للتطبيق: الغامق الدافي هو الافتراضي، مش تفضيل النظام. الطالب
       اللي عايز فاتح بيختاره من الإعدادات ويفضل محفوظ. */
    return "dark";
  });
  const paletteChosen = useRef(false);
  const [palette, setPaletteState] = useState<SiePalette>(() => {
    if (typeof document === "undefined") return DEFAULT_PALETTE;
    const ds = document.documentElement.dataset.palette;
    return readStoredPalette() ?? (isSiePalette(ds) ? ds : DEFAULT_PALETTE);
  });

  useEffect(() => {
    applyToDom(mode, palette);
    try {
      localStorage.setItem(MODE_KEY, mode);
      // Only a choice is stored. Writing the default here froze whatever the
      // default happened to be on first load into every student's storage, so
      // changing the default later reached nobody.
      if (paletteChosen.current || readStoredPalette()) {
        localStorage.setItem(PALETTE_KEY, palette);
      }
    } catch {
      /* storage blocked: the choice still holds for this session */
    }
  }, [mode, palette]);

  /* Dark/light follows the system until the student overrides it. */
  useEffect(() => {
    if (modeOverridden || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => setModeState((current) => (current === "contrast" ? current : systemMode()));
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [modeOverridden]);

  const setMode = useCallback(
    (next: SieMode) => {
      setModeOverridden(true);
      if (next === mode) return;
      if (prefersReducedMotion()) {
        setModeState(next);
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

      setModeState(next);
      gsap.to(veil, {
        opacity: 0,
        duration: DUR.state,
        ease: EASE.std,
        onComplete: () => {
          veil.remove();
        },
      });
    },
    [mode],
  );

  const toggleTheme = useCallback(() => {
    setMode(mode === "light" ? "dark" : "light");
  }, [setMode, mode]);

  const setPalette = useCallback(
    (next: SiePalette) => {
      paletteChosen.current = true;
      setPaletteState((current) => (next === current ? current : next));
    },
    [],
  );

  return (
    <ThemeContext.Provider
      value={{ mode, theme: mode, palette, setMode, setTheme: setMode, setPalette, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useSieTheme(): ThemeCtxValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useSieTheme must be used inside SieThemeProvider");
  return ctx;
}
