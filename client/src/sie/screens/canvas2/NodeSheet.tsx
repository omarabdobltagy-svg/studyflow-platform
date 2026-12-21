import React from "react";
import { Sheet } from "../../primitives";
import { durationAr } from "../../copy/format";
import { arDigits, arTitle } from "../../copy/ar";
import { STUDY_PLATFORMS } from "@shared/platforms";
/** The fields the sheet reads: the canvas node and the week's node both fit. */
export interface SheetNode {
  id: string;
  title: string;
  subjectName: string;
  kind?: string;
  estimateMin: number;
  status?: string;
  lessonLabels?: string[] | null;
  /** مهارات الدروس اللي الخطوة دي بتدرّسها، بالاسم. */
  skillTitles?: string[] | null;
  /** محاضرات المستر اللي بتغطي الخطوة. فاضية = مفيش محاضرة. */
  resources?: { kind: string; title: string; teacherName?: string | null }[] | null;
  source?: { label: string; teacherName: string; platform: string; openedAt: string | null } | null;
}
import { estimateText } from "../../core/estimate";
import styles from "./NodeSheet.module.css";

const KIND_WORD: Record<string, string> = {
  lesson: "مهمة",
  review: "مراجعة",
  practice: "تدريب",
  exam: "امتحان",
  buffer: "احتياطي",
};

/** One step, opened from its card: what it is, and what he can do with it. */
export function NodeSheet({
  node,
  active,
  index,
  open,
  onOpenChange,
  onComplete,
  onReopen,
  completing,
}: {
  node: SheetNode | null;
  active: boolean;
  index?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete?: (node: SheetNode) => void;
  onReopen?: (node: SheetNode) => void;
  completing?: boolean;
}) {
  if (!node) return null;
  const done = node.status === "done" || node.status === "تم";
  const siteUrl = STUDY_PLATFORMS.find((p) => p.key === node.source?.platform)?.siteUrl;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={arTitle(node.title)}
      description={`${node.subjectName} · ${KIND_WORD[node.kind ?? ""] ?? "خطوة"}`}
    >
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>المادة</dt>
          <dd>{node.subjectName}</dd>
        </div>
        <div className={styles.fact}>
          <dt>النوع</dt>
          <dd>{KIND_WORD[node.kind ?? ""] ?? "خطوة"}</dd>
        </div>
        {/* No duration from the platform, no duration row: the fact is simply
            not there, not a dash and not a zero. */}
        {estimateText(node, durationAr) ? (
          <div className={styles.fact}>
            <dt>المدة</dt>
            <dd>{estimateText(node, durationAr)}</dd>
          </div>
        ) : null}
        <div className={styles.fact}>
          <dt>الحالة</dt>
          <dd>{done ? "خلصت" : active ? "مفتوحة دلوقتي" : "لسه ما بدأتش"}</dd>
        </div>
        {node.lessonLabels && node.lessonLabels[0] ? (
          <div className={styles.fact}>
            <dt>الوحدة</dt>
            <dd>{node.lessonLabels[0]}</dd>
          </div>
        ) : null}
      </dl>

      {node.resources && node.resources.length > 0 ? (
        <div className={styles.skills} data-node-lectures>
          <p className={styles.skillsHead}>ومعاها محاضرة المستر</p>
          <ul className={styles.skillList}>
            {node.resources.map((resource) => (
              <li key={resource.title} className={styles.skill}>
                {arTitle(resource.title)}
                {resource.teacherName ? ` · ${resource.teacherName}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : node.subjectName === "اللغة العربية" ? (
        <div className={styles.skills} data-node-no-lecture>
          <p className={styles.skillsHead}>مفيش محاضرة للدرس ده — ذاكر من الكتاب</p>
        </div>
      ) : null}

      {node.skillTitles && node.skillTitles.length > 0 ? (
        <div className={styles.skills} data-node-skills>
          <p className={styles.skillsHead}>المهارات في الدرس ده</p>
          <ul className={styles.skillList}>
            {node.skillTitles.map((title) => (
              <li key={title} className={styles.skill}>
                {arTitle(title)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className={styles.actions}>
        {done ? (
          <>
            <p className={styles.note}>الخطوة دي خلصت.</p>
            {onReopen ? (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => onReopen(node)}
              >
                تراجع
              </button>
            ) : null}
          </>
        ) : active ? (
          <button
            type="button"
            className={styles.primary}
            disabled={completing}
            onClick={() => onComplete?.(node)}
          >
            خلصت
          </button>
        ) : (
          <p className={styles.note}>
            {index && index > 1
              ? `لسه جاية — بتتفتح بعد الخطوة ${arDigits(index - 1)}.`
              : "لسه جاية — بتتفتح بعد ما تخلص اللي قبلها."}
          </p>
        )}
        {siteUrl ? (
          <a
            className={styles.secondary}
            href={siteUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="افتح المنصة — يفتح في تاب جديد"
          >
            افتح المنصة ↗
          </a>
        ) : null}
      </div>
    </Sheet>
  );
}

export default NodeSheet;
