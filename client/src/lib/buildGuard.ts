/**
 * One belt for a stale page.
 *
 * The shell names the exact hashed bundles of its build, so a page that is
 * still running an older entry is a page that will ask for files the deploy
 * removed. Once per load the app compares the entry it is running with the one
 * the server is serving now: a difference reloads once, and if the difference
 * survives the reload (an edge copy that will not move) it says so instead of
 * reloading forever.
 */
const TRIED = "sie-build-guard";

function entryOf(html: string): string | null {
  const m = /assets\/index-[A-Za-z0-9_-]+\.js/.exec(html);
  return m ? m[0] : null;
}

function runningEntry(): string | null {
  const el = document.querySelector('script[type="module"][src*="/assets/index-"]');
  const src = el?.getAttribute("src");
  if (!src) return null;
  const m = /assets\/index-[A-Za-z0-9_-]+\.js/.exec(src);
  return m ? m[0] : null;
}

function showBar(): void {
  if (document.getElementById("sie-new-build")) return;
  const bar = document.createElement("button");
  bar.id = "sie-new-build";
  bar.type = "button";
  bar.textContent = "فيه نسخة جديدة — اضغط تحديث";
  bar.style.cssText =
    "position:fixed;inset-inline:0;bottom:0;z-index:2147483000;width:100%;padding:12px;border:0;" +
    "background:#f4621b;color:#0b0908;font:600 13px/1.2 system-ui;cursor:pointer";
  bar.addEventListener("click", () => window.location.reload());
  document.body.appendChild(bar);
}

export function guardBuild(): void {
  if (typeof window === "undefined" || !("fetch" in window)) return;
  const running = runningEntry();
  if (!running) return;
  void fetch("/", { cache: "reload" })
    .then((res) => (res.ok ? res.text() : ""))
    .then((html) => {
      const served = entryOf(html);
      if (!served || served === running) return;
      if (sessionStorage.getItem(TRIED) === served) {
        showBar();
        return;
      }
      sessionStorage.setItem(TRIED, served);
      window.location.reload();
    })
    .catch(() => undefined);
}
