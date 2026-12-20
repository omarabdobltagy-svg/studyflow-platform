/* مِحور — service worker.
 *
 * Two jobs only:
 *   1. Open the app when the phone has no network. The shell (index.html) and
 *      every hashed file the build produced are copied into a cache on install,
 *      so a cold launch in airplane mode boots the real app instead of the
 *      browser's dinosaur page.
 *   2. Keep that cache honest across deploys. The cache name is a fingerprint of
 *      this build's asset list, so a new build lands in a new cache and the old
 *      one is deleted on activate. Nothing here decides what the screens show:
 *      the last saved plan comes from the app's own snapshot in localStorage,
 *      and /api/* is never served from a cache, so a stale plan can never be
 *      presented as a fresh one.
 *
 * Deliberately not cached: anything under /api/ (the app owns its offline data
 * and its «آخر خطة متاحة» banner), the service worker itself, and the asset list.
 */

/* Rewritten at build time: a service worker whose bytes never change is a
   worker the browser never updates, which leaves a phone on an old shell. */
const SW_BUILD = "__SW_BUILD__";

const CACHE_PREFIX = "mehwar";
const ASSET_LIST_URL = "/sw-assets.json";
const SHELL_KEY = "/";

/* Files in the public folder that the build does not fingerprint. They change
   only when the brand changes, and the install step refreshes them. */
const STATIC_FILES = [
  "/manifest.webmanifest",
  "/favicon.svg",
  "/brand/mehwar-mark.svg",
  "/brand/mehwar-192.png",
  "/brand/mehwar-512.png",
  "/brand/icon-maskable-192.png",
  "/brand/icon-maskable-512.png",
  "/brand/apple-touch-icon.png",
];

/* Last-resort page: only shown if the cache is empty (first visit while
   offline, or storage cleared). It carries no data and no brand claims. */
const OFFLINE_HTML = `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>مِحور</title>
<style>html,body{margin:0;height:100%;background:#0B0E14;color:#F8F9FA;
font-family:system-ui,"Segoe UI",Tahoma,sans-serif;display:grid;place-items:center;text-align:center}
p{margin:0;font-size:15px;line-height:1.9;color:#A7ADB8;max-width:18em}
strong{display:block;font-size:22px;color:#F8F9FA;margin-bottom:10px;letter-spacing:.02em}</style>
</head><body><div><strong>مِحور</strong>
<p>مفيش نت ومفيش نسخة محفوظة على الجهاز ده. افتح التطبيق مرة واحدة والنت شغال، وبعدها هيفتح عادي.</p>
</div></body></html>`;

async function fingerprint(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 6)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/* The files the shell itself names: the entry script and stylesheet. This is
   everything the first screen needs, and it is small. */
async function shellAssetList(shellResponse) {
  const found = new Set();
  if (shellResponse && shellResponse.ok) {
    const html = await shellResponse.text();
    const pattern = /(?:href|src)="(\/assets\/[^"]+)"/g;
    let match = pattern.exec(html);
    while (match) {
      found.add(match[1]);
      match = pattern.exec(html);
    }
  }
  return Array.from(found);
}

/* The build writes /sw-assets.json next to index.html: every hashed file in the
   bundle, including the screens that are loaded lazily. If that file is missing
   (an older deploy), fall back to the shell's own script and stylesheet tags. */
async function readAssetList(shellResponse) {
  try {
    const res = await fetch(ASSET_LIST_URL, { cache: "reload" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data && data.assets) && data.assets.length > 0) {
        return data.assets.filter((p) => typeof p === "string" && p.startsWith("/"));
      }
    }
  } catch (_) {
    /* fall through to the shell */
  }
  const found = new Set();
  if (shellResponse && shellResponse.ok) {
    const html = await shellResponse.clone().text();
    const pattern = /(?:href|src)="(\/assets\/[^"]+)"/g;
    let match = pattern.exec(html);
    while (match) {
      found.add(match[1]);
      match = pattern.exec(html);
    }
  }
  return Array.from(found);
}

async function putTolerant(cache, url) {
  // /api/* عمره ما يدخل الكاش، حتى لو قايمة الأصول غلطت: خطة قديمة بتتلبّس
  // شكل خطة النهاردة أسوأ من شاشة خطأ.
  if (new URL(url, self.location.origin).pathname.startsWith("/api/")) return;
  try {
    const res = await fetch(url, { cache: "reload" });
    if (res && res.ok) await cache.put(url, res);
  } catch (_) {
    /* One missing file must not fail the whole install. The runtime strategies
       below still cache it on first use. */
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      let shell = null;
      try {
        shell = await fetch(SHELL_KEY, { cache: "reload" });
      } catch (_) {
        shell = null;
      }
      // The cache name is the commit this file was stamped with at build time,
      // so a deploy lands in a new cache and the old one is deleted on activate.
      const cacheName = `${CACHE_PREFIX}-${SW_BUILD === "__SW_BUILD__" ? await fingerprint("dev") : SW_BUILD}`;
      self.__mehwarBuildCache = cacheName;
      const cache = await caches.open(cacheName);

      if (shell && shell.ok) {
        await cache.put(SHELL_KEY, shell.clone());
        await cache.put("/index.html", shell.clone());
      }
      // Only the shell and the two files it names, plus the unhashed brand files.
      //
      // This used to download the whole build here: 154 files and 2.8 MB, in
      // parallel with the page's own first load. On a phone that starved the
      // page's own requests and left the first screen on its skeleton for five
      // to seven seconds. The rest is warmed after the page has painted, four
      // files at a time, by warmRest().
      const shellAssets = shell ? await shellAssetList(shell.clone()) : [];
      await Promise.all([
        ...shellAssets.map((url) => putTolerant(cache, url)),
        ...STATIC_FILES.map((url) => putTolerant(cache, url)),
      ]);
      // A new build should take over on the next navigation instead of waiting
      // for every tab to close.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const current = self.__mehwarBuildCache;
      if (current) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith(`${CACHE_PREFIX}-`) && key !== current)
            .map((key) => caches.delete(key)),
        );
      }
      // If the worker was stopped between install and activate the name is gone;
      // deleting nothing is the safe half of this. The next build cleans up.
      await self.clients.claim();
      // No client is navigated or reloaded from here. This used to navigate
      // every open page onto the new build, which made the app boot twice on a
      // first visit and again on every deploy: the student watched the same
      // screen start over and fall back to its skeleton. A page that meets a
      // chunk from a build that is gone reloads itself once, which is the only
      // case that needs it.
    })(),
  );
});

