import { describe, expect, it } from "vitest";
import { fanPath, layoutPath, spineSegment } from "../pathLayout";

describe("fanPath (§4.2)", () => {
  it("same y: control points stay on the line", () => {
    expect(fanPath({ x: 0, y: 10 }, { x: 40, y: 10 })).toBe(
      "M 0,10 C 20,10 20,10 40,10",
    );
  });
  it("45 degrees: offset clamps to 20 on a short hop", () => {
    expect(fanPath({ x: 0, y: 0 }, { x: 40, y: 40 })).toBe(
      "M 0,0 C 20,0 20,40 40,40",
    );
  });
  it("target behind source: offset flips sign", () => {
    expect(fanPath({ x: 100, y: 0 }, { x: 0, y: 0 })).toBe(
      "M 100,0 C 50,0 50,0 0,0",
    );
  });
  it("offset ceiling is 120", () => {
    expect(fanPath({ x: 0, y: 0 }, { x: 1000, y: 0 })).toBe(
      "M 0,0 C 120,0 880,0 1000,0",
    );
  });
});

describe("spineSegment (§4.1)", () => {
  it("stops one badge radius short of the next badge", () => {
    expect(spineSegment(195, 100, 300, 14)).toBe("M 195,100 L 195,286");
  });
});

describe("layoutPath (§3.3)", () => {
  const tk = { spineX: 195, cardW: 342, badge: 28, overlap: 16, gap: 44, rowH: 56, headerH: 88 };
  it("first badge sits 24 below the header", () => {
    const out = layoutPath([{ id: "a", expanded: false, cardH: 0 }], tk);
    expect(out.badges[0]).toEqual({ x: 195, y: 112, r: 14 });
  });
  it("collapsed card is centred on its badge", () => {
    const out = layoutPath([{ id: "a", expanded: false, cardH: 0 }], tk);
    expect(out.cards[0]).toEqual({ x: 195 - 171, y: 112 - 28, w: 342, h: 56 });
  });
  it("expanded card starts 16 below the badge centre, centred on the spine", () => {
    const out = layoutPath([{ id: "a", expanded: true, cardH: 300 }], tk);
    expect(out.cards[0]).toEqual({ x: 24, y: 128, w: 342, h: 300 });
  });
  it("gap card bottom to next badge centre is exactly 44", () => {
    const out = layoutPath(
      [
        { id: "a", expanded: true, cardH: 300 },
        { id: "b", expanded: false, cardH: 0 },
      ],
      tk,
    );
    expect(out.badges[1].y - (out.cards[0].y + out.cards[0].h)).toBe(44);
  });
  it("worldH is the last card bottom plus 96", () => {
    const out = layoutPath([{ id: "a", expanded: true, cardH: 300 }], tk);
    expect(out.worldH).toBe(128 + 300 + 96);
  });
});
