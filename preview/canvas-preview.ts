/**
 * معاينة محلية للخريطة — مفيش fetch ولا API ولا Worker.
 * بتستورد `layoutPath` و`spineSegment` الحقيقيين، وترسم بتوكنز المواصفة.
 * البيانات فيكستشر مكتوب هنا.
 *
 * هندسة الموبايل (قرار ٧:٣٥ م): العمود على الحرف اليمين (`100% - 28px`)،
 * البادج متمركز على العمود، والعنوان والبيل على شماله محاذيين لليمين،
 * والكارت النشط بيقف قبل العمود فمفيش نص بيتقطع.
 */
import { fanPath, layoutPath, spineSegment, type PathTokens } from "../client/src/sie/screens/canvas2/pathLayout";

type Station = {
  id: string;
  title: string;
  state: "done" | "now" | "next";
  pill: string;
  sats?: { title: string; count: string; done?: boolean }[];
};

const STATIONS: Station[] = [
  { id: "s1", title: "بلاغة: التشبيه", state: "done", pill: "تم ✓" },
  {
    id: "s2",
    title: "سياسات الاحتلال في مصر الحديثة",
    state: "now",
    pill: "قيد التنفيذ",
    sats: [
      { title: "حدّد ما يحتاج حفظًا", count: "تم ✓", done: true },
      { title: "اصنع بطاقة لكل عنصر", count: "٨ دقائق" },
      { title: "استرجع اليوم وغدًا", count: "٦ دقائق" },
      { title: "الخطأ يعود أسرع", count: "٤ دقائق" },
    ],
  },
  { id: "s3", title: "بنية النظام — البرمجة", state: "next", pill: "الخطة التالية" },
  { id: "s4", title: "Paradise Lost — الأدب الإنجليزي", state: "next", pill: "بكرة" },
  { id: "s5", title: "تطور تكنولوجيا المعلومات", state: "next", pill: "بكرة" },
];

/* المقاس من الـURL: ‎?w=360&h=820. الافتراضي ٣٦٠×٨٢٠ — تليفون عمر. */
const params = new URLSearchParams(location.search);
const VIEW_W = Number(params.get("w") || 360);
const VIEW_H = Number(params.get("h") || 820);
const HEADER_H = 88;

const PHONE = VIEW_W < 700;
const SPINE_X = PHONE ? VIEW_W - 28 : Math.round(VIEW_W * 0.58);
const BADGE = PHONE ? 28 : 30;
const GUTTER = 16;
const HEAD_GAP = 12;

/* §8: كارت التابلت ٤٢٠. الحلقة الجانبية ١٦٠ + ٥٦ فاصل + ١٦ هامش،
   فالكارت بيتمركز على العمود لو الحلقة تلاقي مكانها، وإلا بيقف شمال العمود. */
const RING_ROOM = 160;
const TAB_CARD_W = 420;
const CENTERED_X = SPINE_X - TAB_CARD_W / 2;
const CARD_X = PHONE
  ? GUTTER
  : CENTERED_X + TAB_CARD_W + 56 + RING_ROOM + 16 <= VIEW_W
    ? CENTERED_X
    : GUTTER;
const tk: PathTokens = {
  spineX: SPINE_X,
  cardW: PHONE ? SPINE_X - GUTTER - 16 : TAB_CARD_W,
  badge: BADGE,
  /* الكارت بيبدأ عند الحد العلوي للبادج، فالـoverlap سالب بمقدار نصف البادج. */
  overlap: -(BADGE / 2),
  gap: VIEW_H > 1200 ? 72 : VIEW_H > 1000 ? 60 : 44,
  rowH: 56,
  headerH: HEADER_H,
};

const root = document.getElementById("root") as HTMLElement;
const nowIndex = STATIONS.findIndex((s) => s.state === "now");

/* الارتفاعات المقاسة: رأس كل محطة، وكارت المحطة النشطة. */
const headH: number[] = STATIONS.map((st) => (st.state === "now" ? 68 : 48));
let cardH = 220;

/* مسار الخطوات: ١٦ فوق أول نقطة + ٤٤ لكل خطوة + ٢٠ لقوس الرجوع للعمود. */
/* تابلت: الحلقة الجانبية بتستاك عمودي، واللي يفيض تحت الكارت بيتحسب في ارتفاع البلوك. */
const TILE_W = 160;
const TILE_H = 72;
const stackH = (n: number) => (n ? n * TILE_H + (n - 1) * 12 : 0);
const satBlock = (n: number) => {
  if (!n) return 0;
  if (PHONE) return 16 + n * 44 + 20;
  const stackTop = Math.max(8, Math.round(cardH / 2 - stackH(n) / 2));
  return Math.max(0, stackTop + stackH(n) - cardH) + 16;
};

function items() {
  return STATIONS.map((s, i) => ({
    id: s.id,
    expanded: s.state === "now",
    cardH: s.state === "now" ? headH[i] + 10 + cardH + satBlock(s.sats?.length ?? 0) : 0,
  }));
}

