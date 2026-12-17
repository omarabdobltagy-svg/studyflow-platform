/**
 * The account, from the browser's side.
 *
 * Every call goes to the same worker that serves the app, with the session
 * cookie sent along. A failure carries the worker's own Arabic sentence, so the
 * screen can say what actually happened (wrong password, unknown account,
 * duplicate signup, session expired) instead of a generic error.
 */

export interface Viewer {
  authenticated: boolean;
  userId: string | null;
  identifierMasked: string | null;
  displayName: string | null;
}

export class AuthError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

const ANON: Viewer = { authenticated: false, userId: null, identifierMasked: null, displayName: null };

/**
 * The last account this device was signed in with.
 *
 * An installed app opens without a network, and the shell refuses to show the
 * planner until it knows who is signed in. A network failure says nothing about
 * the session (the cookie may still be valid), so the last answer the server gave
 * is kept here and used only when the call itself never reached the server. It
 * never grants anything: every write still goes to the server, which checks the
 * cookie on its own.
 */
const LAST_VIEWER_KEY = "sie-last-viewer";

function saveLastViewer(viewer: Viewer): void {
  try {
    if (viewer.authenticated) localStorage.setItem(LAST_VIEWER_KEY, JSON.stringify(viewer));
    else localStorage.removeItem(LAST_VIEWER_KEY);
  } catch {
    /* ignore storage error */
  }
}

function loadLastViewer(): Viewer | null {
  try {
    const raw = localStorage.getItem(LAST_VIEWER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Viewer;
    return parsed && parsed.authenticated ? parsed : null;
  } catch {
    return null;
  }
}

function clearLastViewer(): void {
  try {
    localStorage.removeItem(LAST_VIEWER_KEY);
  } catch {
    /* ignore storage error */
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/core${path}`, {
      credentials: "include",
      headers: { "content-type": "application/json" },
      ...init,
    });
  } catch {
    throw new AuthError("مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني بعد شوية", 0);
  }
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new AuthError("استجابة غير صالحة من السيرفر", res.status);
  }
  if (!res.ok) {
    const message =
      (typeof parsed.errorAr === "string" && parsed.errorAr) ||
      (typeof parsed.error === "string" && parsed.error) ||
      "حصل خطأ — جرّب تاني";
    throw new AuthError(message, res.status);
  }
  return parsed as T;
}

export async function fetchViewer(): Promise<Viewer> {
  try {
    const out = await call<{ viewer?: Viewer }>("/auth/me");
    const viewer = out.viewer ?? ANON;
    saveLastViewer(viewer);
    return viewer;
  } catch (err) {
    // A network failure or a broken response says nothing about the session.
    // Only the server's own "not signed in" answer may send someone to the gate.
    if (err instanceof AuthError && (err.status === 0 || err.status >= 500)) {
      const remembered = loadLastViewer();
      if (remembered) return remembered;
      throw err;
    }
    return ANON;
  }
}

export async function signIn(identifier: string, password: string): Promise<Viewer> {
  const out = await call<{ viewer: Viewer }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
  return out.viewer;
}

export async function signUp(identifier: string, password: string, displayName: string): Promise<Viewer> {
  const out = await call<{ viewer: Viewer }>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ identifier, password, displayName }),
  });
  return out.viewer;
}

export async function signOut(): Promise<void> {
  await call("/auth/logout", { method: "POST" });
  clearLastViewer();
}
