/**
 * هندسة المسار — من MEHWAR-CANVAS-SPEC-v1 §3.3 و§4.6 حرفيًا.
 * دالة نقية: نفس المدخلات = نفس المسارات. البان والزوم مابيلمسوهاش (§2).
 */

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** §4.6: cubic بترتيب React Flow مع offset محدود بين ٢٠ و١٢٠. */
export function fanPath(s: Pt, t: Pt, curvature = 0.25): string {
  const dx = t.x - s.x;
  const k = clamp(0.5 * Math.abs(dx), 20, 120) * Math.sign(dx || 1);
  const c1 = { x: s.x + k, y: s.y };
  const c2 = { x: t.x - k, y: t.y };
  void curvature;
  return `M ${s.x},${s.y} C ${c1.x},${c1.y} ${c2.x},${c2.y} ${t.x},${t.y}`;
}

/**
 * §8: وصلة البلاطة — elbow مش قوس.
 * تخرج من العمود رأسيًا، تلف بزاوية ١٢px، وتوصل للبلاطة أفقيًا.
 * كل نقط فيها بين `from.y` و`to.y`، فالوصلة عمرها ما تطلع برة شريط البلاطة.
 */
export function elbowPath(from: Pt, to: Pt, radius = 12): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dir = dx >= 0 ? 1 : -1;
  if (Math.abs(dy) < 0.5) return `M ${from.x},${from.y} L ${to.x},${to.y}`;
  const sgn = dy > 0 ? 1 : -1;
  const r = Math.min(radius, Math.abs(dy), Math.abs(dx));
  const kneeY = to.y - sgn * r;
  return `M ${from.x},${from.y} L ${from.x},${kneeY} Q ${from.x},${to.y} ${from.x + dir * r},${to.y} L ${to.x},${to.y}`;
}

/** §4.1: قطعة العمود تقف قبل البادج بنصف قطره. */
export function spineSegment(x: number, y0: number, y1: number, badgeR = 16): string {
  return `M ${x},${y0} L ${x},${y1 - badgeR}`;
}

export type PathTokens = {
  spineX: number;
  cardW: number;
  badge: number;
  overlap: number;
  gap: number;
  rowH: number;
  headerH: number;
};

export type PathItem = { id: string; expanded: boolean; cardH: number };

export type PathLayout = {
  badges: (Pt & { r: number })[];
  cards: Rect[];
  segments: { i: number; d: string }[];
  worldH: number;
};

/**
 * §3.3: y[0] = headerH + 24 · top = y + overlap · y[i+1] = bottom + gap.
 * الكارت متمركز أفقيًا على العمود (§3.4)، والبادج على الحد العلوي لما يكون مفتوح،
 * وفي نص السطر لما يكون مطوي.
 */
export function layoutPath(items: PathItem[], tk: PathTokens): PathLayout {
  const badges: (Pt & { r: number })[] = [];
  const cards: Rect[] = [];
  const segments: { i: number; d: string }[] = [];
  const r = tk.badge / 2;
  let y = tk.headerH + 24;

  items.forEach((item, i) => {
    badges.push({ x: tk.spineX, y, r });
    const h = item.expanded ? item.cardH : tk.rowH;
    const top = item.expanded ? y + tk.overlap : y - tk.rowH / 2;
    cards.push({ x: tk.spineX - tk.cardW / 2, y: top, w: tk.cardW, h });
    if (i > 0) {
      const prevBottom = cards[i - 1].y + cards[i - 1].h;
      segments.push({ i, d: spineSegment(tk.spineX, prevBottom, y, r) });
    }
    y = cards[i].y + h + tk.gap;
  });

  const last = cards[cards.length - 1];
  return { badges, cards, segments, worldH: (last ? last.y + last.h : 0) + 96 };
}
