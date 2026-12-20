/**
 * معاينة محلية للخريطة — مفيش fetch ولا API ولا Worker.
 * بتستورد `layoutPath` و`fanPath` و`spineSegment` الحقيقيين، وترسم بتوكنز
 * المواصفة. البيانات فيكستشر مكتوب هنا.
 */
import { fanPath, layoutPath, spineSegment, type PathTokens } from "../client/src/sie/screens/canvas2/pathLayout";

type Station = {
  id: string;
  title: string;
  subject: string;
  state: "done" | "now" | "next";
  pill: string;
  minutes: number;
  sats?: { title: string; count: string; done?: boolean }[];
};

const STATIONS: Station[] = [
  {
    id: "s1",
    title: "بلاغة: التشبيه",
    subject: "اللغة العربية",
    state: "done",
    pill: "١- تم ✓",
    minutes: 30,
  },
  {
    id: "s2",
    title: "سياسات الاحتلال في مصر الحديثة",
    subject: "التاريخ · الوحدة: الاحتلال والاستقلال",
    state: "now",
    pill: "٢- قيد التنفيذ",
    minutes: 45,
    sats: [
      { title: "حدّد ما يحتاج حفظًا", count: "تم ✓", done: true },
      { title: "اصنع بطاقة لكل عنصر", count: "٨ دقائق" },
      { title: "استرجع اليوم وغدًا", count: "٦ دقائق" },
      { title: "الخطأ يعود أسرع", count: "٤ دقائق" },
    ],
  },
  { id: "s3", title: "بنية النظام — البرمجة", subject: "البرمجة", state: "next", pill: "٣- الخطة التالية", minutes: 40 },
  { id: "s4", title: "Paradise Lost — الأدب الإنجليزي", subject: "اللغة الإنجليزية", state: "next", pill: "٤- بكرة", minutes: 35 },
  { id: "s5", title: "تطور تكنولوجيا المعلومات", subject: "البرمجة والذكاء الاصطناعي", state: "next", pill: "٥- بكرة", minutes: 25 },
];

const VIEW_W = 390;
const HEADER_H = 88;
const CARD_H = 268;

const tk: PathTokens = {
  spineX: VIEW_W / 2,
  cardW: VIEW_W - 48,
  badge: 28,
  overlap: 16,
  gap: 44,
  rowH: 56,
  headerH: HEADER_H,
};

const root = document.getElementById("root") as HTMLElement;
let measuredCardH = CARD_H;

function render() {
  root.innerHTML = "";
  const items = STATIONS.map((s) => ({
    id: s.id,
    expanded: s.state === "now",
    /* على الموبايل الساتلايتس تحت الكارت (§8.1)، فالارتفاع اللي بيدخل الـlayout
       هو الكارت + مسافة ٤٠ + صف لكل ساتلايت. */
    cardH:
      s.state === "now"
        ? measuredCardH + (s.sats && s.sats.length ? 40 + s.sats.length * 52 : 0)
        : 0,
  }));
  const layout = layoutPath(items, tk);
  draw(layout);
  return layout;
}


function draw(layout: ReturnType<typeof layoutPath>) {
/* العمود + الوصلات: SVG واحد، طبقة تحت الكروت (§4.1). */
const svgNS = "http://www.w3.org/2000/svg";
const svg = document.createElementNS(svgNS, "svg");
svg.setAttribute("class", "edges");
svg.setAttribute("width", String(VIEW_W));
svg.setAttribute("height", String(layout.worldH));
svg.style.cssText = `position:absolute;inset:0;width:100%;height:${layout.worldH}px;z-index:0;pointer-events:none`;

/* العمود متصل من أول بادج لآخر بادج، والكروت المعتمة فوقه فتقطعه طبيعي. */
const spineTop = layout.badges[0].y;
const spineBottom = layout.badges[layout.badges.length - 1].y;
const spine = document.createElementNS(svgNS, "path");
spine.setAttribute("d", `M ${tk.spineX},${spineTop} L ${tk.spineX},${spineBottom}`);
spine.setAttribute("class", "spine-line");
svg.appendChild(spine);

/* وصلات الساتلايتس من حافة الكارت لمركز كل ساتلايت (fan). */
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
/* قطع العمود قبل كل بادج بنصف قطره (§4.1). */
layout.segments.forEach((seg) => {
  const p = document.createElementNS(svgNS, "path");
  p.setAttribute("d", seg.d);
  p.setAttribute("class", "spine-line");
  svg.appendChild(p);
});
root.appendChild(svg);

/* البادجات. */
layout.badges.forEach((b, i) => {
  const st = STATIONS[i];
  const el = document.createElement("div");
  el.className = `badge badge-${st.state}`;
  el.style.cssText = `left:${b.x - b.r}px;top:${b.y - b.r}px`;
  el.textContent = st.state === "done" ? "✓" : String(i + 1);
  root.appendChild(el);
});

/* الكروت/السطور. */
layout.cards.forEach((c, i) => {
  const st = STATIONS[i];
  const el = document.createElement("div");
  if (st.state === "now") {
    el.className = "card";
    /* الكارت بياخد ارتفاعه من محتواه، والقياس بعد الرسم هو اللي بيدخل الـlayout (§3.3). */
    el.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px`;
    el.innerHTML = `
      <span class="pill pill-now">${st.pill}</span>
      <h2>${st.title}</h2>
      <p class="sub">${st.subject}</p>
      <div class="facts">
        <div><span>المادة</span><b>التاريخ</b></div>
        <div><span>الوحدة</span><b>الاحتلال والاستقلال</b></div>
      </div>
      <p class="desc">من الحملة الفرنسية إلى ثورة ١٩١٩: إزاي تحوّل الاحتلال من معاهدة إلى احتلال مباشر.</p>
      <button class="cta" type="button">خلصت</button>`;
  } else {
    el.className = `row row-${st.state}`;
    el.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px`;
    el.innerHTML = `<span class="row-title">${st.title}</span>
      <span class="row-meta"><span class="pill">${st.pill}</span>${st.subject}</span>`;
  }
  root.appendChild(el);
});

/* الساتلايتس. */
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

/* بوابات الواجب بين المحطات. */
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

/* المرور الأول: ارسم، وقيس ارتفاع الكارت الحقيقي، وأعد الحساب (§3.3). */
render();
const cardEl = document.querySelector(".card") as HTMLElement | null;
if (cardEl) {
  const h = Math.ceil(cardEl.getBoundingClientRect().height);
  if (h > 0 && Math.abs(h - measuredCardH) > 1) {
    measuredCardH = h;
    render();
  }
}
