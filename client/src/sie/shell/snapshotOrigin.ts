import type { DataOrigin } from "@core/types";

/**
 * The mark belongs to the data, not to the screen: it says where the content a
 * student is looking at actually came from. "demo" is content the app made up,
 * "official" is the ministry's own textbook, and "student" is a lecture he
 * captured from his teacher's platform. A snapshot that does not say where it
 * came from gets no mark at all, rather than being called demo by default.
 */
export function snapshotOrigin(
  snapshot: { dataOrigin?: DataOrigin | null } | null | undefined,
): DataOrigin | null {
  const origin = snapshot?.dataOrigin;
  return origin === "demo" || origin === "official" || origin === "student" ? origin : null;
}

export function isDemoSnapshot(
  snapshot: { dataOrigin?: DataOrigin | null } | null | undefined,
): boolean {
  return snapshotOrigin(snapshot) === "demo";
}

export function isOfficialSnapshot(
  snapshot: { dataOrigin?: DataOrigin | null } | null | undefined,
): boolean {
  return snapshotOrigin(snapshot) === "official";
}
