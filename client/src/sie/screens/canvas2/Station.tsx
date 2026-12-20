import React from "react";
import { arDigits } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import { videoFor } from "./lessonVideos";
import { imageFor } from "./lessonImage";
import type { CanvasNode } from "./CanvasBoard";
import styles from "./Station.module.css";

/** A real child of the step: the lecture's own quiz, homework, video or file. */
export type BranchItem = {
  kind: string;
  title: string;
  sub?: string;
  done?: boolean;
  hot?: boolean;
  /** kind "study" is retired: the steps live on the node, not on a branch. */
  steps?: never;
};


/** What the branch is, in one word, under its name. */
const BRANCH_WORD: Record<string, string> = { quiz: "تدريب", homework: "واجب", video: "فيديو", file: "ملف" };

/** Which of the reference's three shapes a branch takes. */
function branchType(kind: string): "pill" | "document" | "checklist" | "steps" {
  if (kind === "file") return "document";
  if (kind === "quiz") return "checklist";
  /* The study steps are a panel of their own, not a compressed branch. */
  if (kind === "study") return "steps";
  return "pill";
}


/** «٢ من ٦» in Arabic-Indic digits, the way the rest of the card counts. */
const AR = ["\u0660", "\u0661", "\u0662", "\u0663", "\u0664", "\u0665", "\u0666", "\u0667", "\u0668", "\u0669"];
const num = (value: string | number) => String(value).replace(/[0-9]/g, (d) => AR[Number(d)]);

/**
 * The study steps as a panel, not a squeezed list: a numbered row per step, the
 * one he is on open with its hint, a rail that fills as he goes, and the rest
 * behind «+N خطوات» inside the same panel.
 */
function StepsPanel({
  method,
  onToggle,
  onChange,
  busy,
}: {
  method: NonNullable<CanvasNode["method"]>;
  onToggle?: (stepId: string, done: boolean) => void;
  onChange?: () => void;
  busy?: boolean;
}) {
  const [all, setAll] = React.useState(false);
  const steps = method.steps;
  if (steps.length === 0) return null;
  const total = steps.length;
  const doneCount = steps.filter((step) => step.done).length;
  const activeStep = steps.find((step) => !step.done) ?? null;
  const shown = all ? steps : steps.slice(0, 3);
  const hidden = Math.max(0, total - shown.length);
  const percent = Math.round((doneCount / total) * 100);
  return (
    <span className={styles.stepsPanel}>
      <span className={styles.stepsHead}>
        <span className={styles.stepsTitle}>خطوات المذاكرة</span>
        <span className={styles.stepsCount}>{`${num(Math.min(doneCount + 1, total))} من ${num(total)}`}</span>
      </span>
      <span className={styles.stepsTrack} aria-hidden="true">
        <span className={styles.stepsFill} style={{ width: `${percent}%` }} />
      </span>
      {onChange ? (
        <button type="button" className={styles.stepsChange} onClick={onChange} disabled={busy}>
          {`غيّر الطريقة · ${method.nameAr}`}
        </button>
      ) : null}
      <span className={styles.stepsList}>
        {shown.map((step) => {
          const isActive = activeStep?.id === step.id;
          return (
            <span
              key={step.id}
              className={styles.stepRow}
              data-done={step.done ? "true" : undefined}
              data-active={isActive ? "true" : undefined}
            >
              <span className={styles.stepNum} aria-hidden="true">
                {step.done ? "✓" : num(step.order)}
              </span>
              <span className={styles.stepText}>
                <span className={styles.stepLabel} data-done={step.done ? "true" : undefined}>{step.label}</span>
                {isActive && step.hint ? <span className={styles.stepHint}>{step.hint}</span> : null}
              </span>
              <span className={styles.stepMin}>{step.minutes ? `${num(step.minutes)} د` : ""}</span>
              <button
                type="button"
                role="checkbox"
                aria-checked={step.done}
                aria-label={step.label}
                className={styles.stepBox}
                disabled={busy}
                onClick={() => onToggle?.(step.id, !step.done)}
              />
            </span>
          );
        })}
      </span>
      {hidden > 0 ? (
        <button type="button" className={styles.stepsMore} onClick={() => setAll(true)}>
          {`+${num(hidden)} خطوات`}
        </button>
      ) : null}
      {all && total > 3 ? (
        <button type="button" className={styles.stepsMore} onClick={() => setAll(false)}>
          اقفل الخطوات
        </button>
      ) : null}
    </span>
  );
}

