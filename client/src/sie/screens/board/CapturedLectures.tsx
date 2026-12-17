import type { CapturedLectureGroup } from "@core/types";
import { arDigits } from "../../copy/ar";
import styles from "./CapturedLectures.module.css";

/**
 * The lectures he actually has, per subject, in the order his own platform
 * lists them. Kept on the board but visibly apart from the ministry plan: the
 * plan is the book's lessons, this is what a teacher actually recorded, and a
 * link between the two is shown only where the lecture's own title proved it.
 */
export function CapturedLectures({ groups }: { groups: CapturedLectureGroup[] }) {
  if (groups.length === 0) return null;
  const total = groups.reduce((sum, group) => sum + group.lectures.length, 0);
  const proven = groups.reduce((sum, group) => sum + group.lectures.filter((l) => l.lessonId).length, 0);

  return (
    <section className={styles.layer} data-captured="true">
      <div className={styles.head}>
        <h2 className={styles.title}>محاضراتك من المنصات</h2>
        <p className={styles.sub}>
          دي المحاضرات اللي عندك فعلاً، بأسماء منصاتك وبنفس ترتيبها. دروس المنهج حاجة تانية، وبنوصل الاتنين بس لما
          يكون فيه دليل.
        </p>
        <p className={styles.counts}>
          {arDigits(total)} محاضرة · اتوصل منهم بالمنهج {arDigits(proven)}
        </p>
      </div>

      {groups.map((group) => (
        <div key={group.subjectId} className={styles.group} data-subject={group.subjectId}>
          <div className={styles.groupHead}>
            <span className={styles.subjectName}>{arDigits(group.subjectName)}</span>
            <span className={styles.groupMeta}>
              {arDigits(group.lectures.length)} محاضرة
              {group.teacherNames.length ? ` · ${group.teacherNames.join(" · ")}` : ""}
            </span>
          </div>
          <ul className={styles.list}>
            {group.lectures.map((lecture) => (
              <li key={lecture.id} className={styles.row} data-proven={lecture.lessonId ? "true" : "false"}>
                <div className={styles.rowMain}>
                  <span className={styles.label}>{arDigits(lecture.label)}</span>
                  <span className={styles.state} data-state={lecture.watchState}>
                    {lecture.watchState === "completed"
                      ? "خلصتها"
                      : lecture.watchState === "opened"
                        ? lecture.openedAt
                          ? `اتفتحت ${arDigits(lecture.openedAt)}`
                          : "اتفتحت"
                        : "مش معروف اتفتحت ولا لأ"}
                  </span>
                </div>
                {lecture.lessonId && lecture.lessonTitle ? (
                  <p className={styles.proof}>الدليل اللي وصّلها: {arDigits(lecture.lessonTitle)}</p>
                ) : (
                  <p className={styles.noProof}>مش موصولة بدرس من المنهج</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default CapturedLectures;
