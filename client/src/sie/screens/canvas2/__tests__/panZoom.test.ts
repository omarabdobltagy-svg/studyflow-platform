import { describe, expect, it } from "vitest";
import {
  capVelocity,
  decay,
  rubberBand,
  shouldStop,
  velocity,
  withRubberBand,
  zoomAt,
} from "../panZoom";

describe("rubberBand (§6.5)", () => {
  /* الصيغة [S] من المواصفة: f(x,d) = (1 - 1/((x*c/d)+1)) * d، وc = 0.55.
     أمثلة الملف (~19px عند 40) تقريبية ومش مطابقة للصيغة نفسها — الصيغة هي
     اللي بتنفّذ، والأرقام دي هي مخرجاتها الحقيقية. */
  it("small overshoot moves at about c*x", () => {
    expect(rubberBand(40, 800)).toBeCloseTo(21.4, 1);
  });
  it("larger overshoot gives less per pixel", () => {
    expect(rubberBand(200, 800)).toBeCloseTo(96.7, 1);
    expect(rubberBand(200, 800) / 200).toBeLessThan(rubberBand(40, 800) / 40);
  });
  it("asymptotes below the extent", () => {
    expect(rubberBand(100000, 800)).toBeLessThan(800);
  });
  it("no overshoot, no movement", () => {
    expect(rubberBand(0, 800)).toBe(0);
  });
  it("inside the limits nothing moves", () => {
    expect(withRubberBand(50, 0, 100, 800)).toBe(50);
  });
  it("past the limit it gives, not jumps", () => {
    const v = withRubberBand(120, 0, 100, 800);
    expect(v).toBeGreaterThan(100);
    expect(v).toBeLessThan(140);
  });
});

describe("zoomAt (§6.3)", () => {
  it("keeps the focal point fixed", () => {
    const start = { tx: 0, ty: 0, z: 1 };
    const focal = { x: 200, y: 300 };
    const out = zoomAt(start, focal, 2);
    // النقطة اللي كانت عند 200 تفضل عند 200
    expect(out.tx + focal.x * out.z).toBeCloseTo(focal.x, 6);
    expect(out.ty + focal.y * out.z).toBeCloseTo(focal.y, 6);
  });
  it("zooming out also keeps the focal point fixed", () => {
    const start = { tx: -100, ty: -50, z: 2 };
    const focal = { x: 120, y: 90 };
    const out = zoomAt(start, focal, 1);
    /* النقطة اللي تحت الصباع في إحداثيات العالم هي اللي بتفضل ثابتة. */
    expect((focal.x - out.tx) / out.z).toBeCloseTo((focal.x - start.tx) / start.z, 6);
    expect((focal.y - out.ty) / out.z).toBeCloseTo((focal.y - start.ty) / start.z, 6);
  });
});

describe("velocity and momentum (§6.6)", () => {
  it("averages the last 100ms, not the last event", () => {
    const v = velocity([
      { t: 0, x: 0, y: 0 },
      { t: 50, x: 500, y: 0 },
      { t: 100, x: 600, y: 0 },
    ]);
    expect(v.x).toBeCloseTo(6, 6);
  });
  it("caps a hard fling at 3.5 px/ms", () => {
    const v = capVelocity({ x: 30, y: 40 });
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(3.5, 6);
  });
  it("decays and eventually stops", () => {
    let v = { x: 1, y: 0 };
    for (let i = 0; i < 4000; i += 1) v = decay(v, 16);
    expect(shouldStop(v)).toBe(true);
  });
});
