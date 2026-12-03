import { describe, expect, it } from "vitest";
import { getFiniteMapLaneOffset } from "./home-study-map";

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