/* After activate there is exactly one build cache; find it rather than trusting
   a module-level variable, which does not survive the worker being stopped. */
async function activeCache() {
  const keys = await caches.keys();
  const buildCaches = keys.filter((key) => key.startsWith(`${CACHE_PREFIX}-`));
  if (buildCaches.length === 0) return null;
  if (self.__mehwarBuildCache && buildCaches.includes(self.__mehwarBuildCache)) {
    return caches.open(self.__mehwarBuildCache);
  }
  if (buildCaches.length === 1) return caches.open(buildCaches[0]);
  // More than one means an activate has not finished yet. The cache with the most
  // entries is the one this build filled.
  const opened = await Promise.all(buildCaches.map((name) => caches.open(name)));
  let best = opened[0];
  let bestSize = (await best.keys()).length;
  for (const candidate of opened.slice(1)) {
    const size = (await candidate.keys()).length;
    if (size >= bestSize) {
      best = candidate;
      bestSize = size;
    }
  }
  return best;
}

async function networkFirstShell(request) {
  const cache = await activeCache();
  try {
    const res = await fetch(request, { cache: "reload" });
    const isHtml = (res.headers.get("content-type") || "").includes("text/html");
    if (res && res.ok && isHtml && cache) {
      await cache.put(SHELL_KEY, res.clone());
      await cache.put("/index.html", res.clone());
    }
    return res;
  } catch (error) {
    const cached = cache ? (await cache.match(SHELL_KEY)) || (await cache.match("/index.html")) : null;
    if (cached) return cached;
    return new Response(OFFLINE_HTML, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
}

async function cacheFirst(request) {
  const cache = await activeCache();
  if (cache) {
    const hit = await cache.match(request, { ignoreSearch: false });
    if (hit) return hit;
  }
  const res = await fetch(request);
  // Hashed build files never change under the same name, so they are safe to
  // keep. Anything else (an asset from a deploy this worker does not know) is
  // left to the network.
  if (cache && res && res.ok && new URL(request.url).pathname.startsWith("/assets/")) {
    await cache.put(request, res.clone());
  }
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await activeCache();
  const cached = cache ? await cache.match(request) : null;
  const network = fetch(request)
    .then(async (res) => {
      if (cache && res && res.ok) await cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js" || url.pathname === ASSET_LIST_URL) return;
  // The app decides what to show when a call fails; a cached answer here would
  // dress old numbers up as today's.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstShell(request));
    return;
  }
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.pathname.startsWith("/brand/") || url.pathname === "/manifest.webmanifest" || url.pathname === "/favicon.svg") {
    event.respondWith(staleWhileRevalidate(request));
  }
});

/* Copy the rest of the build into the cache, now that the page has painted.
   Four at a time, so a phone on mobile data is never fighting itself. */
async function warmRest() {
  const cache = await activeCache();
  if (!cache) return;
  const assets = await readAssetList(null);
  const missing = [];
  for (const url of assets) {
    const hit = await cache.match(url);
    if (!hit) missing.push(url);
  }
  let index = 0;
  const lane = async () => {
    while (index < missing.length) {
      const url = missing[index++];
      await putTolerant(cache, url);
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()]);
}

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") void self.skipWaiting();
  if (event.data === "warm") event.waitUntil(warmRest().catch(() => {}));
});

/* ---------------------------------------------------------------------------
 * The daily reminder.
 *
 * The Worker sends a push message: { title, body, url }. Nothing here decides
 * the words; this only makes the phone show them and open the right screen.
 * One tag, so a second reminder replaces the first instead of stacking up.
 * ------------------------------------------------------------------------- */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "مِحور";
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/brand/mehwar-192.png",
    badge: "/brand/mehwar-192.png",
    dir: "rtl",
    lang: "ar",
    tag: "mehwar-reminder",
    renotify: false,
    data: { url: typeof data.url === "string" && data.url ? data.url : "/week" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

/* A tap focuses the app he already has open, or opens it on the plan. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus();
          if (client.navigate) await client.navigate(target).catch(() => null);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
