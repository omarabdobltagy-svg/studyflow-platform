import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { num, subjectsAr } from "@/sie/copy/format";
import { subjectToken } from "@/sie/design/subjectTone";
import type { LectureArchiveSummary, LectureItem } from "../domain/types";
import styles from "./UnscheduledLecturesAccordion.module.css";

const MONTHS_AR = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function formatOpenedLabel(iso: string | null): string {
  if (!iso) return "اتفتحت";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return "اتفتحت";
  const month = MONTHS_AR[Number(m[2]) - 1];
  if (!month) return "اتفتحت";
  return `اتفتحت ${num(Number(m[3]))} ${month}`;
}

function formatWatchLabel(lecture: LectureItem): string {
  if (lecture.watchState === "completed") return "خلصتها";
  if (lecture.watchState === "opened") return formatOpenedLabel(lecture.openedAt);
  return "غير مسجّلة";
}

function formatLinkageLabel(lecture: LectureItem): React.ReactNode {
  if (lecture.linkage === "scheduledInWeek") return "مجدولة في الأسبوع";
  if (lecture.linkage === "linkedToCurriculum" && lecture.lessonTitle) {
    return (
      <>
        مربوطة بدرس: <span dir="auto">{lecture.lessonTitle}</span>
      </>
    );
  }
  return "غير مصنّفة";
}

export interface UnscheduledLecturesAccordionProps {
  archive: LectureArchiveSummary | null | undefined;
}

export function UnscheduledLecturesAccordion({
  archive,
}: UnscheduledLecturesAccordionProps) {
  const panelId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [openSubjectIds, setOpenSubjectIds] = useState<Record<string, boolean>>({});

  if (!archive || archive.total === 0 || archive.groups.length === 0) {
    return null;
  }

  const toggleSubject = (subjectId: string) => {
    setOpenSubjectIds((prev) => ({
      ...prev,
      [subjectId]: !prev[subjectId],
    }));
  };

  return (
    <section
      className={styles.accordion}
      data-lectures-accordion="true"
      data-captured="true"
      data-open={isOpen ? "true" : "false"}
      aria-label={`محاضرات المدرسين (${num(archive.total)})`}
    >
      <button
        type="button"
        className={styles.outerTrigger}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((prev) => !prev)}
        data-lectures-trigger="true"
      >
        <span className={styles.outerLead}>
          <span className={styles.outerTitle}>
            محاضرات المدرسين ({num(archive.total)})
          </span>
          <span className={styles.outerSub}>{archive.subtitleAr}</span>
        </span>

        <span className={styles.outerEnd}>
          <span className={styles.subjectCountPill}>
            {subjectsAr(archive.groups.length)}
          </span>
          <ChevronDown
            size={18}
            strokeWidth={2}
            className={styles.chevron}
            data-open={isOpen ? "true" : undefined}
            aria-hidden="true"
          />
        </span>
      </button>

      {isOpen ? (
        <div
          id={panelId}
          className={styles.outerBody}
          data-lectures-body="true"
        >
          {archive.groups.map((group) => {
            const subjectOpen = Boolean(openSubjectIds[group.subjectId]);
            return (
              <div
                key={group.subjectId}
                className={styles.subjectGroup}
                data-subject={group.subjectId}
                data-subject-open={subjectOpen ? "true" : "false"}
              >
                <button
                  type="button"
                  className={styles.subjectTrigger}
                  aria-expanded={subjectOpen}
                  onClick={() => toggleSubject(group.subjectId)}
                  data-subject-trigger={group.subjectId}
                >
                  <span className={styles.subjectLead}>
                    <span
                      className={styles.subjectDot}
                      style={{ background: subjectToken(group.subjectName) }}
                      aria-hidden="true"
                    />
                    <span className={styles.subjectText}>
                      <span className={styles.subjectName}>{group.subjectName}</span>
                      {group.teacherNames.length > 0 ? (
                        <span className={styles.teacherNames}>
                          {group.teacherNames.join(" · ")}
                        </span>
                      ) : null}
                    </span>
                  </span>

                  <span className={styles.subjectEnd}>
                    <span className={styles.subjectCount}>
                      {num(group.totalCount)} محاضرة
                    </span>
                    <ChevronDown
                      size={16}
                      strokeWidth={2}
                      className={styles.chevron}
                      data-open={subjectOpen ? "true" : undefined}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                {subjectOpen ? (
                  <ul
                    className={styles.lectureList}
                    data-subject-list={group.subjectId}
                  >
                    {group.lectures.map((lecture) => (
                      <li
                        key={lecture.id}
                        className={styles.lectureRow}
                        data-lecture-item="true"
                        data-linkage={lecture.linkage}
                      >
                        <div className={styles.lectureCopy}>
                          <span className={styles.lectureTitle} dir="auto">
                            {lecture.title}
                          </span>
                          <span className={styles.lectureLinkage}>
                            {formatLinkageLabel(lecture)}
                          </span>
                        </div>
                        <span
                          className={styles.watchPill}
                          data-state={lecture.watchState}
                        >
                          {formatWatchLabel(lecture)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

export default UnscheduledLecturesAccordion;
