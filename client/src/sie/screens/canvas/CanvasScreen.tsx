import React, { useEffect, useMemo, useRef, useState } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { durationAr, lessonsAr, num, pct } from "../../copy/format";
import { useSieMetric } from "../../design/metric";
import { MoreControl } from "../../shell/MoreControl";
import "./canvas-target.css";
import "../canvas2/canvas-spine.css";
import { photoForLesson, type CanvasPhoto as Photo } from "./canvasPhotos";
import { useCanvasPanZoom } from "./useCanvasPanZoom";
import { CardSheet, type OpenCard } from "./CardSheet";
import { MethodPickerSheet } from "../canvas2/MethodPickerSheet";
import { Spine } from "../canvas2/Spine";
import type { BranchItem } from "../canvas2/Station";
import type { CanvasNode } from "../canvas2/CanvasBoard";
import { arTitle } from "../../copy/ar";
import { knownMinutesOf } from "../../core/estimate";

/* ------------------------------------------------------------------ */
/* Numbers: Latin digits, through the one formatter the app owns       */
/* ------------------------------------------------------------------ */
/** Arabic counter: 1 قسم واحد / 2 قسمين / 3 أقسام / 11 قسم. */
function arParts(n: number): string {
  if (n === 1) return "قسم واحد";
  if (n === 2) return "قسمين";
  if (n >= 3 && n <= 10) return `${num(n)} أقسام`;
  return `${num(n)} قسم`;
}

/** «مهمة واحدة / مهمتين / ٣ مهام / ٢٠ مهمة» — the plan counts tasks, not book lessons. */
function arLessonCount(n: number): string {
  if (n === 0) return "٠ مهمة";
  if (n === 1) return "مهمة واحدة";
  if (n === 2) return "مهمتين";
  if (n >= 3 && n <= 10) return `${num(n)} مهام`;
  return `${num(n)} مهمة`;
}

function arPct(value: number): string {
  return pct(value);
}

const WEEKDAYS = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
function weekdayShort(dateIso: string): string {
  const date = new Date(dateIso);
  return Number.isNaN(date.getTime()) ? "" : WEEKDAYS[date.getDay()];
}

const KIND_LABEL: Record<string, string> = {
  lesson: "مهمة",
  review: "مراجعة",
  practice: "تمرين",
  buffer: "احتياطي",
  exam: "امتحان",
};

/* ------------------------------------------------------------------ */
/* Model                                                              */
/* ------------------------------------------------------------------ */
type Node = CoreBootstrapSnapshot["plan"]["days"][number]["nodes"][number];

/** The lecture or review behind a plan node, as the snapshot carries it. */
type CardRecord = {
  label: string;
  teacherName: string;
  platform: string;
  durationMin: number | null;
  watchState: "opened" | "completed" | "unknown" | null;
  openedAt: string | null;
  channelUrl: string | null;
  channelLabel: string | null;
};

type CardModel = {
  id: string;
  variant: "hero" | "ar" | "cs";
  /** The plan's own status, so the card can look like it without opening it. */
  nodeState: string;
  /** True when the step before this one is not finished: the path is a path. */
  locked: boolean;
  /** The lecture behind the card, once the snapshot carries it. */
  record: CardRecord | null;
  title: string;
  mark: string;
  status: { label: string; live: boolean } | null;
  photo: Photo | null;
  rows: Array<{ k: string; v: string }>;
  desc: string | null;
  tags: Array<{ text: string; pri?: boolean }>;
  x: number;
  y: number;
  w: number;
};

type DocModel = {
  photo: Photo | null;
  title: string;
  sub: string;
  x: number;
  y: number;
};

/** Slot sets per element count, so 1–4 elements never leave dead space. */
const LAYOUTS: Record<string, { ar?: [number, number]; cs?: [number, number]; hero: [number, number]; doc?: [number, number] }> = {
  "4": { ar: [304, 30], cs: [304, 452], hero: [600, 120], doc: [700, 566] },
  "3": { ar: [304, 60], cs: [304, 452], hero: [600, 120] },
  "2": { hero: [426, 92], doc: [700, 566] },
  "1": { hero: [436, 130] },
};

/* Task mode measures tasks, so a card's body must not quote minutes. The reason
   sentence can carry a duration ("مدتها 30 دقيقة"); strip that clause and keep
   the rest of the sentence, so the card still says what the session is for. */
const MINUTES_CLAUSE = /مدتها\s*[\u0660-\u06690-9]+\s*(?:دقيقة|دقائق)|[\u0660-\u06690-9]+\s*(?:دقيقة|دقائق)/g;

function bodyForMetric(text: string | undefined, metric: "task" | "time", fallback: string): string | null {
  const raw = (text ?? "").trim();
  if (!raw) return null;
  if (metric === "time") return raw;
  const stripped = raw
    .replace(MINUTES_CLAUSE, "")
    .replace(/\s*[،,]\s*[،,]/g, "،")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*[،,]\s*$/, "")
    .trim();
  // A sentence that was only about the duration ("جبتلك جلسة مدتها 30 دقيقة")
  // loses its point once the minutes go, so say what the session is instead.
  return stripped.length >= 12 ? stripped : fallback;
}

function buildCards(
  snapshot: CoreBootstrapSnapshot | undefined,
  metric: "task" | "time",
): { cards: CardModel[]; doc: DocModel | null } {
  if (!snapshot) return { cards: [], doc: null };
  const days = snapshot.plan.days ?? [];
  const today = days[0];
  const used = new Set<string>();

  // the document node comes first: the open platform lecture, else the nearest exam
  let doc: DocModel | null = null;
  const programme = snapshot.progress.programLectures;
  const firstOpen =
    programme && programme.total > 0
      ? programme.units.flatMap((unit) => unit.lectures).find((lecture) => lecture.state !== "done" && lecture.title)
      : undefined;
  if (firstOpen && firstOpen.title) {
    const match = photoForLesson("برمجة", firstOpen.title);
    const photo = match && !used.has(match.src) ? match : null;
    if (photo) used.add(photo.src);
    doc = {
      photo,
      title: firstOpen.title,
      sub: `برمجة · ${num(programme?.done ?? 0)} من ${num(programme?.total ?? 0)}`,
      x: 0,
      y: 0,
    };
  } else if (snapshot.exams[0]) {
    const exam = snapshot.exams[0];
    const match = photoForLesson(exam.subjectName, "");
    const photo = match && !used.has(match.src) ? match : null;
    if (photo) used.add(photo.src);
    doc = { photo, title: `امتحان ${exam.subjectName}`, sub: exam.dateLabel, x: 0, y: 0 };
  }

  /* The canvas needs four real elements, not one: today's lesson, the next
     lesson in the same subject, an open lesson from another subject, and the
     document node. Priority: the subject with the nearest exam first, then
     what is already started, then the soonest date. */
  type Pooled = { node: Node; date: string };
  const pool: Pooled[] = days.flatMap((day) => (day.nodes ?? []).map((node) => ({ node, date: day.date })));
  const openPool = pool.filter((item) => item.node.status !== "done");
  const docTitle = doc?.title ?? null;
  const clashesWithDoc = (title: string) => !!docTitle && (title.includes(docTitle) || docTitle.includes(title));
  const picked: Node[] = [];
  const take = (node: Node | undefined): boolean => {
    if (!node) return false;
    if (picked.some((item) => item.id === node.id)) return false;
    picked.push(node);
    return true;
  };

  const hero = today?.nodes?.[0] ?? openPool[0]?.node ?? pool[0]?.node;
  take(hero);

  if (hero) {
    const nextSame = openPool.find(
      (item) =>
        item.node.subjectName === hero.subjectName &&
        item.node.id !== hero.id &&
        item.date >= (today?.date ?? ""),
    );
    take(nextSame?.node);
  }

  const examOrder = new Map<string, number>();
  (snapshot.exams ?? []).forEach((exam, index) => {
    if (!examOrder.has(exam.subjectName)) examOrder.set(exam.subjectName, index);
  });
  if (picked.length < 3) {
    const takenSubjects = new Set(picked.map((item) => item.subjectName));
    const others = openPool
      .filter((item) => !takenSubjects.has(item.node.subjectName) && !clashesWithDoc(item.node.title))
      .sort((a, b) => {
        const ea = examOrder.get(a.node.subjectName) ?? 99;
        const eb = examOrder.get(b.node.subjectName) ?? 99;
        if (ea !== eb) return ea - eb;
        return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
      });
    take(others[0]?.node);
  }
  if (picked.length < 3) {
    const rest = openPool.filter(
      (item) => !picked.some((item2) => item2.id === item.node.id) && !clashesWithDoc(item.node.title),
    );
    take(rest[0]?.node);
  }

  const cards: CardModel[] = picked.map((node, index) => {
    const variant: CardModel["variant"] = index === 0 ? "hero" : index === 1 ? "ar" : "cs";
    const match = photoForLesson(node.subjectName, node.title);
    // never show the same photo on two cards
    const photo = match && !used.has(match.src) ? match : null;
    if (photo) used.add(photo.src);
    const rows: Array<{ k: string; v: string }> = [
      { k: "المادة", v: node.subjectName },
      { k: "النوع", v: KIND_LABEL[node.kind] ?? "خطوة" },
    ];
    if (node.partTotal && node.partTotal > 1) {
      rows.push({ k: "الحصة", v: `${num(node.partIndex ?? 1)} من ${num(node.partTotal)}` });
    } else if (metric === "time" && node.estimateMin > 0) {
      // minutes belong to time mode; task mode counts tasks, not duration
      rows.push({ k: "المدة", v: `${num(node.estimateMin)} دقيقة` });
    } else {
      rows.push({ k: "المدة", v: "غير محددة" });
    }
    const tags: Array<{ text: string; pri?: boolean }> = [
      { text: node.subjectName },
      { text: KIND_LABEL[node.kind] ?? "خطوة" },
    ];
    const exam = (snapshot.exams ?? []).find((item) => item.subjectName === node.subjectName);
    if (variant === "hero" && exam) tags.push({ text: `امتحان ${exam.dateLabel}`, pri: true });
    /* The lecture behind the step, as the snapshot already carries it: the
       teacher, the platform, the length, and what the platform said about it.
       There is no per-lecture link in the catalog, so the teacher's channel is
       the one destination a card can honestly offer. */
    const ref = node.source ?? null;
    const channels = ref?.channels ?? [];
    const channel = channels.find((c) => c.platform === ref?.platform) ?? channels[0] ?? null;
    const record: CardRecord | null = ref
      ? {
          label: ref.label,
          teacherName: ref.teacherName,
          platform: String(ref.platform),
          durationMin: ref.minutesKnown === false ? null : ref.minutes,
          watchState: ref.watchState ?? null,
          openedAt: ref.openedAt ?? null,
          channelUrl: channel?.url ?? null,
          channelLabel: channel?.label ?? null,
        }
      : null;
    return {
      id: node.id,
      variant,
      nodeState: node.status,
      locked: false,
      record,
      title: node.title,
      mark: variant === "hero" ? "flame" : variant === "ar" ? "book" : "layers",
      status:
        node.status === "done"
          ? { label: "خلصت", live: false }
          : variant === "hero"
            ? { label: "قيد التنفيذ", live: true }
            : { label: "مفتوح", live: false },
      photo,
      rows,
      desc: bodyForMetric(node.reason?.text, metric, `جلسة على درس في مادة ${node.subjectName}.`),
      tags,
      x: 0,
      y: 0,
      w: 0,
    };
  });

  /* The line between two cards is a condition, not decoration: a step is only
     reachable once the step before it is done. */
  cards.forEach((card, index) => {
    card.locked = index > 0 && cards[index - 1].nodeState !== "done";
  });

  /* The day is one line now: the current step is the biggest card and the
     steps after it step down in size. They are placed by the row itself, so no
     card carries a position of its own any more. */
  cards.forEach((card, index) => {
    card.w = index === 0 ? 330 : index === 1 ? 252 : 214;
    card.x = 0;
    card.y = 0;
  });
  if (doc) {
    /* The source document hangs under the line, to the left of the current
       step, out of the way of the cards. */
    doc.x = 300;
    doc.y = 126;
  }
  return { cards, doc };
}

