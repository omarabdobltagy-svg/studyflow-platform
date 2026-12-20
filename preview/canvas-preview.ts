/**
 * معاينة محلية للخريطة — مفيش fetch ولا API ولا Worker.
 * بتستورد `layoutPath` و`spineSegment` الحقيقيين، وترسم بتوكنز المواصفة.
 * البيانات فيكستشر مكتوب هنا.
 *
 * هندسة الموبايل (قرار ٧:٣٥ م): العمود على الحرف اليمين (`100% - 28px`)،
 * البادج متمركز على العمود، والعنوان والبيل على شماله محاذيين لليمين،
 * والكارت النشط بيقف قبل العمود فمفيش نص بيتقطع.
 */
import { layoutPath, spineSegment, type PathTokens } from "../client/src/sie/screens/canvas2/pathLayout";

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

const tk: PathTokens = {
  spineX: SPINE_X,
  cardW: PHONE ? SPINE_X - GUTTER - 16 : Math.min(520, VIEW_W - 200),
  badge: BADGE,
  /* الكارت بيبدأ عند الحد العلوي للبادج، فالـoverlap سالب بمقدار نصف البادج. */
  overlap: -(BADGE / 2),
  gap: 58,
  rowH: 56,
  headerH: HEADER_H,
};

const root = document.getElementById("root") as HTMLElement;
const nowIndex = STATIONS.findIndex((s) => s.state === "now");

/* الارتفاعات المقاسة: رأس كل محطة، وكارت المحطة النشطة. */
const headH: number[] = STATIONS.map(() => 48);
let cardH = 220;

const satBlock = (n: number) => (n ? 40 + Math.ceil(n / 2) * 72 - 8 : 0);

function items() {
  return STATIONS.map((s, i) => ({
    id: s.id,
    expanded: s.state === "now",
    cardH: s.state === "now" ? headH[i] + 10 + cardH + satBlock(s.sats?.length ?? 0) : 0,
  }));
}

function render() {
  root.innerHTML = "";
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

  /* العمود قطع قصيرة بس: من آخر عنصر للبادج، ومن البادج للعنصر اللي بعده. */
  layout.segments.forEach((seg) => {
    const p = document.createElementNS(svgNS, "path");
    p.setAttribute("d", seg.d);
    p.setAttribute("class", "spine-line" + (seg.i <= nowIndex ? " done" : ""));
    svg.appendChild(p);
  });
  root.appendChild(svg);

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
    el.style.cssText = `left:${GUTTER}px;top:${top}px;width:${right - GUTTER}px`;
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
    el.style.cssText = `left:${GUTTER}px;top:${cardTop}px;width:${cardW}px`;
    el.innerHTML = `
      <div class="meta">
        <span class="chip">المادة<b>التاريخ</b></span>
        <span class="chip chip-unit">الوحدة<b>الاحتلال والاستقلال</b></span>
      </div>
      <p class="desc">من الحملة الفرنسية إلى ثورة ١٩١٩: إزاي تحوّل الاحتلال من معاهدة إلى احتلال مباشر.</p>
      <button class="cta" type="button">خلصت</button>
      <p class="card-count">٤ مهام</p>`;
    root.appendChild(el);

    /* الساتلايتس ٢×٢ تحت الكارت. */
    const sats = STATIONS[nowIndex].sats ?? [];
    const gap = 8;
    const tileW = Math.floor((cardW - gap) / 2);
    const tileH = 64;
    sats.forEach((s, k) => {
      const col = k % 2;
      const row = Math.floor(k / 2);
      const left = GUTTER + (col === 0 ? 0 : tileW + gap);
      const top = cardTop + cardH + 40 + row * (tileH + gap);
      const tile = document.createElement("div");
      tile.className = "sat" + (s.done ? " sat-done" : "");
      tile.style.cssText = `left:${left}px;top:${top}px;width:${tileW}px;height:${tileH}px`;
      tile.innerHTML = `<span class="sat-title">${s.title}</span><span class="sat-count">${s.count}</span>`;
      root.appendChild(tile);

      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", `M ${left + tileW / 2},${cardTop + cardH} L ${left + tileW / 2},${top}`);
      p.setAttribute("class", "fan");
      svg.appendChild(p);
    });
  }

  /* بوابة الواجب: ماسة ١٦px في نص الفراغ بين بادجين، مش بتلمس حاجة. */
  layout.badges.forEach((b, i) => {
    if (i === 0) return;
    const prevCard = layout.cards[i - 1];
    const prevBottom = prevCard.y + prevCard.h;
    const gap = b.y - b.r - prevBottom;
    if (gap < 40) return;
    const g = document.createElement("div");
    g.className = "gate";
    g.style.cssText = `left:${SPINE_X - 6}px;top:${prevBottom + gap / 2 - 6}px`;
    root.appendChild(g);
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
