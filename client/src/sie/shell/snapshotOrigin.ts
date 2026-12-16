import type { DataOrigin } from "@core/types";

/**
 * The demo badge belongs to the data, not to the screen: it shows exactly when
 * the snapshot says its numbers are seeded demo data. A snapshot that does not
 * say where it came from is not demo by default.
 */
export function isDemoSnapshot(
  snapshot: { dataOrigin?: DataOrigin | null } | null | undefined,
): boolean {
  return snapshot?.dataOrigin === "demo";
}