let topShift = 0;

function render() {
  root.innerHTML = "";
  tk.headerH = HEADER_H + topShift;
  const layout = layoutPath(items(), tk);
  draw(layout);
  return layout;
}

function draw(layout: ReturnType<typeof layoutPath>) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "edges");
  svg.setAttribute("width", String(VIEW_W));
  svg.setAttribute("height", String(layout.worldH));
  svg.style.cssText = `position:absolute;inset:0;width:100%;height:${layout.worldH}px;z-index:0;pointer-events:none`;

  /* تعريفات التدرّجات: كل وصلة بتاخد تدرّجها الخاص في إحداثيات الصفحة،
     فالخط بيبدأ شفاف، يبقى كامل في النص، ويرجع شفاف — مفيش بداية ونهاية حادة. */
  const defs = document.createElementNS(svgNS, "defs");
  svg.appendChild(defs);
  const addFade = (
    id: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    cls: string,
    stops: [number, number][],
  ) => {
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

  /* العمود خط واحد موصول من أول بادج لآخر بادج — مش شرائح منفصلة.
     التلاشي على الطرفين بس، والعُقد والماسات بترسم فوقه فالمسار بيفضل متصل. */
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
    const stop = (off: number, op: number, cls: string) => {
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

  /* هالة ناعمة حوالين المحطة النشطة: اللون بيسيح في الخلفية، مفيش حد حاد. */
  if (nowIndex >= 0) {
    const nb = layout.badges[nowIndex];
    const halo = document.createElement("div");
    halo.className = "halo";
    const hs = 140;
    halo.style.cssText = `left:${nb.x - hs / 2}px;top:${nb.y - hs / 2}px;width:${hs}px;height:${hs}px`;
    root.appendChild(halo);
  }

  /* البادجات، متمركزة على العمود. */
  layout.badges.forEach((b, i) => {
    const st = STATIONS[i];
    const el = document.createElement("div");
    el.className = `badge badge-${st.state}`;
    el.style.cssText = `left:${b.x - b.r}px;top:${b.y - b.r}px`;
    el.textContent = st.state === "done" ? "✓" : String(i + 1);
    root.appendChild(el);
  });

  /* رأس كل محطة: العنوان والبيل على شمال البادج، محاذيين لليمين. */
  layout.badges.forEach((b, i) => {
    const st = STATIONS[i];
    const top = b.y - b.r;
    const right = SPINE_X - b.r - HEAD_GAP;
    const el = document.createElement("div");
    el.className = "head" + (st.state === "now" ? " head-now" : "");
    el.style.cssText = PHONE
      ? `left:${GUTTER}px;top:${top}px;width:${right - GUTTER}px`
      : `left:${CARD_X}px;top:${top}px;width:${tk.cardW}px;justify-content:center`;
    el.innerHTML =
      `<h2 class="head-title"><bdi>${st.title}</bdi></h2>` +
      `<span class="pill-row"><span class="pill pill-${st.state}">${st.pill}</span></span>`;
    root.appendChild(el);
  });

  /* كارت المحطة النشطة: تحت الرأس، بيقف قبل العمود. */
  if (nowIndex >= 0) {
    const b = layout.badges[nowIndex];
    const cardW = tk.cardW;
    const cardTop = b.y - b.r + headH[nowIndex] + 10;
    const el = document.createElement("div");
    el.className = "card";
    el.style.cssText = `left:${CARD_X}px;top:${cardTop}px;width:${cardW}px`;
    el.innerHTML = `
      <div class="meta">
        <span class="chip">المادة<b>التاريخ</b></span>
        <span class="chip chip-unit">الوحدة<b>الاحتلال والاستقلال</b></span>
      </div>
      <p class="desc">من الحملة الفرنسية إلى ثورة ١٩١٩: إزاي تحوّل الاحتلال من معاهدة إلى احتلال مباشر.</p>
      <button class="cta" type="button">خلصت</button>
      <p class="card-count">٤ مهام</p>`;
    root.appendChild(el);

    const steps = STATIONS[nowIndex].sats ?? [];
    if (steps.length && !PHONE) {
      /* تابلت+: حلقة جانبية على وصلات (§3.5) — بلاطة ٨٨×٨٨، منفذين 0.38H و0.60H. */
      const tileW = TILE_W;
      const tileH = TILE_H;
      const sideGap = VIEW_W >= 1280 ? 64 : 56;
      const satX = CARD_X + cardW + sideGap;
      /* منفذين على 0.38H و0.60H لما يكونوا اتنين، وفوق كده ستاك عمودي بمسافة ١٢. */
      const ports = steps.map((_, k) =>
        steps.length === 2 ? 0.38 + 0.22 * k : 0.5 + (k - (steps.length - 1) / 2) * ((tileH + 12) / cardH),
      );
      /* الوصلات بتطلع من نقطة واحدة على حافة الكارت، فالقوس بيبان. */
      const anchorY = cardTop + Math.round(cardH * 0.5);
      /* الستاك متمركز على الكارت، بس مش بيطلع فوق حدوده (عشان ما يغطّيش البادج). */
      const stackTop = Math.max(cardTop + 8, Math.round(cardTop + cardH / 2 - stackH(steps.length) / 2));
      steps.forEach((st, k) => {
        /* البلاطة في ستاك متمركز على الكارت، والمنفذ على 0.38H/0.60H —
           فالمسافة بينهم هي اللي بتعمل القوس، مش خط أفقي. */
        const portY = cardTop + Math.round(cardH * ports[k]);
        const top = stackTop + k * (tileH + 12);
        const el2 = document.createElement("div");
        el2.className = "tile" + (st.done ? " tile-done" : "");
        el2.style.cssText = `left:${satX}px;top:${top}px;width:${tileW}px;height:${tileH}px;animation-delay:${180 + k * 40}ms`;
        el2.innerHTML = `<span class="tile-title">${st.title}</span><span class="tile-count">${st.count}</span>`;
        root.appendChild(el2);

        /* وصلة منحنية من حافة الكارت اليمين لحافة البلاطة الشمال. */
        const p2 = document.createElementNS(svgNS, "path");
        p2.setAttribute("d", fanPath({ x: CARD_X + cardW, y: anchorY }, { x: satX, y: top + tileH / 2 }));
        p2.setAttribute("pathLength", "1");
        p2.setAttribute("class", "fan");
        p2.style.animationDelay = `${120 + k * 60}ms`;
        /* التدرّج ماشي مع اتجاه الوصلة: كامل عند الكارت، شفاف عند البلاطة. */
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
      /* نازل من تحت الكارت، واقف عند آخر نقطة، ويرجع للعمود بقوس صغير. */
      line.setAttribute(
        "d",
        `M ${branchX},${cardTop + cardH} L ${branchX},${lastDot} Q ${branchX},${lastDot + 20} ${SPINE_X},${lastDot + 20}`,
      );
      line.setAttribute("class", "branch");
      line.setAttribute("pathLength", "1");
      /* نفس المنطق: الخط بيبدأ من الكارت بلون، وبيتلاشى عند رجوعه للعمود. */
      addFade(`branchFade`, branchX, cardTop + cardH, SPINE_X, lastDot + 20, "stop-muted", [[0, 1], [78, 0.8], [100, 0]]);
      line.style.stroke = "url(#branchFade)";
      svg.appendChild(line);

      steps.forEach((st, k) => {
        const dotY = firstDot + k * 44;
        const dot = document.createElement("div");
        dot.className = "dot" + (st.done ? " dot-done" : "");
        dot.style.cssText = `left:${branchX - 5}px;top:${dotY - 5}px;animation-delay:${180 + k * 60}ms`;
        root.appendChild(dot);

        const el = document.createElement("div");
        el.className = "step";
        el.style.cssText = `left:${GUTTER}px;top:${dotY - 22}px;width:${branchX - 12 - GUTTER}px;animation-delay:${180 + k * 60}ms`;
        el.innerHTML = `<span class="step-title">${st.title}</span><span class="step-count">${st.count}</span>`;
        root.appendChild(el);
      });
    }
  }

  /* بوابة الواجب: عقدة دائرية ١٦ على العمود — قفل ٨px مقفولة، صح مفتوحة.
     والسطر بيتكتب مرة واحدة جنب أقرب عقدة جاية مقفولة. */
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
      lb.textContent = "بوابة الواجب مقفولة";
      lb.style.cssText = `right:${VIEW_W - SPINE_X + 12}px;top:${prevBottom + gap / 2}px`;
      root.appendChild(lb);
    }
  });

  document.body.style.height = `${Math.max(VIEW_H, layout.worldH + 8)}px`;
}

/* المرور الأول: ارسم، وقيس الارتفاعات الحقيقية، وأعد الحساب (§3.3). */
render();
let changed = false;
document.querySelectorAll(".head").forEach((el, i) => {
  const h = Math.ceil(el.getBoundingClientRect().height);
  if (h > 0 && Math.abs(h - headH[i]) > 1) {
    headH[i] = h;
    changed = true;
  }
});
const cardEl = document.querySelector(".card") as HTMLElement | null;
if (cardEl) {
  const h = Math.ceil(cardEl.getBoundingClientRect().height);
  if (h > 0 && Math.abs(h - cardH) > 1) {
    cardH = h;
    changed = true;
  }
}
if (changed) render();
/* لو المسار أقصر من الشاشة، بيتوسّط رأسيًا بدل ما يفضل كله فوق. */
const laid = layoutPath(items(), tk);
const spare = VIEW_H - laid.worldH;
if (spare > 80) {
  topShift = Math.round(spare / 2);
  render();
}
