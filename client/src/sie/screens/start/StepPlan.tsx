import { arDigits, arTitle } from "../../copy/ar";
import React from "react";
import { PencilLine } from "lucide-react";
import { buildWeekPlan, countNounForm, countPhrase, resolveSubjects, type StartDraft } from "./flow";
import styles from "./StartFlow.module.css";

const KIND_LABELS: Record<string, string> = {
  lesson: "درس",
  video: "فيديو ناقص",
  file: "ملف ناقص",
  homework: "واجب ناقص",
  next: "محاضرة جاية",
  start: "بداية",
  external: "مراجعة خارجية",
};

export type PlanPreviewDay = {
  date: string;
  dayLabel: string;
  nodes: Array<{ id: string; title: string; subjectName: string; estimateMin: number; kind: string }>;
};

export type PlanPreview = {
  days: number;
  steps: number;
  minutes: number;
  /** أيام الخطة الحقيقية زي ما المحرك رجّعها، مش حساب محلي. */
  realDays: PlanPreviewDay[];
  restDays: number;
};

export function StepPlan({
  draft,
  preview,
  onEdit,
}: {
  draft: StartDraft;
  /** الخطة الحقيقية من المحرك — مش تقدير محلي. */
  preview: PlanPreview | null;
  onEdit: () => void;
}) {
  const plan = buildWeekPlan(draft);
  const subjects = resolveSubjects(draft);

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>خطتك</p>
      {/* العنوان بيمشي على طول الخطة اللي تحتيه: خطة ٢١ يوم مش "أول أسبوع". */}
      <h1 className={styles.title}>{preview ? "دي خطتك" : "دي خطتك لأول أسبوع"}</h1>
      <p className={styles.sub}>
        مبنية على إجاباتك: {countPhrase(subjects.length, "مادة واحدة", "مادتين", "مواد", "مادة")}
        {plan.missingCount > 0
          ? `، و${countPhrase(plan.missingCount, "بند واحد ناقص", "بندين ناقصين", "بنود ناقصة", "بند ناقص")}.`
          : "."}
      </p>

      {preview ? (
        <p className={styles.previewLine} data-plan-preview>
          {`${arDigits(preview.days)} يوم · ${arDigits(preview.steps)} خطوة · ${arDigits(Math.round(preview.minutes / 60))} ساعة`}
        </p>
      ) : null}
      <div className={styles.summaryCard}>
        {preview ? null : (
        <div className={styles.statRow}>
          <div className={styles.stat}>
            <span className={styles.statValue}>{arDigits(plan.items.length)}</span>
            <span className={styles.statLabel}>
              {countNounForm(plan.items.length, "بند في الأسبوع", "بندين في الأسبوع", "بنود في الأسبوع", "بند في الأسبوع")}
            </span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{arDigits(Math.round(plan.totalMinutes / 60))}</span>
            <span className={styles.statLabel}>
              {countNounForm(Math.round(plan.totalMinutes / 60), "ساعة تقريبًا", "ساعتين تقريبًا", "ساعات تقريبًا", "ساعة تقريبًا")}
            </span>
          </div>
          <div className={styles.stat}>
            <span className={styles.statValue}>{arDigits(plan.missingCount)}</span>
            <span className={styles.statLabel}>
              {countNounForm(plan.missingCount, "ناقص من شغلك", "ناقصين من شغلك", "نواقص من شغلك", "ناقص من شغلك")}
            </span>
          </div>
        </div>
        )}
        <p className={styles.planNote}>{plan.paceNote}</p>
        <p className={styles.planReason}>
          ليه الترتيب ده؟ اللي بدأته وناقصه بياخد الأولوية على الجديد، عشان ما تبدأش محاضرة جديدة فوق شغل مفتوح.
        </p>
      </div>

      <div className={styles.days}>
        {preview?.realDays.length
          ? preview.realDays.map((day) => (
              <div key={day.date} className={styles.dayRow}>
                <div className={styles.dayHead}>
                  <span className={styles.dayLabel}>{day.dayLabel}</span>
                  <span className={styles.dayDate}>
                    {arDigits(day.nodes.reduce((sum, node) => sum + (node.estimateMin || 0), 0))} دقيقة
                  </span>
                </div>
                {day.nodes.length === 0 ? (
                  <p className={styles.restNote}>مفيش بند هنا</p>
                ) : (
                  <ul className={styles.itemList}>
                    {day.nodes.map((node) => (
                      <li key={node.id} className={styles.item}>
                        <div className={styles.itemTop}>
                          <span className={styles.itemSubject}>{node.subjectName}</span>
                        </div>
                        <span className={styles.itemTitle}>{arTitle(node.title)}</span>
                        <span className={styles.itemMeta}>
                          {KIND_LABELS[node.kind] ?? ""} · <span className="num">{arDigits(node.estimateMin)}</span> دقيقة
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          : plan.days.map((day) => (
          <div key={day.key} className={[styles.dayRow, day.isRest ? styles.dayRest : ""].filter(Boolean).join(" ")}>
            <div className={styles.dayHead}>
              <span className={styles.dayLabel}>{day.weekday}</span>
              <span className={styles.dayDate}>{day.dayMonth}</span>
            </div>

            {day.isRest ? (
              <p className={styles.restNote}>يوم راحة</p>
            ) : day.items.length === 0 ? (
              <p className={styles.restNote}>مفيش بند هنا</p>
            ) : (
              <ul className={styles.itemList}>
                {day.items.map((item) => (
                  <li key={item.id} className={styles.item}>
                    <div className={styles.itemTop}>
                      <span className={styles.itemSubject}>{item.subjectName}</span>
                      <span
                        className={[styles.priorityPill, item.priority === "high" ? styles.priorityHigh : ""]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {item.priority === "high" ? "أولوية عالية" : "متوسطة"}
                      </span>
                    </div>
                    <span className={styles.itemTitle}>{arTitle(item.title)}</span>
                    <span className={styles.itemMeta}>
                      {KIND_LABELS[item.kind] ?? ""} · <span className="num">{item.minutes}</span> دقيقة
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {preview && preview.restDays > 0 ? (
        <p className={styles.restLine}>
          {`و${arDigits(preview.restDays)} يوم كمان في الخطة الكاملة.`}
        </p>
      ) : null}

      <button type="button" className={styles.editLink} onClick={onEdit}>
        <PencilLine size={15} strokeWidth={1.8} />
        عدّل إجاباتي
      </button>
    </section>
  );
}
