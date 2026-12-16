import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeBootstrapSnapshot } from "@core/engine";
import { createScenarioState } from "@core/scenarios";
import { isDemoSnapshot } from "./snapshotOrigin";

describe("demo badge", () => {
  it("shows for a demo snapshot and hides for a verified one", () => {
    expect(isDemoSnapshot({ dataOrigin: "demo" })).toBe(true);
    expect(isDemoSnapshot({ dataOrigin: "verified" })).toBe(false);
    expect(isDemoSnapshot(null)).toBe(false);
    expect(isDemoSnapshot(undefined)).toBe(false);
    expect(isDemoSnapshot({})).toBe(false);
  });

  it("reads the origin the engine actually emits", () => {
    const seeded = createScenarioState("normal");
    const demoSnapshot = computeBootstrapSnapshot(seeded);
    expect(demoSnapshot.dataOrigin).toBe("demo");
    expect(isDemoSnapshot(demoSnapshot)).toBe(true);

    const verified = createScenarioState("normal");
    verified.isSeed = false;
    const verifiedSnapshot = computeBootstrapSnapshot(verified);
    expect(verifiedSnapshot.dataOrigin).toBe("verified");
    expect(isDemoSnapshot(verifiedSnapshot)).toBe(false);
  });

  it("ships a worker bundle built from the current core", () => {
    const bundle = readFileSync(new URL("../../../../edge-worker/worker.mjs", import.meta.url), "utf8");
    expect(bundle).toContain("dataOrigin");
  });
});
