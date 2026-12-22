import React, { useMemo } from "react";
import type { CapturedLectureGroup } from "@core/types";
import { arDigits } from "../../copy/ar";
import { dedupeAndGroupLectures } from "@/features/week/domain/weekSelectors";
import type { LectureArchiveSummary } from "@/features/week/domain/types";
import styles from "./CapturedLectures.module.css";

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

function openedLabel(iso: string | null): string {
  if (!iso) return "اتفتحت";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return "اتفتحت";
  const month = MONTHS_AR[Number(m[2]) - 1];
  if (!month) return "اتفتحت";
  return `اتفتحت ${arDigits(Number(m[3]))} ${month}`;
}

export function CapturedLectures({
  archive,
  groups,
}: {
  archive?: LectureArchiveSummary;
  groups?: CapturedLectureGroup[];
}) {
  const resolved = useMemo(
    () => archive ?? dedupeAndGroupLectures(groups ?? [], []),
    [archive, groups],
  );

  if (resolved.groups.length === 0 || resolved.total === 0) return null;

  return (
    <section className={styles.layer} data-captured="true">
      <div className={styles.head}>
        <h2 className={styles.title}>محاضرات المدرسين ({arDigits(resolved.total)})</h2>
        <p className={styles.counts}>{resolved.subtitleAr}</p>
      </div>

      {resolved.groups.map((group) => (
        <div key={group.subjectId} className={styles.group} data-subject={group.subjectId}>
          <div className={styles.groupHead}>
            <span className={styles.subjectName}>{group.subjectName}</span>
            <span className={styles.groupMeta}>
              {arDigits(group.totalCount)} محاضرة
              {group.teacherNames.length ? ` · ${group.teacherNames.join(" · ")}` : ""}
            </span>
          </div>
          <ul className={styles.list}>
            {group.lectures.map((lecture) => (
              <li
                key={lecture.id}
                className={styles.row}
                data-linkage={lecture.linkage}
              >
                <span className={styles.label}>{lecture.title}</span>
                <div className={styles.rowMeta}>
                  <span className={styles.state} data-state={lecture.watchState}>
                    {lecture.watchState === "completed"
                      ? "خلصتها"
                      : lecture.watchState === "opened"
                        ? openedLabel(lecture.openedAt)
                        : "مش معروف اتفتحت ولا لأ"}
                  </span>
                  {lecture.linkage === "scheduledInWeek" ? (
                    <span className={styles.proof}>مجدولة في الأسبوع</span>
                  ) : lecture.linkage === "linkedToCurriculum" && lecture.lessonTitle ? (
                    <span className={styles.proof}>
                      مربوطة بدرس: <span dir="auto">{lecture.lessonTitle}</span>
                    </span>
                  ) : (
                    <span className={styles.noProof}>غير مصنّفة</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default CapturedLectures;
