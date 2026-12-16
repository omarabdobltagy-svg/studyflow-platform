/**
 * The geometry of the day canvas, kept out of the component so it can be
 * checked on its own: cards are placed on a serpentine grid with a real gap
 * between neighbours, and every wire is routed inside the gap it crosses, from
 * one card's port to the next card's port. No two cards can touch, and no wire
 * can run under a card, at any width or any number of steps.
 */

// Wide enough for the step marker to sit in the gap without touching either
// card's edge.
export const GAP_X = 88;
export const GAP_Y = 52;
export const CARD_MIN_H = 76;

export type CanvasBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
};

export type CanvasLayout = {
  pos: Map<string, CanvasBox>;
  width: number;
  height: number;
  cellW: number;
  cols: number;
};

export type CanvasEdge = {
  id: string;
  d: string;
  mid: { x: number; y: number };
  start: { x: number; y: number };
  end: { x: number; y: number };
  index: number;
};

export function canvasColumns(boardW: number): number {
  if (boardW >= 1080) return 3;
  // Two ~300px cards side by side truncate the explanation and put the step
  // marker on a card's edge, so two columns start where two cards actually fit.
  if (boardW >= 820) return 2;
  return 1;
}

export function layoutCanvas(
  items: Array<{ id: string }>,
  heights: Record<string, number>,
  boardW: number,
): CanvasLayout {
  const cols = canvasColumns(boardW);
  const cellW = cols === 1 ? boardW || 320 : (boardW - GAP_X * (cols - 1)) / cols;
  const rows: Array<Array<{ id: string }>> = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));

  const pos = new Map<string, CanvasBox>();
  let y = 0;
  rows.forEach((row, r) => {
    const rowH = Math.max(...row.map((item) => heights[item.id] ?? CARD_MIN_H));
    row.forEach((item, j) => {
      // Serpentine: an even row reads right to left, the next one left to right,
      // so consecutive steps always sit next to each other across one empty gap.
      const x = r % 2 === 0 ? boardW - cellW - j * (cellW + GAP_X) : j * (cellW + GAP_X);
      pos.set(item.id, { x: Math.max(0, x), y, w: cellW, h: heights[item.id] ?? CARD_MIN_H, row: r });
    });
    y += rowH + GAP_Y;
  });

  return { pos, width: boardW, height: Math.max(0, y - GAP_Y), cellW, cols };
}

export function canvasEdges(items: Array<{ id: string }>, layout: CanvasLayout): CanvasEdge[] {
  const out: CanvasEdge[] = [];
  for (let i = 0; i < items.length - 1; i += 1) {
    const a = layout.pos.get(items[i].id);
    const b = layout.pos.get(items[i + 1].id);
    if (!a || !b) continue;
    let start: { x: number; y: number };
    let end: { x: number; y: number };
    let d: string;
    let mid: { x: number; y: number };
    if (a.row === b.row) {
      const goingLeft = b.x < a.x;
      start = { x: goingLeft ? a.x : a.x + a.w, y: a.y + a.h / 2 };
      end = { x: goingLeft ? b.x + b.w : b.x, y: b.y + b.h / 2 };
      const mx = (start.x + end.x) / 2;
      d = `M ${start.x} ${start.y} C ${mx} ${start.y}, ${mx} ${end.y}, ${end.x} ${end.y}`;
      mid = { x: mx, y: (start.y + end.y) / 2 };
    } else {
      // The turn between rows: the curve leaves the card's bottom port and lands
      // on the next card's top port, and every control point stays inside the
      // empty band between the two rows.
      start = { x: a.x + a.w / 2, y: a.y + a.h };
      end = { x: b.x + b.w / 2, y: b.y };
      const my = (start.y + end.y) / 2;
      d = `M ${start.x} ${start.y} C ${start.x} ${my}, ${end.x} ${my}, ${end.x} ${end.y}`;
      mid = { x: (start.x + end.x) / 2, y: my };
    }
    out.push({ id: `edge_${i}`, d, mid, start, end, index: i });
  }
  return out;
}
