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
  function layoutPath(items, tk2) {
    const badges = [];
    const cards = [];
    const segments = [];
    const r = tk2.badge / 2;
    let y = tk2.headerH + 24;
    items.forEach((item, i) => {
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
    {
      id: "s1",
      title: "\u0628\u0644\u0627\u063A\u0629: \u0627\u0644\u062A\u0634\u0628\u064A\u0647",
      subject: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629",
      state: "done",
      pill: "\u0661- \u062A\u0645 \u2713",
      minutes: 30
    },
    {
      id: "s2",
      title: "\u0633\u064A\u0627\u0633\u0627\u062A \u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0641\u064A \u0645\u0635\u0631 \u0627\u0644\u062D\u062F\u064A\u062B\u0629",
      subject: "\u0627\u0644\u062A\u0627\u0631\u064A\u062E \xB7 \u0627\u0644\u0648\u062D\u062F\u0629: \u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0648\u0627\u0644\u0627\u0633\u062A\u0642\u0644\u0627\u0644",
      state: "now",
      pill: "\u0662- \u0642\u064A\u062F \u0627\u0644\u062A\u0646\u0641\u064A\u0630",
      minutes: 45,
      sats: [
        { title: "\u062D\u062F\u0651\u062F \u0645\u0627 \u064A\u062D\u062A\u0627\u062C \u062D\u0641\u0638\u064B\u0627", count: "\u062A\u0645 \u2713", done: true },
        { title: "\u0627\u0635\u0646\u0639 \u0628\u0637\u0627\u0642\u0629 \u0644\u0643\u0644 \u0639\u0646\u0635\u0631", count: "\u0668 \u062F\u0642\u0627\u0626\u0642" },
        { title: "\u0627\u0633\u062A\u0631\u062C\u0639 \u0627\u0644\u064A\u0648\u0645 \u0648\u063A\u062F\u064B\u0627", count: "\u0666 \u062F\u0642\u0627\u0626\u0642" },
        { title: "\u0627\u0644\u062E\u0637\u0623 \u064A\u0639\u0648\u062F \u0623\u0633\u0631\u0639", count: "\u0664 \u062F\u0642\u0627\u0626\u0642" }
      ]
    },
    { id: "s3", title: "\u0628\u0646\u064A\u0629 \u0627\u0644\u0646\u0638\u0627\u0645 \u2014 \u0627\u0644\u0628\u0631\u0645\u062C\u0629", subject: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629", state: "next", pill: "\u0663- \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629", minutes: 40 },
    { id: "s4", title: "Paradise Lost \u2014 \u0627\u0644\u0623\u062F\u0628 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A", subject: "\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629", state: "next", pill: "\u0664- \u0628\u0643\u0631\u0629", minutes: 35 },
    { id: "s5", title: "\u062A\u0637\u0648\u0631 \u062A\u0643\u0646\u0648\u0644\u0648\u062C\u064A\u0627 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062A", subject: "\u0627\u0644\u0628\u0631\u0645\u062C\u0629 \u0648\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A", state: "next", pill: "\u0665- \u0628\u0643\u0631\u0629", minutes: 25 }
  ];
  var VIEW_W = 390;
  var HEADER_H = 88;
  var CARD_H = 268;
  var tk = {
    spineX: VIEW_W / 2,
    cardW: VIEW_W - 48,
    badge: 28,
    overlap: 16,
    gap: 44,
    rowH: 56,
    headerH: HEADER_H
  };
  var root = document.getElementById("root");
  var measuredCardH = CARD_H;
  function render() {
    root.innerHTML = "";
    const items = STATIONS.map((s) => ({
      id: s.id,
      expanded: s.state === "now",
      /* على الموبايل الساتلايتس تحت الكارت (§8.1)، فالارتفاع اللي بيدخل الـlayout
         هو الكارت + مسافة ٤٠ + صف لكل ساتلايت. */
      cardH: s.state === "now" ? measuredCardH + (s.sats && s.sats.length ? 40 + s.sats.length * 52 : 0) : 0
    }));
    const layout = layoutPath(items, tk);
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
    const spineTop = layout.badges[0].y;
    const spineBottom = layout.badges[layout.badges.length - 1].y;
    const spine = document.createElementNS(svgNS, "path");
    spine.setAttribute("d", `M ${tk.spineX},${spineTop} L ${tk.spineX},${spineBottom}`);
    spine.setAttribute("class", "spine-line");
    svg.appendChild(spine);
    const nowIndex = STATIONS.findIndex((s) => s.state === "now");
    if (nowIndex >= 0) {
      const card = layout.cards[nowIndex];
      const sats = STATIONS[nowIndex].sats ?? [];
      const satTop = card.y + measuredCardH + 40;
      sats.forEach((_, k) => {
        const sy = card.y + measuredCardH;
        const ty = satTop + k * 52 + 22;
        const p = document.createElementNS(svgNS, "path");
        p.setAttribute("d", fanPath({ x: tk.spineX, y: sy }, { x: tk.spineX, y: ty }));
        p.setAttribute("class", "fan");
        svg.appendChild(p);
      });
    }
    layout.segments.forEach((seg) => {
      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", seg.d);
      p.setAttribute("class", "spine-line");
      svg.appendChild(p);
    });
    root.appendChild(svg);
    layout.badges.forEach((b, i) => {
      const st = STATIONS[i];
      const el = document.createElement("div");
      el.className = `badge badge-${st.state}`;
      el.style.cssText = `left:${b.x - b.r}px;top:${b.y - b.r}px`;
      el.textContent = st.state === "done" ? "\u2713" : String(i + 1);
      root.appendChild(el);
    });
    layout.cards.forEach((c, i) => {
      const st = STATIONS[i];
      const el = document.createElement("div");
      if (st.state === "now") {
        el.className = "card";
        el.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px`;
        el.innerHTML = `
      <span class="pill pill-now">${st.pill}</span>
      <h2>${st.title}</h2>
      <p class="sub">${st.subject}</p>
      <div class="facts">
        <div><span>\u0627\u0644\u0645\u0627\u062F\u0629</span><b>\u0627\u0644\u062A\u0627\u0631\u064A\u062E</b></div>
        <div><span>\u0627\u0644\u0648\u062D\u062F\u0629</span><b>\u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0648\u0627\u0644\u0627\u0633\u062A\u0642\u0644\u0627\u0644</b></div>
      </div>
      <p class="desc">\u0645\u0646 \u0627\u0644\u062D\u0645\u0644\u0629 \u0627\u0644\u0641\u0631\u0646\u0633\u064A\u0629 \u0625\u0644\u0649 \u062B\u0648\u0631\u0629 \u0661\u0669\u0661\u0669: \u0625\u0632\u0627\u064A \u062A\u062D\u0648\u0651\u0644 \u0627\u0644\u0627\u062D\u062A\u0644\u0627\u0644 \u0645\u0646 \u0645\u0639\u0627\u0647\u062F\u0629 \u0625\u0644\u0649 \u0627\u062D\u062A\u0644\u0627\u0644 \u0645\u0628\u0627\u0634\u0631.</p>
      <button class="cta" type="button">\u062E\u0644\u0635\u062A</button>`;
      } else {
        el.className = `row row-${st.state}`;
        el.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px`;
        el.innerHTML = `<span class="row-title">${st.title}</span>
      <span class="row-meta"><span class="pill">${st.pill}</span>${st.subject}</span>`;
      }
      root.appendChild(el);
    });
    if (nowIndex >= 0) {
      const card = layout.cards[nowIndex];
      const sats = STATIONS[nowIndex].sats ?? [];
      sats.forEach((s, k) => {
        const el = document.createElement("div");
        el.className = "sat" + (s.done ? " sat-done" : "");
        el.style.cssText = `left:${card.x}px;top:${card.y + measuredCardH + 40 + k * 52}px;width:${card.w}px;height:44px`;
        el.innerHTML = `<span class="dot"></span><span class="sat-title">${s.title}</span><span class="sat-count">${s.count}</span>`;
        root.appendChild(el);
      });
    }
    layout.cards.forEach((c, i) => {
      if (i === 0) return;
      const prev = layout.cards[i - 1];
      const y = prev.y + prev.h + (layout.badges[i].y - (prev.y + prev.h)) / 2 - 10;
      const g = document.createElement("div");
      g.className = "gate";
      g.style.cssText = `left:${tk.spineX - 10}px;top:${y}px`;
      root.appendChild(g);
    });
    document.body.style.height = `${layout.worldH + 8}px`;
  }
  render();
  var cardEl = document.querySelector(".card");
  if (cardEl) {
    const h = Math.ceil(cardEl.getBoundingClientRect().height);
    if (h > 0 && Math.abs(h - measuredCardH) > 1) {
      measuredCardH = h;
      render();
    }
  }
})();
