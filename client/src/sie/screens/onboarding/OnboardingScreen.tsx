import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock3, GraduationCap, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useLocation } from "wouter";
import {
  SIE_SYSTEMS,
  getSIETracks,
  getSIETrack,
  getSIEElectiveGroups,
  getSIESubject,
  getSIESubjectsForTrack,
  getSIETeachersForSubject,
  getSIETeacher,
  getSIECheckpointChoicesForTeacher,
  getSIECheckpointProgressBranches,
  SIE_CATALOG_META,
  type SIESystemId,
} from "@shared/sie-catalog";
import type {
  LegacyStudentOnboardingProfile,
  LegacyTeacherRequirementState,
  LegacyTeacherAccessRequirement,
} from "@core/types";
import { ONBOARDING_AR } from "../../copy/ar";
import { ScreenFrame } from "../../design/accent";
import { useSieTheme } from "../../design/theme";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, IconButton } from "../../primitives";
import styles from "./OnboardingScreen.module.css";

const SKIP_TEACHER = "__SKIP__";
const DAYS = ONBOARDING_AR.days;
const REQUIREMENT_VALUES = ONBOARDING_AR.teacher.requirementOptions as ReadonlyArray<{ value: LegacyTeacherRequirementState; label: string }>;
const ACCESS_VALUES = ONBOARDING_AR.teacher.accessOptions as ReadonlyArray<{ value: LegacyTeacherAccessRequirement; label: string }>;

function emptyProfile(): LegacyStudentOnboardingProfile {
  return {
    version: 1,
    studentName: "",
    phone: "",
    age: 0,
    educationSystem: "",
    gradeYear: "",
    track: "",
    subjects: [],
    teacherSelections: {},
    completed: false,
    currentStep: 0,
    updatedAt: new Date().toISOString(),
    selection: {
      packageVersion: SIE_CATALOG_META.packageVersion,
      systemId: "",
      academicYear: SIE_CATALOG_META.academicYear,
      age: 0,
      gradeYear: "",
      gradeId: SIE_CATALOG_META.gradeId,
      trackId: "",
      electiveSubjectId: null,
      subjectIds: [],
      teacherChoices: {},
      courseModes: {},
      learningCourseProgress: {},
      customTeacherNames: {},
      customTeacherProfiles: {},
      teacherSchedules: {},
      teacherScheduleUnfixedSubjectIds: [],
      teacherAccessRequirements: {},
      teacherHomeworkPolicy: {},
      teacherHomeworkRequiredBeforeNextLecture: {},
      teacherPreLectureExamRequired: {},
      teacherProgressState: {},
      teacherFrontiers: {},
      teacherProgressEvents: [],
    },
  };
}

function normalizePhone(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/[^\\d]/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return "+" + digits;
  if (digits.startsWith("0020")) return "+" + digits.slice(2);
  if (digits.startsWith("20")) return "+" + digits;
  if (digits.startsWith("0")) return "+20" + digits.slice(1);
  return "+" + digits;
}

function isPhoneValid(value: string): boolean {
  return /^\\+[1-9]\\d{7,14}$/.test(normalizePhone(value));
}

function makeIdempotencySafeProfile(profile: LegacyStudentOnboardingProfile, step: number, completed: boolean) {
  return {
    ...profile,
    phone: normalizePhone(profile.phone),
    currentStep: step,
    completed,
    updatedAt: new Date().toISOString(),
  };
}

async function getSavedProfile(): Promise<LegacyStudentOnboardingProfile | null> {
  const response = await fetch("/api/core/onboarding/profile", {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error || ONBOARDING_AR.state.loadError);
  return payload.profile ?? null;
}

async function putProfile(profile: LegacyStudentOnboardingProfile): Promise<void> {
  const response = await fetch("/api/core/onboarding/profile", {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile }),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload?.error || ONBOARDING_AR.state.saveError);
}

