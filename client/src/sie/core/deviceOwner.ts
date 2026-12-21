/**
 * Whose device data is this?
 *
 * A phone is shared more often than the app assumed: the browser keeps what the
 * last student left until somebody clears it, and the next account opens on it.
 * Every key that holds something about a student — his plan, his chat, his
 * setup answers, his platform passwords — is stamped with the account that
 * wrote it, and is read back only by that account.
 *
 * A stamp of `null` belongs to a visitor with no account. An entry with no
 * stamp at all is from a build that predates this and belongs to nobody: it is
 * dropped, not handed to whoever opens the app next.
 */
const LAST_VIEWER_KEY = "sie-last-viewer";

/** The account this device is signed in as, or null for a visitor. */
export function currentAccountId(): string | null {
  try {
    const raw = localStorage.getItem(LAST_VIEWER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string | null };
    return parsed?.userId ?? null;
  } catch {
    return null;
  }
}

/** True only when the stamp names the account that is signed in now. */
export function isOwnedByCurrentAccount(owner: unknown): boolean {
  return (owner ?? null) === currentAccountId();
}

/** The stamp to write on anything saved for the current account. */
export function ownerStamp(): string | null {
  return currentAccountId();
}
