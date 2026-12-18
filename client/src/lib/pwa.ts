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

  // Whether a worker was already running this page. On a first visit there is
  // none, and the worker that installs now must not reload the page: that made
  // the app boot twice, which is what left the screen on its skeleton for
  // seconds on a phone.
  const hadController = Boolean(navigator.serviceWorker.controller);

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

        // The worker caches only the shell while it installs. The rest of the
        // build (every screen, every font) is copied after the page has painted,
        // four files at a time, so a cold install never competes with the first
        // screen for the connection.
        const warm = () => {
          void navigator.serviceWorker.ready
            .then((ready) => ready.active?.postMessage("warm"))
            .catch(() => {});
        };
        if (document.readyState === "complete") {
          const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
          if (typeof idle === "function") idle(warm, { timeout: 4000 });
          else window.setTimeout(warm, 2000);
        } else {
          window.addEventListener("load", () => window.setTimeout(warm, 1200), { once: true });
        }
      })
      .catch(() => {
        // Offline support is an addition, not a requirement: if the browser
        // refuses the worker the app keeps working exactly as it did before.
      });
  };

  // The new worker claimed the page: reload once, guarded so a reload loop is
  // impossible. Only when a worker was already running this page: on a first
  // visit the claim is the install finishing, not a new build replacing one.
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });

  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
