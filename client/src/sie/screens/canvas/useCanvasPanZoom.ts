import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Pan and zoom around the fixed 1180x820 artboard.
 *
 * The artboard itself does not change: it is the composition Omar approved, and
 * a fluid layout would move every card and redraw every connector. What changes
 * is the viewport around it. At fit the whole field is visible and the type is
 * small; at 100 percent the type is real and the field can be dragged, which is
 * the difference between a picture and a space.
 *
 * A plain wheel pans, ctrl/cmd + wheel zooms (which is also what a trackpad
 * pinch sends), drag pans, two fingers pinch, and the keyboard gets + - 0 and
 * the arrows. Every gesture clamps so the artboard cannot leave a 48px margin,
 * and a drag stops at the bounds instead of rubber-banding past them.
 */

const MARGIN = 48;
const DRAG_THRESHOLD = 8;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;   // absolute scale, not a multiple of fit
const HINT_KEY = "mw-canvas-hint-seen";

type Options = {
  enabled: boolean;
  fitScale: number;
  artW: number;
  artH: number;
};

export type CanvasPanZoom = {
  style: React.CSSProperties;
  zoomPct: number;
  atFit: boolean;
  hintVisible: boolean;
  zoomBy: (factor: number, anchor?: { x: number; y: number }) => void;
  setZoom: (zoom: number | null, anchor?: { x: number; y: number }) => void;
  fit: () => void;
  /** True when the artboard is bigger than the frame, so a drag has room to move. */
  canPan: boolean;
  viewportProps: {
    ref: React.RefObject<HTMLDivElement | null>;
    tabIndex: number;
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => void;
    onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => void;
  };
};

