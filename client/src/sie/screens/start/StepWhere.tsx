import React from "react";
import { Check, CircleAlert } from "lucide-react";
import { getSIETeachersForSubject, type SIESystemId } from "@shared/sie-catalog";
import { resolveSubjects, subjectBranches, type StartDraft, type SubjectProgress } from "./flow";
import { arDigits, hoursAr } from "../../copy/ar";
import styles from "./StartFlow.module.css";

/**
 * «إنت واقف فين؟» — a range he sets, not a mode he picks.
 *
 * Omar's definition (Dec 20): the screen is the subject's lessons in order. He
 * taps the last lesson he stands at and everything before it is marked for him;
 * then he can take any lesson out of the middle, and what he took out is a gap.
 * Reaching a lesson is not the same as mastering it, and being behind is not a
 * single state: a student can be halfway through the curriculum and still have
 * three gaps behind him. So the screen keeps three states per lesson —
 * متقن / فجوة / لسه — and counts the gaps instead of naming a mode.
 */
const PUBLISHED: Record<string, number> = {
  ARB_G2_BAC: 15,
  ENG1_G2_BAC: 36,
};

/**
 * Only the teachers whose own index we actually hold. Offering a teacher whose
 * choice changes nothing is worse than not offering him: the student would feel
 * he picked and gained nothing. The rest get their index in another track and
 * appear the day it exists.
 */
const WITH_INDEX = new Set(["T_AR_MOHAMED_SALAH", "T_EN_MAHMOUD_RADWAN"]);

