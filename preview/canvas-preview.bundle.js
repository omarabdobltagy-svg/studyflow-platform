"use strict";
(() => {
  // client/src/sie/screens/canvas2/pathLayout.ts
  var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function fanPath(s, t, curvature = 0.25) {
    const dx = t.x - s.x;
    const k = clamp(0.5 * Math.abs(dx), 20, 120) * Math.sign(dx || 1);
    const c1 = { x: s.x + k, y: s.y };
    const c2 = { x: t.x - k, y: t.y };
    void curvature;
    return `M ${s.x},${s.y} C ${c1.x},${c1.y} ${c2.x},${c2.y} ${t.x},${t.y}`;
  }
  function spineSegment(x, y0, y1, badgeR = 16) {
    return `M ${x},${y0} L ${x},${y1 - badgeR}`;
  }
  function layoutPath(items2, tk2) {
    const badges = [];
    const cards = [];
    const segments = [];
    const r = tk2.badge / 2;
    let y = tk2.headerH + 24;
    items2.forEach((item, i) => {
      badges.push({ x: tk2.spineX, y, r });
      const h = item.expanded ? item.cardH : tk2.rowH;
      const top = item.expanded ? y + tk2.overlap : y - tk2.rowH / 2;
      cards.push({ x: tk2.spineX - tk2.cardW / 2, y: top, w: tk2.cardW, h });
      if (i > 0) {
        const prevBottom = cards[i - 1].y + cards[i - 1].h;
        segments.push({ i, d: spineSegment(tk2.spineX, prevBottom, y, r) });
      }
      y = cards[i].y + h + tk2.gap;
    });
    const last = cards[cards.length - 1];
    return { badges, cards, segments, worldH: (last ? last.y + last.h : 0) + 96 };
  }

  // preview/canvas-preview.ts
  var STATIONS = [
    { id: "s1", title: "\u0628\u0644\u0627\u063A\u0629: \u0627\u0644\u062A\u0634\u0628\u064A\u0647", state: "done", pill: "\u062A\u0645 \u2713" },
    {
      id: "s2",
      title: "\u0633\u064A\u0627\u0633\u0627\u062A \u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0641\u064A \u0645\u0635\u0631 \u0627\u0644\u062D\u062F\u064A\u062B\u0629",
      state: "now",
      pill: "\u0642\u064A\u062F \u0627\u0644\u062A\u0646\u0641\u064A\u0630",
      sats: [
        { title: "\u062D\u062F\u0651\u062F \u0645\u0627 \u064A\u062D\u062A\u0627\u062C \u062D\u0641\u0638\u064B\u0627", count: "\u062A\u0645 \u2713", done: true },
        { title: "\u0627\u0635\u0646\u0639 \u0628\u0637\u0627\u0642\u0629 \u0644\u0643\u0644 \u0639\u0646\u0635\u0631", count: "\u0668 \u062F\u0642\u0627\u0626\u0642" },
        { title: "\u0627\u0633\u062A\u0631\u062C\u0639 \u0627\u0644\u064A\u0648\u0645 \u0648\u063A\u062F\u064B\u0627", count: "\u0666 \u062F\u0642\u0627\u0626\u0642" },
        { title: "\u0627\u0644\u062E\u0637\u0623 \u064A\u0639\u0648\u062F \u0623\u0633\u0631\u0639", count: "\u0664 \u062F\u0642\u0627\u0626\u0642" }
      ]
    },
    { id: "s3", title: "\u0628\u0646\u064A\u0629 \u0627\u0644\u0646\u0638\u0627\u0645 \u2014 \u0627\u0644\u0628\u0631\u0645\u062C\u0629", state: "next", pill: "\u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629" },
    { id: "s4", title: "Paradise Lost \u2014 \u0627\u0644\u0623\u062F\u0628 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A", state: "next", pill: "\u0628\u0643\u0631\u0629" },
    { id: "s5", title: "\u062A\u0637\u0648\u0631 \u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A", state: "next", pill: "\u0628\u0643\u0631\u0629" }
  ];
  var params = new URLSearchParams(location.search);
  var VIEW_W = Number(params.get("w") || 360);
  var VIEW_H = Number(params.get("h") || 820);
  var HEADER_H = 88;
  var PHONE = VIEW_W < 700;
  var SPINE_X = PHONE ? VIEW_W - 28 : Math.round(VIEW_W * 0.58);
  var BADGE = PHONE ? 28 : 30;
  var GUTTER = 16;
  var HEAD_GAP = 12;
  var RING_ROOM = 160;
  var TAB_CARD_W = 420;
  var CENTERED_X = SPINE_X - TAB_CARD_W / 2;
  var CARD_X = PHONE ? GUTTER : CENTERED_X + TAB_CARD_W + 56 + RING_ROOM + 16 <= VIEW_W ? CENTERED_X : GUTTER;
  var tk = {
    spineX: SPINE_X,
    cardW: PHONE ? SPINE_X - GUTTER - 16 : TAB_CARD_W,
    badge: BADGE,
    /* الكارت بيبدأ عند الحد العلوي للبادج، فالـoverlap سالب بمقدار نصف البادج. */
    overlap: -(BADGE / 2),
    gap: VIEW_H > 1200 ? 72 : VIEW_H > 1e3 ? 60 : 44,
    rowH: 56,
    headerH: HEADER_H
  };
  var root = document.getElementById("root");
  var nowIndex = STATIONS.findIndex((s) => s.state === "now");
  var headH = STATIONS.map((st) => st.state === "now" ? 68 : 48);
  var cardH = 220;
  var TILE_W = 160;
  var TILE_H = 72;
  var stackH = (n) => n ? n * TILE_H + (n - 1) * 12 : 0;
  var satBlock = (n) => {
    if (!n) return 0;
    if (PHONE) return 16 + n * 44 + 20;
    const stackTop = Math.max(8, Math.round(cardH / 2 - stackH(n) / 2));
    return Math.max(0, stackTop + stackH(n) - cardH) + 16;
  };
  function items() {
    return STATIONS.map((s, i) => ({
      id: s.id,
      expanded: s.state === "now",
      cardH: s.state === "now" ? headH[i] + 10 + cardH + satBlock(s.sats?.length ?? 0) : 0
    }));
  }
  var topShift = 0;
  function render() {
    root.innerHTML = "";
    tk.headerH = HEADER_H + topShift;
    const layout = layoutPath(items(), tk);
    draw(layout);
    return layout;
  }
  function draw(layout) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "edges");
    svg.setAttribute("width", String(VIEW_W));
    svg.setAttribute("height", String(layout.worldH));
    svg.style.cssText = `position:absolute;inset:0;width:100%;height:${layout.worldH}px;z-index:0;pointer-events:none`;
    const defs = document.createElementNS(svgNS, "defs");
    svg.appendChild(defs);
    const addFade = (id, x1, y1, x2, y2, cls, stops) => {
      const g = document.createElementNS(svgNS, "linearGradient");
      g.setAttribute("id", id);
      g.setAttribute("gradientUnits", "userSpaceOnUse");
      g.setAttribute("x1", String(x1));
      g.setAttribute("y1", String(y1));
      g.setAttribute("x2", String(x2));
      g.setAttribute("y2", String(y2));
      stops.forEach(([off, op]) => {
        const s = document.createElementNS(svgNS, "stop");
        s.setAttribute("offset", `${off}%`);
        s.setAttribute("stop-opacity", String(op));
        s.setAttribute("class", cls);
        g.appendChild(s);
      });
      defs.appendChild(g);
    };
    const badgesForLine = layout.badges;
    if (badgesForLine.length > 1) {
      const y0 = badgesForLine[0].y;
      const y1 = badgesForLine[badgesForLine.length - 1].y;
      const line = document.createElementNS(svgNS, "path");
      line.setAttribute("d", `M ${SPINE_X},${y0} L ${SPINE_X},${y1}`);
      line.setAttribute("pathLength", "1");
      line.setAttribute("class", "spine-line");
      const gid = "spineLine";
      const g = document.createElementNS(svgNS, "linearGradient");
      g.setAttribute("id", gid);
      g.setAttribute("gradientUnits", "userSpaceOnUse");
      g.setAttribute("x1", String(SPINE_X));
      g.setAttribute("y1", String(y0));
      g.setAttribute("x2", String(SPINE_X));
      g.setAttribute("y2", String(y1));
      const split = nowIndex >= 0 ? (badgesForLine[nowIndex].y - y0) / Math.max(1, y1 - y0) : 0;
      const stop = (off, op, cls) => {
        const s2 = document.createElementNS(svgNS, "stop");
        s2.setAttribute("offset", `${(off * 100).toFixed(2)}%`);
        s2.setAttribute("stop-opacity", String(op));
        s2.setAttribute("class", cls);
        g.appendChild(s2);
      };
      stop(0, 0, "stop-done");
      stop(0.05, 1, "stop-done");
      stop(split, 1, "stop-done");
      stop(split, 1, "stop-muted");
      stop(0.95, 1, "stop-muted");
      stop(1, 0, "stop-muted");
      defs.appendChild(g);
      line.style.stroke = `url(#${gid})`;
      svg.appendChild(line);
    }
    root.appendChild(svg);
    if (nowIndex >= 0) {
      const nb = layout.badges[nowIndex];
      const halo = document.createElement("div");
      halo.className = "halo";
      const hs = 140;
      halo.style.cssText = `left:${nb.x - hs / 2}px;top:${nb.y - hs / 2}px;width:${hs}px;height:${hs}px`;
      root.appendChild(halo);
    }
    layout.badges.forEach((b, i) => {
      const st = STATIONS[i];
      const el = document.createElement("div");
      el.className = `badge badge-${st.state}`;
      el.style.cssText = `left:${b.x - b.r}px;top:${b.y - b.r}px`;
      el.textContent = st.state === "done" ? "\u2713" : String(i + 1);
      root.appendChild(el);
    });
    layout.badges.forEach((b, i) => {
      const st = STATIONS[i];
      const top = b.y - b.r;
      const right = SPINE_X - b.r - HEAD_GAP;
      const el = document.createElement("div");
      el.className = "head" + (st.state === "now" ? " head-now" : "");
      el.style.cssText = PHONE ? `left:${GUTTER}px;top:${top}px;width:${right - GUTTER}px` : `left:${CARD_X}px;top:${top}px;width:${tk.cardW}px;justify-content:center`;
      el.innerHTML = `<h2 class="head-title"><bdi>${st.title}</bdi></h2><span class="pill-row"><span class="pill pill-${st.state}">${st.pill}</span></span>`;
      root.appendChild(el);
    });
    if (nowIndex >= 0) {
      const b = layout.badges[nowIndex];
      const cardW = tk.cardW;
      const cardTop = b.y - b.r + headH[nowIndex] + 10;
      const el = document.createElement("div");
      el.className = "card";
      el.style.cssText = `left:${CARD_X}px;top:${cardTop}px;width:${cardW}px`;
      el.innerHTML = `
      <div class="meta">
        <span class="chip">\u0627\u0644\u0645\u0627\u062F\u0629<b>\u0627\u0644\u062A\u0627\u0631\u064A\u062E</b></span>
        <span class="chip chip-unit">\u0627\u0644\u0648\u062D\u062F\u0629<b>\u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0648\u0627\u0644\u0627\u0633\u062A\u0642\u0644\u0627\u0644</b></span>
      </div>
      <p class="desc">\u0645\u0646 \u0627\u0644\u062D\u0645\u0644\u0629 \u0627\u0644\u0641\u0631\u0646\u0633\u064A\u0629 \u0625\u0644\u0649 \u062B\u0648\u0631\u0629 \u0661\u0669\u0661\u0669: \u0625\u0632\u0627\u064A \u062A\u062D\u0648\u0651\u0644 \u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0645\u0646 \u0645\u0639\u0627\u0647\u062F\u0629 \u0625\u0644\u0649 \u0627\u062D\u062A\u0644\u0627\u0644 \u0645\u0628\u0627\u0634\u0631.</p>
      <button class="cta" type="button">\u062E\u0644\u0635\u062A</button>
      <p class="card-count">\u0664 \u0645\u0647\u0627\u0645</p>`;
      root.appendChild(el);
      const steps = STATIONS[nowIndex].sats ?? [];
      if (steps.length && !PHONE) {
        const tileW = TILE_W;
        const tileH = TILE_H;
        const sideGap = VIEW_W >= 1280 ? 64 : 56;
        const satX = CARD_X + cardW + sideGap;
        const ports = steps.map(
          (_, k) => steps.length === 2 ? 0.38 + 0.22 * k : 0.5 + (k - (steps.length - 1) / 2) * ((tileH + 12) / cardH)
        );
        const anchorY = cardTop + Math.round(cardH * 0.5);
        const stackTop = Math.max(cardTop + 8, Math.round(cardTop + cardH / 2 - stackH(steps.length) / 2));
        steps.forEach((st, k) => {
          const portY = cardTop + Math.round(cardH * ports[k]);
          const top = stackTop + k * (tileH + 12);
          const el2 = document.createElement("div");
          el2.className = "tile" + (st.done ? " tile-done" : "");
          el2.style.cssText = `left:${satX}px;top:${top}px;width:${tileW}px;height:${tileH}px;animation-delay:${180 + k * 40}ms`;
          el2.innerHTML = `<span class="tile-title">${st.title}</span><span class="tile-count">${st.count}</span>`;
          root.appendChild(el2);
          const p2 = document.createElementNS(svgNS, "path");
          p2.setAttribute("d", fanPath({ x: CARD_X + cardW, y: anchorY }, { x: satX, y: top + tileH / 2 }));
          p2.setAttribute("pathLength", "1");
          p2.setAttribute("class", "fan");
          p2.style.animationDelay = `${120 + k * 60}ms`;
          const fgid = `fanFade${k}`;
          addFade(fgid, CARD_X + cardW, anchorY, satX, top + tileH / 2, "stop-accent", [[0, 1], [62, 0.75], [100, 0]]);
          p2.style.stroke = `url(#${fgid})`;
          svg.appendChild(p2);
        });
      }
      if (steps.length && PHONE) {
        const branchX = SPINE_X - 60;
        const firstDot = cardTop + cardH + 16 + 22;
        const lastDot = firstDot + (steps.length - 1) * 44;
        const line = document.createElementNS(svgNS, "path");
        line.setAttribute(
          "d",
          `M ${branchX},${cardTop + cardH} L ${branchX},${lastDot} Q ${branchX},${lastDot + 20} ${SPINE_X},${lastDot + 20}`
        );
        line.setAttribute("class", "branch");
        line.setAttribute("pathLength", "1");
        addFade(`branchFade`, branchX, cardTop + cardH, SPINE_X, lastDot + 20, "stop-muted", [[0, 1], [78, 0.8], [100, 0]]);
        line.style.stroke = "url(#branchFade)";
        svg.appendChild(line);
        steps.forEach((st, k) => {
          const dotY = firstDot + k * 44;
          const dot = document.createElement("div");
          dot.className = "dot" + (st.done ? " dot-done" : "");
          dot.style.cssText = `left:${branchX - 5}px;top:${dotY - 5}px;animation-delay:${180 + k * 60}ms`;
          root.appendChild(dot);
          const el2 = document.createElement("div");
          el2.className = "step";
          el2.style.cssText = `left:${GUTTER}px;top:${dotY - 22}px;width:${branchX - 12 - GUTTER}px;animation-delay:${180 + k * 60}ms`;
          el2.innerHTML = `<span class="step-title">${st.title}</span><span class="step-count">${st.count}</span>`;
          root.appendChild(el2);
        });
      }
    }
    const LOCK_SVG = '<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M2.3 3.5V2.7a1.7 1.7 0 0 1 3.4 0v.8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="1.5" y="3.4" width="5" height="3.7" rx="1.1" fill="currentColor"/></svg>';
    const CHECK_SVG = '<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1.5 4.1 3.2 5.8 6.5 2.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    let labelShown = false;
    layout.badges.forEach((b, i) => {
      if (i === 0) return;
      const prevCard = layout.cards[i - 1];
      const prevBottom = prevCard.y + prevCard.h;
      const gap = b.y - b.r - prevBottom;
      if (gap < 40) return;
      const locked = STATIONS[i - 1].state !== "done";
      const g = document.createElement("div");
      g.className = "gate" + (locked ? " gate-locked" : " gate-open");
      g.style.cssText = `left:${SPINE_X - 8}px;top:${prevBottom + gap / 2 - 8}px`;
      g.innerHTML = locked ? LOCK_SVG : CHECK_SVG;
      root.appendChild(g);
      if (locked && !labelShown) {
        labelShown = true;
        const lb = document.createElement("span");
        lb.className = "gate-label";
        lb.textContent = "\u0628\u0648\u0627\u0628\u0629 \u0627\u0644\u0648\u0627\u062C\u0628 \u0645\u0642\u0641\u0648\u0644\u0629";
        lb.style.cssText = `right:${VIEW_W - SPINE_X + 12}px;top:${prevBottom + gap / 2}px`;
        root.appendChild(lb);
      }
    });
    document.body.style.height = `${Math.max(VIEW_H, layout.worldH + 8)}px`;
  }
  render();
  var changed = false;
  document.querySelectorAll(".head").forEach((el, i) => {
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 0 && Math.abs(h - headH[i]) > 1) {
      headH[i] = h;
      changed = true;
    }
  });
  var cardEl = document.querySelector(".card");
  if (cardEl) {
    const h = Math.ceil(cardEl.getBoundingClientRect().height);
    if (h > 0 && Math.abs(h - cardH) > 1) {
      cardH = h;
      changed = true;
    }
  }
  if (changed) render();
  var laid = layoutPath(items(), tk);
  var spare = VIEW_H - laid.worldH;
  if (spare > 80) {
    topShift = Math.round(spare / 2);
    render();
  }
})();