/* ------------------------------------------------------------------ */
/* Beams: same topology, geometry and states as the target            */
/* ------------------------------------------------------------------ */
type Side = "left" | "right" | "top" | "bottom";
type BeamState = "active" | "normal" | "neutral";

type BeamDef = { from: string; fs: Side; ft: number; to: string; ts: Side; tt: number; state: BeamState };

/* The steps are joined by one straight line along their axis; the only drawn
   curve left is the one from the current step down to its source document. */
const BEAMS: BeamDef[] = [];

function anchor(el: Element, side: Side, t: number, host: DOMRect) {
  const r = el.getBoundingClientRect();
  const k = host.width / 1180;
  const x0 = (r.left - host.left) / k;
  const y0 = (r.top - host.top) / k;
  const w = r.width / k;
  const h = r.height / k;
  switch (side) {
    case "left":
      return { x: x0, y: y0 + h * t, dx: -1, dy: 0 };
    case "right":
      return { x: x0 + w, y: y0 + h * t, dx: 1, dy: 0 };
    case "top":
      return { x: x0 + w * t, y: y0, dx: 0, dy: -1 };
    default:
      return { x: x0 + w * t, y: y0 + h, dx: 0, dy: 1 };
  }
}

type BuiltBeam = { strands: string[]; arrow: string; state: BeamState; p0: { x: number; y: number }; p1: { x: number; y: number } };

function buildBeam(def: BeamDef, host: DOMRect): BuiltBeam | null {
  const a = document.querySelector(def.from);
  const b = document.querySelector(def.to);
  if (!a || !b) return null;
  const p0 = anchor(a, def.fs, def.ft, host);
  const p1 = anchor(b, def.ts, def.tt, host);
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const k = Math.min(Math.max(dist * 0.5, 40), 170);
  const c1 = { x: p0.x + p0.dx * k, y: p0.y + p0.dy * k };
  const c2 = { x: p1.x + p1.dx * k, y: p1.y + p1.dy * k };
  const N = 64;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * p1.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * p1.y,
    });
  }
  const amp = def.state === "active" ? 4.6 : def.state === "normal" ? 3.6 : 2.2;
  // a neutral link is a single strand; active and normal are a bundle of three
  const offsets = def.state === "neutral" ? [0] : [-1, 0, 1];
  const strands = offsets.map((o) => {
    let d = "";
    for (let i = 0; i <= N; i += 1) {
      const t = i / N;
      const p = pts[i];
      const q = pts[Math.min(i + 1, N)];
      const r = pts[Math.max(i - 1, 0)];
      let tx = q.x - r.x;
      let ty = q.y - r.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const off = o * amp * Math.sin(Math.PI * t);
      d += `${i === 0 ? "M" : "L"}${(p.x + -ty * off).toFixed(2)} ${(p.y + tx * off).toFixed(2)}`;
    }
    return d;
  });
  const pA = pts[N - 1];
  const pB = pts[N];
  let tx = pB.x - pA.x;
  let ty = pB.y - pA.y;
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl;
  ty /= tl;
  const len = def.state === "active" ? 16 : def.state === "normal" ? 11.5 : 6.5;
  const hw = def.state === "active" ? 7.2 : def.state === "normal" ? 5.4 : 3;
  const bx = p1.x - tx * len;
  const by = p1.y - ty * len;
  const nx = -ty;
  const ny = tx;
  const arrow = `M${(bx + nx * hw).toFixed(2)} ${(by + ny * hw).toFixed(2)} L${(bx - nx * hw).toFixed(2)} ${(by - ny * hw).toFixed(2)} L${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
  return { strands, arrow, state: def.state, p0: { x: p0.x, y: p0.y }, p1: { x: p1.x, y: p1.y } };
}

/* ------------------------------------------------------------------ */
/* Sprite icons (same set as the target)                              */
/* ------------------------------------------------------------------ */
const SPRITE = (
  <svg className="mw-sprite" aria-hidden="true">
    <symbol id="mw-i-folder" viewBox="0 0 24 24"><path d="M3.5 7.2a2 2 0 0 1 2-2h3.1c.5 0 1 .2 1.4.6l1 1c.4.4.9.6 1.4.6h6.1a2 2 0 0 1 2 2v7.4a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2z" /></symbol>
    <symbol id="mw-i-doc" viewBox="0 0 24 24"><path d="M7 3.8h6.4L18 8.4v11.8H7z" /><path d="M13.2 3.9v4.6H18" /></symbol>
    <symbol id="mw-i-dot" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" /></symbol>
    <symbol id="mw-i-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 3.4v2.2M12 18.4v2.2M4.9 7.9l1.9 1.1M17.2 15l1.9 1.1M4.9 16.1l1.9-1.1M17.2 9l1.9-1.1" /></symbol>
    <symbol id="mw-i-help" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2" /><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6v.4" /><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none" /></symbol>
    <symbol id="mw-i-sliders" viewBox="0 0 24 24"><path d="M5 8h14M5 16h14" /><circle cx="10" cy="8" r="1.9" /><circle cx="15" cy="16" r="1.9" /></symbol>
    <symbol id="mw-i-bell" viewBox="0 0 24 24"><path d="M8 10a4 4 0 0 1 8 0c0 3 .8 4.4 1.5 5.2H6.5C7.2 14.4 8 13 8 10z" /><path d="M10.6 18a1.6 1.6 0 0 0 2.8 0" /></symbol>
    <symbol id="mw-i-chev" viewBox="0 0 24 24"><path d="M14.5 7.5 10 12l4.5 4.5" /></symbol>
    <symbol id="mw-i-share" viewBox="0 0 24 24"><path d="M8.6 12.6 15.4 8.4M8.6 11.4l6.8 4.2" /><circle cx="6.6" cy="12" r="2.1" /><circle cx="17.4" cy="6.9" r="2.1" /><circle cx="17.4" cy="17.1" r="2.1" /></symbol>
    <symbol id="mw-i-arrow" viewBox="0 0 24 24"><path d="M19 12H6" /><path d="m11 7-5 5 5 5" /></symbol>
    <symbol id="mw-i-send" viewBox="0 0 24 24"><path d="M20 4 9.6 14.4M20 4l-6.2 16-4.2-5.6L4 10.2z" /></symbol>
    <symbol id="mw-i-pointer" viewBox="0 0 24 24"><path d="M7.5 4.6 17 12.2l-4.4.5 2.2 5-2.1.9-2.2-5-2.9 3.3z" /></symbol>
    <symbol id="mw-i-layers" viewBox="0 0 24 24"><path d="m12 4 8 4.2-8 4.2-8-4.2z" /><path d="m4 12.4 8 4.2 8-4.2M4 16.6l8 4.2 8-4.2" /></symbol>
    <symbol id="mw-i-chart" viewBox="0 0 24 24"><path d="M4.5 19.5v-6M9.5 19.5V8M14.5 19.5v-4M19.5 19.5V6" /></symbol>
    <symbol id="mw-i-book" viewBox="0 0 24 24"><path d="M5 5.2h5.4c.9 0 1.6.7 1.6 1.6v12c0-.9-.7-1.6-1.6-1.6H5z" /><path d="M19 5.2h-5.4c-.9 0-1.6.7-1.6 1.6v12c0-.9.7-1.6 1.6-1.6H19z" /></symbol>
    <symbol id="mw-i-image" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="13" rx="2.4" /><circle cx="9" cy="10" r="1.4" /><path d="m5.5 16.5 4.2-4 3.3 3 2.6-2.3 3 3" /></symbol>
    <symbol id="mw-i-type" viewBox="0 0 24 24"><path d="M5 7.5V5.4h14v2.1M12 5.6v13M9 18.6h6" /></symbol>
    <symbol id="mw-i-lock" viewBox="0 0 24 24"><rect x="5.4" y="10.4" width="13.2" height="9.2" rx="2.2" /><path d="M8.4 10.2V8a3.6 3.6 0 0 1 7.2 0v2.2" /></symbol>
    <symbol id="mw-i-plus" viewBox="0 0 24 24"><path d="M12 6.5v11M6.5 12h11" /></symbol>
    <symbol id="mw-i-flame" viewBox="0 0 24 24"><path d="M12 3.6c3.4 3.2 5.2 6 5.2 8.7a5.2 5.2 0 0 1-10.4 0c0-1.3.4-2.5 1.2-3.6.5 1 1.2 1.6 2 1.9-.2-2.6.6-4.9 2-7z" /></symbol>
    <symbol id="mw-i-focus" viewBox="0 0 24 24"><path d="M9 4H5.6A1.6 1.6 0 0 0 4 5.6V9M15 4h3.4A1.6 1.6 0 0 1 20 5.6V9M9 20H5.6A1.6 1.6 0 0 1 4 18.4V15M15 20h3.4a1.6 1.6 0 0 0 1.6-1.6V15" /></symbol>
    <symbol id="mw-i-grip" viewBox="0 0 24 24"><circle cx="9" cy="9" r="1.1" fill="currentColor" stroke="none" /><circle cx="15" cy="9" r="1.1" fill="currentColor" stroke="none" /><circle cx="9" cy="15" r="1.1" fill="currentColor" stroke="none" /><circle cx="15" cy="15" r="1.1" fill="currentColor" stroke="none" /></symbol>
  </svg>
);

const Icon: React.FC<{ name: string; className?: string }> = ({ name, className }) => (
  <svg className={className}>
    <use href={`#mw-i-${name}`} />
  </svg>
);

/* ------------------------------------------------------------------ */
/* Screen                                                             */
/* ------------------------------------------------------------------ */
/**
 * The curriculum as one surface: a funnel that comes to a single point, with
 * every line of the grid bent along its profile. The radius grows as t^1.5, so
 * the shape is narrow at the point and opens hard at the base. A fainter copy
 * sits under it for depth, and the only lit thing in the whole card is the
 * point on top.
 */
