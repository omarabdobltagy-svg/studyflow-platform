/**
 * The demo: the whole platform, with a full plan behind it, and no account.
 *
 * Someone opening the app for the first time, or a person reviewing it, should
 * be able to see it working in one second instead of building a profile first.
 * `?demo=1` does that, and so does the button on the account screen.
 *
 * The demo is its own account, and a read-only one. It runs on a guest session,
 * which the server keeps apart from every real student, and nothing it does is
 * written anywhere but this browser: a finished step is remembered here so the
 * interaction feels real, and the server is never asked to save it.
 */

import { enterGuestMode, exitGuestMode } from "./auth";

const DEMO_KEY = "sie-demo-mode";

/**
 * Demo mode is a browsing state, not an account state.
 *
 * The flag lives in localStorage, so a device that once opened the demo kept
 * saying «حساب تجريبي — البيانات دي مش بتاعتك» on every screen afterwards,
 * even for a student signed into his own account. A signed-in session always
 * wins: the flag is ignored, and the next login clears it.
 */
export function isDemoMode(): boolean {
  try {
    if (localStorage.getItem(DEMO_KEY) !== "1") return false;
    if (localStorage.getItem("sie-auth-token")) return false;
    return true;
  } catch {
    return false;
  }
}

/** Called on a successful sign-in: the demo state belongs to the visitor, not
 *  to the account he just entered. */
export function clearDemoMode(): void {
  try {
    localStorage.removeItem(DEMO_KEY);
  } catch {
    /* storage blocked: nothing was stored either */
  }
}

export function enterDemoMode(): void {
  try {
    localStorage.setItem(DEMO_KEY, "1");
  } catch {
    /* storage blocked: the demo still runs for this tab */
  }
  // The demo is a guest: no account, and the gate lets it through.
  enterGuestMode();
}

export function exitDemoMode(): void {
  try {
    localStorage.removeItem(DEMO_KEY);
  } catch {
    /* ignore storage error */
  }
  exitGuestMode();
}

/**
 * Read the mode off the address bar, once, before the app renders. `?demo=1`
 * opens the demo; `?demo=0` leaves it, so a link can hand the device back.
 */
export function applyDemoFromUrl(): boolean {
  if (typeof window === "undefined") return false;
  let demo: string | null = null;
  try {
    demo = new URLSearchParams(window.location.search).get("demo");
  } catch {
    return false;
  }
  if (demo === "1" || demo === "true") {
    enterDemoMode();
    return true;
  }
  if (demo === "0" || demo === "false") {
    exitDemoMode();
  }
  return false;
}
