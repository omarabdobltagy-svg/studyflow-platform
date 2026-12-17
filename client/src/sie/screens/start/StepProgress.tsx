import React, { useEffect, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import {
  EXTERNAL_LABEL,
  PART_LABELS,
  countPhrase,
  electiveGroupsFor,
  frontierLecture,
  inferFromPosition,
  lectureStateOf,
  markTakenOutside,
  positionSentence,
  progressFor,
  resolveSubjects,
  subjectBranches,
  subjectStatus,
  type CatalogLecture,
  type FlowSubject,
  type LecturePart,
  type StartDraft,
  type SubjectProgress,
  teacherFrontierSentence,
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
  const [collecting, setCollecting] = useState(true);
  const [fixing, setFixing] = useState<Record<string, boolean>>({});
  const subjects = resolveSubjects(draft);
  const groups = draft.systemId !== "OTHER" && draft.trackId ? electiveGroupsFor(draft.trackId) : [];

  useEffect(() => {
    const timer = window.setTimeout(() => setCollecting(false), 900);
    return () => window.clearTimeout(timer);
  }, []);

  function setProgress(key: string, next: SubjectProgress) {
    patch({ progress: { ...draft.progress, [key]: next } });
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
        بنقرا نشاطك من المنصة ونقولك إنت واقف فين. لو الاستنتاج غلط، صحّحه بضغطة واحدة والباقي بنستنتجه.
      </p>

      <div className={styles.collectCard} role="status" aria-live="polite">
        <span className={[styles.collectDot, collecting ? styles.collectDotLive : ""].filter(Boolean).join(" ")} aria-hidden="true" />
        <span>
          {collecting
            ? "بنجمع نشاطك من المنصة…"
            : "ملقيناش نشاط مسجّل على المنصة للحساب ده. حدد وقوفك بضغطة، والباقي بنستنتجه — بما فيه اللي خدته من بره والواجبات."}
        </span>
      </div>

      {groups.map((group, index) =>
        group.length > 1 ? (
          <div className={styles.section} key={`group-${index}`}>
            <span className={styles.label}>المادة الاختيارية</span>
            <div className={styles.chipRow} role="radiogroup" aria-label="المادة الاختيارية">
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
              open={Boolean(fixing[subject.key])}
              onToggleOpen={() => setFixing((current) => ({ ...current, [subject.key]: !current[subject.key] }))}
              onChange={(next) => setProgress(subject.key, next)}
            />
          ))
        )}
      </div>
    </section>
  );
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
  open,
  onToggleOpen,
  onChange,
}: {
  subject: FlowSubject;
  value: SubjectProgress;
  open: boolean;
  onToggleOpen: () => void;
  onChange: (next: SubjectProgress) => void;
}) {
  const branches = subjectBranches(subject);
  const sentence = positionSentence(subject, value);
  const status = subjectStatus(subject, value);
  const frontier = frontierLecture(subject, value);
  const [openBranches, setOpenBranches] = useState<Record<string, boolean>>({});
  const frontierBranch = frontier
    ? branches.find((branch) => branch.lectures.some((lecture) => lecture.nodeId === frontier.lecture.nodeId))?.branchId
    : branches[0]?.branchId;

  function isBranchOpen(branchId: string) {
    if (branchId in openBranches) return openBranches[branchId];
    return branchId === frontierBranch;
  }

  function togglePart(lecture: CatalogLecture, part: LecturePart) {
    const current = lectureStateOf(value, lecture.nodeId);
    onChange({ ...value, unknown: false, lectures: { ...value.lectures, [lecture.nodeId]: { ...current, [part]: !current[part] } } });
  }

  return (
    <article className={styles.subjectCard}>
      <header className={styles.subjectHead}>
        <span className={styles.subjectName}>{subject.name}</span>
        <span className={styles.subjectTag}>{subject.core ? "أساسية" : "اختيارية"}</span>
      </header>

      {branches.length > 0 ? (
        <>
          {sentence && !value.unknown ? (
            <div className={styles.conclusion}>
              <p className={styles.conclusionText}>{sentence.headline}</p>
              <p className={styles.conclusionMeta}>
                {sentence.meta} · {teacherFrontierSentence(subject)}
              </p>
            </div>
          ) : (
            <p className={styles.conclusionText}>لسه محددتش وقوفك في {subject.name}.</p>
          )}

          <div className={styles.conclusionRow}>
            {status && !value.unknown && (
              <span className={[styles.statusPill, statusTone(status.kind)].filter(Boolean).join(" ")}>{status.label}</span>
            )}
            <button
              type="button"
              className={[styles.unknownButton, value.unknown ? styles.unknownActive : ""].filter(Boolean).join(" ")}
              aria-pressed={value.unknown}
              onClick={() => onChange({ ...value, unknown: !value.unknown, lectures: value.unknown ? value.lectures : {} })}
            >
              مش عارف
            </button>
            <span className={styles.spacer} />
            <button
              type="button"
              className={styles.fixButton}
              aria-expanded={open}
              onClick={() => {
                onToggleOpen();
                if (value.unknown) onChange({ ...value, unknown: false });
              }}
            >
              {open ? "خلصت التصحيح" : !sentence || value.unknown ? "حدد وقوفك" : "تصحيح"}
            </button>
          </div>

          {open && (
            <div className={styles.branchList}>
              {branches.map((branch) => {
                const expanded = isBranchOpen(branch.branchId);
                return (
                  <div key={branch.branchId} className={styles.branch}>
                    <button
                      type="button"
                      className={styles.branchHead}
                      aria-expanded={expanded}
                      onClick={() => setOpenBranches((current) => ({ ...current, [branch.branchId]: !expanded }))}
                    >
                      <span className={styles.branchTitle}>{branch.branchTitle}</span>
                      <ChevronDown
                        size={16}
                        strokeWidth={1.8}
                        className={[styles.branchChevron, expanded ? styles.branchChevronOpen : ""].filter(Boolean).join(" ")}
                      />
                    </button>

                    {expanded && (
                      <ul className={styles.lectureList}>
                        {branch.lectures.map((lecture) => {
                          const state = lectureStateOf(value, lecture.nodeId);
                          const here = frontier?.lecture.nodeId === lecture.nodeId;
                          return (
                            <li key={lecture.nodeId} className={styles.lectureRow}>
                              <span className={styles.lectureLabel}>{lecture.lectureLabel}</span>
                              <span className={styles.lectureTitle}>{lecture.title}</span>
                              <span className={styles.parts}>
                                <button
                                  type="button"
                                  className={[styles.positionButton, here ? styles.positionHere : ""].filter(Boolean).join(" ")}
                                  aria-pressed={here}
                                  onClick={() => onChange(inferFromPosition(subject, lecture.nodeId, value))}
                                >
                                  {here ? "أنا واقف هنا" : "أنا واقف هنا"}
                                </button>
                                {PARTS.map((part) => {
                                  const done = state[part];
                                  return (
                                    <button
                                      key={part}
                                      type="button"
                                      aria-pressed={done}
                                      aria-label={`${PART_TEXT[part]} — ${lecture.title}`}
                                      className={[styles.part, done ? styles.partDone : styles.partMissing].join(" ")}
                                      onClick={() =>
                                        part === "external"
                                          ? onChange(markTakenOutside(value, lecture.nodeId))
                                          : togglePart(lecture, part)
                                      }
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
              onChange={(event) => onChange({ ...value, customTitle: event.target.value, unknown: false })}
            />
            <button
              type="button"
              className={[styles.unknownButton, value.unknown ? styles.unknownActive : ""].filter(Boolean).join(" ")}
              aria-pressed={value.unknown}
              onClick={() => onChange({ ...value, unknown: !value.unknown, customTitle: "" })}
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
