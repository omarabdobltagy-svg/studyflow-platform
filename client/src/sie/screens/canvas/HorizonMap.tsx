import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useBootstrap } from "../../core/hooks";
import { num } from "../../copy/format";
import type { CoreBootstrapSnapshot } from "@core/types";
import { photoForLesson } from "./canvasPhotos";
import "./HorizonMap.css";
import { arTitle } from "../../copy/ar";

/* ------------------------------------------------------------------ */
/* محور — the plan as a map.                                           */
/*                                                                     */
/* Not a list of cards on a background: the cards are the steps, the    */
/* curves between them are the order, and the curve that reaches the    */
/* step he is on now is the only one that glows. Everything on the      */
/* screen is computed from the plan itself — the bars, the counters,    */
/* the panel figures — so a number can never disagree with a card.      */
/* ------------------------------------------------------------------ */

type Node = CoreBootstrapSnapshot["plan"]["days"][number]["nodes"][number];

type Step = {
  id: string;
  title: string;
  subject: string;
  kind: string;
  minutes: number;
  date: string;
  dateLabel: string;
  status: string;
  note: string | null;
  code: string;
  hasSource: boolean;
  lesson: string | null;
  photo: { src: string; alt: string; caption: string } | null;
  doneShare: number;
};

const SUBJECT_TINT: Record<string, string> = {
  "البرمجة والذكاء الاصطناعي": "#E65518",
  "اللغة الإنجليزية": "#0000FF",
  "اللغة العربية": "#F2280E",
  التاريخ: "#C9A227",
};
const tintOf = (subject: string) => SUBJECT_TINT[subject] ?? "rgba(255,255,255,0.34)";

/** A step with no photo still gets a visual: the subject's own short name, at
 *  full weight. One letter is not a visual — «ا» is a hairline. */
const SHORT_SUBJECT: Record<string, string> = {
  "اللغة العربية": "عربي",
  "اللغة الإنجليزية": "إنجليزي",
  التاريخ: "تاريخ",
  "البرمجة والذكاء الاصطناعي": "برمجة",
};

const KIND_WORD: Record<string, string> = {
  lesson: "نظري",
  practice: "واجب",
  review: "مراجعة",
  buffer: "احتياطي",
  exam: "امتحان",
};

const STATUS_WORD: Record<string, string> = {
  done: "خلص",
  active: "شغال عليه",
  needs_explanation: "محتاج شرح",
  upcoming: "متاح",
  skipped: "اتخطى",
};


/** A short identifier for the card's header: the step's own code, never the
 *  whole id, and never the words the student reads. */
function codeOf(id: string): string {
  const parts = id.split("_").filter(Boolean);
  const tail = parts.slice(-3).join("-");
  return tail.length > 18 ? tail.slice(-18) : tail;
}

function dateLabelAr(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const months = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
  ];
  return `${days[date.getUTCDay()]} ${num(date.getUTCDate())} ${months[date.getUTCMonth()]}`;
}