export function useCanvasPanZoom({ enabled, fitScale, artW, artH }: Options): CanvasPanZoom {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoomState] = useState<number | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [hintVisible, setHintVisible] = useState(false);

  const zoomRef = useRef<number | null>(null);
  const posRef = useRef({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ active: false, moved: false, startX: 0, startY: 0, x: 0, y: 0, samples: [] as { t: number; x: number; y: number }[] });
  const momentum = useRef<number | null>(null);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  const eff = zoomRef.current ?? fitScale;

  const viewportSize = () => {
    const el = viewportRef.current;
    return { w: el?.clientWidth ?? window.innerWidth, h: el?.clientHeight ?? window.innerHeight };
  };

  const clamp = useCallback(
    (x: number, y: number, scale: number) => {
      const { w, h } = viewportSize();
      const aw = artW * scale;
      const ah = artH * scale;
      /* A dimension that fits used to be pinned to the centre, which meant a
         drag in that direction moved nothing at all: on a portrait tablet the
         field fits vertically, so every one-finger vertical drag was swallowed
         and the board looked dead. The bounds are ordered instead of assumed, so
         a field that fits can still be moved within the margin. */
      /* The range is the whole difference between the field and the frame, so
         every edge of the field can be reached. A fixed margin meant a field
         that fits could only move 48px, and a field larger than the screen could
         not be brought fully into view. */
      const slackX = Math.max(0, w - aw);
      const slackY = Math.max(0, h - ah);
      const lowX = aw > w ? w - aw : 0;
      const highX = slackX;
      const lowY = ah > h ? h - ah : 0;
      const highY = slackY;
      const nx = Math.min(highX, Math.max(lowX, x));
      const ny = Math.min(highY, Math.max(lowY, y));
      return { x: nx, y: ny };
    },
    [artH, artW],
  );

  const centre = useCallback(
    (scale: number) => {
      const { w, h } = viewportSize();
      return clamp((w - artW * scale) / 2, (h - artH * scale) / 2, scale);
    },
    [artH, artW, clamp],
  );

  const commit = useCallback((next: { x: number; y: number }, scale: number) => {
    const clamped = clamp(next.x, next.y, scale);
    posRef.current = clamped;
    setPos(clamped);
  }, [clamp]);

  const hideHint = useCallback(() => {
    setHintVisible((visible) => {
      if (visible) {
        try {
          sessionStorage.setItem(HINT_KEY, "1");
        } catch {
          /* storage blocked: the hint simply shows again next session */
        }
      }
      return false;
    });
  }, []);

  const applyZoom = useCallback(
    (next: number | null, anchor?: { x: number; y: number }) => {
      const clamped = next === null ? null : Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
      const scale = clamped ?? fitScale;
      const el = viewportRef.current;
      const box = el?.getBoundingClientRect();
      if (clamped === null || !anchor || !box) {
        zoomRef.current = clamped;
        setZoomState(clamped);
        commit(centre(scale), scale);
        return;
      }
      // keep the point under the pointer where it is, so it zooms where the
      // student is looking instead of at the centre of the field
      const ax = anchor.x - box.left;
      const ay = anchor.y - box.top;
      const prev = eff;
      const ux = (ax - posRef.current.x) / prev;
      const uy = (ay - posRef.current.y) / prev;
      zoomRef.current = clamped;
      setZoomState(clamped);
      commit({ x: ax - ux * scale, y: ay - uy * scale }, scale);
    },
    [centre, commit, fitScale, eff],
  );

  const fit = useCallback(() => applyZoom(null), [applyZoom]);
  const zoomBy = useCallback((factor: number, anchor?: { x: number; y: number }) => {
    applyZoom((zoomRef.current ?? fitScale) * factor, anchor);
  }, [applyZoom]);

  /* Fit is recomputed on resize, not left at the old scale. */
  useEffect(() => {
    if (!enabled) return;
    const onResize = () => {
      const scale = zoomRef.current ?? fitScale;
      if (zoomRef.current === null) commit(centre(scale), scale);
      else commit(posRef.current, scale);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [centre, commit, enabled, fitScale]);

  useEffect(() => {
    if (!enabled) return;
    try {
      setHintVisible(sessionStorage.getItem(HINT_KEY) !== "1");
    } catch {
      setHintVisible(true);
    }
  }, [enabled]);

  /* Wheel: plain pans, ctrl/cmd zooms (a trackpad pinch arrives as ctrl+wheel). */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !enabled) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        hideHint();
        const factor = Math.exp(-event.deltaY * 0.0022);
        applyZoom((zoomRef.current ?? fitScale) * factor, { x: event.clientX, y: event.clientY });
        return;
      }
      const scale = zoomRef.current ?? fitScale;
      /* Overflow is measured against the frame itself, not against the frame
         minus the margin: at fit the artboard is exactly as wide as the frame,
         and treating that as "can pan" sent the wheel into a clamp that could
         not move, so the surface answered with nothing. */
      const canPanX = artW * scale > el.clientWidth + 1;
      const canPanY = artH * scale > el.clientHeight + 1;
      event.preventDefault();
      hideHint();
      if (!canPanX && !canPanY) {
        // Nothing to pan at fit, and a wheel that does nothing reads as broken:
        // so the wheel zooms instead, which is the convention everywhere else.
        const factor = Math.exp(-event.deltaY * 0.0015);
        applyZoom((zoomRef.current ?? fitScale) * factor, { x: event.clientX, y: event.clientY });
        return;
      }
      commit({ x: posRef.current.x - event.deltaX, y: posRef.current.y - event.deltaY }, scale);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom, artH, artW, commit, enabled, fitScale, hideHint]);

  /* Keyboard, on the focusable viewport. */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !enabled) return;
    const onKey = (event: KeyboardEvent) => {
      const scale = zoomRef.current ?? fitScale;
      const step = 60;
      switch (event.key) {
        case "+":
        case "=":
          event.preventDefault();
          hideHint();
          zoomBy(1.15);
          break;
        case "-":
        case "_":
          event.preventDefault();
          hideHint();
          zoomBy(1 / 1.15);
          break;
        case "0":
          event.preventDefault();
          hideHint();
          fit();
          break;
        case "ArrowUp":
          event.preventDefault();
          commit({ x: posRef.current.x, y: posRef.current.y + step }, scale);
          break;
        case "ArrowDown":
          event.preventDefault();
          commit({ x: posRef.current.x, y: posRef.current.y - step }, scale);
          break;
        case "ArrowLeft":
          event.preventDefault();
          commit({ x: posRef.current.x + step, y: posRef.current.y }, scale);
          break;
        case "ArrowRight":
          event.preventDefault();
          commit({ x: posRef.current.x - step, y: posRef.current.y }, scale);
          break;
        default:
          break;
      }
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [commit, enabled, fit, fitScale, hideHint, zoomBy]);

  const stopMomentum = () => {
    if (momentum.current !== null) {
      cancelAnimationFrame(momentum.current);
      momentum.current = null;
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stopMomentum();
    if (pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: zoomRef.current ?? fitScale };
      drag.current.active = false;
      return;
    }
    drag.current = { active: true, moved: false, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, samples: [{ t: performance.now(), x: event.clientX, y: event.clientY }] };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = Array.from(pointers.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current.dist > 0) {
        hideHint();
        applyZoom(pinch.current.zoom * (dist / pinch.current.dist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
      return;
    }

    if (!drag.current.active) return;
    const dx = event.clientX - drag.current.startX;
    const dy = event.clientY - drag.current.startY;
    if (!drag.current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.current.moved) {
      drag.current.moved = true;
      hideHint();
      try {
        viewportRef.current?.setPointerCapture(event.pointerId);
      } catch {
        /* capture is best-effort */
      }
    }
    const stepX = event.clientX - drag.current.x;
    const stepY = event.clientY - drag.current.y;
    drag.current.x = event.clientX;
    drag.current.y = event.clientY;
    drag.current.samples.push({ t: performance.now(), x: event.clientX, y: event.clientY });
    if (drag.current.samples.length > 6) drag.current.samples.shift();
    commit({ x: posRef.current.x + stepX, y: posRef.current.y + stepY }, zoomRef.current ?? fitScale);
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled) return;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!drag.current.active) return;
    const moved = drag.current.moved;
    drag.current.active = false;
    if (!moved) return;

    /* Momentum: the velocity of the last few samples, decaying to a stop, and
       clamped at the bounds rather than bouncing past them. */
    const samples = drag.current.samples;
    const last = samples[samples.length - 1];
    const first = samples[0];
    const dt = Math.max(1, last.t - first.t);
    let vx = ((last.x - first.x) / dt) * 16;
    let vy = ((last.y - first.y) / dt) * 16;
    if (Math.hypot(vx, vy) < 0.4) return;
    const tick = () => {
      vx *= 0.9;
      vy *= 0.9;
      const scale = zoomRef.current ?? fitScale;
      const before = posRef.current;
      commit({ x: before.x + vx, y: before.y + vy }, scale);
      const after = posRef.current;
      const stuck = Math.abs(after.x - before.x) < 0.5 && Math.abs(after.y - before.y) < 0.5;
      if (stuck || Math.hypot(vx, vy) < 0.3) {
        momentum.current = null;
        return;
      }
      momentum.current = requestAnimationFrame(tick);
    };
    momentum.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => stopMomentum(), []);

  /* A drag must never select anything: swallow the click that follows one. */
  const onClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      event.stopPropagation();
      event.preventDefault();
      drag.current.moved = false;
    }
  };

  const scale = zoom ?? fitScale;
  const style = useMemo<React.CSSProperties>(() => {
    if (!enabled) return {};
    return {
      transform: `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`,
      transformOrigin: "0 0",
      position: "absolute",
      left: 0,
      top: 0,
      margin: 0,
      willChange: "transform",
    };
  }, [enabled, pos.x, pos.y, scale]);

  const frameNow = viewportRef.current;
  const canPan = frameNow ? artW * eff > frameNow.clientWidth + 1 || artH * eff > frameNow.clientHeight + 1 : false;

  return {
    canPan,
    style,
    zoomPct: Math.round(scale * 100),
    atFit: zoom === null,
    hintVisible,
    zoomBy,
    setZoom: applyZoom,
    fit,
    viewportProps: {
      ref: viewportRef,
      tabIndex: enabled ? 0 : -1,
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
      onClickCapture,
    },
  };
}
