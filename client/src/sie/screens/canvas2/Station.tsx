import React from "react";
import { arDigits } from "../../copy/ar";
import { durationAr } from "../../copy/format";
import type { CanvasNode } from "./CanvasBoard";
import { photoForLesson } from "../canvas/canvasPhotos";
import styles from "./Station.module.css";

/** A real child of the step: the lecture's own quiz, homework, video or file. */
export type BranchItem = { kind: string; title: string; done?: boolean };

const BRANCH_ICON: Record<string, string> = { quiz: "◍", homework: "✎", video: "▶", file: "▤" };

const KIND_WORD: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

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
  branches,
}: {
  node: CanvasNode;
  index: number;
  active?: boolean;
  onComplete?: () => void;
  onMiss?: () => void;
  branches?: BranchItem[];
}) {
  const done = node.status === "done" || node.status === "تم";
  const photo = active ? photoForLesson(node.subjectName, node.title) : null;
  return (
    <article
      className={`${styles.station}${active ? ` ${styles.active}` : ""}${done ? ` ${styles.done}` : ""}`}
      data-testid="station"
      data-station={active ? "active" : undefined}
      data-branches={branches && branches.length > 0 ? "true" : undefined}
    >
      <span className={styles.num} data-num aria-hidden="true">
        {arDigits(index)}
      </span>
      {active ? (
        <>
          <span className={styles.meta}>
            <span>{node.subjectName}</span>
            <span>{kindWord(node)}</span>
            <span>{durationAr(Math.max(15, node.estimateMin))}</span>
          </span>
          {photo ? <img className={styles.photo} src={photo.src} alt={photo.alt} loading="lazy" /> : null}
          <h2 className={styles.title}>{node.title}</h2>
          {branches && branches.length > 0 ? (
            <div className={styles.branches} data-branches>
              {branches.map((branch, i) => (
                <span key={`${branch.kind}-${i}`} className={styles.branch} data-branch data-done={branch.done ? "true" : undefined}>
                  <span className={styles.branchIcon} aria-hidden="true">{BRANCH_ICON[branch.kind] ?? "•"}</span>
                  {branch.title}
                </span>
              ))}
            </div>
          ) : null}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onComplete}>
              خلصت
            </button>
            <button type="button" className={styles.ghost} onClick={onMiss}>
              مش فاهم
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className={styles.smallTitle}>{node.title}</h3>
          <span className={styles.smallMeta}>{durationAr(Math.max(15, node.estimateMin))}</span>
          {branches && branches.length > 0 ? (
            <div className={styles.branches} data-branches>
              {branches.map((branch, i) => (
                <span key={`${branch.kind}-${i}`} className={styles.branch} data-branch data-done={branch.done ? "true" : undefined}>
                  <span className={styles.branchIcon} aria-hidden="true">{BRANCH_ICON[branch.kind] ?? "•"}</span>
                  {branch.title}
                </span>
              ))}
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}

export default Station;
