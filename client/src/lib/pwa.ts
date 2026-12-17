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
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        // Ask for a fresh worker on every launch and whenever the app comes
        // back to the foreground. Without this a phone keeps the worker it
        // installed weeks ago, because browsers only check on their own clock.
        const check = () => void registration.update().catch(() => {});
        check();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") check();
        });

        registration.addEventListener("updatefound", () => {
          const next = registration.installing;
          if (!next) return;
          next.addEventListener("statechange", () => {
            if (next.state === "installed" && navigator.serviceWorker.controller) {
              // A newer build is ready. Take it now, then reload once so the
              // screen the student is looking at is the build he is running.
              next.postMessage("SKIP_WAITING");
            }
          });
        });
      })
      .catch(() => {
        // Offline support is an addition, not a requirement: if the browser
        // refuses the worker the app keeps working exactly as it did before.
      });
  };

  // The new worker claimed the page: reload once, guarded so a reload loop is
  // impossible. A reload keeps the same URL, so nothing the student was doing
  // is lost beyond the page state the app already restores.
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
