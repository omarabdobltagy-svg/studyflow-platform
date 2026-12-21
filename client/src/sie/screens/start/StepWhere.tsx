import React from "react";
import { Check, CircleAlert } from "lucide-react";
import { getSIETeachersForSubject, type SIESystemId } from "@shared/sie-catalog";
import { resolveSubjects, subjectBranches, type StartDraft, type SubjectProgress } from "./flow";
import { arDigits, hoursAr } from "../../copy/ar";
import { g } from "../../copy/gender";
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
/* كل مدرسين الكتالوج: الطالب لازم يشوف مدرسه حتى لو فهرسه لسه مش عندنا. */


export function StepWhere({
  draft,
  patch,
  gapsEnabled = false,
  kicker = "السؤال التاني",
}: {
  draft: StartDraft;
  patch: (next: Partial<StartDraft>) => void;
  /** الأونبوردنج بيحدد الحد بس؛ الفجوات بتتظبط في «أكمل ملفك» جوه المنصة. */
  gapsEnabled?: boolean;
  kicker?: string;
}) {
  const subjects = resolveSubjects(draft);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const [passed, setPassed] = React.useState<string | null>(null);

  /** مادة خلصت فروعها؟ الشاشة تنقل لوحدها للمادة اللي بعدها. */
  function advanceIfDone(subjectKey: string, stand: Record<string, { lastReachedNodeId: string | null; gaps: string[] }>) {
    const subject = subjects.find((item) => item.key === subjectKey);
    if (!subject) return;
    const branches = subjectBranches(subject);
    const allDone = branches.every((branch) => Boolean(stand[branch.branchId]?.lastReachedNodeId));
    if (!allDone) return;
    setPassed(subjectKey);
    const keys = subjects.map((item) => item.key);
    const nextKey = keys[keys.indexOf(subjectKey) + 1];
    const target = nextKey ? document.getElementById(`subj-${nextKey}`) : document.getElementById("where-summary");
    target?.scrollIntoView({ block: "start", behavior: "smooth" });
    window.setTimeout(() => setPassed(null), 800);
  }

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
    const nextStand = { ...draft.branchStand, [branchId]: { lastReachedNodeId: frontier, gaps } };
    patch({
      progress: { ...draft.progress, [subjectKey]: { ...previous, unknown: false, lectures } },
      branchStand: nextStand,
    });
    advanceIfDone(subjectKey, nextStand);
  }

  const totalGaps = Object.values(draft.branchStand).reduce((sum, stand) => sum + stand.gaps.length, 0);

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>{kicker}</p>
      <h1 className={styles.title}>{g("start.where.title")}</h1>
      <p className={styles.sub}>
        {gapsEnabled
          ? g("start.where.pick_last_explain")
          : g("start.where.pick_last")}
      </p>

      <div className={styles.section}>
        <p className={styles.label}>مدرّسك في كل مادة</p>
        <p className={styles.hint}>اختياري — «بعدين» متاحة.</p>
        {subjects.map((subject) => {
          const options =
            subject.catalogId && draft.systemId && draft.systemId !== "OTHER"
              ? getSIETeachersForSubject(subject.catalogId, draft.systemId as SIESystemId)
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
          <div
            key={subject.key}
            id={`subj-${subject.key}`}
            className={[styles.section, passed === subject.key ? styles.sectionPassed : ""].filter(Boolean).join(" ")}
          >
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
                      {gapsEnabled && branchGaps.length > 0
                        ? `${arDigits(branchGaps.length)} فجوة محتاجة مراجعة`
                        : frontier
                          ? "واقف هنا"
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
                              /* في الأونبوردنج كل دوسة بتحرك الحد؛ الفجوات
                                 بتتفتح في «أكمل ملفك» بس. */
                              if (!gapsEnabled) {
                                rewriteBranch(subject.key, branch.branchId, nodeIds, lecture.nodeId, []);
                                return;
                              }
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
          {/* الحقل وتحته الشيبس في سطرين: كانوا ٦ عناصر في سطر واحد ملخبط. */}
          <div className={styles.minutesGroup}>
          <div className={styles.chipRow}>
            <input
              className={styles.minutesInput}
              type="number"
              inputMode="numeric"
              min={15}
              max={480}
              step={5}
              aria-label="وقتك في اليوم بالدقايق"
              value={draft.dayMinutes}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next) && next >= 15 && next <= 480) patch({ dayMinutes: next });
              }}
            />
            <span className={styles.hint}>دقيقة</span>
          </div>
          <div className={styles.chipRow}>
            <span className={styles.hint}>{g("start.where.choose")}</span>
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
      </div>

      <div id="where-summary" className={styles.section}>
        <p className={styles.label}>
          {g("start.where.standing_here")} {arDigits(
            subjects.filter((subject) =>
              subjectBranches(subject).some((branch) => Boolean(draft.branchStand[branch.branchId]?.lastReachedNodeId)),
            ).length,
          )} مواد
        </p>
        <ul className={styles.summaryList}>
          {subjects.map((subject) => {
            const branches = subjectBranches(subject);
            const reached = branches.filter((branch) => Boolean(draft.branchStand[branch.branchId]?.lastReachedNodeId)).length;
            if (reached === 0) return null;
            return (
              <li key={subject.key} className={styles.summaryRow}>
                <span>{subject.name}</span>
                <span className={styles.lessonState}>
                  {arDigits(reached)} من {arDigits(branches.length)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {gapsEnabled ? (
        <p className={styles.hint} role="status" aria-live="polite">
          {totalGaps > 0 ? `${arDigits(totalGaps)} فجوة هتتدرج في أول الخطة.` : ""}
        </p>
      ) : null}
    </section>
  );
}