/**
 * The card's picture: one about the lesson, from a free source, with the plate
 * as the fallback. A picture that fails to load is not a broken box — the card
 * swaps to the plate on the spot.
 */
function CardMedia({ node, children }: { node: CanvasNode; children: React.ReactNode }) {
  const [src, setSrc] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    imageFor(node)
      .then((url) => {
        if (live) setSrc(url);
      })
      .catch(() => {
        if (live) setSrc(null);
      });
    return () => {
      live = false;
    };
  }, [node.id]);
  return (
    <div className={styles.artMedia} data-image={src ? "true" : undefined}>
      {src ? (
        <img className={styles.artImg} src={src} alt="" loading="lazy" onError={() => setSrc(null)} />
      ) : (
        <ArtPlate node={node} />
      )}
      {src ? <span className={styles.artShade} aria-hidden="true" /> : null}
      <div className={styles.artOverlay}>{children}</div>
    </div>
  );
}

/**
 * The card's picture is drawn, never fetched: a gradient in the subject's own
 * colour, the subject's name set large, and a pattern whose angle and spacing
 * come from the node's id, so two lessons never look the same.
 */
const TONE: { test: RegExp; tone: string }[] = [
  { test: /تاريخ/, tone: "history" },
  { test: /عربي|عربية/, tone: "arabic" },
  { test: /إنجليز|انجليز|english/i, tone: "english" },
  { test: /برمج|program|code|cs/i, tone: "code" },
];

