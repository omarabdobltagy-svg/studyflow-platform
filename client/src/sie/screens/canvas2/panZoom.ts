/**
 * رياضيات البان والزوم — من MEHWAR-CANVAS-SPEC-v1 §6.3 و§6.5 و§6.6.
 * دوال نقية: مفيش DOM ولا state جوه. اللي بيستخدمها هو الـpointer handlers.
 */

export type Pt = { x: number; y: number };
export type Viewport = { tx: number; ty: number; z: number };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** §6.5: صيغة UIScrollView للـrubber band. */
export const RUBBER_C = 0.55;
export function rubberBand(overshoot: number, extent: number): number {
  if (overshoot <= 0 || extent <= 0) return 0;
  return (1 - 1 / ((overshoot * RUBBER_C) / extent + 1)) * extent;
}

/** يحوّل تجاوزًا خارج الحد إلى إزاحة مطّاطة في نفس اتجاهه. */
export function withRubberBand(value: number, lo: number, hi: number, extent: number): number {
  if (value < lo) return lo - rubberBand(lo - value, extent);
  if (value > hi) return hi + rubberBand(value - hi, extent);
  return value;
}

/**
 * §6.3: النقطة اللي تحت الصوابع تفضل ثابتة. الحساب من قيم بداية الإيماءة،
 * مش تراكمي، عشان الخطأ العشري ما يمشيش الكانفس.
 */
export function zoomAt(start: Viewport, focal: Pt, nextZoom: number): Viewport {
  const z2 = nextZoom;
  return {
    z: z2,
    tx: focal.x - ((focal.x - start.tx) * z2) / start.z,
    ty: focal.y - ((focal.y - start.ty) * z2) / start.z,
  };
}

/** §6.6: متوسط السرعة على آخر ٨٠–١٠٠ms، مش آخر حركة. */
export function velocity(samples: { t: number; x: number; y: number }[], windowMs = 100): Pt {
  if (samples.length < 2) return { x: 0, y: 0 };
  const last = samples[samples.length - 1];
  const first = samples.find((s) => last.t - s.t <= windowMs) ?? samples[0];
  const dt = last.t - first.t;
  if (dt <= 0) return { x: 0, y: 0 };
  return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
}

/** §6.6: التلاشي الطبيعي، وسقف ٣.٥ px/ms عشان الفلينج ما يرميش المسار ٣ شاشات. */
export const VELOCITY_DECAY = 0.998;
export const VELOCITY_CAP = 3.5;
export const VELOCITY_STOP = 0.02;

export function decay(v: Pt, dtMs: number): Pt {
  const k = Math.pow(VELOCITY_DECAY, dtMs);
  return { x: v.x * k, y: v.y * k };
}

export function capVelocity(v: Pt): Pt {
  const m = Math.hypot(v.x, v.y);
  if (m <= VELOCITY_CAP || m === 0) return v;
  const s = VELOCITY_CAP / m;
  return { x: v.x * s, y: v.y * s };
}

export function shouldStop(v: Pt): boolean {
  return Math.hypot(v.x, v.y) < VELOCITY_STOP;
}
