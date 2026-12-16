import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, ArrowLeft, Check, GraduationCap, Loader2 } from "lucide-react";
import {
  SIE_SYSTEMS,
  getSIETracks,
  getSIESubjectsForTrack,
  getSIEElectiveGroups,
  getSIETeachersForSubject,
  getSIESubject,
  type SIESystemId,
} from "@shared/sie-catalog";
import { Button } from "../../primitives";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import styles from "./OnboardingWizard.module.css";

const DRAFT_KEY = "sie:onboarding:draft:v1";
const PROFILE_KEY = "sie:onboarding:profile:v1";

const STEPS = [
  "بياناتك",
  "النظام الدراسي",
  "السنة الدراسية",
  "المسار",
  "المواد",
  "المدرس ومواعيد المحاضرات",
] as const;

const DAYS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"] as const;

export type SubjectSetup = {
  teacherId: string;
  customTeacher: string;
  mode: "" | "center" | "online";
  lectureDay: string;
  lectureTime: string;
  unfixed: boolean;
};

export type OnboardingDraft = {
  studentName: string;
  phone: string;
  age: string;
  systemId: SIESystemId | "";
  gradeYear: string;
  trackId: string;
  electiveSubjectIds: string[];
  subjectIds: string[];
  subjects: Record<string, SubjectSetup>;
};

const emptySetup: SubjectSetup = {
  teacherId: "",
  customTeacher: "",
  mode: "",
  lectureDay: "",
  lectureTime: "",
  unfixed: false,
};

const emptyDraft: OnboardingDraft = {
  studentName: "",
  phone: "",
  age: "",
  systemId: "",
  gradeYear: "",
  trackId: "",
  electiveSubjectIds: [],
  subjectIds: [],
  subjects: {},
};

function readDraft(): OnboardingDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return emptyDraft;
    return { ...emptyDraft, ...(JSON.parse(raw) as Partial<OnboardingDraft>) };
  } catch {
    return emptyDraft;
  }
}