export function OnboardingScreen() {
  const { theme, toggleTheme } = useSieTheme();
  const rootRef = useRef<HTMLDivElement>(null);
  const [, setLocation] = useLocation();
  const [profile, setProfile] = useState<LegacyStudentOnboardingProfile>(emptyProfile);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const autosaveTimerRef = useRef<number | null>(null);

  useScreenEntrance(rootRef, "onboarding");

  useEffect(() => {
    let active = true;
    getSavedProfile()
      .then(saved => {
        if (!active) return;
        if (saved) {
          const base = emptyProfile();
          const normalized = {
            ...base,
            ...saved,
            teacherSelections: saved.teacherSelections ?? {},
            subjects: saved.subjects ?? [],
            selection: { ...base.selection, ...(saved.selection ?? {}), age: typeof saved.selection?.age === "number" ? saved.selection.age : saved.age ?? 0 },
          } as LegacyStudentOnboardingProfile;
          setProfile(normalized);
          setStep(Math.max(0, Math.min(5, normalized.currentStep ?? 0)));
        }
      })
      .catch(error => {
        if (active) setSaveError(error instanceof Error ? error.message : ONBOARDING_AR.state.loadDataError);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoaded(true);
        }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!loaded || loading || profile.completed) return;
    const timeout = window.setTimeout(async () => {
      autosaveTimerRef.current = null;
      setSaving(true);
      try {
        const snapshot = makeIdempotencySafeProfile(profile, step, false);
        saveQueueRef.current = saveQueueRef.current.catch(() => undefined).then(() => putProfile(snapshot));
        await saveQueueRef.current;
        setSaveError("");
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : ONBOARDING_AR.state.saveChangesError);
      } finally {
        setSaving(false);
      }
    }, 650);
    autosaveTimerRef.current = timeout;
    return () => {
      window.clearTimeout(timeout);
      if (autosaveTimerRef.current === timeout) autosaveTimerRef.current = null;
    };
  }, [profile, step, loaded, loading]);

  const selection = profile.selection;
  const systemId = selection.systemId as SIESystemId | "";
  const tracks = systemId ? getSIETracks(systemId) : [];
  const gradeYears = Array.from(new Set(tracks.map(track => track.gradeYear)));
  const track = selection.trackId ? getSIETrack(selection.trackId) : undefined;
  const electiveGroups = track ? getSIEElectiveGroups(track.trackId) : [];
  const electiveOptions = electiveGroups[0] ?? [];
  const fixedSubjects = track ? getSIESubjectsForTrack(track.trackId) : [];
  const selectedSubjects = useMemo(() => {
    if (!track) return [];
    if (track.fixedSubjectIds) return fixedSubjects;
    const elective = electiveOptions.find(item => item.subjectId === selection.electiveSubjectId);
    return [
      ...track.requiredSubjectIds.map(getSIESubject).filter((item): item is NonNullable<typeof item> => Boolean(item)),
      ...(elective ? [elective] : []),
    ];
  }, [track, fixedSubjects, electiveOptions, selection.electiveSubjectId]);

  useEffect(() => {
    if (step !== 4 || electiveOptions.length !== 1) return;
    const onlyElectiveId = electiveOptions[0].subjectId;
    if (selection.electiveSubjectId !== onlyElectiveId) {
      setProfile(current => ({
        ...current,
        selection: { ...current.selection, electiveSubjectId: onlyElectiveId },
      }));
    }
  }, [step, electiveOptions, selection.electiveSubjectId]);

  const updateProfile = (patch: Partial<LegacyStudentOnboardingProfile>) => {
    setProfile(current => ({
      ...current,
      ...patch,
      ...(typeof patch.age === "number"
        ? { selection: { ...current.selection, age: patch.age } }
        : {}),
    }));
  };
  const updateSelection = (patch: Partial<LegacyStudentOnboardingProfile["selection"]>) => {
    setProfile(current => ({ ...current, selection: { ...current.selection, ...patch } }));
  };
  const updateSubjectMap = (
    key: keyof LegacyStudentOnboardingProfile["selection"],
    subjectId: string,
    value: unknown,
  ) => {
    setProfile(current => ({
      ...current,
      selection: {
        ...current.selection,
        [key]: { ...(current.selection[key] as unknown as Record<string, unknown>), [subjectId]: value } as never,
      },
    }));
  };

  const validPhone = isPhoneValid(profile.phone);
  const stepValid = [
    profile.studentName.trim().length >= 2 && validPhone && Number.isInteger(profile.age) && profile.age >= 5 && profile.age <= 100,
    Boolean(selection.systemId),
    Boolean(selection.gradeYear),
    Boolean(selection.trackId),
    selectedSubjects.length > 0 && (Boolean(track?.fixedSubjectIds) || electiveOptions.length === 0 || Boolean(selection.electiveSubjectId)),
    selectedSubjects.length > 0 && selectedSubjects.every(subject => {
      const id = subject.subjectId;
      const teacher = selection.teacherChoices[id];
      const method = selection.courseModes[id];
      const scheduleReady = selection.teacherScheduleUnfixedSubjectIds.includes(id) || (selection.teacherSchedules[id] ?? []).length > 0;
      return Boolean(teacher && method && scheduleReady);
    }),
  ][step];

  const setSystem = (nextSystemId: SIESystemId) => {
    updateSelection({
      systemId: nextSystemId,
      gradeYear: "",
      trackId: "",
      electiveSubjectId: null,
      subjectIds: [],
    });
    updateProfile({
      educationSystem: nextSystemId === "EG_BACCALAUREATE" ? "baccalaureate" : "general_secondary",
      gradeYear: "",
      track: "",
      subjects: [],
      teacherSelections: {},
    });
  };

  const setTrack = (trackId: string) => {
    const nextTrack = getSIETrack(trackId);
    updateSelection({ trackId, electiveSubjectId: null, subjectIds: [] });
    updateProfile({ track: nextTrack?.nameAr ?? "", subjects: [], teacherSelections: {} });
  };

  const moveNext = async () => {
    if (!stepValid || saving) return;
    if (step < 5) {
      const nextStep = step + 1;
      setStep(nextStep);
      setProfile(current => ({ ...current, currentStep: nextStep }));
      return;
    }
    const subjectIds = selectedSubjects.map(subject => subject.subjectId);
    const subjectNames = selectedSubjects.map(subject => subject.nameAr);
    const teacherChoices = Object.fromEntries(subjectIds.map(id => [id, selection.teacherChoices[id] || SKIP_TEACHER]));
    const teacherSelections = Object.fromEntries(subjectIds
      .filter(id => teacherChoices[id] !== SKIP_TEACHER)
      .map(id => [id, teacherChoices[id]]));
    const teacherFrontiers = Object.fromEntries(subjectIds
      .filter(id => Boolean(selection.teacherFrontiers[id]))
      .map(id => [id, selection.teacherFrontiers[id]]));
    const teacherProgressState = Object.fromEntries(Object.entries(teacherSelections).map(([subjectId, teacherId]) => {
      const teacher = getSIETeacher(teacherId);
      const report = teacherFrontiers[subjectId] ?? (teacher?.studentInputRequired ? "__DEFERRED__" : "__NOT_REQUIRED__");
      const isNode = !["__NOT_STARTED__", "__UNKNOWN__", "__DEFERRED__", "__NOT_REQUIRED__"].includes(report);
      const isNotRequired = report === "__NOT_REQUIRED__";
      return [subjectId, {
        teacherId,
        teacherSourceId: teacher?.sourceId ?? null,
        teacherSourceUrl: teacher?.profileUrl ?? null,
        shortlistPosition: teacher?.shortlistPosition ?? null,
        coursePresence: teacher?.coursePresence ?? "unknown",
        courseVerifiedFor: teacher?.courseVerifiedFor ?? null,
        teacherPublicContentFrontier: teacher?.latestPublicCheckpoint ?? null,
        teacherPublicContentFrontierDate: teacher?.latestCheckpointDate ?? null,
        teacherPublicContentSegments: teacher?.publicSegments ?? [],
        teacherPaidCourseFrontier: teacher?.paidCourseCatalogFrontier ?? null,
        teacherPaidCoursePositionStatus: teacher?.paidCoursePositionStatus ?? "unknown",
        studentAttendedFrontier: isNode ? report : null,
        status: isNotRequired ? "not_required" : report === "__NOT_STARTED__" ? "not_started_with_teacher" : report === "__UNKNOWN__" ? "unknown" : report === "__DEFERRED__" ? "unlocated" : "student_reported",
        evidenceSource: isNotRequired ? "not_required" : isNode ? "student_selection" : "student_selection_state",
        confidence: isNotRequired ? "not_applicable" : "student_reported",
        selectedAt: new Date().toISOString(),
      }];
    }));
    const learningCourseProgress = Object.fromEntries(subjectIds.map(subjectId => {
      const report = teacherFrontiers[subjectId] ?? "__UNKNOWN__";
      const teacherId = teacherChoices[subjectId] === SKIP_TEACHER ? null : teacherChoices[subjectId];
      const teacherName = teacherId ? getSIETeacher(teacherId)?.nameAr ?? "" : selection.customTeacherNames[subjectId] ?? "";
      const branches = Object.fromEntries(getSIECheckpointProgressBranches(subjectId).map(branch => {
        const reportMatchesBranch = branch.choices.some(choice => choice.nodeId === report);
        return [branch.branchId, {
          lastCompletedLessonId: reportMatchesBranch ? report : report === "__NOT_STARTED__" ? "__NOT_STARTED__" : "__UNKNOWN__",
          lessonStateModelVersion: 1,
          teacherId,
          teacherName,
          teacherTeachingFrontierId: "__UNKNOWN__",
          teacherFrontierConfirmedAt: null,
          teacherTeachingFrontierEvidence: null,
          updatedAt: new Date().toISOString(),
        }];
      }));
      return [subjectId, { courseMode: selection.courseModes[subjectId], teacherId, teacherName, teacherTeachingFrontierId: "__UNKNOWN__", teacherCourseFrontier: "", branches, updatedAt: new Date().toISOString() }];
    }));
    const finalProfile = makeIdempotencySafeProfile({
      ...profile,
      subjects: subjectNames,
      teacherSelections,
      selection: {
        ...profile.selection,
        age: profile.age,
        subjectIds,
        teacherChoices,
        courseModes: Object.fromEntries(subjectIds.map(id => [id, selection.courseModes[id]])),
        teacherFrontiers,
        teacherProgressState,
        learningCourseProgress,
        customTeacherNames: Object.fromEntries(Object.entries(selection.customTeacherNames).filter(([id]) => subjectIds.includes(id))),
        customTeacherProfiles: Object.fromEntries(Object.entries(selection.customTeacherProfiles).filter(([id]) => subjectIds.includes(id))),
        teacherProgressEvents: Object.entries(teacherFrontiers).map(([subjectId, report]) => ({
          subjectId,
          teacherId: teacherSelections[subjectId] ?? null,
          report,
          eventType: "student_reported_frontier",
          evidenceSource: "student_selection",
          occurredAt: new Date().toISOString(),
        })),
        teacherSchedules: Object.fromEntries(subjectIds.map(id => [id, (selection.teacherSchedules[id] ?? []).slice().sort((a,b) => a.dayOfWeek-b.dayOfWeek || a.startTime.localeCompare(b.startTime))])),
        teacherScheduleUnfixedSubjectIds: subjectIds.filter(id => selection.teacherScheduleUnfixedSubjectIds.includes(id)),
        teacherAccessRequirements: Object.fromEntries(subjectIds.map(id => [id, selection.teacherAccessRequirements[id] ?? "unknown"])),
        teacherHomeworkPolicy: Object.fromEntries(subjectIds.map(id => [id, selection.teacherHomeworkPolicy[id] ?? "unknown"])),
        teacherHomeworkRequiredBeforeNextLecture: Object.fromEntries(subjectIds.map(id => [id, selection.teacherHomeworkRequiredBeforeNextLecture[id] ?? "unknown"])),
        teacherPreLectureExamRequired: Object.fromEntries(subjectIds.map(id => [id, selection.teacherPreLectureExamRequired[id] ?? "unknown"])),
        completedAt: new Date().toISOString(),
      },
    }, 5, true);
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    setSaving(true);
    try {
      saveQueueRef.current = saveQueueRef.current.catch(() => undefined).then(() => putProfile(finalProfile));
      await saveQueueRef.current;
      setProfile(finalProfile);
      setSaveError("");
      setLocation("/");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : ONBOARDING_AR.state.saveProfileError);
    } finally {
      setSaving(false);
    }
  };

  const moveBack = () => {
    if (step > 0) {
      const previous = step - 1;
      setStep(previous);
      setProfile(current => ({ ...current, currentStep: previous }));
    } else {
      setLocation("/welcome");
    }
  };

  const updateSchedule = (subjectId: string, index: number, patch: Partial<{ dayOfWeek: number; startTime: string }>) => {
    const current = selection.teacherSchedules[subjectId] ?? [];
    updateSubjectMap("teacherSchedules", subjectId, current.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot));
  };

  const setTeacher = (subjectId: string, teacherId: string) => {
    const teacher = teacherId && teacherId !== SKIP_TEACHER
      ? getSIETeachersForSubject(subjectId, systemId as SIESystemId).find(item => item.teacherId === teacherId)
      : undefined;
    setProfile(current => {
      const teacherSelections = { ...current.teacherSelections };
      const teacherChoices = { ...current.selection.teacherChoices, [subjectId]: teacherId };
      const teacherFrontiers = { ...current.selection.teacherFrontiers };
      const customTeacherNames = { ...current.selection.customTeacherNames };
      const customTeacherProfiles = { ...current.selection.customTeacherProfiles };
      const courseModes = { ...current.selection.courseModes };
      const teacherSchedules = { ...current.selection.teacherSchedules };
      const teacherScheduleUnfixedSubjectIds = current.selection.teacherScheduleUnfixedSubjectIds.filter(id => id !== subjectId);
      const teacherAccessRequirements = { ...current.selection.teacherAccessRequirements };
      const teacherHomeworkPolicy = { ...current.selection.teacherHomeworkPolicy };
      const teacherHomeworkRequiredBeforeNextLecture = { ...current.selection.teacherHomeworkRequiredBeforeNextLecture };
      const teacherPreLectureExamRequired = { ...current.selection.teacherPreLectureExamRequired };
      delete teacherFrontiers[subjectId];
      delete customTeacherNames[subjectId];
      delete customTeacherProfiles[subjectId];
      delete courseModes[subjectId];
      delete teacherSchedules[subjectId];
      delete teacherAccessRequirements[subjectId];
      delete teacherHomeworkPolicy[subjectId];
      delete teacherHomeworkRequiredBeforeNextLecture[subjectId];
      delete teacherPreLectureExamRequired[subjectId];
      if (teacherId && teacherId !== SKIP_TEACHER) teacherSelections[subjectId] = teacherId;
      else delete teacherSelections[subjectId];
      if (teacher?.suggestedDefaultSchedule?.length) {
        teacherSchedules[subjectId] = teacher.suggestedDefaultSchedule.map(slot => ({ ...slot }));
      }
      return {
        ...current,
        teacherSelections,
        selection: {
          ...current.selection,
          teacherChoices,
          teacherFrontiers,
          customTeacherNames,
          customTeacherProfiles,
          courseModes,
          teacherSchedules,
          teacherScheduleUnfixedSubjectIds,
          teacherAccessRequirements,
          teacherHomeworkPolicy,
          teacherHomeworkRequiredBeforeNextLecture,
          teacherPreLectureExamRequired,
        },
      };
    });
  };

  const steps: readonly string[] = ONBOARDING_AR.steps;
  const lockupSrc = theme === "dark" ? "/brand/lockup-dark.webp" : "/brand/lockup-light.webp";

  return (
    <ScreenFrame accent="signal">
      <div className={styles.shell} dir="rtl">
        <header className={styles.topBar}>
          <a href="/welcome" className={styles.logoWrap} aria-label="SIE">
            <img src={lockupSrc} alt="SIE" className={styles.lockup} />
          </a>
          <div className={styles.topActions}>
            <span>{ONBOARDING_AR.header}</span>
            <IconButton aria-label={theme === "dark" ? ONBOARDING_AR.theme.light : ONBOARDING_AR.theme.dark} onClick={toggleTheme}>
              <span aria-hidden="true">{theme === "dark" ? "☼" : "◐"}</span>
            </IconButton>
          </div>
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.heading}>
            <p className={styles.eyebrow}>SIE / STUDENT PROFILE</p>
            <h1>{ONBOARDING_AR.title}</h1>
            <p>{ONBOARDING_AR.description}</p>
          </section>

          <section className={styles.wizard} aria-busy={loading}>
            <div className={styles.progressHeader}>
              <div>
                <span className={styles.stepCounter}>{ONBOARDING_AR.progress.stepCounter(step + 1)}</span>
                <h2>{steps[step]}</h2>
              </div>
              <span className={styles.progressPercent}>{Math.round(((step + 1) / 6) * 100)}%</span>
            </div>
            <div className={styles.progressTrack}><span style={{ width: ((step + 1) / 6) * 100 + "%" }} /></div>

            {loading ? (
              <div className={styles.loading}><LoaderCircle size={22} /> {ONBOARDING_AR.loading}</div>
            ) : (
              <div className={styles.stepBody}>
                {step === 0 && (
                  <div className={styles.fieldGrid}>
                    <label className={styles.field}>
                      <span>{ONBOARDING_AR.identity.name}</span>
                      <input autoComplete="name" value={profile.studentName} maxLength={120} onChange={event => updateProfile({ studentName: event.target.value })} placeholder={ONBOARDING_AR.identity.namePlaceholder} />
                    </label>
                    <label className={styles.field}>
                      <span>{ONBOARDING_AR.identity.phone}</span>
                      <input type="tel" inputMode="tel" autoComplete="tel" value={profile.phone} onChange={event => updateProfile({ phone: event.target.value })} placeholder={ONBOARDING_AR.identity.phonePlaceholder} />
                      {profile.phone && !validPhone && <small className={styles.errorText}>{ONBOARDING_AR.identity.phoneError}</small>}
                    </label>
                    <label className={styles.field}>
                      <span>{ONBOARDING_AR.identity.age}</span>
                      <input type="number" min={5} max={100} step={1} value={profile.age || ""} onChange={event => updateProfile({ age: Number(event.target.value) || 0 })} placeholder={ONBOARDING_AR.identity.agePlaceholder} />
                    </label>
                    <p className={styles.fieldHint}>{ONBOARDING_AR.identity.phoneHint}</p>
                  </div>
                )}

                {step === 1 && (
                  <div className={styles.choiceGrid}>
                    {SIE_SYSTEMS.map(item => (
                      <button key={item.systemId} type="button" aria-pressed={systemId === item.systemId} className={systemId === item.systemId ? styles.choiceSelected : styles.choice} onClick={() => setSystem(item.systemId)}>
                        <GraduationCap size={22} />
                        <strong>{item.nameAr}</strong>
                        <span>{item.description}</span>
                        <small>{item.verificationNote}</small>
                      </button>
                    ))}
                  </div>
                )}

                {step === 2 && (
                  <div className={styles.choiceGrid}>
                    {gradeYears.map(year => (
                      <button key={year} type="button" aria-pressed={selection.gradeYear === year} className={selection.gradeYear === year ? styles.choiceSelected : styles.choice} onClick={() => {
                        updateSelection({ gradeYear: year, trackId: "", electiveSubjectId: "" });
                        updateProfile({ gradeYear: year, track: "" });
                      }}>
                        <GraduationCap size={22} />
                        <strong>{year}</strong>
                        <span>{ONBOARDING_AR.year.availableHint}</span>
                      </button>
                    ))}
                    {!gradeYears.length && <p className={styles.emptyNote}>{ONBOARDING_AR.year.empty}</p>}
                  </div>
                )}

                {step === 3 && (
                  <div className={styles.choiceGrid}>
                    {tracks.filter(item => item.gradeYear === selection.gradeYear).map(item => (
                      <button key={item.trackId} type="button" aria-pressed={selection.trackId === item.trackId} className={selection.trackId === item.trackId ? styles.choiceSelected : styles.choice} onClick={() => setTrack(item.trackId)}>
                        <GraduationCap size={22} />
                        <strong>{item.nameAr}</strong>
                        <span>{item.note || ONBOARDING_AR.track.fallback}</span>
                      </button>
                    ))}
                  </div>
                )}

                {step === 4 && track && (
                  <div className={styles.subjects}>
                    <p className={styles.contextLine}>{SIE_SYSTEMS.find(item => item.systemId === systemId)?.nameAr} · {track.nameAr}</p>
                    {track.fixedSubjectIds ? (
                      <div className={styles.subjectGrid}>
                        {fixedSubjects.map(subject => <div key={subject.subjectId} className={styles.subjectCard}><strong>{subject.nameAr}</strong><small>{subject.curriculumAvailable ? ONBOARDING_AR.subjects.available : ONBOARDING_AR.subjects.pending}</small></div>)}
                      </div>
                    ) : (
                      <>
                        <div className={styles.subjectGrid}>
                          {track.requiredSubjectIds.map(id => {
                            const subject = getSIESubject(id);
                            return subject ? <div key={id} className={styles.subjectCard}><Check size={16} /><strong>{subject.nameAr}</strong><small>{ONBOARDING_AR.subjects.core}</small></div> : null;
                          })}
                        </div>
                        {electiveOptions.length > 0 && (
                          <div className={styles.elective}>
                            <h3>{electiveOptions.length === 1 ? ONBOARDING_AR.subjects.electiveRequired : ONBOARDING_AR.subjects.electiveChoose}</h3>
                            <div className={styles.choiceGrid}>
                              {electiveOptions.map(subject => (
                                <button key={subject.subjectId} type="button" aria-pressed={selection.electiveSubjectId === subject.subjectId} className={selection.electiveSubjectId === subject.subjectId ? styles.choiceSelected : styles.choice} onClick={() => updateSelection({ electiveSubjectId: subject.subjectId })}>
                                  <strong>{subject.nameAr}</strong>
                                  <span>{subject.note || (subject.curriculumAvailable ? ONBOARDING_AR.subjects.availableHint : ONBOARDING_AR.subjects.pendingHint)}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                    {track.note && <p className={styles.fieldHint}>{track.note}</p>}
                  </div>
                )}

                {step === 5 && (
                  <div className={styles.teacherSetup}>
                    <p className={styles.fieldHint}>{ONBOARDING_AR.teacher.intro}</p>
                    {selectedSubjects.map((subject, subjectIndex) => {
                      const id = subject.subjectId;
                      const teachers = getSIETeachersForSubject(id, systemId as SIESystemId);
                      const teacherId = selection.teacherChoices[id] ?? "";
                      const selectedTeacher = teacherId && teacherId !== SKIP_TEACHER ? teachers.find(item => item.teacherId === teacherId) : undefined;
                      const checkpoints = selectedTeacher ? getSIECheckpointChoicesForTeacher(selectedTeacher.teacherId) : [];
                      const schedule = selection.teacherSchedules[id] ?? [];
                      return (
                        <article key={id} className={styles.subjectSetupCard}>
                          <div className={styles.subjectSetupHeader}>
                            <span>{ONBOARDING_AR.progress.subjectCounter(subjectIndex + 1, selectedSubjects.length)}</span>
                            <h3>{subject.nameAr}</h3>
                          </div>
                          <div className={styles.fieldGrid}>
                            <label className={styles.field}>
                              <span>{ONBOARDING_AR.teacher.label}</span>
                              <select value={teacherId} onChange={event => setTeacher(id, event.target.value)}>
                                <option value="">{ONBOARDING_AR.teacher.choose}</option>
                                {teachers.map(teacher => <option key={teacher.teacherId} value={teacher.teacherId}>{teacher.nameAr}{teacher.brandName && teacher.brandName !== teacher.nameAr ? " · " + teacher.brandName : ""}</option>)}
                                <option value={SKIP_TEACHER}>{ONBOARDING_AR.teacher.skip}</option>
                              </select>
                            </label>
                            <label className={styles.field}>
                              <span>{ONBOARDING_AR.teacher.customLabel}</span>
                              <input value={selection.customTeacherNames[id] ?? ""} onChange={event => {
                                if (event.target.value.trim()) {
                                  setTeacher(id, SKIP_TEACHER);
                                  updateSubjectMap("customTeacherNames", id, event.target.value);
                                } else {
                                  updateSubjectMap("customTeacherNames", id, "");
                                }
                              }} placeholder={ONBOARDING_AR.teacher.customPlaceholder} />
                            </label>
                            {selectedTeacher && (
                              <label className={styles.field}>
                                <span>{ONBOARDING_AR.teacher.frontierLabel}</span>
                                <select value={selection.teacherFrontiers[id] ?? ""} onChange={event => updateSubjectMap("teacherFrontiers", id, event.target.value)}>
                                  <option value="">{ONBOARDING_AR.teacher.frontierNone}</option>
                                  <option value="__NOT_STARTED__">{ONBOARDING_AR.teacher.frontierNotStarted}</option>
                                  <option value="__UNKNOWN__">{ONBOARDING_AR.teacher.frontierUnknown}</option>
                                  <option value="__DEFERRED__">{ONBOARDING_AR.teacher.frontierLater}</option>
                                  {checkpoints.map(item => <option key={item.nodeId} value={item.nodeId}>{item.title}</option>)}
                                </select>
                              </label>
                            )}
                          </div>

                          <div className={styles.field}>
                            <span>{ONBOARDING_AR.teacher.method}</span>
                            <div className={styles.methodGrid}>
                              {(["center", "online"] as const).map(mode => (
                                <button key={mode} type="button" aria-pressed={selection.courseModes[id] === mode} className={selection.courseModes[id] === mode ? styles.methodSelected : styles.method} onClick={() => updateSubjectMap("courseModes", id, mode)}>
                                  <strong>{mode === "center" ? ONBOARDING_AR.teacher.center : ONBOARDING_AR.teacher.online}</strong>
                                  <small>{mode === "center" ? ONBOARDING_AR.teacher.centerHint : ONBOARDING_AR.teacher.onlineHint}</small>
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className={styles.schedule}>
                            <div className={styles.scheduleHeading}>
                              <div><h4>{ONBOARDING_AR.teacher.scheduleTitle}</h4><p>{ONBOARDING_AR.teacher.scheduleHint}</p></div>
                              <Clock3 size={19} />
                            </div>
                            <label className={styles.unfixed}>
                              <input type="checkbox" checked={selection.teacherScheduleUnfixedSubjectIds.includes(id)} onChange={event => {
                                const ids = new Set(selection.teacherScheduleUnfixedSubjectIds);
                                if (event.target.checked) ids.add(id); else ids.delete(id);
                                updateSelection({ teacherScheduleUnfixedSubjectIds: [...ids] });
                                if (event.target.checked) updateSubjectMap("teacherSchedules", id, []);
                              }} />
                              <span><b>{ONBOARDING_AR.teacher.unfixed}</b><small>{ONBOARDING_AR.teacher.unfixedHint}</small></span>
                            </label>
                            {!selection.teacherScheduleUnfixedSubjectIds.includes(id) && (
                              <>
                                {schedule.map((slot, index) => (
                                  <div key={index} className={styles.scheduleRow}>
                                    <label className={styles.field}>
                                      <span>{ONBOARDING_AR.teacher.day}</span>
                                      <select value={slot.dayOfWeek} onChange={event => updateSchedule(id, index, { dayOfWeek: Number(event.target.value) })}>
                                        {DAYS.map((day, dayIndex) => <option key={dayIndex} value={dayIndex}>{day}</option>)}
                                      </select>
                                    </label>
                                    <label className={styles.field}>
                                      <span>{ONBOARDING_AR.teacher.startTime}</span>
                                      <input type="time" value={slot.startTime} onChange={event => updateSchedule(id, index, { startTime: event.target.value })} />
                                    </label>
                                    <button type="button" className={styles.iconAction} aria-label={ONBOARDING_AR.teacher.deleteSchedule} onClick={() => updateSubjectMap("teacherSchedules", id, schedule.filter((_, slotIndex) => slotIndex !== index))}><Trash2 size={17} /></button>
                                  </div>
                                ))}
                                <Button type="button" variant="secondary" onClick={() => updateSubjectMap("teacherSchedules", id, [...schedule, { dayOfWeek: 0, startTime: "18:00" }])} disabled={schedule.length >= 14}>
                                  <Plus size={16} /> {ONBOARDING_AR.teacher.addSchedule}
                                </Button>
                              </>
                            )}
                          </div>

                          <div className={styles.preferences}>
                            <h4>{ONBOARDING_AR.teacher.preferencesTitle}</h4>
                            <label className={styles.field}>
                              <span>{ONBOARDING_AR.teacher.access}</span>
                              <select value={selection.teacherAccessRequirements[id] ?? "unknown"} onChange={event => updateSubjectMap("teacherAccessRequirements", id, event.target.value as LegacyTeacherAccessRequirement)}>
                                {ACCESS_VALUES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                              </select>
                            </label>
                            {([
                              ["teacherHomeworkPolicy", ONBOARDING_AR.teacher.homeworkPolicy],
                              ["teacherHomeworkRequiredBeforeNextLecture", ONBOARDING_AR.teacher.homeworkBeforeNext],
                              ["teacherPreLectureExamRequired", ONBOARDING_AR.teacher.preLectureExam],
                            ] as const).map(([key, label]) => (
                              <label key={key} className={styles.field}>
                                <span>{label}</span>
                                <select value={(selection[key] as unknown as Record<string, string>)[id] ?? "unknown"} onChange={event => updateSubjectMap(key, id, event.target.value as LegacyTeacherRequirementState)}>
                                  {REQUIREMENT_VALUES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                                </select>
                              </label>
                            ))}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {saveError && <p className={styles.saveError} role="alert">{saveError}</p>}
            <footer className={styles.footer}>
              <span className={styles.saveState}>{saving ? ONBOARDING_AR.state.saving : loaded ? ONBOARDING_AR.state.saved : ""}</span>
              <div className={styles.footerActions}>
                <Button type="button" variant="quiet" onClick={moveBack} disabled={loading || saving}>
                  <ArrowRight size={17} /> {ONBOARDING_AR.actions.back}
                </Button>
                <Button type="button" onClick={moveNext} disabled={loading || saving || !stepValid}>
                  {saving ? <LoaderCircle size={17} className={styles.spinner} /> : step === 5 ? <Check size={17} /> : null}
                  {step === 5 ? ONBOARDING_AR.actions.finish : ONBOARDING_AR.actions.next}
                  {step < 5 && <ArrowLeft size={17} />}
                </Button>
              </div>
            </footer>
          </section>
          <p className={styles.privacyNote}>{ONBOARDING_AR.privacyNote}</p>
        </main>
      </div>
    </ScreenFrame>
  );
}

export default OnboardingScreen;