export function StepWhere({ draft, patch }: { draft: StartDraft; patch: (next: Partial<StartDraft>) => void }) {
  const subjects = resolveSubjects(draft);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});

  function setProgress(key: string, next: SubjectProgress) {
    patch({ progress: { ...draft.progress, [key]: next } });
  }

  /** Rebuild the reached/missing marks of one branch from its frontier and gaps. */
  function rewriteBranch(subjectKey: string, branchId: string, nodeIds: string[], frontier: string | null, gaps: string[]) {
    const previous = draft.progress[subjectKey] ?? { unknown: false, lectures: {}, customTitle: "" };
    const lectures = { ...previous.lectures };
    const frontierIndex = frontier ? nodeIds.indexOf(frontier) : -1;
    nodeIds.forEach((nodeId, index) => {
      if (index <= frontierIndex) {
        const isGap = gaps.includes(nodeId);
        lectures[nodeId] = isGap
          ? { video: false, file: false, homework: false, external: false }
          : { video: true, file: true, homework: true, external: false };
      } else {
        delete lectures[nodeId];
      }
    });
    patch({
      progress: { ...draft.progress, [subjectKey]: { ...previous, unknown: false, lectures } },
      branchStand: { ...draft.branchStand, [branchId]: { lastReachedNodeId: frontier, gaps } },
    });
  }

  const totalGaps = Object.values(draft.branchStand).reduce((sum, stand) => sum + stand.gaps.length, 0);

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>السؤال التاني</p>
      <h1 className={styles.title}>إنت واقف فين؟</h1>
      <p className={styles.sub}>
        دوس على آخر درس واقف عنده، وكل اللي قبله هيتعلّم لوحده. لو درس عدّيته ومش متقنه،
        شيله من النص — ده بيبقى فجوة والخطة بتبدأ بيها.
      </p>

      <div className={styles.section}>
        <p className={styles.label}>مدرّسك في كل مادة</p>
        <p className={styles.hint}>اختياري. لو مش عارف، سيبها «بعدين» — وهنسألك تاني في إكمال الملف.</p>
        {subjects.map((subject) => {
          const options =
            subject.catalogId && draft.systemId && draft.systemId !== "OTHER"
              ? getSIETeachersForSubject(subject.catalogId, draft.systemId as SIESystemId).filter((teacher) =>
                  WITH_INDEX.has(teacher.teacherId),
                )
              : [];
          return (
            <div key={subject.key} className={styles.teacherRow}>
              <span className={styles.branchName}>{subject.name}</span>
              <div className={styles.chipRow}>
                <button
                  type="button"
                  className={[styles.chip, !draft.teacherBySubject[subject.key] ? styles.chipActive : ""].filter(Boolean).join(" ")}
                  aria-pressed={!draft.teacherBySubject[subject.key]}
                  onClick={() => patch({ teacherBySubject: { ...draft.teacherBySubject, [subject.key]: "" } })}
                >
                  بعدين
                </button>
                {options.map((teacher) => (
                  <button
                    key={teacher.teacherId}
                    type="button"
                    className={[styles.chip, draft.teacherBySubject[subject.key] === teacher.teacherId ? styles.chipActive : ""].filter(Boolean).join(" ")}
                    aria-pressed={draft.teacherBySubject[subject.key] === teacher.teacherId}
                    onClick={() => patch({ teacherBySubject: { ...draft.teacherBySubject, [subject.key]: teacher.teacherId } })}
                  >
                    {teacher.nameAr}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {subjects.map((subject) => {
        const branches = subjectBranches(subject);
        if (branches.length === 0) return null;
        const published = subject.catalogId ? PUBLISHED[subject.catalogId] : undefined;
        return (
          <div key={subject.key} className={styles.section}>
            <p className={styles.label}>{subject.name}</p>
            {published ? <p className={styles.hint}>المستر نزّل لحد {published} محاضرة على المنصة.</p> : null}
            {branches.map((branch) => {
              const nodeIds = branch.lectures.map((lecture) => lecture.nodeId);
              const stand = draft.branchStand[branch.branchId];
              const frontier = stand?.lastReachedNodeId ?? null;
              const frontierIndex = frontier ? nodeIds.indexOf(frontier) : -1;
              const branchGaps = stand?.gaps ?? [];
              return (
                <div key={branch.branchId} className={styles.branchBlock}>
                  <div className={styles.branchHead}>
                    <span className={styles.branchName}>{branch.branchTitle}</span>
                    <span className={styles.gapCount}>
                      {branchGaps.length > 0
                        ? `${arDigits(branchGaps.length)} فجوة محتاجة مراجعة`
                        : frontier
                          ? "متقن"
                          : "لسه مابدأتش"}
                    </span>
                  </div>
                  {/* قايمة رأسية: اسم الدرس زي ما هو في الفهرس، وحالته على
                      اليمين. الطالب بيقرا من فوق لتحت — الأول فوق. */}
                  <ol className={styles.lessonList}>
                    <li>
                      <button
                        type="button"
                        className={[styles.lessonRow, !frontier ? styles.lessonRowActive : ""].filter(Boolean).join(" ")}
                        aria-pressed={!frontier}
                        onClick={() => rewriteBranch(subject.key, branch.branchId, nodeIds, null, [])}
                      >
                        <span className={styles.lessonIndex} aria-hidden="true" />
                        <span className={styles.lessonTitle}>أنا لسه مابدأتش الفرع ده</span>
                        <span className={styles.lessonState}>{!frontier ? "الحالة الحالية" : ""}</span>
                      </button>
                    </li>
                    {branch.lectures.map((lecture, index) => {
                      const reached = index <= frontierIndex;
                      const isGap = reached && branchGaps.includes(lecture.nodeId);
                      const state = !reached ? "ahead" : isGap ? "gap" : "done";
                      const hidden = !expanded[branch.branchId] && index > Math.max(frontierIndex + 2, 5);
                      if (hidden) return null;
                      return (
                        <li key={lecture.nodeId}>
                          <button
                            type="button"
                            className={[styles.lessonRow, state === "done" ? styles.lessonRowDone : "", state === "gap" ? styles.lessonRowGap : ""]
                              .filter(Boolean)
                              .join(" ")}
                            aria-pressed={state === "done"}
                            onClick={() => {
                              if (!reached) {
                                rewriteBranch(subject.key, branch.branchId, nodeIds, lecture.nodeId, branchGaps);
                                return;
                              }
                              const nextGaps = isGap
                                ? branchGaps.filter((id) => id !== lecture.nodeId)
                                : [...branchGaps, lecture.nodeId];
                              rewriteBranch(subject.key, branch.branchId, nodeIds, frontier, nextGaps);
                            }}
                          >
                            <span className={styles.lessonIndex}>{arDigits(index + 1)}</span>
                            <span className={styles.lessonTitle}>{lecture.title}</span>
                            <span className={styles.lessonState}>
                              {state === "done" ? "متقن" : state === "gap" ? "محتاجة مراجعة" : "لسه"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                    {!expanded[branch.branchId] && nodeIds.length > Math.max(frontierIndex + 3, 6) ? (
                      <li>
                        <button
                          type="button"
                          className={styles.moreRow}
                          onClick={() => setExpanded((current) => ({ ...current, [branch.branchId]: true }))}
                        >
                          عرض باقي الدروس ({arDigits(nodeIds.length - Math.max(frontierIndex + 3, 6))})
                        </button>
                      </li>
                    ) : null}
                  </ol>
                </div>
              );
            })}
          </div>
        );
      })}

      <div className={styles.section}>
        <p className={styles.label}>أيامك ووقتك</p>
        <div className={styles.teacherRow}>
          <span className={styles.branchName}>أيام المذاكرة في الأسبوع</span>
          <div className={styles.chipRow}>
            {[3, 4, 5, 6, 7].map((days) => (
              <button
                key={days}
                type="button"
                className={[styles.chip, draft.studyDays === days ? styles.chipActive : ""].filter(Boolean).join(" ")}
                aria-pressed={draft.studyDays === days}
                onClick={() => patch({ studyDays: days })}
              >
                {days}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.teacherRow}>
          <span className={styles.branchName}>وقتك في اليوم</span>
          <div className={styles.chipRow}>
            {[30, 45, 60, 90].map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={[styles.chip, draft.dayMinutes === minutes ? styles.chipActive : ""].filter(Boolean).join(" ")}
                aria-pressed={draft.dayMinutes === minutes}
                onClick={() => patch({ dayMinutes: minutes })}
              >
                {minutes >= 60 ? hoursAr(minutes) : `${minutes} دقيقة`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className={styles.hint} role="status" aria-live="polite">
        {totalGaps > 0 ? `${arDigits(totalGaps)} فجوة هتتدرج في أول الخطة.` : "مفيش فجوات لحد دلوقتي."} وتقدر تعدّي وتكمّل — هنسألك تاني في إكمال الملف.
      </p>
    </section>
  );
}
