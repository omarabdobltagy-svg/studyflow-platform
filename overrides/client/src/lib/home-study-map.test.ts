import { describe, expect, it } from "vitest";
import { buildStableHomeStudyMapIds, calculateMapPinchZoom, getFiniteMapLaneOffset } from "./home-study-map";

describe("finite study-map lane geometry", () => {
  it("keeps every lane within the configured board spread even for large plans", () => {
    const offsets = Array.from({ length: 400 }, (_, index) => getFiniteMapLaneOffset(index, 400, 1.18));
    expect(Math.min(...offsets)).toBeGreaterThanOrEqual(-1.18);
    expect(Math.max(...offsets)).toBeLessThanOrEqual(1.18);
    expect(offsets[0]).toBeCloseTo(-1.18);
    expect(offsets[offsets.length - 1]).toBeCloseTo(1.18);
  });

  it("returns the center for one lane and clamps invalid lane indices", () => {
    expect(getFiniteMapLaneOffset(0, 1)).toBe(0);
    expect(getFiniteMapLaneOffset(-12, 4)).toBeCloseTo(-1.18);
    expect(getFiniteMapLaneOffset(99, 4)).toBeCloseTo(1.18);
  });
});


describe("stable execution-map task identity", () => {
  it("prefers persisted planner and existing task identities", () => {
    expect(buildStableHomeStudyMapIds([{ plannerTaskId: 41 }, { existingTask: { id: 52 } }])).toEqual(["task:41", "existing:52"]);
  });
  it("keeps a selected task identity stable when the plan is reordered", () => {
    const before = buildStableHomeStudyMapIds([{ plannerTaskId: 41 }, { plannerTaskId: 52 }]);
    const after = buildStableHomeStudyMapIds([{ plannerTaskId: 52 }, { plannerTaskId: 41 }]);
    expect(after[1]).toBe(before[0]);
    expect(after.indexOf(before[0])).toBe(1);
  });
  it("derives curriculum and fallback identities deterministically", () => {
    const steps = [
      { curriculumNodeIds: ["node-b", "node-a"], segmentIndex: 2, title: "Segment" },
      { title: "Untied step", category: "Review", day: "2026-12-04" },
    ];
    expect(buildStableHomeStudyMapIds(steps)).toEqual(buildStableHomeStudyMapIds(steps));
    expect(buildStableHomeStudyMapIds(steps)[0]).toBe("curriculum:node-a|node-b:segment:2");
    expect(buildStableHomeStudyMapIds(steps)[1]).toMatch(/^fallback:/);
  });
  it("disambiguates duplicate persisted task ids deterministically", () => {
    expect(buildStableHomeStudyMapIds([{ plannerTaskId: 7 }, { plannerTaskId: 7 }])).toEqual(["task:7", "task:7:duplicate:1"]);
  });
});

describe("two-pointer map zoom", () => {
  it("zooms proportionally while respecting camera bounds", () => {
    expect(calculateMapPinchZoom(1, 100, 130)).toBeCloseTo(1.3);
    expect(calculateMapPinchZoom(1, 100, 70)).toBeCloseTo(0.72);
    expect(calculateMapPinchZoom(1.5, 100, 180)).toBeCloseTo(1.55);
  });
  it("handles invalid distances without creating an unusable camera state", () => {
    expect(calculateMapPinchZoom(Number.NaN, 0, Number.NaN)).toBe(1);
  });
});
