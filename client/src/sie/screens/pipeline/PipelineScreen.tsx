import React, { useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useLocation } from "wouter";
import type { PlanNode } from "@core/types";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { arDigits } from "../../copy/ar";
import styles from "./PipelineScreen.module.css";

/**
 * The day as one pipeline: a single open step the student can act on now,
 * the steps behind it as finished strips, and the steps ahead compressed to a
 * line each. One column at every width, so the order never depends on the
 * breakpoint and the numbers stay attached to their step.
 */

const KIND_LABEL: Record<string, string> = {
  lesson: "مشاهدة",
  review: "مراجعة",
  practice: "تمرين",
  buffer: "احتياطي",
  exam: "امتحان",
};

function arSteps(count: number) {
  if (count === 1) return "خطوة واحدة";
  if (count === 2) return "خطوتان";
  return `${arDigits(count)} خطوات`;
}

function minutesLabel(min: number) {
  if (!min || min <= 0) return "";
  return `${arDigits(min)} دقيقة`;
}

/* The plan carries a reason as { text, ruleId, source, confidence } on the wire
   and as a plain string in the type. Render the sentence either way. */
function reasonText(reason: unknown): string {
  if (typeof reason === "string") return reason;
  if (reason && typeof reason === "object" && "text" in reason) {
    const text = (reason as { text?: unknown }).text;
    return typeof text === "string" ? text : "";
  }
  return "";
}

/* The plan still carries the sentence the old «مش فاهم» flow wrote on some
   steps. It offers the student nothing to act on, so it never reaches the card:
   the reason shown is the step's own, or where the step sits in the day. */
const LEFTOVER_REASON = /جربنا المصادر المتاحة|محتاجين نعرف أنهي جزء|مش فاهم/;

function whyNow(node: PlanNode, previous: PlanNode | undefined): string {
  const own = reasonText(node.reason).trim();
  if (own && !LEFTOVER_REASON.test(own)) return own;
  if (previous) return `بعد ما خلّصت «${previous.title}»، ده اللي بعده في مسار النهاردة.`;
  return `أول خطوة في ${node.subjectName} النهاردة.`;
}

const HINTS_KEY = "mw-pipeline-hints";

/** A subject's mark: one glyph, chosen by subject, so a card is recognisable
 *  before it is read. Falls back to a neutral dot, never to an empty box. */
const SUBJECT_MARK: Array<[RegExp, string]> = [
  [/فيزياء|علوم/, "\u269b"],
  [/كيمياء/, "\u2697"],
  [/أحياء/, "\u273f"],
  [/رياض|جبر|هندسة|حساب/, "\u2211"],
  [/تاريخ/, "\u25f7"],
  [/جغراف/, "\u25ce"],
  [/عربي|عربية|لغة/, "\u0639"],
  [/إنجليز|english/i, "A"],
];

function subjectMark(name: string): string {
  const hit = SUBJECT_MARK.find(([re]) => re.test(name || ""));
  return hit ? hit[1] : "\u2022";
}

