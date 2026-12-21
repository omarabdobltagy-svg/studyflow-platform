import { isOwnedByCurrentAccount, ownerStamp } from "../../core/deviceOwner";
import { arDigits } from "../../copy/ar";
import { g, getGender, setGender, useGender } from "../../copy/gender";
import { readPlanDraft } from "../onboard/usePlanDraft";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, ArrowLeft, Check, GraduationCap, CalendarDays, Phone } from "lucide-react";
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
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { DataSurface } from "./DataSurface";
import { journeyLabel } from "../start/steps";
import { MehwarLockup } from "../../design/MehwarLockup";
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

const DAY_NAMES = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"] as const;
const MONTH_NAMES = [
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
] as const;

const PHONE_RE = /^01[0125]\d{8}$/;

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => {
  const value = String(index).padStart(2, "0");
  return { value, label: value };
});
const MINUTE_OPTIONS = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((value) => ({
  value,
  label: value,
}));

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
  guardianPhone: string;
  birthYear: string;
  birthMonth: string;
  birthDay: string;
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
  guardianPhone: "",
  birthYear: "",
  birthMonth: "",
  birthDay: "",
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
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft> & { owner?: string | null };
    /* His answers, not the last student's: a phone that keeps a draft from
       somebody else must not open this wizard on it. No stamp = an older
       build's draft, which belongs to nobody. */
    if (!isOwnedByCurrentAccount(parsed.owner)) {
      localStorage.removeItem(DRAFT_KEY);
      return emptyDraft;
    }
    return { ...emptyDraft, ...parsed };
  } catch {
    return emptyDraft;
  }
}

function birthYears(): number[] {
  const now = new Date();
  const years: number[] = [];
  for (let year = now.getFullYear() - 8; year >= now.getFullYear() - 60; year -= 1) years.push(year);
  return years;
}

function daysInMonth(year: number, month: number): number {
  if (!year || !month) return 31;
  return new Date(year, month, 0).getDate();
}