export default function HorizonMap() {
  /* The map is a full-page ground. The page underneath it is the app's own
     surface colour, which showed as a light band under the last station. */
  useEffect(() => {
    const previous = document.body.style.backgroundColor;
    const previousOverflow = document.body.style.overflowY;
    document.body.style.backgroundColor = "#020202";
    /* The canvas route pins the body while it is open. Landing here from it
       left the page unable to scroll, which read as cards cut off at the fold. */
    document.body.style.overflowY = "auto";
    /* The dock blurs whatever is behind it. Over this page's bright dot grid
       that blur read as a white band above the nav, so on this ground the dock
       is opaque. */
    document.body.dataset.hm = "1";
    const previousHtml = document.documentElement.style.backgroundColor;
    document.documentElement.style.backgroundColor = "#020202";
    return () => {
      document.body.style.backgroundColor = previous;
      document.body.style.overflowY = previousOverflow;
      document.documentElement.style.backgroundColor = previousHtml;
      delete document.body.dataset.hm;
    };
  }, []);

  const { data } = useBootstrap();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const [paths, setPaths] = useState<{ d: string; active: boolean; key: string; locked?: boolean }[]>([]);
  const [wide, setWide] = useState(() => (typeof window === "undefined" ? true : window.innerWidth >= 1280));
  const [openPanel, setOpenPanel] = useState<"" | "tree" | "activity">("");
  const [openSection, setOpenSection] = useState<"" | "done" | "doing" | "next">("doing");

  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= 1280);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const steps: Step[] = useMemo(() => {
    if (!data) return [];
    const out: Step[] = [];
    for (const day of data.plan.days ?? []) {
      for (const node of day.nodes ?? []) {
        out.push({
          id: node.id,
          title: node.title,
          subject: node.subjectName,
          kind: node.kind,
          minutes: node.estimateMin,
          date: day.date,
          dateLabel: day.dayLabel ?? dateLabelAr(day.date),
          status: node.status,
          note: node.reason?.text ?? null,
          code: codeOf(node.id),
          hasSource: Boolean(node.source),
          lesson: node.lessonLabels?.[0] ?? null,
          photo: photoForLesson(node.subjectName, `${arTitle(node.title)} ${(node.lessonLabels ?? []).join(" ")}`),
          doneShare: 0,
        });
      }
    }
    return out.slice(0, 10);
  }, [data]);

  /* The step he is on now, and the one after it: the only two the glowing curve
     touches. With nothing running, the first step ahead is the live one. */
  const activeIndex = useMemo(() => {
    const i = steps.findIndex((step) => step.status === "active" || step.status === "needs_explanation");
    return i === -1 ? steps.findIndex((step) => step.status !== "done") : i;
  }, [steps]);

  /* Bars per card: the step's own subject, split by what the plan says about it.
     Real counts, not decoration. */
  const kindBars = useMemo(() => {
    const map: Record<string, { kind: string; total: number; done: number }[]> = {};
    for (const day of data?.plan.days ?? []) {
      for (const node of day.nodes ?? []) {
        const rows = (map[node.subjectName] ??= []);
        const kind = KIND_WORD[node.kind] ?? "خطوة";
        const row = rows.find((r) => r.kind === kind);
        if (row) {
          row.total += 1;
          if (node.status === "done") row.done += 1;
        } else {
          rows.push({ kind, total: 1, done: node.status === "done" ? 1 : 0 });
        }
      }
    }
    return map;
  }, [data]);

  const doneShareOf = (subject: string): number => {
    const rows = kindBars[subject] ?? [];
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const done = rows.reduce((sum, row) => sum + row.done, 0);
    return total === 0 ? 0 : done / total;
  };

  const counts = useMemo(() => {
    const done = steps.filter((s) => s.status === "done").length;
    const doing = steps.filter((s) => s.status === "active" || s.status === "needs_explanation").length;
    const next = steps.filter((s) => s.status === "upcoming").length;
    const minutes = steps.filter((s) => s.status !== "done").reduce((sum, s) => sum + s.minutes, 0);
    return { done, doing, next, minutes, total: steps.length };
  }, [steps]);

  const subjects = useMemo(() => {
    const rows = data?.progress.bySubject ?? [];
    return rows.map((row) => ({
      name: row.subjectName,
      covered: row.coveredLessons,
      total: row.totalLessons,
      steps: steps.filter((s) => s.subject === row.subjectName).length,
    }));
  }, [data, steps]);

  const week = useMemo(() => {
    const days = data?.plan.days ?? [];
    return days.slice(0, 7).map((day) => ({
      date: day.date,
      count: (day.nodes ?? []).length,
      isToday: day.date === days[0]?.date,
    }));
  }, [data]);
  const weekMax = Math.max(1, ...week.map((d) => d.count));

  /* The curves are measured, not guessed: every line starts at the bottom edge of
     one card and lands on the top edge of the next, and the whole set is rebuilt
     whenever the layout changes size. */
  const lanes = useMemo(() => {
    const order = ["اللغة العربية", "اللغة الإنجليزية", "التاريخ", "البرمجة والذكاء الاصطناعي"];
    const names = [...new Set(steps.map((step) => step.subject))];
    const sorted = order.filter((name) => names.includes(name)).concat(names.filter((name) => !order.includes(name)));
    return sorted.map((name) => ({
      name,
      steps: steps.filter((step) => step.subject === name),
    }));
  }, [steps]);

  useLayoutEffect(() => {
    const draw = () => {
      const host = canvasRef.current;
      const goal = cardRefs.current["__goal"];
      if (!host) return;
      const box = host.getBoundingClientRect();
      const next: { d: string; active: boolean; key: string; locked?: boolean }[] = [];
      const link = (from: HTMLElement, to: HTMLElement, key: string, active: boolean, side: "h" | "v" | "goal", locked = false) => {
        const ra = from.getBoundingClientRect();
        const rb = to.getBoundingClientRect();
        if (side === "h") {
          const x1 = ra.left - box.left;
          const y1 = ra.top - box.top + ra.height / 2;
          const x2 = rb.right - box.left;
          const y2 = rb.top - box.top + rb.height / 2;
          const bend = Math.max(18, (x1 - x2) * 0.45);
          next.push({ key, active, locked, d: `M ${x1} ${y1} C ${x1 - bend} ${y1}, ${x2 + bend} ${y2}, ${x2} ${y2}` });
          return;
        }
        if (side === "goal") {
          const x1 = ra.left - box.left;
          const y1 = ra.top - box.top + ra.height / 2;
          const x2 = rb.right - box.left;
          const y2 = rb.top - box.top + rb.height / 2;
          const bend = Math.max(40, Math.abs(x1 - x2) * 0.35);
          next.push({ key, active, d: `M ${x1} ${y1} C ${x1 - bend} ${y1}, ${x2 + bend} ${y2}, ${x2} ${y2}` });
        }
      };
      for (const lane of lanes) {
        const pair = cardRefs.current[`__fork_${lane.name}`];
        const fork = forkFor(lane.name);
        const parentStep = fork ? lane.steps.find((step) => step.lesson === fork.lesson) : undefined;
        const parentEl = parentStep ? cardRefs.current[parentStep.id] : null;
        if (pair && parentEl) {
          const options = [...pair.querySelectorAll(".hm-card")];
          options.forEach((option, oi) => {
            const ra = parentEl.getBoundingClientRect();
            const rb = option.getBoundingClientRect();
            const x1 = ra.left - box.left + ra.width / 2;
            const y1 = ra.bottom - box.top;
            const x2 = rb.left - box.left + rb.width / 2;
            const y2 = rb.top - box.top;
            const bend = Math.max(26, Math.abs(x2 - x1) * 0.4);
            next.push({ key: `fork-${lane.name}-${oi}`, active: false, d: `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}` });
          });
          const pr = pair.getBoundingClientRect();
          const joinX = pr.left - box.left + pr.width / 2;
          const joinY = pr.bottom - box.top;
          const afterIndex = parentStep ? lane.steps.indexOf(parentStep) + 1 : -1;
          const after = afterIndex >= 0 && afterIndex < lane.steps.length ? cardRefs.current[lane.steps[afterIndex].id] : null;
          if (after) {
            const ra = after.getBoundingClientRect();
            const x2 = ra.left - box.left + ra.width / 2;
            const y2 = ra.top - box.top;
            next.push({ key: `fork-join-${lane.name}`, active: false, d: `M ${joinX} ${joinY} C ${joinX} ${joinY + 20}, ${x2} ${y2 - 20}, ${x2} ${y2}` });
          }
        }
        for (let i = 0; i < lane.steps.length - 1; i += 1) {
          const a = cardRefs.current[lane.steps[i].id];
          const b = cardRefs.current[lane.steps[i + 1].id];
          if (!a || !b) continue;
          const flags = flagsOf(lane.steps, i + 1);
          link(a, b, `${lane.steps[i].id}->${lane.steps[i + 1].id}`, lane.steps[i].status === "done", "h", flags.locked);
          if (flags.fork) {
            const before = lane.steps[i - 1] ? cardRefs.current[lane.steps[i - 1].id] : null;
            if (before) link(before, b, `${lane.steps[i - 1].id}=>${lane.steps[i + 1].id}`, false, "h", false);
          }
        }
        const last = lane.steps[lane.steps.length - 1];
        const el = last ? cardRefs.current[last.id] : null;
        if (el && goal) link(el, goal, `${lane.name}->goal`, lane.steps.some((x) => x.status === "active" || x.status === "needs_explanation"), "goal");
      }
      setPaths(next);
    };
    draw();
    const observer = new ResizeObserver(draw);
    if (canvasRef.current) observer.observe(canvasRef.current);
    window.addEventListener("resize", draw);
    const timer = window.setTimeout(draw, 220);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", draw);
      window.clearTimeout(timer);
    };
  }, [steps, activeIndex, wide, lanes]);

  /* A step is locked when the step before it in its own lane is not finished:
     that is the one real branch the plan has (a lecture behind a lecture). Two
     steps on the same lesson are the other: homework or revision, his choice. */
  const flagsOf = (laneSteps: Step[], i: number) => {
    const step = laneSteps[i];
    const prev = laneSteps[i - 1];
    return {
      locked: Boolean(prev) && prev.status !== "done" && step.status === "upcoming",
      fork: Boolean(prev) && Boolean(step.lesson) && step.lesson === prev.lesson,
    };
  };

  /* The one place the plan really forks: a lesson the catalog carries as both a
     lecture and a review. Both records exist; the student picks one. Nothing
     here is invented — the two cards are the two real sources. */
  /* The one place the plan really forks: a lesson the catalog carries as both a
     lecture and the homework set on it. Both are real records — the lecture from
     the programme, the homework from the plan — so nothing here is invented. */
  const forkFor = (subject: string): { lesson: string; options: { label: string; kind: string; id: string }[] } | null => {
    /* A lesson does not fork into "lecture / homework" choices: the plan is a
       sequence, and the student rejected the branch outright. */
    void subject;
    return null;
  };

  const card = (step: Step, index: number, flags?: { locked: boolean; fork: boolean }) => {
    const bars = kindBars[step.subject] ?? [];
    const tint = tintOf(step.subject);
    return (
      <article
        key={step.id}
        ref={(el) => {
          cardRefs.current[step.id] = el;
        }}
        className={`hm-card${step.status === "done" ? " is-done" : ""}${
          step.status === "needs_explanation" ? " needs-work" : ""
        }${index === activeIndex ? " is-live" : ""}${flags?.locked ? " is-locked" : ""}${
          flags?.fork ? " is-fork" : ""
        }`}
        style={{ "--tint": tint, gridColumn: String((index % 2) + 1) } as React.CSSProperties}
      >
        <header className="hm-card-head">
          <span className="hm-dot" data-state={step.status} aria-hidden="true" />
          <span className="hm-kind">{KIND_WORD[step.kind] ?? "خطوة"}</span>
          {/* A step says how long it takes, on the card itself. */}
          <span className="hm-dur">{num(step.minutes)} د</span>
          {flags?.locked ? <span className="hm-lock" aria-label="مقفول">مقفول</span> : null}
          {flags?.fork ? <span className="hm-fork" aria-label="اختيار">اختيار</span> : null}
          <span className="hm-status">{STATUS_WORD[step.status] ?? step.status}</span>
        </header>

        <div className="hm-media">
          {/* The map is for where things are, not for pictures: an archive
              photo on a station card read as a different lesson's image and its
              caption ran over the labels. The subject's own mark says more. */}
          <div className="hm-photo hm-photo--letter">
            <span className="hm-letter">{SHORT_SUBJECT[step.subject] ?? step.subject.slice(0, 4)}</span>
            <span className="hm-letter-sub">{step.subject}</span>
          </div>
          <div className="hm-reading">
            <span className="hm-reading-track">
              <span className="hm-reading-fill" style={{ width: `${Math.round(doneShareOf(step.subject) * 100)}%` }} />
            </span>
            <span className="hm-reading-note">
              {bars.length > 0
                ? bars.map((bar) => `${bar.kind} ${num(bar.done)}/${num(bar.total)}`).join(" · ")
                : "مفيش بنود تانية في المادة دي"}
            </span>
          </div>
        </div>

        <h2 className="hm-title">{arTitle(step.title)}</h2>
        {null}

        <p className="hm-info hm-info--state">
          <span className="hm-info-label">الحالة</span>
          <span className="hm-info-value">{STATUS_WORD[step.status] ?? step.status}</span>
        </p>
        {step.lesson && step.lesson !== step.title ? (
          <p className="hm-info">
            <span className="hm-info-label">الدرس</span>
            <span className="hm-info-value">{step.lesson}</span>
          </p>
        ) : null}
        <p className="hm-info">
          <span className="hm-info-label">الوقت</span>
          <span className="hm-info-value">{num(step.minutes)} دقيقة</span>
        </p>

        <p className="hm-note">{step.note ?? (step.hasSource ? "المحاضرة مربوطة بالبند." : "مفيش محاضرة مربوطة بالبند ده")}</p>

        <div className="hm-chips">
          <span className="hm-chip">{KIND_WORD[step.kind] ?? "خطوة"}</span>
          <span className="hm-chip">{step.status === "done" ? "خلص" : index === activeIndex ? "دورك" : "مستني"}</span>
        </div>

        <p className="hm-under">{step.dateLabel}</p>
      </article>
    );
  };

  const stats = [
    { label: "الإنجاز", value: `${num(counts.done)} من ${num(counts.total)}`, sub: "خطوة خلصت" },
    { label: "اللي جاي", value: num(counts.next), sub: `قادم · ${num(counts.minutes)} دقيقة` },
    { label: "المتأخر", value: num(steps.filter((s) => s.status === "overdue").length), sub: "فات ميعاده" },
  ];

  return (
    <div className="hm" ref={rootRef} data-wide={wide ? "1" : "0"}>
      {!wide ? (
        <div className="hm-sheet-tabs">
          <button type="button" className="hm-sheet-btn" onClick={() => setOpenPanel((v) => (v === "tree" ? "" : "tree"))} aria-expanded={openPanel === "tree"}>
            المنهج
          </button>
          <button type="button" className="hm-sheet-btn" onClick={() => setOpenPanel((v) => (v === "activity" ? "" : "activity"))} aria-expanded={openPanel === "activity"}>
            النشاط
          </button>
        </div>
      ) : null}

      {wide ? (
        <nav className="hm-rail" aria-label="أقسام الخريطة">
          {["الخطة", "الأيام", "المواد", "التدقيق", "الملاحظات", "الإعدادات"].map((label, i) => (
            <button key={label} type="button" className={`hm-rail-btn${i === 0 ? " is-on" : ""}`} aria-label={label}>
              <span aria-hidden="true">{label.slice(0, 1)}</span>
            </button>
          ))}
        </nav>
      ) : null}

      {wide ? (
        <aside className="hm-tree" aria-label="شجرة المنهج">
          <p className="hm-panel-title">المنهج</p>
          <ul className="hm-tree-list">
            {subjects.map((subject) => (
              <li key={subject.name}>
                <span className="hm-tree-row" style={{ "--tint": tintOf(subject.name) } as React.CSSProperties}>
                  <span className="hm-tree-name">{subject.name}</span>
                  <span className="hm-count">{num(subject.covered)}/{num(subject.total)}</span>
                </span>
                <ul>
                  {steps
                    .filter((step) => step.subject === subject.name)
                    .map((step) => (
                      <li key={step.id}>
                        <span className="hm-tree-sub">
                          <span>{arTitle(step.title)}</span>
                          <span className="hm-count">{num(step.minutes)}د</span>
                        </span>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}

      <main className="hm-canvas" ref={canvasRef}>
        <svg className="hm-wires" aria-hidden="true">
          {paths.map((path) => (
            <path
            key={path.key}
            d={path.d}
            className={`hm-wire${path.active ? " is-live" : ""}${(path as { locked?: boolean }).locked ? " is-locked" : ""}`}
          />
          ))}
        </svg>
        <header className="hm-head">
          <h1>الخطة</h1>
          <p>
            {steps[0]?.dateLabel ?? "النهاردة"} · {num(counts.total)} خطوة · {num(counts.minutes)} دقيقة قدامك
          </p>
        </header>

        {!wide ? (
          <div className="hm-stats" role="list">
            {stats.map((stat) => (
              <div className="hm-stat" role="listitem" key={stat.label}>
                <p className="hm-stat-label">{stat.label}</p>
                <p className="hm-stat-value">{stat.value}</p>
                <p className="hm-stat-sub">{stat.sub}</p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="hm-lanes">
          {lanes.map((lane) => (
            <section
              className="hm-lane"
              key={lane.name}
              data-count={lane.steps.length > 2 ? "many" : String(lane.steps.length)}
              style={{ "--tint": tintOf(lane.name) } as React.CSSProperties}
            >
              <header className="hm-lane-head">
                <span className="hm-lane-bar" aria-hidden="true" />
                <p className="hm-lane-name">{lane.name}</p>
                <span className="hm-count">{num(lane.steps.length)}</span>
              </header>
              <div className="hm-lane-track">
                {lane.steps.map((step, i) => {
                  const fork = forkFor(lane.name);
                  const isParent = Boolean(fork) && step.lesson === fork?.lesson;
                  return (
                    <React.Fragment key={step.id}>
                      {card(step, steps.indexOf(step), flagsOf(lane.steps, i))}
                      {isParent && fork ? (
                        <div className="hm-forkpair" ref={(el) => { cardRefs.current[`__fork_${lane.name}`] = el; }}>
                          {fork.options.map((option) => (
                            <article className="hm-card hm-card--fork" key={option.id}>
                              <header className="hm-card-head">
                                <span className="hm-dot" data-state="upcoming" aria-hidden="true" />
                                <span className="hm-kind">{option.kind}</span>
                                <span className="hm-fork">اختيار</span>
                              </header>
                              <h2 className="hm-title">{fork.lesson}</h2>
                              <p className="hm-info">
                                <span className="hm-info-label">المصدر</span>
                                <span className="hm-info-value">{option.label}</span>
                              </p>
                            </article>
                          ))}
                        </div>
                      ) : null}
                    </React.Fragment>
                  );
                })}
                <span className="hm-lane-end" aria-hidden="true" />
              </div>
            </section>
          ))}
          <div className="hm-goal" ref={(el) => { cardRefs.current["__goal"] = el; }}>
            <span>جاهز للامتحان</span>
          </div>
        </div>
      </main>

      {wide ? (
        <aside className="hm-activity" aria-label="نشاط الأسبوع">
          <p className="hm-panel-title">نشاط الأسبوع</p>
          <section className="hm-chart">
            <div className="hm-chart-bars">
              {week.map((day) => (
                <span
                  key={day.date}
                  className={`hm-chart-bar${day.isToday ? " is-today" : ""}`}
                  style={{ height: `${Math.round((day.count / weekMax) * 100)}%` }}
                  title={`${dateLabelAr(day.date)}: ${num(day.count)}`}
                />
              ))}
            </div>
            <p className="hm-chart-value">{num(counts.total)} خطوة</p>
            <p className="hm-chart-sub">في الخطة</p>
          </section>

          {(
            [
              ["doing", "شغال عليه", counts.doing],
              ["next", "اللي جاي", counts.next],
              ["done", "خلصت", counts.done],
            ] as const
          ).map(([key, label, value]) => (
            <section className="hm-acc" key={key}>
              <button
                type="button"
                className="hm-acc-head"
                aria-expanded={openSection === key}
                onClick={() => setOpenSection((current) => (current === key ? "" : key))}
              >
                <span>{label}</span>
                <span className="hm-count">{num(value)}</span>
              </button>
              {openSection === key ? (
                <ul className="hm-acc-body">
                  {steps
                    .filter((step) =>
                      key === "done"
                        ? step.status === "done"
                        : key === "doing"
                          ? step.status === "active" || step.status === "needs_explanation"
                          : step.status === "upcoming",
                    )
                    .slice(0, 4)
                    .map((step) => (
                      <li key={step.id}>{arTitle(step.title)}</li>
                    ))}
                  {value === 0 ? <li className="hm-acc-empty">مفيش حاجة هنا دلوقتي</li> : null}
                </ul>
              ) : null}
            </section>
          ))}
        </aside>
      ) : null}



      {!wide && openPanel ? (
        <div className="hm-sheet" role="dialog" aria-modal="true" aria-label={openPanel === "tree" ? "شجرة المنهج" : "نشاط الأسبوع"}>
          <button type="button" className="hm-sheet-close" onClick={() => setOpenPanel("")}>
            أغلق
          </button>
          {openPanel === "tree" ? (
            <ul className="hm-tree-list">
              {subjects.map((subject) => (
                <li key={subject.name}>
                  <span className="hm-tree-row" style={{ "--tint": tintOf(subject.name) } as React.CSSProperties}>
                    <span className="hm-tree-name">{subject.name}</span>
                    <span className="hm-count">
                      {num(subject.covered)}/{num(subject.total)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <section className="hm-chart">
              <div className="hm-chart-bars">
                {week.map((day) => (
                  <span
                    key={day.date}
                    className={`hm-chart-bar${day.isToday ? " is-today" : ""}`}
                    style={{ height: `${Math.round((day.count / weekMax) * 100)}%` }}
                  />
                ))}
              </div>
              <p className="hm-chart-value">{num(counts.total)} خطوة</p>
              <p className="hm-chart-sub">في الخطة</p>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