export function CoverageField({ covered, total }: { covered: number; total: number }) {
  const [phase, setPhase] = useState(0);
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      setPhase(((now - start) / 26000) * Math.PI * 2);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [reduced]);

  /* The bell as it was built: its own width, its own height, its own tilt. */
  const W = 240;
  const H = 172;
  const cx = W / 2;
  const apexY = 22;
  const Hc = 88;
  const R = 100;
  const k = 0.28;
  const MER = 32;
  const NECK = 0.02;

  /* A rounded-square section, so a turn of the surface reads on screen: the
     rings narrow and widen instead of sitting still. */
  const shape = (a: number) => {
    const c = Math.abs(Math.cos(a));
    const s = Math.abs(Math.sin(a));
    return 1 / Math.pow(Math.pow(c, 2.5) + Math.pow(s, 2.5), 1 / 2.5);
  };

  /* One radius for the rings and the meridians alike: same centre, same tilt. */
  const radiusAt = (t: number, a: number, R0: number) => R0 * Math.pow(t, 1.5) * shape(a + phase);
  const at = (t: number, a: number, y0: number, R0: number) => {
    const th = a + phase;
    const r = radiusAt(t, a, R0);
    return { x: cx + r * Math.cos(th), y: y0 + t * Hc + r * Math.sin(th) * k };
  };

  const meridian = (a: number, y0: number, R0: number, from: number, to: number, steps: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      const p = at(Math.max(t, NECK), a, y0, R0);
      pts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return pts.join("");
  };

  const ring = (t: number, y0: number, R0: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 48; i++) {
      const p = at(t, (i / 48) * Math.PI * 2, y0, R0);
      pts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return `${pts.join("")}Z`;
  };

  /* The copy under the surface: same shape, lower, wider, dimmer. */
  const layers = [
    { y0: apexY + 16, R0: R * 1.04, op: 0.4 },
    { y0: apexY, R0: R, op: 1 },
  ];
  /* The rings the bell had. The last one is drawn apart, because its edge has
     to dissolve rather than cut. */
  const rings = [
    { t: 0.2, op: 0.06 },
    { t: 0.32, op: 0.08 },
    { t: 0.44, op: 0.1 },
    { t: 0.55, op: 0.15 },
    { t: 0.66, op: 0.12 },
    { t: 0.78, op: 0.1 },
    { t: 0.88, op: 0.08 },
  ];

  const mer = Array.from({ length: MER }, (_, i) => (i / MER) * Math.PI * 2);

  /* The body, not just its lines: down one side, around the base ring, and back
     up the other, so the fill closes on the same curve the base is drawn with. */
  const body = (y0: number, R0: number) => {
    const aL = Math.PI - phase;
    const aR = -phase;
    const pts: string[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = NECK + ((1 - NECK) * i) / 14;
      const p = at(t, aL, y0, R0);
      pts.push(`${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    for (let i = 1; i <= 32; i++) {
      const a = aL + ((aR - aL) * i) / 32;
      const p = at(1, a, y0, R0);
      pts.push(`L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    for (let i = 1; i <= 14; i++) {
      const t = 1 - ((1 - NECK) * i) / 14;
      const p = at(t, aR, y0, R0);
      pts.push(`L${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return `${pts.join("")}Z`;
  };

  return (
    <svg
      className="mw-cov3d-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`تغطية المنهج ${covered} من ${total} مهمة`}
    >
      <defs>
        <radialGradient id="covApex" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff7a33" stopOpacity="0.55" />
          <stop offset="40%" stopColor="#f4621b" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#f4621b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="covBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.045" />
          <stop offset="50%" stopColor="#fff" stopOpacity="0.025" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {/* The base edge fades out over the last 8% of the diameter at each end. */}
        <linearGradient id="covEdge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity="0" />
          <stop offset="8%" stopColor="#fff" stopOpacity="1" />
          <stop offset="92%" stopColor="#fff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="covLight" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff7828" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#ff7828" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="covGround" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff6e28" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#ff6e28" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* The ground the funnel stands on: centred on the base, wide as the base
          plus a tenth, and no edge of its own. */}
      <ellipse cx={cx} cy={apexY + Hc} rx={R * 1.1} ry="6" fill="url(#covGround)" stroke="none" />

      {layers.map((l, li) => (
        <g key={li} opacity={l.op}>
          <path d={body(l.y0, l.R0)} fill="url(#covBody)" stroke="none" />
          <circle cx={cx} cy={l.y0 + 2} r={Hc * 0.6} fill="url(#covLight)" stroke="none" />
          <g fill="none" stroke="#fff" strokeWidth="0.7">
            <path d={mer.map((a) => meridian(a, l.y0, l.R0, 0.5, 1, 5)).join("")} strokeOpacity={0.13} />
            <path d={mer.map((a) => meridian(a, l.y0, l.R0, NECK, 0.5, 5)).join("")} strokeOpacity={0.075} />
            {rings.map((r) => (
              <path key={r.t} d={ring(r.t, l.y0, l.R0)} strokeOpacity={r.op} />
            ))}
            <path d={ring(1, l.y0, l.R0)} stroke="url(#covEdge)" strokeOpacity={0.07} />
          </g>
        </g>
      ))}
      <circle cx={cx} cy={apexY + 2} r="20" fill="url(#covApex)" stroke="none" />
      <circle cx={cx} cy={apexY + 2} r="6" fill="#f4621b" stroke="none" />
    </svg>
  );
}

export type Day = { date: string; estimatedMin: number; actualMin: number };

/** Monotone cubic through the points: smooth, and it never overshoots a day. */
function smoothPath(pts: { x: number; y: number }[]) {
  const n = pts.length;
  if (n < 2) return "";
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    m[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t[i] = 0;
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
    }
  }
  t[n - 1] = m[n - 2];
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i].x + h).toFixed(1)} ${(pts[i].y + t[i] * h).toFixed(1)}, ${(pts[i + 1].x - h).toFixed(1)} ${(pts[i + 1].y - t[i + 1] * h).toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

/**
 * The week, two ways. "المنجز" is the minutes actually recorded per day against
 * the minutes the plan expects; "الخطة" is the same week as the subjects that
 * land on each day. Both read the snapshot; nothing is made up.
 */
export function WeekActivity({
  days,
  daily,
  compact = false,
}: {
  days: { date: string; loadMin?: number; nodes: { status: string; subjectName: string; estimateMin?: number }[] }[];
  daily: Day[];
  compact?: boolean;
}) {
  const [tab, setTab] = useState<"done" | "plan">("done");
  /* Both tabs read the same seven days: the plan's week. Minutes come from the
     day's own record, and a day with no record is zero, not missing. */
  /* The window is the seven days the record actually covers, ending today. The
     plan's own days start today, so a session recorded on Thursday fell outside
     the chart and the week looked empty while 42 minutes sat in the record. */
  const weekDates = daily.length ? daily.slice(-7).map((d) => d.date) : days.slice(0, 7).map((d) => d.date);
  const byDate = new Map(daily.map((d) => [d.date, d]));
  const week: Day[] = weekDates.map((date) => ({
    date,
    estimatedMin: byDate.get(date)?.estimatedMin ?? 0,
    actualMin: byDate.get(date)?.actualMin ?? 0,
  }));
  const total = week.reduce((a, d) => a + d.actualMin, 0);
  const plannedTotal = week.reduce((a, d) => a + d.estimatedMin, 0);
  /* The axis takes the plan into the scale as well as the record, with a little
     headroom, so the planned line is always inside the frame. */
  /* المقياس كان بياخد الخطة (١٥٠ دقيقة في اليوم) معاه، فـ٤٢ دقيقة مسجلة كانت
     بتترسم على ١٥٪ من الارتفاع والرسم كله كان بيبان خط ملزوق في الأرضية.
     المقياس بقى على المسجّل نفسه، والخطة اتقالت في السطر تحت الرسم. */
  const actualMax = Math.max(0, ...week.map((d) => d.actualMin));
  const max = Math.max(1, actualMax * 1.15);
  const W = 216;
  const H = 74;
  const px = (i: number) => (week.length > 1 ? (i / (week.length - 1)) * (W - 8) + 4 : W / 2);
  const py = (v: number) => H - 4 - (v / max) * (H - 14);
  const pts = week.map((d, i) => ({ x: px(i), y: py(d.actualMin) }));
  const line = smoothPath(pts);
  const area = pts.length ? `${line}L${pts[pts.length - 1].x.toFixed(1)} ${H}L${pts[0].x.toFixed(1)} ${H}Z` : "";
  const peak = week.reduce((best, d, i) => (d.actualMin > (week[best]?.actualMin ?? -1) ? i : best), 0);
  const dayName = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("ar-EG", { weekday: "short" });
  const zero = total === 0;

  /* The plan side: the same week as bars split by subject. */
  /* One fixed order, bottom to top, so a subject keeps its shade and its place
     in every column: programming at the foot, Arabic at the top. */
  const ORDER = ["البرمجة والذكاء الاصطناعي", "التاريخ", "اللغة الإنجليزية", "اللغة العربية"];
  const subjects = [...new Set(days.flatMap((d) => d.nodes.map((n) => n.subjectName)))].sort((a, b) => {
    const ia = ORDER.indexOf(a);
    const ib = ORDER.indexOf(b);
    return (ia < 0 ? ORDER.length : ia) - (ib < 0 ? ORDER.length : ib);
  });
  /* Palette A, widened: four depths of the one orange, far enough apart that the
     eye tells them apart at bar size. Nothing else on the screen carries a hue. */
  const palette = ["#ffbe8e", "#f97316", "#b8460f", "#6b2c0d"];
  const rank = (name: string) => {
    const i = ORDER.indexOf(name);
    return i >= 0 ? i : ORDER.length + Math.max(0, subjects.indexOf(name));
  };
  const color = (name: string) => palette[rank(name) % palette.length];
  const rows = days.slice(0, 7).map((d) => {
    const t = d.nodes.length;
    const done = d.nodes.filter((n) => n.status === "done").length;
    const by: Record<string, number> = {};
    for (const n of d.nodes) by[n.subjectName] = (by[n.subjectName] ?? 0) + 1;
    return { date: d.date, total: t, done, parts: subjects.filter((s) => by[s]).map((s) => ({ s, n: by[s] })) };
  });
  const bmax = Math.max(1, ...rows.map((r) => r.total));
  /* One vertical gradient per column instead of stacked blocks: each subject is
     solid, and only the 6px around a boundary blends into its neighbour. A
     segment too short to carry that much blend gives up half its height. */
  /* The tablet card is the same card with shorter columns. */
  const colH = compact ? 56 : 80;
  const plotH = compact ? 70 : 88;
  const columnFill = (r: { total: number; parts: { s: string; n: number }[] }) => {
    const h = (r.total / bmax) * colH;
    if (!r.parts.length) return "none";
    const stops: string[] = [];
    let y = 0;
    r.parts.forEach((part, i) => {
      const c = color(part.s);
      const segH = (part.n / r.total) * h;
      const top = y + segH;
      if (i === 0) stops.push(`${c} 0px`);
      if (i < r.parts.length - 1) {
        const nextH = (r.parts[i + 1].n / r.total) * h;
        /* 4px in total: 2 before the boundary and 2 after, so a one-lesson
           segment still keeps 12px of pure colour. */
        const blend = Math.min(4, Math.min(segH, nextH) * 0.5);
        stops.push(`${c} ${(top - blend / 2).toFixed(2)}px`);
        stops.push(`${color(r.parts[i + 1].s)} ${(top + blend / 2).toFixed(2)}px`);
      } else {
        stops.push(`${c} ${top.toFixed(2)}px`);
      }
      y = top;
    });
    return `linear-gradient(to top, ${stops.join(", ")})`;
  };

  return (
    <div className={compact ? "mw-act mw-act--compact" : "mw-act"}>
      <div className="mw-act-head">
        <div className="mw-act-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "done"} className={tab === "done" ? "is-on" : ""} onClick={() => setTab("done")}>
            المنجز
          </button>
          <button type="button" role="tab" aria-selected={tab === "plan"} className={tab === "plan" ? "is-on" : ""} onClick={() => setTab("plan")}>
            الخطة
          </button>
        </div>
        <h4>دقائق الدراسة</h4>
      </div>

      <div className="mw-act-body">
        {tab === "done" ? (
          <div className="mw-min">
            <div className="mw-min-top">
              <span className="mw-min-total">{num(total)}</span>
              <span className="mw-min-unit">دقيقة</span>
            </div>
            {/* السطر تحت الرسم كان بيلمس محور الأيام: سطر لوحده فوقه بمسافة. */}
            <p className="mw-act-foot">
              {zero || total <= 0 ? "لسه مفيش وقت مسجل" : `${durationAr(total)} مسجلة من ${durationAr(plannedTotal)} مخططة`}
            </p>
            <svg className="mw-min-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`دقائق مسجلة هذا الأسبوع ${total}`}>
              <defs>
                <linearGradient id="mwMinFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f97316" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
                </linearGradient>
                <filter id="mwMinGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#f97316" floodOpacity="0.55" />
                </filter>
              </defs>
              <line x1="0" y1={H - 4} x2={W} y2={H - 4} stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
              {/* مفيش ولا دقيقة في الأسبوع: الرسم بيقول كده بصراحة بدل خط
                  برتقالي ملزوق في الأرضية بيبان كأنه بيانات. */}
              {actualMax <= 0 ? (
                <text x={W / 2} y={H / 2 + 4} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.55">
                  مفيش دقايق مسجلة الأسبوع ده
                </text>
              ) : null}
              {!zero ? (
                <>
                  <path d={area} fill="url(#mwMinFill)" stroke="none" />
                  <path d={line} fill="none" stroke="#f97316" strokeWidth="2" filter="url(#mwMinGlow)" strokeLinecap="round" />
                  {pts.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={i === peak ? 2.5 : 1.5} fill="#f97316" stroke="none" filter={i === peak ? "url(#mwMinGlow)" : undefined} />
                  ))}
                </>
              ) : null}
            </svg>
            {/* أسماء الأيام كانت أطول من خانتها (٧ أسماء في ١٩٨px) فكانت
                بتتراكب وتتقطع من الطرفين. رقم اليوم في الشهر بيقعد في الخانة
                ويقول نفس الحاجة. */}
            <div className="mw-min-days">
              {week.map((d) => (
                <span key={d.date}>{num(new Date(`${d.date}T00:00:00`).getDate())}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="mw-bars">
            <div className="mw-bars-plot" style={{ height: `${plotH}px` }}>
              {rows.map((r) => (
                <div className="mw-bars-col" key={r.date}>
                  <div className="mw-bars-stack" style={{ height: `${(r.total / bmax) * colH}px` }}>
                    <span className="mw-bars-val">{r.total > 0 ? num(r.total) : ""}</span>
  <div className="mw-bars-fill" style={{ background: columnFill(r) }}>
                      {r.done > 0 ? (
                        <span className="mw-bars-donebar" style={{ height: `${Math.max(6, (r.done / r.total) * 100)}%` }} />
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mw-bars-days">
              {rows.map((r) => (
                <span key={r.date}>{dayName(r.date)}</span>
              ))}
            </div>
            <div className="mw-bars-legend">
              {subjects.map((s) => (
                <span key={s}>
                  <i style={{ background: color(s) }} />
                  {s}
                </span>
              ))}
            </div>
            <p className="mw-act-foot">
              {num(rows.reduce((a, r) => a + r.total, 0))} مخططة · {num(rows.reduce((a, r) => a + r.done, 0))} منجزة
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function CanvasScreen() {
  const { data: snapshot } = useBootstrap();
  const { metric } = useSieMetric();
  const appRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const headActionsRef = useRef<HTMLDivElement>(null);
  const beamsRef = useRef<SVGSVGElement>(null);
  const spineBoxRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const isoRef = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(1);
  /* the line's own height: the field grows to hold it instead of cutting it */
  const [spineH, setSpineH] = useState(0);
  const [isPhone, setIsPhone] = useState(() => typeof window !== "undefined" && window.innerWidth < 820);
  /* the field is a 1180x820 composition, so at a portrait tablet width it is
     short for the screen and centring it left a band of dead space above and
     below. The side panels are pinned top:20 bottom:20, so a taller field
     stretches them and the composition itself stays where it was placed. */
  const [fieldH, setFieldH] = useState(820);
  const [mScale, setMScale] = useState(0.85);
  const [isIn, setIsIn] = useState(false);
  const [sheet, setSheet] = useState<"" | "nav" | "rail">("");
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  /* The tree is a control, not a table of contents: a row takes the canvas to
     that subject's step. Until a row is tapped the line stays on the step he is
     actually on. */
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  /* A card opens on tap, from the card's own rect. Before this the artboard's
     cards were static markup and a tap did nothing on any device. */
  const [openCard, setOpenCard] = useState<{ card: OpenCard; from: { x: number; y: number; w: number; h: number } } | null>(null);
  const [methodNode, setMethodNode] = useState<Parameters<typeof MethodPickerSheet>[0]["node"]>(null);
  /* focus mode: hide both side panels so the canvas is seen alone */
  const [focus, setFocus] = useState(false);
  /* display mode: a wide reading layout or a compact one, kept on the device */
  const [dense] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mw-display-mode") === "compact";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("mw-display-mode", dense ? "compact" : "wide");
    } catch {
      /* storage blocked: the choice still holds for this tab */
    }
  }, [dense]);

  const { cards, doc } = useMemo(() => {
    const built = buildCards(snapshot, metric);
    if (!isPhone) return built;
    /* Below the line's width the day is the stacked document it always was, so
       the cards keep the positions that layout was built for. */
    const layout = LAYOUTS[String(built.cards.length + (built.doc ? 1 : 0))] ?? LAYOUTS["1"];
    built.cards.forEach((card) => {
      const slot = layout[card.variant as "ar" | "cs" | "hero"];
      card.x = slot ? slot[0] : layout.hero[0];
      card.y = slot ? slot[1] : layout.hero[1];
      const sparse = built.cards.length + (built.doc ? 1 : 0) <= 2;
      card.w = card.variant === "hero" ? (sparse ? 360 : 296) : card.variant === "ar" ? 212 : 208;
    });
    if (built.doc) {
      const slot = layout.doc ?? [700, 588];
      built.doc.x = slot[0];
      built.doc.y = slot[1];
    }
    return built;
  }, [snapshot, metric, isPhone]);
  const hero = cards[0] ?? null;
  const actions = useCoreActions();
  const today = snapshot?.plan.days[0];
  // The hero card's own plan node: the completion signal needs the real node,
  // with the minutes the plan gave it.
  const heroNode = hero ? today?.nodes.find((node) => node.id === hero.id) ?? null : null;
  const openNodes = (today?.nodes ?? []).filter((node) => node.status !== "done");
  const doneNodes = (today?.nodes ?? []).filter((node) => node.status === "done");
  const remainingMin = openNodes.reduce((sum, node) => sum + knownMinutesOf(node), 0);
  const coverage = useMemo(() => {
    const rows = snapshot?.progress.bySubject ?? [];
    const covered = rows.reduce((sum, row) => sum + row.coveredLessons, 0);
    const total = rows.reduce((sum, row) => sum + row.totalLessons, 0);
    return { pct: total > 0 ? Math.round((covered / total) * 100) : 0, rows, covered, total };
  }, [snapshot?.progress.bySubject]);
  const week = (snapshot?.progress.daily14 ?? []).slice(-7);
  /* Seven day slots for the activity chart: a day with no lesson keeps its
     slot instead of stretching three bars across the panel. */
  const planDays = snapshot?.plan.days ?? [];
  const taskBars = planDays.slice(0, 7).map((day) => ({
    date: day.date,
    label: weekdayShort(day.date),
    v: (day.nodes ?? []).filter((node) => node.status !== "done").length,
    isToday: day.date === planDays[0]?.date,
  }));
  const peakDay = taskBars.reduce(
    (best, bar) => (bar.v > best.v ? bar : best),
    taskBars[0] ?? { date: "", label: "—", v: 0, isToday: false },
  );
  const subjectOfHero = hero?.rows[0]?.v ?? null;

  /* scale the fixed 1180 x 820 stage to the viewport, like the target */
  useEffect(() => {
    const fit = () => {
      /* Below the width that fits the artboard the field is laid out as a document on
         the screen instead of a fixed 1180x820 drawing scaled down: that is what
         removes the empty bands on a tablet and keeps every panel reachable
         without dragging the whole board. */
      setIsPhone(window.innerWidth < 820);
      if (window.innerWidth < 820) {
        setScale(1);
        // the phone shows the real stage, zoomed enough to read, and pans across it
        setMScale(Math.min(1, Math.max(0.55, (window.innerWidth * 2.35) / 1180)));
        setFieldH(Math.max(700, window.innerHeight));
        return;
      }
      /* the control row and the dock are pinned to the bottom of the viewport
         and were sitting on top of the field's lower edge, covering the rail's
         progress figures. The field is scaled against the height that is left
         after that strip instead of the whole window. */
      /* The field is scaled to the window itself: reserving a strip for the dock
         left an empty band above and below it on a large screen, which is the
         one thing the field must not have. The dock floats over the bottom edge
         the way it does on every other screen. */
      const fitWidth = window.innerWidth / 1180;
      const fitHeight = window.innerHeight / 900;
      /* Fitting the whole artboard inside the window leaves two empty bands on
         a portrait tablet, one above the field and one below it, and the screen
         reads as if it is not filling anything. Below the artboard's own width
         the field is scaled to cover the window instead: it fills one dimension
         completely and the other is panned. Desktop, where the whole composition
         fits, keeps the fit scale. */
      const next = Number(Math.min(fitWidth, fitHeight, 1).toFixed(4));
      setScale(next);
      /* measured and rejected: stretching the field to the portrait tablet's
         height only stretches the two side panels, and they end up hollow, with
         a long empty run under the rail list and under the nav rows. The
         composition cannot fill that height without reflowing the cards, which
         is the model change that lost the plan. Left at 820 on purpose. */
      /* Desktop: a fixed 1180x900 composition that the fit scale keeps inside
         the window, the way the visual target is a fixed artboard. */
      setFieldH(900);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  /* the field is as tall as the line, so the last station is never cut */
  useEffect(() => {
    const el = spineBoxRef.current;
    if (!el) return;
    const measure = () => setSpineH(el.scrollHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPhone, snapshot]);


  /* The artboard stays fixed; the viewport around it pans and zooms. */
  /* The gesture layer is on at every width. It used to be off on phones, which
     left the canvas with no touch handling at all: the browser took every drag
     and the surface never answered. */
  /* On a phone the field is a stacked document that scrolls, so a one-finger
     drag has to belong to the page: the gesture layer used to be on there too
     and its touch-action: none swallowed the drag, which is why the screen
     neither panned nor scrolled. Tablets and desktop keep the pan and the pinch,
     where the field is a single artboard with something to move. */
  /* مفيش لوحة متحركة خلاص: الشاشة مستند عادي بيسكرول. طبقة السحب كانت
     بتاخد اللمس (touch-action:none) فالصفحة مش بتتحرك بالإصبع على التابلت. */
  const pz = useCanvasPanZoom({ enabled: false, fitScale: scale, artW: 1180, artH: fieldH });

  /* تحت ١٠٢٤ الرأس `absolute` فوق المحتوى (مش في التدفق)، وارتفاعه بيتغيّر:
     سطر النهاردة، والعنوان، والشيبس، وسؤال محتاج إجابة بيطوّله. أول عنصر في
     المسرح كان بيبدأ من ٦٤ والرأس بينتهي على ٢٠٤، فأول ١٤٠px من الكارت
     (صورة الدرس) كانت مدفونة تحته. الارتفاع بيتقاس ويتحط في `--head-h`،
     والمسرح بياخد حشو فوقه بيه — مش رقم ثابت يغلط لما السؤال يظهر. */
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const root = document.documentElement;
    const slot = el.parentElement?.querySelector<HTMLElement>(".mw-spine-slot") ?? null;
    const set = () => {
      /* «قيد التنفيذ / تركيز» `.mw-head-actions` جوه الرأس بس `absolute`
         بارتفاع بيطلع برّه حدّه، فقياس الرأس لوحده بيسيبها فوق أول صف. */
      const actions = headActionsRef.current;
      const bottom = Math.max(
        el.getBoundingClientRect().bottom,
        actions ? actions.getBoundingClientRect().bottom : 0,
      );
      const base = slot ? slot.getBoundingClientRect().top : 0;
      root.style.setProperty("--head-h", `${Math.max(8, Math.round(bottom - base + 8))}px`);
    };
    set();
    const observer = new ResizeObserver(set);
    observer.observe(el);
    if (headActionsRef.current) observer.observe(headActionsRef.current);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--head-h");
    };
  }, []);

  /* The dock floats over the field here, and its default 22px left the rounded
     bottom edge glued to the window edge. */
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--dock-bottom", "34px");
    return () => {
      root.style.removeProperty("--dock-bottom");
    };
  }, []);

  /* the canvas route owns the viewport: no shell chrome, no page scroll */
  useEffect(() => {
    const prev = { overflow: document.body.style.overflow, bg: document.body.style.background };
    document.body.style.overflow = "hidden";
    document.body.style.background = "var(--bg)";
    return () => {
      document.body.style.overflow = prev.overflow;
      document.body.style.background = prev.bg;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsIn(true), 60);
    return () => window.clearTimeout(timer);
  }, []);


  /* ---- beams ---- */
  useEffect(() => {
    const svg = beamsRef.current;
    const host = appRef.current;
    if (!svg || !host) return;
    const draw = () => {
      const rect = host.getBoundingClientRect();
      svg.innerHTML = "";
      BEAMS.forEach((def, index) => {
        const beam = buildBeam(def, rect);
        if (!beam) return;
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("class", `mw-beam mw-beam-${beam.state}`);
        beam.strands.forEach((d) => {
          const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
          p.setAttribute("d", d);
          p.setAttribute("class", "mw-strand");
          g.appendChild(p);
        });
        const arrow = document.createElementNS("http://www.w3.org/2000/svg", "path");
        arrow.setAttribute("d", beam.arrow);
        arrow.setAttribute("class", "mw-arrow");
        g.appendChild(arrow);
        if (beam.state === "active" && beam.strands[1]) {
          const flow = document.createElementNS("http://www.w3.org/2000/svg", "path");
          flow.setAttribute("d", beam.strands[1]);
          flow.setAttribute("class", "mw-flow");
          g.appendChild(flow);
        }
        if (beam.state !== "neutral") {
          [beam.p0, beam.p1].forEach((pt) => {
            const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            c.setAttribute("cx", String(pt.x));
            c.setAttribute("cy", String(pt.y));
            c.setAttribute("r", beam.state === "active" ? "2.1" : "1.7");
            c.setAttribute("class", "mw-anchor");
            g.appendChild(c);
          });
        }
        svg.appendChild(g);
        g.querySelectorAll<SVGPathElement>(".mw-strand").forEach((path) => {
          const length = path.getTotalLength();
          path.style.strokeDasharray = String(length);
          path.style.strokeDashoffset = String(length);
          path.style.transition = "stroke-dashoffset .9s cubic-bezier(.22,1,.36,1)";
          window.setTimeout(() => {
            path.style.strokeDashoffset = "0";
          }, 620 + index * 70);
        });
        arrow.style.opacity = "0";
        arrow.style.transition = "opacity .35s ease";
        window.setTimeout(() => {
          arrow.style.opacity = "1";
        }, 620 + index * 70 + 620);
      });
    };
    draw();
    if (document.fonts?.ready) document.fonts.ready.then(draw).catch(() => {});
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(draw, 180);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(timer);
    };
  }, [cards.length, doc ? 1 : 0]);

  /* ---- the activity chart: tasks by default, minutes in time mode ---- */
  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const W = 240;
    const H = 96;
    const PAD = 4;

    if (metric === "task") {
      // Task mode: the week's open lessons, one bar per day. An empty day keeps
      // its slot and shows a 2px stub, so the axis is always seven days.
      const bars = taskBars;
      const max = Math.max(1, ...bars.map((bar) => bar.v));
      const step = (W - PAD * 2) / Math.max(1, bars.length);
      const bw = Math.min(19, step * 0.44);
      el.innerHTML = `
        <defs>
          <linearGradient id="mw-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style="stop-color:var(--accent-hover)" stop-opacity=".9"/>
            <stop offset="100%" style="stop-color:var(--accent)" stop-opacity=".22"/>
          </linearGradient>
        </defs>
        ${bars
          .map((bar, i) => {
            const h = bar.v > 0 ? Math.max(6, (bar.v / max) * (H - PAD * 2 - 14)) : 2;
            const x = PAD + i * step + (step - bw) / 2;
            const fill = bar.v > 0 ? "url(#mw-bg)" : "var(--edge)";
            const stroke = bar.isToday ? "var(--accent-ink)" : "transparent";
            return `<rect x="${x.toFixed(1)}" y="${(H - PAD - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" style="fill:${fill};stroke:${stroke}" stroke-width=".9"/>`;
          })
          .join("")}
      `;
      return;
    }

    const data = week.map((day) => Math.max(day.actualMin, day.estimatedMin));
    // first paint has no week yet: an empty series must draw nothing, not throw
    if (data.length === 0) {
      el.innerHTML = "";
      return;
    }
    const max = Math.max(...data, 1) * 1.08;
    const stepX = (W - PAD * 2) / Math.max(1, data.length - 1);
    const pts = data.map((v, i) => ({ x: PAD + i * stepX, y: H - PAD - (v / max) * (H - PAD * 2) }));
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p = pts[i];
      const q = pts[i + 1];
      const mx = (p.x + q.x) / 2;
      d += ` C${mx} ${p.y} ${mx} ${q.y} ${q.x} ${q.y}`;
    }
    const area = `${d} L${pts[pts.length - 1].x} ${H} L${pts[0].x} ${H} Z`;
    const peak = pts.reduce((a, b) => (b.y < a.y ? b : a), pts[0]);
    el.innerHTML = `
      <defs>
        <linearGradient id="mw-ag" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style="stop-color:var(--accent-hover)" stop-opacity=".5"/>
          <stop offset="55%" style="stop-color:var(--accent)" stop-opacity=".14"/>
          <stop offset="100%" style="stop-color:var(--accent)" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="mw-lg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" style="stop-color:var(--accent)" stop-opacity=".35"/>
          <stop offset="70%" style="stop-color:var(--accent)" stop-opacity=".9"/>
          <stop offset="100%" style="stop-color:var(--accent-ink)" stop-opacity="1"/>
        </linearGradient>
      </defs>
      ${pts.map((p) => `<line x1="${p.x}" y1="2" x2="${p.x}" y2="${H}" style="stroke:var(--edge-soft)" stroke-width="1"/>`).join("")}
      <path d="${area}" fill="url(#mw-ag)" stroke="none" opacity="0"/>
      <path d="${d}" fill="none" stroke="url(#mw-lg)" stroke-width="1.5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
      <circle cx="${peak.x}" cy="${peak.y}" r="6.5" style="fill:var(--accent-soft)" stroke="none"/>
      <circle cx="${peak.x}" cy="${peak.y}" r="2.6" style="fill:var(--accent-ink)" stroke="none"/>
    `;
    const paths = el.querySelectorAll("path");
    const line = paths[1];
    const fill = paths[0];
    window.setTimeout(() => {
      line.style.transition = "stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)";
      line.style.strokeDashoffset = "0";
      fill.style.transition = "opacity .9s ease .45s";
      fill.style.opacity = "1";
    }, 560);
  }, [metric, week.map((day) => day.actualMin).join(","), taskBars.map((bar) => bar.v).join(",")]);

  /* ---- isometric coverage wireframe ---- */
  useEffect(() => {
    const el = isoRef.current;
    if (!el) return;
    const cx = 100;
    const cy = 82;
    const S = 6.6;
    const iso = (x: number, y: number, z: number) => ({ X: cx + (x - y) * S * 0.866, Y: cy + (x + y) * S * 0.5 - z * S });
    const N = 10;
    const F = (x: number, y: number) => {
      const dx = (x - 4.8) / 2.6;
      const dy = (y - 4.2) / 2.4;
      return Math.exp(-(dx * dx + dy * dy)) * 3.2;
    };
    let out = "";
    for (let layer = 1; layer <= 4; layer += 1) {
      const z = -layer * 2.2;
      const c = [iso(0, 0, z), iso(N, 0, z), iso(N, N, z), iso(0, N, z)];
      out += `<path d="M${c.map((p) => `${p.X.toFixed(1)} ${p.Y.toFixed(1)}`).join(" L")} Z" style="fill:var(--wash-2);stroke:color-mix(in srgb, var(--text) ${((0.1 - layer * 0.012) * 100).toFixed(1)}%, transparent)" stroke-width=".6"/>`;
    }
    for (let i = 0; i <= N; i += 1) {
      const a = iso(i, 0, -9.2);
      const b = iso(i, N, -9.2);
      const c = iso(0, i, -9.2);
      const dd = iso(N, i, -9.2);
      out += `<line x1="${a.X.toFixed(1)}" y1="${a.Y.toFixed(1)}" x2="${b.X.toFixed(1)}" y2="${b.Y.toFixed(1)}" style="stroke:var(--edge)" stroke-width=".5"/>`;
      out += `<line x1="${c.X.toFixed(1)}" y1="${c.Y.toFixed(1)}" x2="${dd.X.toFixed(1)}" y2="${dd.Y.toFixed(1)}" style="stroke:var(--edge)" stroke-width=".5"/>`;
    }
    for (let i = 0; i <= N; i += 1) {
      let p1 = "";
      let p2 = "";
      for (let j = 0; j <= N; j += 1) {
        const a = iso(i, j, F(i, j));
        const b = iso(j, i, F(j, i));
        p1 += `${j ? "L" : "M"}${a.X.toFixed(1)} ${a.Y.toFixed(1)}`;
        p2 += `${j ? "L" : "M"}${b.X.toFixed(1)} ${b.Y.toFixed(1)}`;
      }
      const k = 1 - Math.abs(i - N / 2) / N;
      out += `<path d="${p1}" fill="none" style="stroke:color-mix(in srgb, var(--text) ${((0.07 + 0.08 * k) * 100).toFixed(1)}%, transparent)" stroke-width=".55"/>`;
      out += `<path d="${p2}" fill="none" style="stroke:color-mix(in srgb, var(--text) ${((0.07 + 0.08 * k) * 100).toFixed(1)}%, transparent)" stroke-width=".55"/>`;
    }
    /* one pillar per subject: the signal part is what is already covered, the
       faint part is what is still open, so a low number never reads as broken */
    const isoRows = coverage.rows.slice(0, 4);
    const maxTotal = Math.max(1, ...isoRows.map((row) => row.totalLessons));
    isoRows.forEach((row, index) => {
      const gx = 1.2 + index * 2.6;
      const gy = 1.6 + (index % 2) * 1.1;
      const hTotal = 1.2 + (row.totalLessons / maxTotal) * 8.4;
      const hDone = 1.2 + (row.coveredLessons / maxTotal) * 8.4;
      const base = iso(gx, gy, 0);
      const topAll = iso(gx, gy, hTotal);
      const topDone = iso(gx, gy, Math.max(0.4, hDone));
      out += `<line x1="${base.X.toFixed(1)}" y1="${base.Y.toFixed(1)}" x2="${topAll.X.toFixed(1)}" y2="${topAll.Y.toFixed(1)}" style="stroke:var(--edge-strong)" stroke-width="1.2" stroke-linecap="round"/>`;
      out += `<line x1="${base.X.toFixed(1)}" y1="${base.Y.toFixed(1)}" x2="${topDone.X.toFixed(1)}" y2="${topDone.Y.toFixed(1)}" style="stroke:var(--fill)" stroke-width="2.3" stroke-linecap="round"/>`;
      out += `<circle cx="${topDone.X.toFixed(1)}" cy="${topDone.Y.toFixed(1)}" r="2.7" style="fill:var(--accent-ink)"/>`;
      out += `<circle cx="${base.X.toFixed(1)}" cy="${base.Y.toFixed(1)}" r="1.6" style="fill:var(--edge-strong)"/>`;
    });
    el.innerHTML = out;
  }, [coverage.rows.map((row) => `${row.coveredLessons}/${row.totalLessons}`).join(",")]);

  /* The old rubber-band drag that snapped back on release is gone: the
     viewport in useCanvasPanZoom pans with real bounds and momentum. */

  /* Study is what he actually did. An estimate is a plan, and a plan is
     never allowed to stand in the sentence where the student's own record is
     being described. */
  const weekMinutes = week.reduce((sum, day) => sum + Math.max(0, day.actualMin || 0), 0);
  /* Minutes the student actually sat for: the only ones worth printing. */
  const weekActual = week.reduce((sum, day) => sum + Math.max(0, day.actualMin ?? 0), 0);
  const taskRows = coverage.rows.filter((row) => row.coveredLessons > 0);
  const topTaskRow = taskRows.reduce(
    (best, row) => (row.coveredLessons > best.coveredLessons ? row : best),
    taskRows[0] ?? { subjectName: "—", coveredLessons: 0 },
  );
  const peakMinutes = week.reduce((best, day) => Math.max(best, Math.max(0, day.actualMin || 0)), 0);
  const rows = coverage.rows;
  const activeSubject = subjectOfHero ?? rows[0]?.subjectName ?? null;

  /* A tapped row moves the line, and the line is brought to the screen: the
     card he asked for is centred instead of off the bottom of the canvas. */
  useEffect(() => {
    if (pickedIndex === null) return;
    const box = spineBoxRef.current;
    const card = box?.querySelector('[data-station="active"]');
    /* The chosen card is brought to the middle of the canvas: a row that moves
       the line to a card nobody can see has not moved anything. */
    card?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [pickedIndex]);
  const nearestExam = snapshot?.exams[0] ?? null;
  const tomorrow = snapshot?.plan.days[1];

  useEffect(() => {
    if (!openSubject && activeSubject) setOpenSubject(activeSubject);
  }, [activeSubject, openSubject]);

  /* Each row is drawn as a button, so each row opens the screen it summarises:
     an exam goes to the exams list, platform lectures to the teachers page, and
     the two plan rows to the week. */
  const accordion: Array<{ title: string; sub: string; to: string }> = [
    nearestExam ? { title: `امتحان ${nearestExam.subjectName}`, sub: `${nearestExam.dateLabel} · ${arLessonCount(nearestExam.lessonsInScope.length)}`, to: "#/exams" } : null,
    snapshot?.progress.programLectures && snapshot.progress.programLectures.total > 0
      ? { title: "محاضرات المنصة", sub: `${num(snapshot.progress.programLectures.done)} من ${num(snapshot.progress.programLectures.total)} · برمجة`, to: "#/teachers" }
      : null,
    tomorrow && tomorrow.nodes.length > 0 ? { title: "خطة بكرة", sub: `${lessonsAr(tomorrow.nodes.length)} · ${tomorrow.dayLabel}`, to: "#/week" } : null,
    snapshot?.yearEnd?.papers?.length ? { title: "آخر السنة", sub: `${num(snapshot.yearEnd.papers.length)} مواد`, to: "#/year" } : null,
  ].filter(Boolean) as Array<{ title: string; sub: string; to: string }>;

  const thumbs = [hero, ...cards.slice(1)]
    .map((card) => card?.photo)
    .filter(Boolean)
    .slice(0, 3) as Photo[];

  /* The day's steps, in order, as the line reads them: what is done, the step
     he is on, and what comes after. */
  const steps = useMemo(
    () =>
      (today?.nodes ?? []).map((node, index) => ({
        id: node.id,
        title: node.title,
        subject: node.subjectName,
        minutes: (knownMinutesOf(node)),
        status: node.status,
        index,
      })),
    [today],
  );
  const nowIndex = steps.findIndex((step) => step.status !== "done");
  /* What the canvas is showing: the step he is on, or the one the tree took him
     to. A stale pick (the plan changed under it) falls back to the live step. */
  const shownIndex = pickedIndex !== null && pickedIndex >= 0 && pickedIndex < steps.length ? pickedIndex : nowIndex >= 0 ? nowIndex : 0;
  const shownSubject = steps[shownIndex]?.subject ?? null;

  /* The line's own model: the same steps, carrying what a station draws. */
  /* The path is not today only: a student has to see where he came from and
     what is next. Today's nodes are the middle of the line; the next two days
     add the upcoming stations after them. */
  const upcomingNodes = useMemo<CanvasNode[]>(() => {
    const days = snapshot?.plan.days ?? [];
    const out: CanvasNode[] = [];
    for (const day of days.slice(1, 3)) {
      for (const node of day.nodes ?? []) {
        if (out.length >= 3) break;
        out.push({
          id: node.id,
          title: node.title,
          subjectName: node.subjectName,
          estimateMin: knownMinutesOf(node),
          status: "todo",
          kind: node.kind,
          started: false,
          lessonLabels: node.lessonLabels,
          unitName: node.unitName,
          reason: node.reason ? { text: node.reason.text } : null,
          dueDate: day.date,
          method: null,
          source: null,
        } as CanvasNode);
      }
      if (out.length >= 3) break;
    }
    return out;
  }, [snapshot?.plan.days]);

  const spineNodes = useMemo<CanvasNode[]>(
    () =>
      steps.map((step) => {
        const node = today?.nodes.find((candidate) => candidate.id === step.id);
        return {
          id: step.id,
          title: step.title,
          subjectName: step.subject,
          estimateMin: step.minutes,
          status: step.status,
          kind: node?.kind,
          started: node?.started,
          lessonLabels: node?.lessonLabels,
          /* The plan's own sentence and the due date travel to the card too:
             the wide board must say what the phone says. */
          reason: node?.reason ? { text: node.reason.text } : null,
          dueDate: node?.dueDate,
          /* The wide board draws the same card as the phone, steps and all. */
          method: node?.method ?? null,
          source: node?.source
            ? {
                label: node.source.label,
                teacherName: node.source.teacherName,
                platform: node.source.platform,
                openedAt: node.source.openedAt ?? null,
              }
            : null,
        };
      }),
    [steps, today],
  );
  const pathNodes = useMemo<CanvasNode[]>(() => [...spineNodes, ...upcomingNodes], [spineNodes, upcomingNodes]);

  /* A branch is a real thing the lesson is tied to. The plan carries one source
     per step — the teacher's channel, the lecture's file — and nothing else: a
     branch that repeats «فيديو الشرح» on every lesson is furniture, not a
     source. No source, no branches. */
  /* The study steps are the card's own panel now, sent by the server on the
     node itself: nothing here makes a branch out of them. */
  const branches = useMemo(() => new Map<string, BranchItem[]>(), []);
  const [openId, setOpenId] = useState<string | null>(null);
  const openModel =
    (openId ? cards.find((card) => card.id === openId) : null) ??
    (nowIndex >= 0 ? cards.find((card) => card.id === steps[nowIndex]?.id) : null) ??
    cards[0] ??
    null;

  /* The open card is the same card the canvas always drew: same glass, same
     hero, same rows, same buttons. */
  const renderCard = (card: CardModel) => (
            <article
              key={card.id}
              className={`mw-card mw-card--${card.variant === "hero" ? "hero" : card.variant}${
                card.nodeState === "done" ? " mw-card--done" : ""
              }${card.nodeState === "needs_explanation" ? " mw-card--needs" : ""}${
                card.locked ? " mw-card--locked" : ""
              }`}
              id={card.variant === "hero" ? "mw-c-hero" : `mw-c-${card.variant}`}
              role="button"
              tabIndex={0}
              aria-label={`افتح ${arTitle(card.title)}`}
              /* The panel this card opens carries the two actions, so the card
                 says so: without it, nothing on the page declared that a panel
                 exists or which control opens it. */
              aria-expanded={openCard?.card.id === card.id}
              aria-controls="mw-card-sheet"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setOpenCard({
                  card: {
                    id: card.id,
                    title: card.title,
                    mark: card.mark,
                    status: card.status,
                    record: card.record,
                    photo: card.photo,
                    rows: card.rows,
                    desc: card.desc,
                    tags: card.tags,
                  },
                  from: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
                });
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                const rect = event.currentTarget.getBoundingClientRect();
                setOpenCard({
                  card: {
                    id: card.id,
                    title: card.title,
                    mark: card.mark,
                    status: card.status,
                    record: card.record,
                    photo: card.photo,
                    rows: card.rows,
                    desc: card.desc,
                    tags: card.tags,
                  },
                  from: { x: rect.x, y: rect.y, w: rect.width, h: rect.height },
                });
              }}
              style={{ "--w": `${card.w}px` } as React.CSSProperties}
            >
              {/* The card belongs to a folder, and on a narrow screen the card
                  is the whole width: the folder is a visible row with a name,
                  not an icon to hunt for and not something behind a sheet. */}
              {card.locked ? (
                <span className="mw-card-lock">
                  <Icon name="lock" />
                  مقفول · خلّص اللي قبله الأول
                </span>
              ) : null}
              <div className="mw-card-body">
              <div className="mw-card-main">
              <span className="mw-card-folder">
                <Icon name="folder" />
                <span>{card.rows.find((row) => row.k === "المادة")?.v ?? "المجلد"}</span>
              </span>
              <div className="mw-card-top">
                <span className={`mw-card-mark${card.variant === "hero" ? " mw-card-mark--accent" : ""}`}>
                  <Icon name={card.mark} />
                </span>
                <h2 dir="auto">{arTitle(card.title)}</h2>
                {card.status ? (
                  card.status.live ? (
                    <span className="mw-status">
                      <span className="mw-dot mw-dot-live" />
                      {card.status.label}
                    </span>
                  ) : (
                    <span className="mw-dot mw-dot-idle" />
                  )
                ) : null}
              </div>

              {card.photo ? (
                <figure className={`mw-card-media${card.variant === "hero" ? " mw-card-media--hero" : ""}`}>
                  <img src={card.photo.src} alt={card.photo.alt} loading="eager" />
                  <figcaption>
                    <span>{card.photo.caption}</span>
                  </figcaption>
                </figure>
              ) : null}

              {card.desc ? <p className="mw-card-desc">{card.desc}</p> : null}

              <div className="mw-tags">
                {card.tags.map((tag) => (
                  <span key={tag.text} className={`mw-tag${tag.pri ? " mw-tag-pri" : ""}`}>
                    {tag.text}
                  </span>
                ))}
              </div>

              </div>
              <div className="mw-card-side">
              <div className="mw-rows">
                {card.rows.map((row) => (
                  <div className="mw-row" key={row.k}>
                    <span className="mw-k">{row.k}</span>
                    <span className="mw-v">{row.v}</span>
                  </div>
                ))}
              </div>

              {/* The two actions the server already has for a step, on the step
                  itself. A locked step offers neither: the lock is the answer. */}
              {card.locked || card.nodeState === "done" ? null : (
                <div className="mw-card-cta">
                  <button
                    type="button"
                    className="mw-card-done"
                    disabled={actions.completeNode.isPending}
                    onClick={() =>
                      void actions.completeNode.mutateAsync({
                        nodeId: card.id,
                        actualMin: steps.find((step) => step.id === card.id)?.minutes ?? 0,
                      })
                    }
                  >
                    خلصت
                  </button>
                </div>
              )}
              </div>
              </div>
            </article>
  );

  return (
    <div
      className={`mw-body${sheet ? ` m-${sheet}` : ""}${isIn ? " mw-is-in" : ""}`}
      ref={pz.viewportProps.ref}
      tabIndex={pz.viewportProps.tabIndex}
      onPointerDown={pz.viewportProps.onPointerDown}
      onPointerMove={pz.viewportProps.onPointerMove}
      onPointerUp={pz.viewportProps.onPointerUp}
      onPointerCancel={pz.viewportProps.onPointerCancel}
      onClickCapture={pz.viewportProps.onClickCapture}
      style={{
        position: "relative",
        /* The phone's canvas is a document taller than the screen, so this box
           is the thing that scrolls there. It was clipped instead, and the rest
           of the plan could not be reached by any gesture. */
        overflow: isPhone ? "auto" : "hidden",
        /* Take the gesture only when there is something to pan: at fit the page
           keeps its own scroll instead of the canvas swallowing it. */
        touchAction: isPhone ? "pan-y" : pz.canPan ? "none" : "pan-y",
      }}
    >
      {/* باب الأقسام من المحور نفسه: الشيت كان بيتفتح من الشل بس، والمحور
          مالوش شل، فمكانش فيه أي طريق ليه من هنا. */}
      <MoreControl snapshot={snapshot} activeRoute="/" className="mw-more-chip" />
      {SPRITE}
      {!isPhone && pz.hintVisible && (
        <p className="mw-pz-hint" aria-hidden="true">
          اسحب للتحرك · اقرص للتكبير
        </p>
      )}
      {!isPhone && (
        <span className="mw-zoom mw-zoom-dock" role="group" aria-label="تكبير الكانفس">
              <button type="button" className="mw-head-btn mw-zoom-btn" aria-label="تصغير" onClick={() => pz.zoomBy(1 / 1.15)}>
                <span aria-hidden="true">−</span>
              </button>
              {/* At natural size the reset button already reads 100%; a second
                  identical figure beside it said nothing. */}
              {pz.zoomPct !== 100 ? (
                <span className="mw-zoom-pct" aria-live="polite">
                  {`${pz.zoomPct}%`}
                </span>
              ) : null}
              <button type="button" className="mw-head-btn mw-zoom-btn" aria-label="تكبير" onClick={() => pz.zoomBy(1.15)}>
                <span aria-hidden="true">+</span>
              </button>
              <button
                type="button"
                className={`mw-head-btn${pz.atFit ? " mw-is-on" : ""}`}
                aria-label="ملاءمة العرض"
                aria-pressed={pz.atFit}
                onClick={() => pz.fit()}
              >
                <span>ملاءمة</span>
              </button>
              <button
                type="button"
                className={`mw-head-btn${!pz.atFit && pz.zoomPct === 100 ? " mw-is-on" : ""}`}
                aria-label="الحجم الطبيعي 100 بالمية"
                aria-pressed={!pz.atFit && pz.zoomPct === 100}
                onClick={() => pz.setZoom(1)}
              >
                <span>100%</span>
              </button>
            </span>
      )}
      <div
        className={`mw-app${focus ? " mw-focus" : ""}${dense ? " mw-dense" : ""}`}
        ref={appRef}
        style={
          {
            "--scale": scale,
            "--mscale": mScale,
            "--field-h": `${Math.max(fieldH, spineH + 116)}px`,
            ...pz.style,
            /* after the gesture layer's own style: the field is as tall as the
               line, so the last station is never cut */
            height: `${Math.max(fieldH, spineH + 116)}px`,
          } as React.CSSProperties
        }
      >
        {/* One view on a narrow screen: the plan is a vertical path there, not
            a 1180px artboard scaled down until nothing can be read. The tabs
            that switched between a shrunken board and the list are gone, and
            with them the display toggle, which changed nothing anyone could
            see at this width. */}
        <div className="mw-stage" ref={stageRef}>
          <div className="mw-grid-layer" aria-hidden="true" />
          <svg className="mw-beams" ref={beamsRef} aria-hidden="true" />

          <header className="mw-canvas-head" ref={headRef}>
            <div className="mw-eyebrow">
              {today?.dayLabel ?? "النهاردة"} <span className="mw-sep">·</span> {num(rows.length)} مواد
            </div>
            <h1>خطة المنهج</h1>
            {/* A question the product asked and never showed is a dead end: the
                plan waits for an answer nobody can give. It sits here, above the
                plan, with its choices. */}
            {/* سؤال الطاقة مكانه كارت «نشاط الأسبوع» في عمود الشمال، مش بانر
                فوق المسرح: المرجع مالوش بانر طاقة، والسؤال بيدخل جوه اليوم. */}
            {snapshot?.pendingQuestion && snapshot.pendingQuestion.kind !== "energy_checkin" ? (
              <div className="mw-question" role="dialog" aria-label="سؤال محتاج إجابة">
                <p className="mw-question-text">{snapshot.pendingQuestion.text}</p>
                <div className="mw-question-choices">
                  {(snapshot.pendingQuestion.choices ?? []).map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      className="mw-question-choice"
                      disabled={actions.answerQuestion.isPending}
                      onClick={() =>
                        actions.answerQuestion.mutate({
                          questionId: snapshot.pendingQuestion!.id,
                          choiceId: choice.id,
                        })
                      }
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="mw-m-chips">
              <button
                className="mw-m-chip"
                data-sheet="nav"
                aria-expanded={sheet === "nav"}
                aria-controls="mw-nav-panel"
                onClick={() => setSheet("nav")}
              >
                <Icon name="folder" />
                <b>المسار</b>
              </button>
              <button
                className="mw-m-chip"
                data-sheet="rail"
                aria-expanded={sheet === "rail"}
                aria-controls="mw-rail-panel"
                onClick={() => setSheet("rail")}
              >
                <Icon name="chart" />
                <b>النشاط</b>
              </button>
              {/* A figure, not a control: it was drawn as a button and did
                  nothing when tapped. */}
              <span className="mw-m-chip" aria-hidden="true">
                <Icon name="dot" />
                {num(remainingMin)} د
              </span>
            </div>
            <div className="mw-head-actions" ref={headActionsRef}>
          <span className="mw-head-state" title="حالة خطة النهاردة">
              <span className="mw-dot mw-dot-live" />
              {hero?.status?.label ?? "الخطة"}
          </span>
          <button
              type="button"
              className={`mw-head-btn${focus ? " mw-is-on" : ""}`}
              aria-pressed={focus}
              aria-label={focus ? "إظهار الجانبين" : "وضع التركيز"}
              title={focus ? "إظهار الجانبين" : "وضع التركيز"}
              onClick={() => setFocus((value) => !value)}
            >
              <Icon name="focus" />
              <span>{focus ? "الجانبين" : "تركيز"}</span>
          </button>
          </div>

          </header>

          {/* The canvas keeps the reference's frame; what is drawn inside it is
              the line: numbered stations, the one he is on as the hero, and the
              hop's own time on every connector. */}
          <div
            className="mw-spine-slot"
            style={{
              position: "relative",
              display: "flex",
              width: "100%",
              justifyContent: "center",
              /* فوق ١٠٢٤ الرأس في التدفق والقواعد بتـ`!important` بتتولى
                 الحشو؛ تحت كده هو عايم، والحشو = ارتفاعه المقاس + ٨. */
              paddingTop: "var(--head-h, 50px)",
              /* The dock floats over the field: the column reserves its full
                 height plus a breath, so the last station scrolls clear of it
                 at every width instead of being eaten. */
              paddingBottom: "calc(var(--dock-h, 108px) + 24px)",
              overflowX: "hidden",
              maskImage:
                "linear-gradient(180deg, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(180deg, transparent 0, #000 40px, #000 calc(100% - 40px), transparent 100%)",
              zIndex: 3,
            }}
          >
            {/* The row is the card and its branches. The width is the column's,
                not a fixed 610: a fixed box with 155px of padding either side
                pushed the card off the column and squeezed it to 193px on a
                1280 screen. */}
            <div ref={spineBoxRef} style={{ width: "100%" }}>
            {spineNodes.length > 0 ? (
              <Spine
                nodes={pathNodes}
                activeIndex={shownIndex}
                onComplete={(node) =>
                  actions.completeNode.mutate({ nodeId: node.id, actualMin: (knownMinutesOf(node)) })
                }
                onMiss={(node) => actions.markMissed.mutate({ nodeId: node.id, cause: "not_understood" })}
                branches={branches}
                centre={false}
                onToggleStep={(nodeId, stepId, done) => actions.toggleMethodStep.mutate({ nodeId, stepId, done })}
                onChangeMethod={(node) => setMethodNode({ ...node, method: node.method ?? null })}
                methodBusy={actions.toggleMethodStep.isPending || actions.setNodeMethod.isPending}
              />
            ) : null}
            </div>
          </div>

        </div>

        {/* ------------------------------- nav (right) ------------------------------- */}
        <aside className="mw-panel mw-nav" id="mw-nav-panel">
          <div className="mw-brand">
            <span className="mw-brand-mark" />
            <div className="mw-brand-txt">
              <span className="mw-brand-ar">محور</span>
              <span className="mw-brand-en">MEHWAR</span>
            </div>
          </div>

          <div className="mw-nav-label">المسار</div>
          <nav className="mw-tree">
            {rows.map((row) => {
              const open = openSubject === row.subjectName;
              const lessons = (today?.nodes ?? []).filter((node) => node.subjectName === row.subjectName);
              return (
                <div key={row.subjectName}>
                  <button
                    type="button"
                    className={`mw-tree-row${open ? " mw-is-open" : ""}${row.subjectName === shownSubject ? " mw-is-active" : ""}`}
                    aria-pressed={row.subjectName === shownSubject}
                    onClick={() => {
                      setOpenSubject(open ? null : row.subjectName);
                      /* The row moves the canvas to this subject's first step:
                         a row that only expands is a row that does nothing. */
                      const at = steps.findIndex((step) => step.subject === row.subjectName);
                      if (at >= 0) setPickedIndex(at);
                    }}
                  >
                    <Icon name="folder" className="mw-tr-ico" />
                    <span>{row.subjectName}</span>
                    {/* A number on its own reads as a badge; with its noun it
                        reads as a fact. */}
                    {row.coveredLessons > 0 ? (
                      <span className="mw-tr-count">· {arLessonCount(row.coveredLessons)}</span>
                    ) : null}
                  </button>
                  {open ? (
                    <div className="mw-tree-sub">
                      {lessons.length > 0 ? (
                        lessons.map((lesson) => (
                          <button
                            type="button"
                            className="mw-tree-row"
                            key={lesson.id}
                            aria-pressed={steps[shownIndex]?.id === lesson.id}
                            onClick={() => {
                              const at = steps.findIndex((step) => step.id === lesson.id);
                              if (at >= 0) setPickedIndex(at);
                            }}
                          >
                            <span className="mw-elbow" />
                            <Icon name="doc" className="mw-tr-ico" />
                            <span>{arTitle(lesson.title)}</span>
                          </button>
                        ))
                      ) : (
                        <div className="mw-tree-row">
                          <span className="mw-elbow" />
                          <span>مفيش دروس متخططة النهاردة</span>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>



          <div className="mw-coverage">
            <h3>تغطية المنهج</h3>
            <p>محسوبة من المهام اللي اتغطت بأدلة مسجلة.</p>
            {/* The field is the card's subject, not a decoration: a plane in
                perspective, a grid, and a dot for every covered lesson. */}
            <CoverageField covered={coverage.covered} total={coverage.total} />
            <div className="mw-coverage-num">
              <span className="mw-big">{arPct(coverage.total > 0 ? (coverage.covered / coverage.total) * 100 : 0)}</span>
              <svg className="mw-pct-arrow" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4.5 11.5 L11.5 4.5 M6.2 4.5 H11.5 V9.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="mw-cov-frac">
                {num(coverage.covered)} <em>من</em> {num(coverage.total)} مهمة
              </span>
            </div>
            <p className="mw-coverage-sub">تغطية المنهج بأدلة مسجلة</p>
          </div>

          <div className="mw-nav-foot">
            <a className="mw-ico-btn" aria-label="الإعدادات" href="#/settings">
              <Icon name="gear" />
            </a>
            <div className="mw-grip">
              <Icon name="grip" />
            </div>
          </div>
        </aside>

        {/* ------------------------------- rail (left) ------------------------------- */}
        {/* اللوحة بتترندر دايمًا: عمود فاضي بيبان كإطار مكسور، وحالة فاضية
            بتقول الحقيقة — لسه مفيش جلسات مسجلة. */}
        <aside className="mw-panel mw-rail" id="mw-rail-panel">
          {weekActual === 0 ? (
            <div className="mw-raised" data-rail-empty>
              <div className="mw-rail-head">
                <h3>نشاط الأسبوع</h3>
              </div>
              <p style={{ margin: "10px 4px 0", fontSize: 12, lineHeight: 1.7, color: "var(--text-2)" }}>
                لسه مفيش جلسات مسجلة الأسبوع ده. أول ما تسجّل جلسة، الدقايق والرسم البياني هيظهروا هنا.
              </p>
        {/* سؤال الطاقة: جزء من نشاط الأسبوع، مش بانر فوق المسرح. نفس الاختيارات
            ونفس الكتابة، بس جوه الكارت. */}
        {(() => {
          const q = snapshot?.pendingQuestion;
          if (!q || q.kind !== "energy_checkin") return null;
          return (
            <div className="mw-energy" data-energy-in-rail>
              <p className="mw-energy-ask">{q.text}</p>
              <div className="mw-energy-choices">
                {(q.choices ?? []).map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    className="mw-energy-choice"
                    disabled={actions.answerQuestion.isPending}
                    onClick={() => actions.answerQuestion.mutate({ questionId: q.id, choiceId: choice.id })}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

            </div>
          ) : null}
          {weekActual > 0 ? (
            <>
          <div className="mw-rail-head">
            <h3>نشاط الأسبوع</h3>
          </div>

          <div className="mw-raised">

            {/* Minutes recorded per day against the minutes the plan expects;
                the second tab is the same week split by subject. */}
            {/* No recorded minutes, no chart: an empty grid says less than no
                grid at all. The panel keeps the counts that are real. */}
            {week.some((day) => (day.actualMin ?? 0) > 0) ? (
              <WeekActivity days={snapshot?.plan.days ?? []} daily={(snapshot?.progress.daily14 ?? []) as Day[]} />
            ) : null}

            {(() => {
              const q = snapshot?.pendingQuestion;
              if (!q || q.kind !== "energy_checkin") return null;
              return (
                <div className="mw-energy" data-energy-in-rail>
                  <p className="mw-energy-ask">{q.text}</p>
                  <div className="mw-energy-choices">
                    {(q.choices ?? []).map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        className="mw-energy-choice"
                        disabled={actions.answerQuestion.isPending}
                        onClick={() => actions.answerQuestion.mutate({ questionId: q.id, choiceId: choice.id })}
                      >
                        {choice.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div className="mw-numrow">
              <div className="mw-numrow-main">
                {metric === "task" || weekActual > 0 ? (
                  <>
                    <span className="mw-n">{num(metric === "task" ? coverage.covered : weekMinutes)}</span>
                    <span className="mw-n-lbl">{metric === "task" ? "مهمة مكتملة" : "دقيقة"}</span>
                  </>
                ) : null}
              </div>
              <div className="mw-indics">
                <div className="mw-indic">
                  <span className="mw-pip mw-pip-w" />
                  <span className="mw-i-lbl">
                    {openNodes.length === 0
                      ? "مفيش مهام مفتوحة"
                      : openNodes.length === 1
                        ? "خطوة مفتوحة"
                        : "مهام مفتوحة"}
                  </span>
                  {openNodes.length === 0 ? null : <span className="mw-i-val">{num(openNodes.length)}</span>}
                </div>
                <div className="mw-indic">
                  <span className="mw-pip mw-pip-a" />
                  <span className="mw-i-lbl">خلص</span>
                  <span className="mw-i-val">{num(doneNodes.length)}</span>
                </div>
              </div>
            </div>
          </div>
            </>
          ) : null}

          <div className="mw-acc">
            {accordion.slice(0, 4).map((row) => (
              <a className="mw-acc-row" key={arTitle(row.title)} href={row.to}>
                <span className="mw-acc-txt" dir="rtl">
                  <b>{arTitle(row.title)}</b>
                  <i>{row.sub}</i>
                </span>
                <Icon name="chev" className="mw-chev" />
              </a>
            ))}
          </div>

          <div className="mw-insights">
            <div className="mw-ins-head">
              <h4>رؤى</h4>
            </div>
            <p>
              {/* A sentence template with an empty slot reads as a bug: on a new
                  account there is no top subject and no peak day, so the card
                  says that in its own words instead of printing «كان ،». */}
              {metric === "task"
                ? topTaskRow && coverage.covered > 0
                  ? `أكتر مادة اتقدّمت فيها: ${topTaskRow.subjectName}، ${lessonsAr(topTaskRow.coveredLessons)}. وإجمالي ${lessonsAr(coverage.covered)} من ${num(coverage.total)}.`
                  : "لسه مفيش مهام متغطية. أول مهمة تخلصها وهتبدأ تشوف أرقامك هنا."
                : weekMinutes > 0
                  ? `أعلى يوم في مذاكرتك كان ${durationAr(peakMinutes)}، وإجمالي الأسبوع ${durationAr(weekMinutes)} على ${(() => { const n = week.filter((d) => (d.actualMin || 0) > 0).length; return n === 0 ? "ولا يوم" : n === 1 ? "يوم واحد" : n === 2 ? "يومين" : `${num(n)} أيام`; })()}.`
                  : "لسه مفيش دقايق مسجّلة الأسبوع ده. أول جلسة مذاكرة وهتبدأ تشوف أرقامك."}
            </p>
            {/* مفيش صور في كارت رؤى: صورة كتاب من الويب مش معناها حاجة هنا. */}
          </div>
          <div className="mw-rail-grip" />
        </aside>



        {openCard ? (
          <CardSheet
            card={openCard.card}
            from={openCard.from}
            onClose={() => setOpenCard(null)}
            node={(() => {
              const found = (today?.nodes ?? []).find((node) => node.id === openCard.card.id);
              return found ? { id: found.id, estimateMin: found.estimateMin, method: found.method ?? null } : null;
            })()}
            onToggleStep={(stepId, done) => {
              const found = (today?.nodes ?? []).find((node) => node.id === openCard.card.id);
              if (found) actions.toggleMethodStep.mutate({ nodeId: found.id, stepId, done });
            }}
            onChangeMethod={() => {
              const found = (today?.nodes ?? []).find((node) => node.id === openCard.card.id);
              if (found) setMethodNode({ ...found, estimateMin: found.estimateMin } as never);
            }}
            pending={actions.completeNode.isPending || actions.markMissed.isPending}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutateAsync({ nodeId, actualMin })}
            onMiss={(nodeId) => actions.markMissed.mutateAsync({ nodeId, cause: "not_understood" })}
          />
        ) : null}

        <MethodPickerSheet node={methodNode} onClose={() => setMethodNode(null)} />

        <div className="mw-m-scrim" data-sheet="close" onClick={() => setSheet("")} />
        <div className="mw-vignette" aria-hidden="true" />
      </div>
      
    </div>
  );
}

export default CanvasScreen;