function computeAge(year: number, month: number, day: number): number | null {
  if (!year || !month || !day) return null;
  const today = new Date();
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

function isoDate(year: string, month: string, day: string): string | null {
  if (!year || !month || !day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type WheelProps = {
  label: string;
  values: Array<{ value: string; label: string }>;
  selected: string;
  onSelect: (value: string) => void;
};

function Wheel({ label, values, selected, onSelect }: WheelProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const settleRef = useRef<number | null>(null);
  // A wheel that commits whatever sits in the middle on mount tells a first-time
  // student they already chose a value. Nothing is selected until they touch it.
  const touchedRef = useRef(false);

  function handleScroll() {
    const list = listRef.current;
    if (!list || !touchedRef.current) return;
    if (settleRef.current) window.clearTimeout(settleRef.current);
    settleRef.current = window.setTimeout(() => {
      const items = Array.from(list.querySelectorAll<HTMLElement>("[data-value]"));
      if (items.length === 0) return;
      const listRect = list.getBoundingClientRect();
      const center = listRect.top + listRect.height / 2;
      let best = items[0];
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const item of items) {
        const rect = item.getBoundingClientRect();
        const distance = Math.abs(rect.top + rect.height / 2 - center);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = item;
        }
      }
      const value = best.dataset.value ?? "";
      if (value && value !== selected) onSelect(value);
      if (!prefersReducedMotion()) {
        const targetRect = best.getBoundingClientRect();
        const delta = targetRect.top - listRect.top - (list.clientHeight - targetRect.height) / 2;
        gsap.to(list, { scrollTop: list.scrollTop + delta, duration: 0.32, ease: "power3.out" });
      }
    }, 120);
  }

  useEffect(() => {
    const list = listRef.current;
    if (!list || !selected) return;
    const item = list.querySelector<HTMLElement>(`[data-value="${selected}"]`);
    if (item) item.scrollIntoView({ block: "center", inline: "nearest" });
  }, [selected]);

  return (
    <div className={styles.wheel}>
      <span className={styles.wheelLabel}>{label}</span>
      <div
        className={styles.wheelList}
        ref={listRef}
        role="group"
        aria-label={label}
        onScroll={handleScroll}
        onPointerDown={() => {
          touchedRef.current = true;
        }}
        onKeyDown={() => {
          touchedRef.current = true;
        }}
        onWheel={() => {
          touchedRef.current = true;
        }}
      >
        {values.map((entry) => (
          <button
            key={entry.value}
            type="button"
            data-value={entry.value}
            className={[styles.wheelItem, entry.value === selected ? styles.wheelItemActive : ""].join(" ")}
            onClick={() => onSelect(entry.value)}
            aria-pressed={entry.value === selected}
          >
            {arDigits(entry.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function OnboardingWizard() {
  const [, navigate] = useLocation();
  useGender();
  /* الجنس اختير في الترحيب قبل الشاشة دي؛ بنقراه من التخزين عشان فتح الشاشة
     على طول (لينك مباشر أو تحديث الصفحة) ما يرجّعش النصوص لصيغة واحدة. */
  useEffect(() => {
    setGender(readPlanDraft().gender);
  }, []);
  const rootRef = useRef<HTMLDivElement>(null);
  const stepBodyRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const directionRef = useRef(1);
  // One key per save attempt: a retry after a lost response must dedupe on the
  // server instead of replanning and writing a second change-log entry.
  const saveKeyRef = useRef<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OnboardingDraft>(() => readDraft());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useScreenEntrance(rootRef, "onboarding");

  // Step transition: content slides in from the direction of travel. No opacity 0 start,
  // so the screen is never blank if the animation is interrupted.
  useEffect(() => {
    const el = stepBodyRef.current;
    if (!el || prefersReducedMotion()) return;
    const from = directionRef.current > 0 ? -26 : 26;
    const tween = gsap.fromTo(
      el,
      { x: from, opacity: 0.55 },
      { x: 0, opacity: 1, duration: 0.42, ease: "power3.out", clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
    };
  }, [step]);

  // Completion screen arrival: deliberate, and skipped entirely under reduced motion.
  useEffect(() => {
    const el = doneRef.current;
    if (!el || !saved || prefersReducedMotion()) return;
    const children = Array.from(el.children);
    const tl = gsap.timeline();
    tl.fromTo(el, { y: 18, scale: 0.985 }, { y: 0, scale: 1, duration: 0.5, ease: "power3.out" });
    tl.fromTo(children, { y: 10 }, { y: 0, duration: 0.4, stagger: 0.07, ease: "power2.out" }, "-=0.25");
    return () => {
      tl.kill();
    };
  }, [saved]);

  // Press feedback on every tappable control inside the wizard.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("button, ." + styles.wheelItem));
    const cleanups: Array<() => void> = [];
    for (const el of targets) {
      const down = () => gsap.to(el, { scale: 0.965, duration: 0.12, ease: "power2.out", overwrite: true });
      const up = () => gsap.to(el, { scale: 1, duration: 0.22, ease: "back.out(2.2)", overwrite: true });
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointerleave", up);
      el.addEventListener("pointercancel", up);
      cleanups.push(() => {
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointerleave", up);
        el.removeEventListener("pointercancel", up);
      });
    }
    return () => cleanups.forEach((fn) => fn());
  }, [step, saved]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, owner: ownerStamp() }));
    } catch {
      /* storage full or blocked */
    }
  }, [draft]);

  const tracks = useMemo(() => (draft.systemId ? getSIETracks(draft.systemId) : []), [draft.systemId]);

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

  const years = useMemo(birthYears, []);
  const monthOptions = useMemo(
    () => MONTH_NAMES.map((name, index) => ({ value: String(index + 1), label: name })),
    [],
  );
  const dayCount = daysInMonth(Number(draft.birthYear), Number(draft.birthMonth));
  const dayOptions = useMemo(
    () => Array.from({ length: dayCount }, (_, index) => ({ value: String(index + 1), label: String(index + 1) })),
    [dayCount],
  );
  const age = computeAge(Number(draft.birthYear), Number(draft.birthMonth), Number(draft.birthDay));

  function patch(next: Partial<OnboardingDraft>) {
    // A real edit is a new attempt; a retry of the same attempt keeps its key.
    saveKeyRef.current = null;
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

  // A step that offers exactly one option is not a choice: select it so the
  // student is not blocked until they tap the only card on the screen.
  useEffect(() => {
    if (step !== 3 || draft.trackId) return;
    const options = tracks.filter((item) => item.gradeYear === draft.gradeYear);
    if (options.length === 1) chooseTrack(options[0].trackId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, draft.gradeYear, draft.trackId, tracks]);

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
        ...draft.subjectIds.filter((id) =>
          alreadyChosen ? id !== subjectId : !groupIds.includes(id) || id === subjectId,
        ),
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
      if (!draft.studentName.trim()) return g("wizard.issue.name");
      if (!PHONE_RE.test(draft.phone.trim())) return "رقم الموبايل لازم يكون رقم مصري صحيح (11 رقم يبدأ بـ 01).";
      if (!PHONE_RE.test(draft.guardianPhone.trim())) {
        return "رقم ولي الأمر لازم يكون رقم مصري صحيح (11 رقم يبدأ بـ 01).";
      }
      if (!draft.birthYear || !draft.birthMonth || !draft.birthDay) return g("wizard.issue.birth");
      if (age === null) return "تاريخ الميلاد غير صحيح.";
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
        if (!setup.teacherId && !setup.customTeacher.trim()) return g("wizard.issue.teacher", null, { subject: subject.nameAr });
        if (!setup.mode) return g("wizard.issue.mode", null, { subject: subject.nameAr });
        if (!setup.unfixed && (!setup.lectureDay || !setup.lectureTime)) {
          return g("wizard.issue.schedule", null, { subject: subject.nameAr });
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
    directionRef.current = 1;
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    if (step === 0) {
      navigate("/welcome");
      return;
    }
    directionRef.current = -1;
    setStep((current) => Math.max(current - 1, 0));
  }

  async function finish() {
    const problem = stepError(5);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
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
      version: 2,
      guest: true,
      savedAt: new Date().toISOString(),
      studentName: draft.studentName.trim(),
      phone: draft.phone.trim(),
      gender: getGender(),
      guardianPhone: draft.guardianPhone.trim(),
      dateOfBirth: isoDate(draft.birthYear, draft.birthMonth, draft.birthDay),
      age,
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

    try {
      const res = await fetch("/api/core/onboarding", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile,
          idempotencyKey:
            saveKeyRef.current ??
            (saveKeyRef.current = `onb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error((payload as { error?: string }).error || "تعذر حفظ الملف على السيرفر.");
      }
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, owner: ownerStamp() }));
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* local mirror is best-effort */
      }
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ الملف على السيرفر. جرب تاني.");
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <div className={styles.shell} dir="rtl">
        <div className={styles.doneCard} role="status" ref={doneRef}>
          <span className={styles.doneIcon}>
            <Check size={22} strokeWidth={2.2} />
          </span>
          <h1 className={styles.doneTitle}>ملفك الدراسي اتسجل</h1>
          <p className={styles.doneText}>
            {g("wizard.done_body")}
          </p>
          <Button variant="editorialCta" onClick={() => navigate("/")}>
            {g("wizard.open_plan")}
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
        <MehwarLockup size="sm" compactMobile />
        <div className={styles.headerMeta}>
          {/* الرحلة خمس خطوات، ودي الخامسة: الرقم من عدّاد الرحلة الواحد،
              والعدّاد الداخلي بقى «جزء» مش «خطوة» عشان ميقولش ٦ خطوات. */}
          <span className={styles.headerKicker}>{journeyLabel("settings")}</span>
          <span className={styles.headerStep}>
            جزء {arDigits(step + 1)} من {arDigits(STEPS.length)}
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
            style={{ transform: index === step ? "scaleY(2.4)" : undefined }}
          />
        ))}
      </div>

      <div ref={rootRef} className={styles.body}>
        <div ref={stepBodyRef} className={styles.stepBody}>
        <h1 className={styles.stepTitle}>{STEPS[step]}</h1>

        {step === 0 && (
          <DataSurface
            draft={draft}
            patch={patch}
            age={age}
            years={years}
            monthOptions={monthOptions}
            dayOptions={dayOptions}
          />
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
              </button>
            ))}
          </section>
        )}

        {step === 2 && (
          <section className={styles.optionGrid}>
            {gradeYears.length === 0 && (
              <p className={styles.empty}>{g("wizard.empty.system")}</p>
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
                    <span className={styles.fieldLabel}>المادة الاختيارية</span>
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
            {trackSubjects.length === 0 && <p className={styles.empty}>{g("wizard.empty.track")}</p>}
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
            {selectedSubjects.length === 0 && <p className={styles.empty}>{g("wizard.empty.subjects")}</p>}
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
                    <div className={styles.choiceList} role="radiogroup" aria-label={`مدرس ${subject.nameAr}`}>
                      {teachers.length === 0 && (
                        <span className={styles.fieldHint}>
                          {g("wizard.custom_teacher")}
                        </span>
                      )}
                      {teachers.map((teacher) => {
                        const active = setup.teacherId === teacher.teacherId;
                        return (
                          <button
                            key={teacher.teacherId}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={[styles.choiceCard, active ? styles.choiceCardActive : ""].join(" ")}
                            onClick={() => updateSetup(subject.subjectId, { teacherId: teacher.teacherId })}
                          >
                            <span className={styles.choiceMark} aria-hidden="true">
                              {active ? <Check size={15} strokeWidth={3} /> : null}
                            </span>
                            <span className={styles.choiceBody}>
                              <span className={styles.choiceTitle}>{teacher.nameAr}</span>
                              {teacher.brandName && teacher.brandName !== teacher.nameAr ? (
                                <span className={styles.choiceMeta}>{teacher.brandName}</span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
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
                    <div className={styles.choiceGrid} role="radiogroup" aria-label={`طريقة متابعة ${subject.nameAr}`}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={setup.mode === "center"}
                        className={[styles.choiceTile, setup.mode === "center" ? styles.choiceCardActive : ""].join(" ")}
                        onClick={() => updateSetup(subject.subjectId, { mode: "center" })}
                      >
                        <GraduationCap size={18} strokeWidth={1.8} aria-hidden="true" />
                        <span className={styles.choiceTileLabel}>سنتر / حضور</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={setup.mode === "online"}
                        className={[styles.choiceTile, setup.mode === "online" ? styles.choiceCardActive : ""].join(" ")}
                        onClick={() => updateSetup(subject.subjectId, { mode: "online" })}
                      >
                        <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
                        <span className={styles.choiceTileLabel}>أونلاين</span>
                      </button>
                    </div>
                  </div>

                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>يوم المحاضرة</span>
                    <div className={styles.dayGrid} role="radiogroup" aria-label={`يوم محاضرة ${subject.nameAr}`}>
                      {DAY_NAMES.map((day, index) => (
                        <button
                          key={day}
                          type="button"
                          role="radio"
                          aria-checked={setup.lectureDay === String(index)}
                          disabled={setup.unfixed}
                          className={[styles.dayTile, setup.lectureDay === String(index) ? styles.choiceCardActive : ""].join(" ")}
                          onClick={() => updateSetup(subject.subjectId, { lectureDay: String(index) })}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>ميعاد المحاضرة</span>
                    <div className={[styles.timeWheels, setup.unfixed ? styles.timeDisabled : ""].join(" ")}>
                      <Wheel
                        label="الساعة"
                        values={HOUR_OPTIONS}
                        selected={setup.lectureTime ? setup.lectureTime.split(":")[0] : ""}
                        onSelect={(value) =>
                          updateSetup(subject.subjectId, {
                            lectureTime: `${value}:${setup.lectureTime ? setup.lectureTime.split(":")[1] : "00"}`,
                          })
                        }
                      />
                      <Wheel
                        label="الدقيقة"
                        values={MINUTE_OPTIONS}
                        selected={setup.lectureTime ? setup.lectureTime.split(":")[1] : ""}
                        onSelect={(value) =>
                          updateSetup(subject.subjectId, {
                            lectureTime: `${setup.lectureTime ? setup.lectureTime.split(":")[0] : "12"}:${value}`,
                          })
                        }
                      />
                    </div>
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
      </div>

      <footer className={styles.footer}>
        <Button variant="editorialCta" onClick={step === STEPS.length - 1 ? finish : goNext} loading={saving}>
          {step === STEPS.length - 1 ? g("wizard.save") : "التالي"}
          {step === STEPS.length - 1 ? <Check size={18} strokeWidth={2} /> : <ArrowLeft size={18} strokeWidth={1.8} />}
        </Button>
      </footer>
    </div>
  );
}

export default OnboardingWizard;
