import { describe, expect, it } from "vitest";
import { GAP_X, GAP_Y, canvasEdges, layoutCanvas, type CanvasBox } from "./canvasLayout";

/** Sample the cubic bezier written into an edge's `d` attribute. */
function samplePath(d: string, steps = 40): Array<{ x: number; y: number }> {
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  expect(nums.length).toBe(8);
  const [x0, y0, c1x, c1y, c2x, c2y, x1, y1] = nums;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    points.push({
      x: u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x1,
      y: u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y1,
    });
  }
  return points;
}

function inside(box: CanvasBox, p: { x: number; y: number }, inset = 1) {
  return p.x > box.x + inset && p.x < box.x + box.w - inset && p.y > box.y + inset && p.y < box.y + box.h - inset;
}

const WIDTHS = [390, 768, 1440];
const COUNTS = [1, 2, 3, 4, 5, 7, 8];

describe("day canvas geometry", () => {
  for (const width of WIDTHS) {
    for (const count of COUNTS) {
      const items = Array.from({ length: count }, (_, i) => ({ id: `n${i}` }));
      // Deliberately uneven card heights: rows must still never touch.
      const heights = Object.fromEntries(items.map((item, i) => [item.id, 69 + (i % 3) * 18]));
      const layout = layoutCanvas(items, heights, width);

      it(`${count} cards at ${width}px never touch or overlap`, () => {
        const boxes = items.map((item) => layout.pos.get(item.id)!).filter(Boolean);
        expect(boxes).toHaveLength(count);
        for (let i = 0; i < boxes.length; i += 1) {
          for (let j = i + 1; j < boxes.length; j += 1) {
            const a = boxes[i];
            const b = boxes[j];
            const gapX = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
            const gapY = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
            expect(Math.max(gapX, gapY)).toBeGreaterThan(0);
            if (gapX > 0) expect(gapX).toBeGreaterThanOrEqual(GAP_X - 0.001);
            if (gapY > 0) expect(gapY).toBeGreaterThanOrEqual(GAP_Y - 0.001);
          }
        }
      });

      it(`${count} cards at ${width}px keep every wire outside every card`, () => {
        const boxes = items.map((item) => layout.pos.get(item.id)!);
        const edges = canvasEdges(items, layout);
        expect(edges).toHaveLength(Math.max(0, count - 1));
        for (const edge of edges) {
          const from = layout.pos.get(items[edge.index].id)!;
          const to = layout.pos.get(items[edge.index + 1].id)!;
          // The wire starts on the first card's edge and lands on the next card's edge.
          const onEdgeOf = (box: CanvasBox, p: { x: number; y: number }) =>
            (Math.abs(p.x - box.x) < 0.5 || Math.abs(p.x - (box.x + box.w)) < 0.5 || Math.abs(p.y - box.y) < 0.5 || Math.abs(p.y - (box.y + box.h)) < 0.5) &&
            p.x >= box.x - 0.5 && p.x <= box.x + box.w + 0.5 && p.y >= box.y - 0.5 && p.y <= box.y + box.h + 0.5;
          expect(onEdgeOf(from, edge.start)).toBe(true);
          expect(onEdgeOf(to, edge.end)).toBe(true);
          for (const point of samplePath(edge.d)) {
            for (const box of boxes) expect(inside(box, point)).toBe(false);
          }
          for (const box of boxes) expect(inside(box, edge.mid)).toBe(false);
        }
      });

      it(`${count} cards at ${width}px put the label in the gap`, () => {
        const boxes = items.map((item) => layout.pos.get(item.id)!);
        const edges = canvasEdges(items, layout);
        for (const edge of edges) {
          const labelBox: CanvasBox = { x: edge.mid.x - 26, y: edge.mid.y - 10, w: 52, h: 20, row: 0 };
          for (const box of boxes) {
            const overlaps =
              labelBox.x < box.x + box.w && box.x < labelBox.x + labelBox.w && labelBox.y < box.y + box.h && box.y < labelBox.y + labelBox.h;
            expect(overlaps).toBe(false);
          }
        }
      });
    }
  }

  it("uses one column on a phone, two on a tablet and three on a wide board", () => {
    expect(layoutCanvas([{ id: "a" }], {}, 350).cols).toBe(1);
    // Two columns start where two cards actually fit (canvasColumns), so a 672px
    // board still gets one.
    expect(layoutCanvas([{ id: "a" }], {}, 672).cols).toBe(1);
    expect(layoutCanvas([{ id: "a" }], {}, 820).cols).toBe(2);
    expect(layoutCanvas([{ id: "a" }], {}, 1180).cols).toBe(3);
  });
});
