import React from "react";
import { useLocation } from "wouter";
import type { CapturedLectureGroup } from "@core/types";
import { arDigits } from "../../copy/ar";
import { useCoreActions } from "../../core/hooks";
import styles from "./CapturedLectures.module.css";

/* The export carries ISO dates. Printed raw inside an Arabic line they flip, so
   the day and month are spelled out and the digits go through arDigits. */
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

/* ٤:٠٠ م — the clock the plan itself uses, so a row and the day it points at
   read the same way. */
function clockAr(min: number): string {
  const hours24 = Math.floor(min / 60);
  const minutes = min % 60;
  const suffix = hours24 < 12 ? "ص" : "م";
  const hours = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${arDigits(hours)}:${arDigits(minutes).padStart(2, "0")} ${suffix}`;
}

/** الدرس اللي في الخطة، بالاسم: أول يوم فيه مهمة ليه هو اللي بيتعرض. */
type PlannedLesson = { dateIso: string; dayLabel: string; startMin: number | null; done: boolean };

export type PlanDayLike = {
  date: string;
  dayLabel: string;
  nodes: { title: string; lessonLabels?: string[]; plannedStartMin?: number | null; status: string }[];
};

function plannedByLessonTitle(days: PlanDayLike[]): Map<string, PlannedLesson> {
  const map = new Map<string, PlannedLesson>();
  for (const day of days) {
    for (const node of day.nodes) {
      for (const label of node.lessonLabels ?? []) {
        if (map.has(label)) continue;
        map.set(label, {
          dateIso: day.date,
          dayLabel: day.dayLabel,
          startMin: node.plannedStartMin ?? null,
          done: node.status === "done",
        });
      }
    }
  }
  return map;
}

/**
 * محاضراته اللي عندها فعلاً، لكل مادة، بترتيب منصته.
 *
 * كل صف ليه فعل واحد واضح: المحاضرة الموصولة بدرس بتفتح الدرس في المحور (أو
 * بتضيفه لو مش في الخطة)، والمحاضرة اللي مالهاش درس بتتضاف كمهمة. صف من غير
 * فعل مكانه مش هنا: الطالب بيشوف محاضرة ومش عارف يعمل إيه بيها.
 *
 * اللي مش موصول بدرس مش بيتعرض كأنه مكسور: بيتخبى ورا عدّاد، واللي يفتحه
 * بيلاقي سبب صريح وفعل.
 */
export function CapturedLectures({
  groups,
  days,
  todayIso,
}: {
  groups: CapturedLectureGroup[];
  days: PlanDayLike[];
  todayIso: string;
}) {
  const [, setLocation] = useLocation();
  const actions = useCoreActions();
  const [showUnlinked, setShowUnlinked] = React.useState(false);

  if (groups.length === 0) return null;

  const total = groups.reduce((sum, group) => sum + group.lectures.length, 0);
  const linked = groups.reduce((sum, group) => sum + group.lectures.filter((l) => l.lessonId).length, 0);
  const unlinked = total - linked;
  const planned = plannedByLessonTitle(days);

  const addLecture = (title: string, subjectId: string, lessonId: string | null) => {
    actions.addTask.mutate({
      title,
      subjectId,
      /* مدة المهمة قرار الطالب وقت الإضافة، مش ادعاء عن طول المحاضرة: ٣٠ دقيقة
         هي أقل مذاكرة مفيدة، والزرار بيقول الرقم قبل ما يتضغط. */
      minutes: 30,
      date: todayIso,
      lessonId,
    });
  };

  return (
    <section className={styles.layer} data-captured="true">
      <div className={styles.head}>
        <h2 className={styles.title}>محاضراتك من المنصات</h2>
        <p className={styles.sub}>
          دي المحاضرات اللي عندك فعلاً، بأسماء منصاتك وبنفس ترتيبها. الموصولة بدرس من المنهج بتفتح الدرس، واللي
          مالهاش درس في الكتاب بتتضاف كمهمة.
        </p>
        <p className={styles.counts}>
          {arDigits(total)} محاضرة · موصولة بدرس {arDigits(linked)}
          {unlinked > 0 ? ` · مش جزء من خطتك ${arDigits(unlinked)}` : ""}
        </p>
      </div>

      {groups.map((group) => {
        const linkedRows = group.lectures.filter((lecture) => lecture.lessonId);
        const unlinkedRows = group.lectures.filter((lecture) => !lecture.lessonId);
        if (linkedRows.length === 0 && unlinkedRows.length === 0) return null;
        return (
          <div key={group.subjectId} className={styles.group} data-subject={group.subjectId}>
            <div className={styles.groupHead}>
              <span className={styles.subjectName}>{arDigits(group.subjectName)}</span>
              <span className={styles.groupMeta}>
                {arDigits(group.lectures.length)} محاضرة
                {group.teacherNames.length ? ` · ${group.teacherNames.join(" · ")}` : ""}
              </span>
            </div>
            <ul className={styles.list}>
              {linkedRows.map((lecture) => {
                const when = lecture.lessonTitle ? planned.get(lecture.lessonTitle) : undefined;
                return (
                  <li key={lecture.id} className={styles.row} data-proven="true">
                    <span className={styles.label}>{arDigits(lecture.label)}</span>
                    <div className={styles.rowMeta}>
                      <span className={styles.state} data-state={lecture.watchState}>
                        {lecture.watchState === "completed"
                          ? "خلصتها"
                          : lecture.watchState === "opened"
                            ? openedLabel(lecture.openedAt)
                            : "مش معروف اتفتحت ولا لأ"}
                      </span>
                      <span className={styles.proof}>
                        الدرس: <span dir="auto">{arDigits(lecture.lessonTitle ?? "")}</span>
                      </span>
                    </div>
                    <p className={styles.when} data-when={when ? "planned" : "unplanned"}>
                      {when
                        ? `محاضرتك على الدرس ده ${when.dayLabel}${when.startMin !== null ? ` · ${clockAr(when.startMin)}` : ""}${when.done ? " — وخلصته" : ""}`
                        : "الدرس ده مش في خطتك دلوقتي."}
                    </p>
                    <div className={styles.actions}>
                      {when ? (
                        <button
                          type="button"
                          className={styles.action}
                          onClick={() => setLocation(`/horizon?date=${when.dateIso}`)}
                        >
                          افتح الدرس في المحور
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.action}
                          disabled={actions.addTask.isPending}
                          onClick={() => addLecture(lecture.lessonTitle ?? lecture.label, group.subjectId, lecture.lessonId)}
                        >
                          أضِف الدرس لخطتي · ٣٠ د
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {unlinkedRows.length > 0 ? (
              <>
                <button
                  type="button"
                  className={styles.more}
                  aria-expanded={showUnlinked}
                  onClick={() => setShowUnlinked((open) => !open)}
                >
                  {showUnlinked ? "اخفي" : "اعرض"} {arDigits(unlinkedRows.length)} محاضرة مش جزء من خطتك
                </button>
                {showUnlinked ? (
                  <ul className={styles.list} data-unlinked="true">
                    {unlinkedRows.map((lecture) => (
                      <li key={lecture.id} className={styles.row} data-proven="false">
                        <span className={styles.label}>{arDigits(lecture.label)}</span>
                        <div className={styles.rowMeta}>
                          <span className={styles.state} data-state={lecture.watchState}>
                            {lecture.watchState === "completed"
                              ? "خلصتها"
                              : lecture.watchState === "opened"
                                ? openedLabel(lecture.openedAt)
                                : "مش معروف اتفتحت ولا لأ"}
                          </span>
                          <span className={styles.noProof}>مفيش دليل إنها بتشرح درس من الكتاب</span>
                        </div>
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={styles.action}
                            disabled={actions.addTask.isPending}
                            onClick={() => addLecture(lecture.label, group.subjectId, null)}
                          >
                            أضِفها لخطتي · ٣٠ د
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

export default CapturedLectures;
