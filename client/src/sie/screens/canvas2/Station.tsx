import React from "react";
import { arDigits } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import type { CanvasNode } from "./CanvasBoard";
import { photoForLesson } from "../canvas/canvasPhotos";
import styles from "./Station.module.css";

/** A real child of the step: the lecture's own quiz, homework, video or file. */
export type BranchItem = { kind: string; title: string; done?: boolean };

const BRANCH_ICON: Record<string, string> = { quiz: "◍", homework: "✎", video: "▶", file: "▤" };

/** What the branch is, in one word, under its name. */
const BRANCH_WORD: Record<string, string> = { quiz: "تدريب", homework: "واجب", video: "فيديو", file: "ملف" };

const KIND_WORD: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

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
}: {
  node: CanvasNode;
  index: number;
  active?: boolean;
  onComplete?: () => void;
  onMiss?: () => void;
  missed?: boolean;
  onOpen?: () => void;
  branches?: BranchItem[];
}) {
  const done = node.status === "done" || node.status === "تم";
  /* Everything the card prints comes off the node: no counts are made up. */
  const reason = (node as { reason?: { text?: string } }).reason?.text ?? null;
  const linked = branches && branches.length > 0
    ? `${arDigits(branches.length)} مرتبط`
    : node.source
      ? node.source.teacherName || node.source.label
      : null;
  const dayLabel = node.dueDate
    ? new Date(`${node.dueDate}T00:00:00`).toLocaleDateString("ar-EG", { weekday: "long" })
    : null;
  const photo = active ? photoForLesson(node.subjectName, node.title) : null;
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
      data-branches={branches && branches.length > 0 ? "true" : undefined}
    >
      <span className={styles.num} data-num aria-hidden="true">
        {arDigits(index)}
      </span>
      {/* The step's own children, hung beside the card the way the reference
          draws them: a curve out of the card's edge to a small card. Below 768
          there is no room and no branches at all. */}
      {active && branches && branches.length > 0 ? (
        <span className={styles.sides} data-sides aria-hidden="true">
          {branches.slice(0, 4).map((branch, i) => (
            <span key={`${branch.kind}-${i}`} className={styles.side} data-side data-done={branch.done ? "true" : undefined} style={{ ["--i" as string]: i }}>
              {/* The connector is a curve out of the card's edge, not a stub. */}
              <svg className={styles.sideCurve} viewBox="0 0 22 24" preserveAspectRatio="none" aria-hidden="true">
                <path d="M1 22 C 9 22, 13 2, 21 2" fill="none" stroke="currentColor" strokeWidth="1" />
              </svg>
              <span className={styles.sideDot} />
              <span className={styles.sideCard}>
                <span className={styles.sideIcon}>{BRANCH_ICON[branch.kind] ?? "•"}</span>
                <span className={styles.sideTitle}>{branch.title}</span>
                <span className={styles.sideMeta}>{BRANCH_WORD[branch.kind] ?? "فرع"}</span>
                {/* Three marks, one per stage; the ones the platform already
                    reports as done are filled. No invented numbers. */}
                <span className={styles.sideDots} aria-hidden="true">
                  {[0, 1, 2].map((dot) => (
                    <span key={dot} className={styles.sideDotMark} data-on={branch.done ? "true" : undefined} />
                  ))}
                </span>
              </span>
            </span>
          ))}
        </span>
      ) : null}
      {active ? (
        <>
          <span className={styles.stateChip} aria-hidden="true">قيد التنفيذ</span>
          <h2 className={styles.title}>{node.title}</h2>
          {photo ? (
            <span className={styles.photoWrap}>
              <img className={styles.photo} src={photo.src} alt={photo.alt} loading="lazy" />
              <span className={styles.photoFade} aria-hidden="true" />
              <span className={styles.chip}>{photo.alt}</span>
            </span>
          ) : null}
          <dl className={styles.facts} data-facts>
            <div className={styles.fact}>
              <dt>المادة</dt>
              <dd>{node.subjectName}</dd>
            </div>
            {node.lessonLabels && node.lessonLabels[0] ? (
              <div className={styles.fact}>
                <dt>الوحدة</dt>
                <dd>{node.lessonLabels[0]}</dd>
              </div>
            ) : null}
            {linked ? (
              <div className={styles.fact}>
                <dt>المصادر</dt>
                <dd>{linked}</dd>
              </div>
            ) : null}
          </dl>
          <span className={styles.rule} aria-hidden="true" />
          {reason ? <p className={styles.desc}>{reason}</p> : null}
          <div className={styles.tags}>
            <span className={styles.tag}>{node.subjectName}</span>
            <span className={styles.tag}>{`${kindWord(node)} ${arDigits(index)}`}</span>
            {dayLabel ? <span className={styles.tag}>{dayLabel}</span> : null}
          </div>
          {missed ? (
            <p className={styles.missChip} role="status">
              محتاجة مراجعة — لسه في مكانها
            </p>
          ) : null}
        </>
      ) : (
        <>
          <div className={styles.row}>
            <h3
              className={styles.smallTitle}
              /* a Latin title in an RTL line is cut from its first letter: it gets
                 the whole line to itself and is never ellipsised */
              data-latin={/[A-Za-z]/.test(node.title) && !/[\u0600-\u06FF]/.test(node.title) ? "true" : undefined}
            >
              {node.title}
            </h3>
            <span className={styles.smallMeta}>{durationAr(Math.max(15, node.estimateMin))}</span>
          </div>
        </>
      )}
    </article>
    {active && (onComplete || onMiss) ? (
      <div className={styles.cardActions}>
        <button type="button" className={styles.primary} onClick={onComplete}>
          خلصت
        </button>
        <button type="button" className={styles.ghost} onClick={onMiss}>
          مش فاهم
        </button>
      </div>
    ) : null}
    {branches && branches.length > 0 ? (
      <div className={styles.branchWrap} data-branches data-inactive={active ? undefined : "true"}>
        <span className={styles.branchLine} aria-hidden="true" />
        <div className={styles.branches}>
          {branches.map((branch, i) => (
            <span key={`${branch.kind}-${i}`} className={styles.branch} data-branch data-done={branch.done ? "true" : undefined}>
              <span className={styles.branchIcon} aria-hidden="true">{BRANCH_ICON[branch.kind] ?? "•"}</span>
              {branch.title}
            </span>
          ))}
        </div>
      </div>
    ) : null}
    </>
  );
}

export default Station;
