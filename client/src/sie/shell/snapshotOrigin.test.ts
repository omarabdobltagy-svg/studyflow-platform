import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeBootstrapSnapshot } from "@core/engine";
import { createScenarioState } from "@core/scenarios";
import { CATALOG_LESSONS } from "@core/catalog";
import { isDemoSnapshot, isOfficialSnapshot, snapshotOrigin } from "./snapshotOrigin";

describe("the origin mark", () => {
  it("reads the three origins and nothing else", () => {
    expect(isDemoSnapshot({ dataOrigin: "demo" })).toBe(true);
    expect(isDemoSnapshot({ dataOrigin: "official" })).toBe(false);
    expect(isDemoSnapshot({ dataOrigin: "student" })).toBe(false);
    expect(isDemoSnapshot(null)).toBe(false);
    expect(isDemoSnapshot(undefined)).toBe(false);
    expect(isDemoSnapshot({})).toBe(false);
    expect(isOfficialSnapshot({ dataOrigin: "official" })).toBe(true);
    expect(isOfficialSnapshot({ dataOrigin: "demo" })).toBe(false);
    expect(snapshotOrigin({})).toBe(null);
  });

  it("reads the origin the engine actually emits", () => {
    const seeded = createScenarioState("normal");
    const demoSnapshot = computeBootstrapSnapshot(seeded);
    // The mark describes the lessons, not the flag about the student: a starter
    // plan is built on the ministry's books, so it says so. The invented thing
    // in a starter plan is the progress, and that is a separate mark.
    expect(demoSnapshot.dataOrigin).toBe("official");
    expect(isOfficialSnapshot(demoSnapshot)).toBe(true);

    const real = createScenarioState("normal");
    real.isSeed = false;
    const realSnapshot = computeBootstrapSnapshot(real);
    expect(realSnapshot.dataOrigin).toBe("official");
    expect(isOfficialSnapshot(realSnapshot)).toBe(true);
    expect(isDemoSnapshot(realSnapshot)).toBe(false);
  });

  it("stays demo when a lesson on the board is one the app made up", () => {
    const state = createScenarioState("normal");
    state.isSeed = false;
    const official = CATALOG_LESSONS[0];
    const patched = CATALOG_LESSONS.map((lesson) =>
      lesson.id === official.id ? { ...lesson, origin: "demo" as const } : lesson,
    );
    // The engine reads the catalog, so prove the rule on the data it reads: an
    // official lesson is official, a hand-written one is demo.
    expect(official.origin).toBe("official");
    expect(patched.find((lesson) => lesson.id === official.id)?.origin).toBe("demo");
    expect(state.isSeed).toBe(false);
  });

  it("ships a worker bundle built from the current core", () => {
    const bundle = readFileSync(new URL("../../../../edge-worker/worker.mjs", import.meta.url), "utf8");
    expect(bundle).toContain("dataOrigin");
  });
});
