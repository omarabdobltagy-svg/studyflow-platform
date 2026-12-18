import React, { useMemo, useRef } from "react";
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

export function PipelineScreen() {
  const { data: snapshot } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const activeRef = useRef<HTMLLIElement | null>(null);

  const today = snapshot?.plan?.days?.[0];
  const nodes: PlanNode[] = useMemo(() => today?.nodes ?? [], [today]);
  const doneCount = nodes.filter((node) => node.status === "done").length;
  const activeIndex = nodes.findIndex((node) => node.status !== "done");

  const jumpToActive = () => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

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
        <h1 className={styles.title}>مسار النهاردة</h1>
        <p className={styles.meta}>
          {today?.dayLabel ?? "النهارده"}
          <span className={styles.dot} aria-hidden="true" />
          {arSteps(nodes.length)}
          <span className={styles.dot} aria-hidden="true" />
          {arDigits(doneCount)} خلصت
        </p>
      </header>

      <ol className={styles.pipe}>
        {nodes.map((node, index) => {
          const isDone = node.status === "done";
          const isActive = index === activeIndex;
          const number = arDigits(String(index + 1).padStart(2, "0"));
          const kind = KIND_LABEL[node.kind] ?? "خطوة";
          const minutes = minutesLabel(node.estimatedMinutes);

          return (
            <li
              key={node.id}
              ref={isActive ? activeRef : undefined}
              className={`${styles.step} ${isDone ? styles.stepDone : ""} ${isActive ? styles.stepActive : ""}`}
              data-state={isDone ? "done" : isActive ? "active" : "next"}
            >
              <span className={styles.rail} aria-hidden="true">
                {isDone ? <Check size={13} strokeWidth={2.4} /> : <span className={styles.num}>{number}</span>}
              </span>

              <div className={styles.body}>
                <div className={styles.row}>
                  <span className={styles.subject}>{node.subjectName}</span>
                  <span className={styles.kind}>{kind}</span>
                </div>
                <p className={styles.stepTitle}>{node.title}</p>

                {isActive ? (
                  <>
                    <div className={styles.visual} aria-hidden="true">
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                      <span className={styles.bar} />
                    </div>
                    <p className={styles.why}>
                      {minutes ? <span className={styles.minutes}>{minutes}</span> : null}
                      {reasonText(node.reason)}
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

      <div className={styles.toolbar}>
        <div className={styles.seg} role="group" aria-label="عرض الخطة">
          <span className={styles.segOn} aria-current="true">يوم</span>
          <button type="button" className={styles.segOff} onClick={() => setLocation("/week")}>أسبوع</button>
        </div>
        <button type="button" className={styles.tool} onClick={() => setLocation("/welcome")}>
          عدّل الخطة
        </button>
        {activeIndex >= 0 ? (
          <button type="button" className={styles.tool} onClick={jumpToActive}>
            ارجع للخطوة الحالية
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default PipelineScreen;