export function PipelineScreen() {
  const { data: snapshot } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const activeRef = useRef<HTMLLIElement | null>(null);
  const [hintsExpanded, setHintsExpanded] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(() => {
    try {
      return localStorage.getItem(HINTS_KEY) !== "done";
    } catch {
      return true;
    }
  });
  const closeHints = () => {
    setHintsOpen(false);
    try {
      localStorage.setItem(HINTS_KEY, "done");
    } catch {
      /* storage blocked: the hints simply come back next visit */
    }
  };

  const today = snapshot?.plan?.days?.[0];
  const nodes: PlanNode[] = useMemo(() => today?.nodes ?? [], [today]);
  const doneCount = nodes.filter((node) => node.status === "done").length;
  const activeIndex = nodes.findIndex((node) => node.status !== "done");
  /* The dial reads the real plan: how much of the day is behind him, and how
     many minutes the steps still open actually carry. */
  const leftMin = nodes
    .filter((node) => node.status !== "done")
    .reduce((sum, node) => sum + (node.estimatedMinutes ?? 0), 0);
  const ratio = nodes.length ? doneCount / nodes.length : 0;
  const DIAL_R = 17;
  const DIAL_C = 2 * Math.PI * DIAL_R;

  if (!snapshot) {
    return <div className={styles.screen} aria-busy="true" />;
  }

  if (nodes.length === 0) {
    return (
      <div className={styles.screen}>
        <header className={styles.head}>
          <h1 className={styles.title}>مسار النهاردة</h1>
        </header>
        <p className={styles.empty}>
          مفيش خطوات النهاردة. الخطة بترتاح، وترجع بكرة بخطوة واحدة واضحة.
        </p>
        <button type="button" className={styles.tool} onClick={() => setLocation("/week")}>
          شوف خطة الأسبوع
        </button>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h1 className={styles.title}>مسار النهاردة</h1>
          <p className={styles.meta}>
            {today?.dayLabel ?? "النهارده"}
            <span className={styles.dot} aria-hidden="true" />
            {arSteps(nodes.length)}
            <span className={styles.dot} aria-hidden="true" />
            {arDigits(doneCount)} خلصت
            {leftMin > 0 ? (
              <>
                <span className={styles.dot} aria-hidden="true" />
                فاضل {arDigits(leftMin)} دقيقة
              </>
            ) : null}
          </p>
        </div>
        <div
          className={styles.dial}
          role="img"
          aria-label={`${arDigits(doneCount)} من ${arDigits(nodes.length)} خلصت`}
        >
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle className={styles.dialTrack} cx="22" cy="22" r={DIAL_R} />
            <circle
              className={styles.dialFill}
              cx="22"
              cy="22"
              r={DIAL_R}
              strokeDasharray={DIAL_C}
              strokeDashoffset={DIAL_C * (1 - ratio)}
            />
          </svg>
          <span className={styles.dialNum}>
            {arDigits(doneCount)}
            <small>{arDigits(nodes.length)}</small>
          </span>
        </div>
      </header>

      {hintsOpen ? (
        <div className={styles.hints} role="status">
          <button
            type="button"
            className={styles.hintToggle}
            aria-expanded={hintsExpanded}
            onClick={() => setHintsExpanded((v) => !v)}
          >
            اضغط «خلصت» لما تخلص الخطوة
          </button>
          {hintsExpanded ? (
            <ul>
              <li>لما تخلص الخطوة، اضغط «خلصت» وهي بتنزل تحت لوحدها.</li>
              <li>لو عايز تغيّر ترتيب الخطوات، ده من صفحة الخطة نفسها.</li>
              <li>اللي تحت الخطوة الحالية جاي بعدها.</li>
            </ul>
          ) : null}
          <button type="button" className={styles.tool} onClick={closeHints}>تم</button>
        </div>
      ) : null}

      <ol className={styles.pipe}>
        {/* One continuous wire under the whole day, so the steps read as nodes
            on a canvas rather than rows in a list. */}
        <svg className={styles.wires} viewBox="0 0 30 1000" preserveAspectRatio="none" aria-hidden="true">
          <path d="M15 0 C 15 140, 9 300, 15 480 C 21 660, 15 830, 15 1000" />
        </svg>
        {nodes.map((node, index) => {
          const isDone = node.status === "done";
          const isActive = index === activeIndex;
          const number = arDigits(String(index + 1).padStart(2, "0"));
          const kind = KIND_LABEL[node.kind] ?? "خطوة";
          const minutes = minutesLabel(
            node.estimatedMinutes ?? (node as { estimateMin?: number; minutes?: number }).estimateMin ?? (node as { minutes?: number }).minutes ?? 0,
          );

          return (
            <li
              key={node.id}
              ref={isActive ? activeRef : undefined}
              className={`${styles.step} ${isDone ? styles.stepDone : ""} ${isActive ? styles.stepActive : ""}`}
              data-state={isDone ? "done" : isActive ? "active" : "next"}
            >
              <span className={styles.rail} aria-hidden="true">
                {isDone ? <Check size={12} strokeWidth={2.4} /> : null}
                <span className={styles.num}>{number}</span>
              </span>

              <div className={styles.body}>
                <div
                  className={styles.nodeHead}
                  style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto auto", alignItems: "center", gap: 8 }}
                >
                  <span className={styles.mark} aria-hidden="true">{subjectMark(node.subjectName)}</span>
                  <span
                    className={styles.subject}
                    style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block" }}
                  >{node.subjectName}</span>
                  <span className={styles.kind}>{kind}</span>
                  {minutes ? <span className={styles.minutes}>{minutes}</span> : null}
                </div>
                <p className={styles.stepTitle} style={{ gridColumn: "1 / -1", width: "100%" }}>{node.title}</p>
                <p className={styles.source} style={{ gridColumn: "1 / -1" }}>{typeof node.source === "string" && node.source.trim() ? node.source : "منهج الوزارة"}</p>

                {isActive ? (
                  <>
                    <p className={styles.why}>
                      {whyNow(node, nodes[index - 1])}
                    </p>
                    <p className={styles.next}>
                      {nodes[index + 1]
                        ? `بعدها: «${nodes[index + 1].title}»`
                        : "بعدها: مسار النهاردة يخلص، وترجع بكرة بخطوة واحدة."}
                    </p>
                    <button
                      type="button"
                      className={styles.done}
                      disabled={actions.completeNode.isPending}
                      onClick={() => void actions.completeNode.mutateAsync({ nodeId: node.id, actualMin: node.estimatedMinutes })}
                    >
                      خلصت
                    </button>
                  </>
                ) : null}

                {isDone && minutes ? <span className={styles.doneMeta}>{minutes}</span> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default PipelineScreen;