export function OnboardingWizard() {
  const [, navigate] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(() => readDraft());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useScreenEntrance(rootRef, "onboarding");

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage full or blocked */
    }
  }, [draft]);

  const tracks = useMemo(
    () => (draft.systemId ? getSIETracks(draft.systemId) : []),
    [draft.systemId],
  );

  const gradeYears = useMemo(() => {
    const seen: string[] = [];
    for (const item of tracks) if (!seen.includes(item.gradeYear)) seen.push(item.gradeYear);
    return seen;
  }, [tracks]);

  const track = useMemo(
    () => tracks.find((item) => item.trackId === draft.trackId) ?? null,
    [tracks, draft.trackId],
  );

  const trackSubjects = useMemo(() => {
    if (!track) return [];
    const base = getSIESubjectsForTrack(track.trackId);
    const electives = draft.electiveSubjectIds
      .map((id) => getSIESubject(id))
      .filter((subject): subject is NonNullable<typeof subject> => Boolean(subject));
    const seen = new Set(base.map((subject) => subject.subjectId));
    return [...base, ...electives.filter((subject) => !seen.has(subject.subjectId))];
  }, [track, draft.electiveSubjectIds]);
  const electiveGroups = useMemo(() => (track ? getSIEElectiveGroups(track.trackId) : []), [track]);

  const selectedSubjects = useMemo(
    () => trackSubjects.filter((subject) => draft.subjectIds.includes(subject.subjectId)),
    [trackSubjects, draft.subjectIds],
  );

  function patch(next: Partial<OnboardingDraft>) {
    setDraft((current) => ({ ...current, ...next }));
    setError(null);
  }

  function chooseSystem(systemId: SIESystemId) {
    if (draft.systemId === systemId) return;
    patch({ systemId, gradeYear: "", trackId: "", electiveSubjectIds: [], subjectIds: [], subjects: {} });
  }

  function chooseGradeYear(gradeYear: string) {
    if (draft.gradeYear === gradeYear) return;
    patch({ gradeYear, trackId: "", electiveSubjectIds: [], subjectIds: [], subjects: {} });
  }

  function chooseTrack(trackId: string) {
    if (draft.trackId === trackId) return;
    const nextTrack = getSIETracks(draft.systemId as SIESystemId).find((item) => item.trackId === trackId) ?? null;
    const required = nextTrack?.requiredSubjectIds ?? [];
    const singleElectives = (nextTrack ? getSIEElectiveGroups(trackId) : [])
      .filter((group) => group.length === 1)
      .map((group) => group[0].subjectId);
    patch({
      trackId,
      electiveSubjectIds: singleElectives,
      subjectIds: Array.from(new Set([...required, ...singleElectives])),
      subjects: {},
    });
  }

  function toggleElective(groupIndex: number, subjectId: string) {
    const group = electiveGroups[groupIndex] ?? [];
    const rest = draft.electiveSubjectIds.filter((id) => !group.some((subject) => subject.subjectId === id));
    const alreadyChosen = draft.electiveSubjectIds.includes(subjectId);
    const nextElectives = alreadyChosen ? rest : [...rest, subjectId];
    const groupIds = group.map((subject) => subject.subjectId);
    const subjectIds = Array.from(
      new Set([
        ...draft.subjectIds.filter((id) => alreadyChosen ? id !== subjectId : !groupIds.includes(id) || id === subjectId),
        ...(alreadyChosen ? [] : [subjectId]),
      ]),
    );
    patch({ electiveSubjectIds: nextElectives, subjectIds });
  }

  function toggleSubject(subjectId: string, checked: boolean) {
    const next = checked
      ? Array.from(new Set([...draft.subjectIds, subjectId]))
      : draft.subjectIds.filter((id) => id !== subjectId);
    patch({ subjectIds: next });
  }

  function updateSetup(subjectId: string, next: Partial<SubjectSetup>) {
    setDraft((current) => ({
      ...current,
      subjects: {
        ...current.subjects,
        [subjectId]: { ...emptySetup, ...current.subjects[subjectId], ...next },
      },
    }));
    setError(null);
  }

  function stepError(target: number): string | null {
    if (target === 0) {
      if (!draft.studentName.trim()) return "اكتب اسم الطالب.";
      if (!draft.phone.trim()) return "اكتب رقم الموبايل.";
      const age = Number(draft.age);
      if (!draft.age.trim() || Number.isNaN(age) || age < 8 || age > 60) return "اكتب سنًا صحيحًا.";
    }
    if (target === 1 && !draft.systemId) return "اختر النظام الدراسي.";
    if (target === 2 && !draft.gradeYear) return "اختر السنة الدراسية.";
    if (target === 3) {
      if (!draft.trackId) return "اختر المسار.";
      for (let i = 0; i < electiveGroups.length; i += 1) {
        const group = electiveGroups[i];
        if (group.length > 1 && !group.some((subject) => draft.electiveSubjectIds.includes(subject.subjectId))) {
          return `اختر مادة من مجموعة ${group.map((subject) => subject.nameAr).join(" أو ")}.`;
        }
      }
    }
    if (target === 4 && draft.subjectIds.length === 0) return "اختر مادة واحدة على الأقل.";
    if (target === 5) {
      for (const subject of selectedSubjects) {
        const setup = draft.subjects[subject.subjectId] ?? emptySetup;
        if (!setup.teacherId && !setup.customTeacher.trim()) return `اختار مدرس ${subject.nameAr}.`;
        if (!setup.mode) return `حدد طريقة متابعة ${subject.nameAr}.`;
        if (!setup.unfixed && (!setup.lectureDay || !setup.lectureTime)) {
          return `سجّل موعد محاضرة ${subject.nameAr} أو حدد إن الموعد لسه مش ثابت.`;
        }
      }
    }
    return null;
  }

  function goNext() {
    const problem = stepError(step);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    if (step === 0) {
      navigate("/welcome");
      return;
    }
    setStep((current) => Math.max(current - 1, 0));
  }

  function finish() {
    const problem = stepError(5);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      const teacherSelections: Record<string, string> = {};
      const courseModes: Record<string, string> = {};
      const teacherSchedules: Record<string, { dayOfWeek: number; startTime: string }> = {};
      const teacherScheduleUnfixed: Record<string, boolean> = {};
      for (const subject of selectedSubjects) {
        const setup = draft.subjects[subject.subjectId] ?? emptySetup;
        teacherSelections[subject.subjectId] = setup.teacherId || `custom:${setup.customTeacher.trim()}`;
        courseModes[subject.subjectId] = setup.mode;
        if (setup.unfixed) {
          teacherScheduleUnfixed[subject.subjectId] = true;
        } else if (setup.lectureDay && setup.lectureTime) {
          teacherSchedules[subject.subjectId] = {
            dayOfWeek: Number(setup.lectureDay),
            startTime: setup.lectureTime,
          };
        }
      }
      const profile = {
        version: 1,
        guest: true,
        savedAt: new Date().toISOString(),
        studentName: draft.studentName.trim(),
        phone: draft.phone.trim(),
        age: Number(draft.age),
        systemId: draft.systemId,
        gradeYear: draft.gradeYear,
        trackId: draft.trackId,
        electiveSubjectIds: draft.electiveSubjectIds,
        subjectIds: draft.subjectIds,
        teacherSelections,
        courseModes,
        teacherSchedules,
        teacherScheduleUnfixed,
      };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      localStorage.removeItem(DRAFT_KEY);
      setSaved(true);
    } catch {
      setError("تعذر حفظ الملف على الجهاز. تأكد إن المتصفح مش في وضع خاص وجرب تاني.");
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <div className={styles.shell} dir="rtl">
        <div className={styles.doneCard} role="status">
          <span className={styles.doneIcon}>
            <Check size={22} strokeWidth={2.2} />
          </span>
          <h1 className={styles.doneTitle}>ملفك الدراسي اتسجل</h1>
          <p className={styles.doneText}>
            حفظنا بياناتك ومدرسيك ومواعيدك على الجهاز كملف زائر. تقدر ترجع تعدّل أي حاجة من الإعدادات بعدين.
          </p>
          <Button variant="editorialCta" onClick={() => navigate("/")}>
            افتح خطتي
            <ArrowLeft size={18} strokeWidth={1.8} />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.shell} dir="rtl">
      <header className={styles.header}>
        <button type="button" className={styles.backButton} onClick={goBack}>
          <ArrowRight size={18} strokeWidth={1.9} />
          <span>{step === 0 ? "رجوع" : "السابق"}</span>
        </button>
        <div className={styles.headerMeta}>
          <span className={styles.headerKicker}>تهيئة ملفك الدراسي</span>
          <span className={styles.headerStep}>
            خطوة {step + 1} من {STEPS.length}
          </span>
        </div>
      </header>

      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-valuenow={step + 1}
        aria-label="تقدم تهيئة الملف"
      >
        {STEPS.map((label, index) => (
          <span
            key={label}
            className={[styles.progressDot, index <= step ? styles.progressDotActive : ""].join(" ")}
            aria-hidden="true"
          />
        ))}
      </div>

      <div ref={rootRef} className={styles.body} data-entrance="true">
        <h1 className={styles.stepTitle}>{STEPS[step]}</h1>

        {step === 0 && (
          <section className={styles.section}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>اسم الطالب</span>
              <input
                className={styles.input}
                value={draft.studentName}
                onChange={(event) => patch({ studentName: event.target.value })}
                placeholder="الاسم زي ما بتحب يظهر في ملفك"
                autoComplete="name"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>رقم الموبايل</span>
              <input
                className={styles.input}
                value={draft.phone}
                onChange={(event) => patch({ phone: event.target.value })}
                placeholder="01xxxxxxxxx"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>العمر</span>
              <input
                className={styles.input}
                value={draft.age}
                onChange={(event) => patch({ age: event.target.value.replace(/[^\d]/g, "").slice(0, 2) })}
                placeholder="17"
                inputMode="numeric"
                type="number"
                min={8}
                max={60}
              />
              <span className={styles.fieldHint}>السن بالسنة، ومش بيتغير لوحده بعد كده.</span>
            </label>
          </section>
        )}

        {step === 1 && (
          <section className={styles.optionGrid}>
            {SIE_SYSTEMS.map((system) => (
              <button
                key={system.systemId}
                type="button"
                className={[styles.optionCard, draft.systemId === system.systemId ? styles.optionCardActive : ""].join(" ")}
                onClick={() => chooseSystem(system.systemId)}
                aria-pressed={draft.systemId === system.systemId}
              >
                <span className={styles.optionTitle}>{system.nameAr}</span>
                <span className={styles.optionNote}>{system.description}</span>
              </button>
            ))}
          </section>
        )}

        {step === 2 && (
          <section className={styles.optionGrid}>
            {gradeYears.length === 0 && (
              <p className={styles.empty}>اختار النظام الدراسي الأول عشان نعرض السنوات المتاحة.</p>
            )}
            {gradeYears.map((gradeYear) => (
              <button
                key={gradeYear}
                type="button"
                className={[styles.optionCard, draft.gradeYear === gradeYear ? styles.optionCardActive : ""].join(" ")}
                onClick={() => chooseGradeYear(gradeYear)}
                aria-pressed={draft.gradeYear === gradeYear}
              >
                <span className={styles.optionTitle}>{gradeYear}</span>
              </button>
            ))}
          </section>
        )}

        {step === 3 && (
          <section className={styles.optionGrid}>
            {tracks
              .filter((item) => item.gradeYear === draft.gradeYear)
              .map((item) => (
                <button
                  key={item.trackId}
                  type="button"
                  className={[styles.optionCard, draft.trackId === item.trackId ? styles.optionCardActive : ""].join(" ")}
                  onClick={() => chooseTrack(item.trackId)}
                  aria-pressed={draft.trackId === item.trackId}
                >
                  <span className={styles.optionTitle}>{item.nameAr}</span>
                  {item.note && <span className={styles.optionNote}>{item.note}</span>}
                </button>
              ))}
            {track &&
              electiveGroups.map((group, groupIndex) =>
                group.length > 1 ? (
                  <div key={`group-${groupIndex}`} className={styles.electiveGroup}>
                    <span className={styles.fieldLabel}>مادة اختيارية</span>
                    <div className={styles.chipRow}>
                      {group.map((subject) => {
                        const active = draft.electiveSubjectIds.includes(subject.subjectId);
                        return (
                          <button
                            key={subject.subjectId}
                            type="button"
                            className={[styles.chip, active ? styles.chipActive : ""].join(" ")}
                            onClick={() => toggleElective(groupIndex, subject.subjectId)}
                            aria-pressed={active}
                          >
                            {subject.nameAr}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null,
              )}
          </section>
        )}

        {step === 4 && (
          <section className={styles.section}>
            {trackSubjects.length === 0 && <p className={styles.empty}>اختار المسار الأول عشان نعرض المواد.</p>}
            <div className={styles.checkList}>
              {trackSubjects.map((subject) => {
                const required = track?.requiredSubjectIds.includes(subject.subjectId) ?? false;
                const checked = draft.subjectIds.includes(subject.subjectId) || required;
                return (
                  <label key={subject.subjectId} className={styles.checkRow}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={required}
                      onChange={(event) => toggleSubject(subject.subjectId, event.target.checked)}
                    />
                    <span className={styles.checkLabel}>{subject.nameAr}</span>
                    <span className={styles.checkTag}>{required ? "أساسية" : "اختيارية"}</span>
                  </label>
                );
              })}
            </div>
          </section>
        )}

        {step === 5 && (
          <section className={styles.section}>
            {selectedSubjects.length === 0 && <p className={styles.empty}>اختار مواد الأول.</p>}
            {selectedSubjects.map((subject) => {
              const setup = draft.subjects[subject.subjectId] ?? emptySetup;
              const teachers = draft.systemId ? getSIETeachersForSubject(subject.subjectId, draft.systemId) : [];
              return (
                <article key={subject.subjectId} className={styles.subjectCard}>
                  <header className={styles.subjectHeader}>
                    <GraduationCap size={17} strokeWidth={1.8} />
                    <strong>{subject.nameAr}</strong>
                  </header>

                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>المدرس</span>
                    <div className={styles.chipRow} role="group" aria-label={`مدرس ${subject.nameAr}`}>
                      {teachers.length === 0 && (
                        <span className={styles.fieldHint}>
                          مفيش مدرس متسجل للمادة دي في الكتالوج — اكتب اسم المدرس بنفسك.
                        </span>
                      )}
                      {teachers.map((teacher) => (
                        <button
                          key={teacher.teacherId}
                          type="button"
                          className={[styles.chip, setup.teacherId === teacher.teacherId ? styles.chipActive : ""].join(" ")}
                          onClick={() => updateSetup(subject.subjectId, { teacherId: teacher.teacherId })}
                          aria-pressed={setup.teacherId === teacher.teacherId}
                        >
                          {teacher.nameAr}
                          <span className={styles.chipSub}> {teacher.brandName}</span>
                        </button>
                      ))}
                    </div>
                    {teachers.length === 0 && (
                      <input
                        className={styles.input}
                        value={setup.customTeacher}
                        onChange={(event) => updateSetup(subject.subjectId, { customTeacher: event.target.value })}
                        placeholder="اسم المدرس"
                        aria-label={`اسم مدرس ${subject.nameAr}`}
                      />
                    )}
                  </div>

                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>طريقة المتابعة</span>
                    <div className={styles.chipRow}>
                      <button
                        type="button"
                        className={[styles.chip, setup.mode === "center" ? styles.chipActive : ""].join(" ")}
                        onClick={() => updateSetup(subject.subjectId, { mode: "center" })}
                        aria-pressed={setup.mode === "center"}
                      >
                        سنتر / حضور
                      </button>
                      <button
                        type="button"
                        className={[styles.chip, setup.mode === "online" ? styles.chipActive : ""].join(" ")}
                        onClick={() => updateSetup(subject.subjectId, { mode: "online" })}
                        aria-pressed={setup.mode === "online"}
                      >
                        أونلاين
                      </button>
                    </div>
                  </div>

                  <div className={styles.scheduleRow}>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>يوم المحاضرة</span>
                      <div className={styles.chipRow} role="group" aria-label={`يوم محاضرة ${subject.nameAr}`}>
                        {DAYS.map((day, index) => (
                          <button
                            key={day}
                            type="button"
                            disabled={setup.unfixed}
                            className={[styles.chip, setup.lectureDay === String(index) ? styles.chipActive : ""].join(" ")}
                            onClick={() => updateSetup(subject.subjectId, { lectureDay: String(index) })}
                            aria-pressed={setup.lectureDay === String(index)}
                          >
                            {day}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>ميعاد المحاضرة</span>
                      <input
                        type="time"
                        className={styles.input}
                        value={setup.lectureTime}
                        disabled={setup.unfixed}
                        onChange={(event) => updateSetup(subject.subjectId, { lectureTime: event.target.value })}
                      />
                    </label>
                  </div>

                  <label className={styles.checkRow}>
                    <input
                      type="checkbox"
                      checked={setup.unfixed}
                      onChange={(event) => updateSetup(subject.subjectId, { unfixed: event.target.checked })}
                    />
                    <span className={styles.checkLabel}>الموعد لسه مش ثابت</span>
                  </label>
                </article>
              );
            })}
          </section>
        )}

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>

      <footer className={styles.footer}>
        <Button variant="editorialCta" onClick={step === STEPS.length - 1 ? finish : goNext} disabled={saving}>
          {saving ? <Loader2 size={18} className={styles.spinner} /> : null}
          {step === STEPS.length - 1 ? "احفظ ملفي" : "التالي"}
          {step === STEPS.length - 1 ? <Check size={18} strokeWidth={2} /> : <ArrowLeft size={18} strokeWidth={1.8} />}
        </Button>
      </footer>
    </div>
  );
}

export default OnboardingWizard;
