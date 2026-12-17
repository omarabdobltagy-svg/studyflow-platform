/**
 * Turns مِحور into an installed app that opens without a network.
 *
 * The registration is the only line the app itself needs: everything else lives
 * in /sw.js, which copies the build's files into a cache and serves them when the
 * phone is offline. Registration happens after the first paint so a slow or
 * refused service worker never delays the screens.
 *
 * Production only. A service worker in front of the dev server would cache the
 * dev HTML and then serve it after the next change, which looks like a broken
 * build rather than a cache.
 */
export function registerMehwarServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

  const register = () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Offline support is an addition, not a requirement: if the browser
      // refuses the worker the app keeps working exactly as it did before.
    });
  };

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
