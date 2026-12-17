import React, { useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import {
  EXTERNAL_LABEL,
  PART_LABELS,
  countPhrase,
  electiveGroupsFor,
  lecturesStatus,
  lectureStateOf,
  progressFor,
  resolveSubjects,
  subjectBranches,
  subjectStatus,
  type CatalogLecture,
  type FlowSubject,
  type LecturePart,
  type LectureState,
  type StartDraft,
  type SubjectProgress,
} from "./flow";
import styles from "./StartFlow.module.css";

const PARTS: LecturePart[] = ["video", "file", "homework", "external"];

const PART_TEXT: Record<LecturePart, string> = {
  video: PART_LABELS.video,
  file: PART_LABELS.file,
  homework: PART_LABELS.homework,
  external: EXTERNAL_LABEL,
};

export function StepProgress({ draft, patch }: { draft: StartDraft; patch: (next: Partial<StartDraft>) => void }) {
  const [newSubject, setNewSubject] = useState("");
  const subjects = resolveSubjects(draft);
  const groups = draft.systemId !== "OTHER" && draft.trackId ? electiveGroupsFor(draft.trackId) : [];

  function setProgress(key: string, next: Partial<SubjectProgress>) {
    patch({ progress: { ...draft.progress, [key]: { ...progressFor(draft, key), ...next } } });
  }

  function addSubject() {
    const name = newSubject.trim();
    if (name.length < 2 || draft.customSubjects.includes(name)) return;
    patch({ customSubjects: [...draft.customSubjects, name] });
    setNewSubject("");
  }

  function removeSubject(name: string) {
    const progress = { ...draft.progress };
    delete progress[name];
    patch({ customSubjects: draft.customSubjects.filter((item) => item !== name), progress });
  }

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>الخطوة التانية</p>
      <h1 className={styles.title}>إنت واقف فين دلوقتي؟</h1>
      <p className={styles.sub}>
        علّم على كل محاضرة: فيديو الشرح، ملف الشرح، الواجب، أو إنك خدتها من بره. اللي ناقص هو أول حاجة في خطتك.
      </p>

      {groups.map((group, index) =>
        group.length > 1 ? (
          <div className={styles.section} key={`group-${index}`}>
            <span className={styles.label}>مادة اختيارية</span>
            <div className={styles.chipRow} role="radiogroup" aria-label="مادة اختيارية">
              {group.map((subject) => {
                const active = draft.electiveChoice[String(index)] === subject.subjectId;
                return (
                  <button
                    key={subject.subjectId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={[styles.chip, active ? styles.chipActive : ""].filter(Boolean).join(" ")}
                    onClick={() => patch({ electiveChoice: { ...draft.electiveChoice, [String(index)]: subject.subjectId } })}
                  >
                    {subject.nameAr}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null,
      )}

      {draft.systemId === "OTHER" && (
        <div className={styles.section}>
          <label className={styles.label} htmlFor="start-new-subject">
            المواد اللي بتدرسها
          </label>
          <div className={styles.addRow}>
            <input
              id="start-new-subject"
              className={styles.input}
              type="text"
              value={newSubject}
              placeholder="اكتب اسم المادة"
              onChange={(event) => setNewSubject(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addSubject();
                }
              }}
            />
            <button type="button" className={styles.addButton} onClick={addSubject} aria-label="إضافة مادة">
              <Plus size={18} strokeWidth={1.8} />
            </button>
          </div>
          {draft.customSubjects.length > 0 && (
            <div className={styles.chipRow}>
              {draft.customSubjects.map((name) => (
                <span key={name} className={styles.removableChip}>
                  {name}
                  <button type="button" onClick={() => removeSubject(name)} aria-label={`حذف ${name}`}>
                    <X size={13} strokeWidth={2} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={styles.section}>
        {subjects.length === 0 ? (
          <p className={styles.empty}>
            {draft.systemId === "OTHER"
              ? "ضيف مادة واحدة على الأقل عشان نكمل."
              : "اختار شعبتك في الخطوة الأولى عشان نعرض موادك."}
          </p>
        ) : (
          subjects.map((subject) => (
            <SubjectCard
              key={subject.key}
              subject={subject}
              value={progressFor(draft, subject.key)}
              onChange={(next) => setProgress(subject.key, next)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function statusSubjectTone(kind: "empty" | "on" | "ahead" | "behind"): string {
  if (kind === "ahead") return styles.subjectStatusAhead;
  if (kind === "behind") return styles.subjectStatusBehind;
  return "";
}

function statusTone(kind: "empty" | "on" | "ahead" | "behind"): string {
  if (kind === "ahead") return styles.statusAhead;
  if (kind === "behind") return styles.statusBehind;
  if (kind === "on") return styles.statusOn;
  return "";
}

function SubjectCard({
  subject,
  value,
  onChange,
}: {
  subject: FlowSubject;
  value: SubjectProgress;
  onChange: (next: Partial<SubjectProgress>) => void;
}) {
  const branches = subjectBranches(subject);
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    branches.length > 0 ? { [branches[0].branchId]: true } : {},
  );

  const touchedCount = Object.values(value.lectures).filter(
    (state) => state.video || state.file || state.homework || state.external,
  ).length;
  const status = subjectStatus(subject, value);

  function togglePart(lecture: CatalogLecture, part: LecturePart) {
    const current = lectureStateOf(value, lecture.nodeId);
    const nextState: LectureState = { ...current, [part]: !current[part] };
    onChange({ unknown: false, lectures: { ...value.lectures, [lecture.nodeId]: nextState } });
  }

  return (
    <article className={styles.subjectCard}>
      <header className={styles.subjectHead}>
        <span className={styles.subjectName}>{subject.name}</span>
        <span className={styles.subjectTag}>{subject.core ? "أساسية" : "اختيارية"}</span>
      </header>

      {status && (
        <p className={[styles.subjectStatus, statusSubjectTone(status.kind)].filter(Boolean).join(" ")}>{status.label}</p>
      )}

      {branches.length > 0 ? (
        <>
          <div className={styles.subjectMetaRow}>
            <span className={styles.hint}>
              {touchedCount > 0
                ? countPhrase(
                    touchedCount,
                    "محاضرة واحدة اتعلّم عليها",
                    "محاضرتين اتعلّم عليهم",
                    "محاضرات اتعلّم عليها",
                    "محاضرة اتعلّم عليها",
                  )
                : "لسه مفيش محاضرة متعلمة"}
            </span>
            <button
              type="button"
              className={[styles.unknownButton, value.unknown ? styles.unknownActive : ""].filter(Boolean).join(" ")}
              aria-pressed={value.unknown}
              onClick={() => onChange({ unknown: !value.unknown, lectures: value.unknown ? value.lectures : {} })}
            >
              مش عارف
            </button>
          </div>

          {!value.unknown && (
            <div className={styles.branchList}>
              {branches.map((branch) => {
                const isOpen = Boolean(open[branch.branchId]);
                const doneInBranch = branch.lectures.filter((lecture) => {
                  const state = lectureStateOf(value, lecture.nodeId);
                  return state.video || state.file || state.homework || state.external;
                }).length;
                const branchStatus = lecturesStatus(branch.lectures, value);
                return (
                  <div key={branch.branchId} className={styles.branch}>
                    <button
                      type="button"
                      className={styles.branchHead}
                      aria-expanded={isOpen}
                      onClick={() => setOpen((current) => ({ ...current, [branch.branchId]: !isOpen }))}
                    >
                      <span className={styles.branchTitle}>{branch.branchTitle}</span>
                      <span
                        className={[styles.statusPill, statusTone(branchStatus.kind)].filter(Boolean).join(" ")}
                        title={branchStatus.label}
                      >
                        {branchStatus.label}
                      </span>
                      <span className={styles.branchCount}>
                        <span className="num">{doneInBranch}</span>/<span className="num">{branch.lectures.length}</span>
                      </span>
                      <ChevronDown
                        size={16}
                        strokeWidth={1.8}
                        className={[styles.branchChevron, isOpen ? styles.branchChevronOpen : ""].filter(Boolean).join(" ")}
                      />
                    </button>

                    {isOpen && (
                      <ul className={styles.lectureList}>
                        {branch.lectures.map((lecture) => {
                          const state = lectureStateOf(value, lecture.nodeId);
                          return (
                            <li key={lecture.nodeId} className={styles.lectureRow}>
                              <span className={styles.lectureLabel}>{lecture.lectureLabel}</span>
                              <span className={styles.lectureTitle}>{lecture.title}</span>
                              <span className={styles.parts}>
                                {PARTS.map((part) => {
                                  const done = state[part];
                                  return (
                                    <button
                                      key={part}
                                      type="button"
                                      aria-pressed={done}
                                      aria-label={`${PART_TEXT[part]} — ${lecture.title}`}
                                      className={[styles.part, done ? styles.partDone : styles.partMissing].join(" ")}
                                      onClick={() => togglePart(lecture, part)}
                                    >
                                      {PART_TEXT[part]}
                                    </button>
                                  );
                                })}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <label className={styles.label} htmlFor={`custom-${subject.key}`}>
            آخر حاجة وصلتلها
          </label>
          <div className={styles.addRow}>
            <input
              id={`custom-${subject.key}`}
              className={styles.input}
              type="text"
              value={value.unknown ? "" : value.customTitle}
              disabled={value.unknown}
              placeholder="اكتب اسم آخر درس أو موضوع"
              onChange={(event) => onChange({ customTitle: event.target.value, unknown: false })}
            />
            <button
              type="button"
              className={[styles.unknownButton, value.unknown ? styles.unknownActive : ""].filter(Boolean).join(" ")}
              aria-pressed={value.unknown}
              onClick={() => onChange({ unknown: !value.unknown, customTitle: "" })}
            >
              مش عارف
            </button>
          </div>
          <p className={styles.hint}>فهرس المادة لسه مش متحمّل، فبنعتمد على وصفك.</p>
        </>
      )}
    </article>
  );
}
