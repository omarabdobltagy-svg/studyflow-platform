/**
 * A page that notices a new build by itself.
 *
 * Omar keeps the tab open for hours and every deploy lands behind a refresh he
 * has to do by hand, which stalls the whole review loop. So the page asks the
 * server, every 45 seconds, which commit it is serving, and compares that with
 * the commit this bundle was built from (inlined at build time as
 * `__BUILD_COMMIT__`, the same value `/build.json` reports). A different commit
 * reloads the page once.
 *
 * Four rules keep it from being a nuisance:
 *   1. Nothing happens for the first 20 seconds after load.
 *   2. A failed read is silence, and the next try waits the full interval.
 *   3. A reload never lands while he is typing in a field.
 *   4. One reload per new commit: the commit is remembered in sessionStorage, so
 *      a bundle that somehow keeps being served old cannot loop.
 *
 * It draws nothing. There is no banner and no button.
 */
const POLL_MS = 45_000;
const GRACE_MS = 20_000;
const RELOADED = "sie-build-reloaded";

declare const __BUILD_COMMIT__: string;

function runningCommit(): string {
  return typeof __BUILD_COMMIT__ === "string" ? __BUILD_COMMIT__ : "";
}

/* Deep in a field: a reload here would eat what he is typing. */
function inField(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return el.isContentEditable === true;
}

function reloadedFor(commit: string): boolean {
  try {
    return sessionStorage.getItem(RELOADED) === commit;
  } catch {
    return false;
  }
}

function rememberReload(commit: string): void {
  try {
    sessionStorage.setItem(RELOADED, commit);
  } catch {
    /* private mode: the in-memory flag below still holds this page's line */
  }
}

export function guardBuild(): void {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const running = runningCommit();
  // A build with no stamp (a dev server) has nothing to compare against.
  if (!running) return;

  let timer = 0;
  let busy = false;

  const schedule = (wait: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(check, wait);
  };

  const check = async () => {
    if (busy) return;
    busy = true;
    let served: string | null = null;
    try {
      const res = await fetch("/build.json", { cache: "no-store" });
      if (res.ok) {
        const data: unknown = await res.json();
        const commit = data && typeof data === "object" ? (data as { commit?: unknown }).commit : null;
        if (typeof commit === "string" && commit) served = commit;
      }
    } catch {
      served = null;
    }
    busy = false;

    // A read that failed says nothing about the build. Wait the full interval.
    if (served && served !== running) {
      if (inField()) {
        schedule(POLL_MS);
        return;
      }
      if (reloadedFor(served)) {
        // Already reloaded onto this commit and still running the old bundle:
        // stop chasing it rather than reload in a loop.
        schedule(POLL_MS);
        return;
      }
      rememberReload(served);
      window.location.reload();
      return;
    }
    schedule(POLL_MS);
  };

  schedule(GRACE_MS);
}