function hashOf(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

function ArtPlate({ node }: { node: CanvasNode }) {
  const name = node.subjectName ?? "";
  const tone = TONE.find((entry) => entry.test.test(name))?.tone ?? "neutral";
  const seed = hashOf(node.id || name);
  return (
    <span
      className={styles.artPlate}
      data-tone={tone}
      style={{
        ["--ang" as string]: `${(seed % 5) * 11 - 22}deg`,
        ["--gap" as string]: `${9 + (seed % 4) * 3}px`,
        ["--off" as string]: `${seed % 14}px`,
        ["--shift" as string]: `${(seed >> 3) % 40}%`,
      }}
      aria-hidden="true"
    >
      <span className={styles.artName}>{arNum(name)}</span>
      <span className={styles.artKind}>{arNum(kindWord(node))}</span>
    </span>
  );
}

/** One branch, in whichever of the three shapes its kind takes. */
function BranchShape({ branch }: { branch: BranchItem }) {
  const type = branchType(branch.kind);
  if (type === "document") {
    return (
      <span className={styles.sideDoc}>
        <MiniDoc />
        <span className={styles.sideDocText}>
          <span className={styles.sideDocTitle} title={branch.title}>{branch.title}</span>
          <span className={styles.sideDocSub}>{branch.sub ?? BRANCH_WORD[branch.kind] ?? "مصدر"}</span>
        </span>
      </span>
    );
  }
  if (type === "checklist") {
    return (
      <span className={styles.sideCheck}>
        <span className={styles.sideCheckHead}>
          <span className={styles.sideDot} data-state={branch.done ? "done" : "idle"} />
          <span className={styles.sideCheckTitle}>{branch.title}</span>
        </span>
        <label className={styles.sideCheckRow}>
          <input type="checkbox" checked={Boolean(branch.done)} disabled readOnly />
          <span data-checked={branch.done ? "true" : undefined}>{BRANCH_WORD[branch.kind] ?? "تدريب"}</span>
        </label>
      </span>
    );
  }
  return (
    <span className={styles.sidePill} data-hot={branch.hot ? "true" : undefined}>
      <span className={styles.sideDot} data-state={branch.done ? "done" : "idle"} />
      <span className={styles.sidePillText}>
        <span className={styles.sidePillTitle} title={branch.title}>{branch.title}</span>
        <span className={styles.sidePillSub}>{branch.sub ?? BRANCH_WORD[branch.kind] ?? "مصدر"}</span>
      </span>
    </span>
  );
}

/** The reference's own mini document, drawn at the branch's scale. */
function MiniDoc() {
  return (
    <svg viewBox="0 0 64 52" className={styles.sideDocArt} aria-hidden="true">
      <rect width="64" height="52" fill="#1C1915" />
      <rect x="8" y="6" width="32" height="40" rx="2" fill="#C9B79C" opacity="0.22" />
      <rect x="24" y="10" width="32" height="36" rx="2" fill="#D8C8B0" opacity="0.16" stroke="#D8C8B0" strokeOpacity="0.3" strokeWidth="0.8" />
      <g stroke="#E5DAC8" strokeOpacity="0.5" strokeWidth="1.2">
        <line x1="29" y1="18" x2="50" y2="18" />
        <line x1="29" y1="24" x2="48" y2="24" />
        <line x1="29" y1="30" x2="46" y2="30" />
        <line x1="29" y1="36" x2="42" y2="36" />
      </g>
    </svg>
  );
}

const KIND_WORD: Record<string, string> = {
  lesson: "محاضرة",
  review: "مراجعة",
  practice: "واجب",
  exam: "امتحان",
  buffer: "احتياطي",
};


/** The card prints its numbers Arabic-Indic, the way the reference draws them. */
const AR_DIGIT = ["\u0660", "\u0661", "\u0662", "\u0663", "\u0664", "\u0665", "\u0666", "\u0667", "\u0668", "\u0669"];
const arNum = (value: string | number) => String(value).replace(/[0-9]/g, (d) => AR_DIGIT[Number(d)]);

/** «٣:٤٠ م» — when the platform says the lecture was opened, in Cairo time. */
function openedClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
  const [hh, mm] = parts.split(":");
  const hour = Number(hh);
  const suffix = hour < 12 ? "ص" : "م";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${arDigits(twelve)}:${arDigits(mm)} ${suffix}`;
}

function kindWord(node: CanvasNode): string {
  if (node.kind && KIND_WORD[node.kind]) return KIND_WORD[node.kind];
  return "درس";
}

/**
 * One station on the line. It carries its number, its title and its duration.
 * Only the station he is on carries the two actions; every other station is a
 * label on the line, not a card with controls.
 */
export function Station({
  node,
  index,
  active,
  onComplete,
  onMiss,
  missed,
  onOpen,
  branches,
  next,
  afterAction,
  onToggleStep,
  onChangeMethod,
  methodBusy,
}: {
  node: CanvasNode;
  index: number;
  active?: boolean;
  onComplete?: () => void;
  onMiss?: () => void;
  missed?: boolean;
  onOpen?: () => void;
  branches?: BranchItem[];
  next?: boolean;
  /** «التالي · ٢٠ دقيقة» — the hop out of this station, said under its button. */
  afterAction?: string | null;
  /** Ticking a study step writes it on the server, so every device agrees. */
  onToggleStep?: (nodeId: string, stepId: string, done: boolean) => void;
  onChangeMethod?: (node: CanvasNode) => void;
  methodBusy?: boolean;
}) {
  const sidesRef = React.useRef<HTMLSpanElement>(null);
  const video = videoFor(node.id);
  const [wires, setWires] = React.useState<{ d: string; sx: number; sy: number; ex: number; ey: number }[]>([]);
  /* The branches centre themselves on the card's middle: two on one side and
     one on the other line up around the same centre line. */
  /* The study steps are a panel under the card, not a squeezed branch in the
     column: the column keeps the real children (video, quiz, homework, file). */
  const sideBranches = (branches ?? []).filter((branch) => branch.kind !== "study");
  const sideCount = Math.min(6, sideBranches.length);
  /* Branches alternate sides, and each side spreads its own over the card's
     height: two on a side sit at 33% and 67%, one sits in the middle. */
  const sideK = (i: number) => {
    const mine: number[] = [];
    for (let k = 0; k < sideCount; k += 1) if (k % 2 === i % 2) mine.push(k);
    const place = mine.indexOf(i) + 1;
    return (place / (mine.length + 1)) * 100;
  };

  const done = node.status === "done" || node.status === "تم";
  /* The chip is the node's own state, never a fixed word: a step that has not
     started must not claim to be running. */
  /* One cubic per branch, measured after layout: it starts at the card's
     border at mid-height, ends on the branch card's own border, and bends at
     the horizontal midpoint between the two — the reference's own curve. */
  React.useLayoutEffect(() => {
    const host = sidesRef.current;
    if (!host) return;
    const draw = () => {
      const card = host.getBoundingClientRect();
      const items = Array.from(host.querySelectorAll<HTMLElement>("[data-side]"));
      setWires(
        items.map((el) => {
          /* The wire ends on the shape, not on the column that holds it: a pill
             hugs its name, so the column's edge can be 60px of empty space. */
          const shape = (el.firstElementChild as HTMLElement | null) ?? el;
          const r = shape.getBoundingClientRect();
          const onLeft = r.right <= card.left + 8;
          const sx = onLeft ? 0 : card.width;
          const sy = card.height / 2;
          const ex = onLeft ? r.right - card.left : r.left - card.left;
          const ey = r.top - card.top + r.height / 2;
          const cx = (sx + ex) / 2;
          return { d: `M ${sx} ${sy} C ${cx} ${sy}, ${cx} ${ey}, ${ex} ${ey}`, sx, sy, ex, ey };
        }),
      );
    };
    draw();
    const timer = window.setTimeout(draw, 300);
    window.addEventListener("resize", draw);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", draw);
    };
  }, [active, sideBranches.length]);

  const chipWord = done
    ? "خلصت"
    : node.status === "active" || node.status === "in_progress" || node.started
      ? "قيد التنفيذ"
      : "لم يبدأ";
  /* Everything the card prints comes off the node: no counts are made up. */
  const reason = (node as { reason?: { text?: string } }).reason?.text ?? null;
  /* What is attached, said in full: how many, of what, and that they are
     linked. A bare «٣ مرتبط» says nothing, and an empty list says so. */
  const SOURCE_NOUN: Record<string, { one: string; two: string; few: string; many: string }> = {
    file: { one: "وثيقة واحدة", two: "وثيقتان", few: "وثائق", many: "وثيقة" },
    video: { one: "فيديو واحد", two: "فيديوهان", few: "فيديوهات", many: "فيديو" },
    quiz: { one: "تدريب واحد", two: "تدريبان", few: "تدريبات", many: "تدريب" },
    homework: { one: "واجب واحد", two: "واجبان", few: "واجبات", many: "واجب" },
  };
  const linkedCount = branches?.length ?? 0;
  const kinds = new Set((branches ?? []).map((branch) => branch.kind));
  const noun = kinds.size === 1 ? SOURCE_NOUN[[...kinds][0]] ?? null : null;
  const linked = linkedCount > 0
    ? linkedCount === 1
      ? `${noun ? noun.one : "مصدر واحد"} مرتبط`
      : linkedCount === 2
        ? `${noun ? noun.two : "مصدران"} مرتبطان`
        : `${arDigits(linkedCount)} ${noun ? (linkedCount <= 10 ? noun.few : noun.many) : "مصادر"} مرتبطة`
    : node.source
      ? node.source.teacherName || node.source.label
      : "مفيش مصادر مرتبطة";
  const dayLabel = node.dueDate
    ? new Date(`${node.dueDate}T00:00:00`).toLocaleDateString("ar-EG", { weekday: "long" })
    : null;
  /* What the card says under the rule: the lesson's own description when the
     catalogue carries one, else the plan's reason, else one sentence built
     only from fields the payload really has. */
  const catalogue = (node as { description?: string; summary?: string; lessonDescription?: string });
  const catalogueText = catalogue.description || catalogue.summary || catalogue.lessonDescription || null;
  /* No description in the data, no paragraph: a card that fills the gap with a
     sentence of its own is a card inventing what the lesson says. */
  const descText = catalogueText || reason;
  /* The third tag never invents a day: without a due date it prints a real
     state the payload always carries, so the row keeps its three chips. */
  /* Three tags, three different meanings: the subject, the unit and what the
     work is. No two tags share a word; on a clash the third one takes another
     real field instead of repeating. */
  const labelParts = node.lessonLabels && node.lessonLabels[0] ? node.lessonLabels[0].split(/[\u2014\u2013-]/) : [];
  const unitTag = (labelParts.length > 1 ? labelParts[labelParts.length - 1] : labelParts[0] || "").trim() || kindWord(node);
  const words = (t: string) => t.split(/\s+/).filter(Boolean);
  const shares = (a: string, b: string) => words(a).some((w) => words(b).includes(w));
  let thirdTag = dayLabel ? `${kindWord(node)} ${dayLabel}` : kindWord(node);
  if (shares(thirdTag, unitTag) || shares(thirdTag, node.subjectName || "")) {
    thirdTag = linked || durationAr(Math.max(15, node.estimateMin));
  }
  return (
    <>
    <article
      className={`${styles.station}${active ? ` ${styles.active}` : ""}${done ? ` ${styles.done}` : ""}`}
      data-testid="station"
      data-station={active ? "active" : undefined}
      /* The card is a control: it opens the step's own sheet. */
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={
        onOpen
          ? (event) => {
              /* The buttons inside keep their own job. */
              if ((event.target as HTMLElement).closest("button, a")) return;
              onOpen();
            }
          : undefined
      }
      onKeyDown={
        onOpen
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen();
              }
            }
          : undefined
      }
      data-branches={sideBranches.length > 0 ? "true" : undefined}
      /* One branch beside the card: the pair is what centres, not the card. */
      data-side-single={sideBranches.length === 1 ? "true" : undefined}
    >
      {/* The step's own children, hung beside the card the way the reference
          draws them: a curve out of the card's edge to a small card. Below 768
          there is no room and no branches at all. */}
      {active && sideBranches.length > 0 ? (
        <span
          className={styles.sides}
          data-sides
          /* One branch takes one side: with the method beside the card there is
             no second column to balance, and the card keeps its width. */
          data-single={sideBranches.slice(0, 6).length === 1 ? "true" : undefined}
          aria-hidden="true"
          ref={sidesRef}
        >
          {sideBranches.slice(0, 6).map((branch, i) => {
            /* Three shapes, never three of one: a file is a document card, a
               quiz is a checklist row with a real checkbox, everything else is
               the default pill. No branch wears a picture. */
            const type = branchType(branch.kind);
            return (
              <span
                key={`${branch.kind}-${i}`}
                className={styles.side}
                data-side
                data-type={type}
                data-done={branch.done ? "true" : undefined}
                style={{
                  ["--i" as string]: i,
                  ["--pct" as string]: sideK(i),
                }}
              >
                <BranchShape branch={branch} />
              </span>
            );
          })}
          <svg className={styles.wires} aria-hidden="true">
            {wires.map((w, i) => (
              <g key={i}>
                <path d={w.d} fill="none" stroke="#f26522" strokeWidth={1.75} opacity="0.9" />
                {/* The pulse that walks the live wire, the way the reference
                    animates its active connectors. */}
                <path d={w.d} fill="none" stroke="#ffd2b8" strokeWidth={1.5} strokeLinecap="round" className={styles.pulse} />
                <circle cx={w.sx} cy={w.sy} r={3} fill="#f26522" />
                <circle cx={w.ex} cy={w.ey} r={2.5} fill="#f26522" />
              </g>
            ))}
          </svg>
        </span>
      ) : null}
      {active ? (
        <>
          <CardMedia node={node}>
            <div className={styles.head}>
              <div className={styles.headText}>
                <h2 className={styles.title}>{arNum(node.title)}</h2>
                <p className={styles.subject}>{arNum(node.subjectName ?? "")}</p>
              </div>
              <span className={styles.stateChip} aria-hidden="true">
                <span className={styles.dot} />
                {`${arNum(index)} | ${chipWord}`}
              </span>
            </div>
          </CardMedia>
          <dl className={styles.facts} data-facts>
            <div className={styles.fact}>
              <dt>المادة</dt>
              <dd>{arNum(node.subjectName ?? "")}</dd>
            </div>
            {node.lessonLabels && node.lessonLabels[0] ? (
              <div className={styles.fact}>
                <dt>الوحدة</dt>
                <dd>{arNum(node.lessonLabels[0])}</dd>
              </div>
            ) : null}
            {linkedCount > 0 || node.source ? (
              <div className={styles.fact}>
                <dt>المصادر</dt>
                <dd>{arNum(linked)}</dd>
              </div>
            ) : null}
          </dl>
          {descText ? <p className={styles.desc}>{arNum(descText)}</p> : null}
          {video ? (
            <a
              className={styles.videoChip}
              href={`https://www.youtube.com/watch?v=${video.videoId}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              <span className={styles.videoIcon} aria-hidden="true">▶</span>
              <span className={styles.videoChannel}>{video.channel}</span>
              {video.durationSec ? (
                <span className={styles.videoMin}>{`${arDigits(Math.round(video.durationSec / 60))} د`}</span>
              ) : null}
            </a>
          ) : null}
          <div className={styles.tags}>
            <span className={styles.tag}>{arNum(node.subjectName ?? "")}</span>
            <span className={styles.tag}>{arNum(unitTag)}</span>
            <span className={styles.tag}>{arNum(thirdTag)}</span>
          </div>
          {missed ? (
            <p className={styles.missChip} role="status">
              محتاجة مراجعة — لسه في مكانها
            </p>
          ) : null}
        </>
      ) : (
        <>
          <div className={styles.miniHead}>
            <div className={styles.miniText}>
              <h3
                className={styles.miniTitle}
              /* a Latin title in an RTL line is cut from its first letter: it gets
                 the whole line to itself and is never ellipsised */
                data-latin={/[A-Za-z]/.test(node.title) && !/[\u0600-\u06FF]/.test(node.title) ? "true" : undefined}
              >
                {arNum(node.title)}
              </h3>
              <p className={styles.miniSubject}>{arNum(node.subjectName ?? "")}</p>
            </div>
            <span
              className={styles.miniChip}
              data-state={done ? "done" : next ? "next" : "later"}
            >
              {`${arNum(index)} | ${done ? "تم ✓" : next ? "الخطوة التالية" : "لاحقاً"}`}
            </span>
          </div>
          <div className={styles.miniTags}>
            <span className={styles.tag}>{arNum(node.subjectName ?? "")}</span>
            <span className={styles.tag}>{arNum(unitTag)}</span>
            <span className={styles.tag}>{arNum(thirdTag)}</span>
          </div>
        </>
      )}
    </article>
    {active && (onComplete || onMiss) ? (
      <div className={styles.cardActions}>
        <button type="button" className={styles.primary} onClick={onComplete}>
          خلصت
        </button>
      </div>
    ) : null}
    {/* The steps, as a panel of their own under the card: wide enough for a
        number, a one-line label, its minutes and a box on one row. */}
    {active && node.method && node.method.steps.length > 0 ? (
      <div className={styles.stepsWrap}>
        <StepsPanel
          method={node.method}
          busy={methodBusy}
          onToggle={(stepId, done) => onToggleStep?.(node.id, stepId, done)}
          onChange={onChangeMethod ? () => onChangeMethod(node) : undefined}
        />
      </div>
    ) : null}
    {/* The next hop is said right after the button, before the branches: it is
        what comes after this step, not the last thing on the page. */}
    {active && afterAction ? (
      <p className={styles.hopLabel} data-hop>{afterAction}</p>
    ) : null}
    {sideBranches.length > 0 ? (
      <div className={styles.branchWrap} data-branches data-inactive={active ? undefined : "true"}>
        <span className={styles.branchLine} aria-hidden="true" />
        <div className={styles.branches}>
          {sideBranches.map((branch, i) => (
            <span key={`${branch.kind}-${i}`} className={styles.branch} data-branch data-type={branchType(branch.kind)} data-done={branch.done ? "true" : undefined}>
              <BranchShape branch={branch} />
            </span>
          ))}
        </div>
      </div>
    ) : null}
    </>
  );
}

export default Station;
