import DashboardLayout from "@/components/DashboardLayout";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { mergeSuggestedTeacherScheduleSlots } from "@/lib/teacher-sessions";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  SIE_CATALOG_META,
  SIE_SYSTEMS,
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointProgressOptions,
  getSIEElectiveGroups,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIESubjectsForTrack,
  getSIETeacher,
  getSIETeachersForSubject,
  getSIETrack,
  getSIETracks,
  type SIESystemId,
} from "@shared/sie-catalog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CircleHelp,
  Clock3,
  GraduationCap,
  Loader2,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocation, type RouteComponentProps } from "wouter";

type TeacherChoiceMap = Record<string, string>;
type TeacherScheduleSlot = { dayOfWeek: number; startTime: string };
type TeacherScheduleMap = Record<string, TeacherScheduleSlot[]>;

type CustomTeacherProfile = {
  nameAr: string;
  brandName: string;
  sourceUrl: string;
  availableModes: Array<"center" | "online">;
  confidence: "low" | "medium" | "high";
  evidence: Array<{ title: string; url: string; source: string }>;
  notes?: string;
};
type TeacherRequirementState = "yes" | "no" | "varies" | "unknown";

const WEEK_DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

type FormState = {
  studentName: string;
  phone: string;
  systemId: SIESystemId | "";
  gradeYear: string;
  trackId: string;
  electiveSubjectId: string;
  teacherSelections: TeacherChoiceMap;
  checkpointSelections: Record<string, string>;
  courseModes: Record<string, "center" | "online">;
  customTeacherNames: Record<string, string>;
  customTeacherProfiles: Record<string, CustomTeacherProfile>;
  teacherSchedules: TeacherScheduleMap;
  teacherScheduleUnfixed: Record<string, boolean>;
  teacherAccessRequirements: Record<
    string,
    "homework_and_exam" | "homework_only" | "exam_only" | "none" | "unknown"
  >;
  teacherHomeworkPolicy: Record<string, TeacherRequirementState>;
  teacherHomeworkRequiredBeforeNextLecture: Record<string, TeacherRequirementState>;
  teacherPreLectureExamRequired: Record<string, TeacherRequirementState>;
};

function withoutSubject<T>(map: Record<string, T>, subjectId: string): Record<string, T> {
  const { [subjectId]: _removed, ...remaining } = map;
  return remaining;
}

function resetTeacherSpecificChoices(current: FormState, subjectId: string): FormState {
  return {
    ...current,
    checkpointSelections: withoutSubject(current.checkpointSelections, subjectId),
    customTeacherProfiles: withoutSubject(current.customTeacherProfiles, subjectId),
    courseModes: withoutSubject(current.courseModes, subjectId),
    teacherSchedules: withoutSubject(current.teacherSchedules, subjectId),
    teacherScheduleUnfixed: withoutSubject(current.teacherScheduleUnfixed, subjectId),
    teacherAccessRequirements: withoutSubject(current.teacherAccessRequirements, subjectId),
    teacherHomeworkPolicy: withoutSubject(current.teacherHomeworkPolicy, subjectId),
    teacherHomeworkRequiredBeforeNextLecture: withoutSubject(
      current.teacherHomeworkRequiredBeforeNextLecture,
      subjectId,
    ),
    teacherPreLectureExamRequired: withoutSubject(
      current.teacherPreLectureExamRequired,
      subjectId,
    ),
  };
}

const steps = [
  "بياناتك",
  "النظام الدراسي",
  "السنة الدراسية",
  "المسار",
  "المواد",
  "المدرس ومواعيد المحاضرات",
];
const SKIP_TEACHER = "__SKIP__";

function normalizeEgyptianPhone(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return "+" + digits;
  if (digits.startsWith("0020")) return "+" + digits.slice(2);
  if (digits.startsWith("20")) return "+" + digits;
  if (digits.startsWith("0")) return "+20" + digits.slice(1);
  return "+" + digits;
}

function isValidPhone(value: string) {
  const normalized = normalizeEgyptianPhone(value);
  return /^\+[1-9]\d{7,14}$/.test(normalized);
}

function displayArabicScheduleTime(value?: string) {
  if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return "غير محدد";
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const hour12 = hour % 12 || 12;
  const period = hour < 12 ? "ص" : "م";
  return (
    hour12.toLocaleString("ar-EG") +
    ":" +
    Number(minuteText).toLocaleString("ar-EG", { minimumIntegerDigits: 2 }) +
    " " +
    period
  );
}

function getScheduleTimeParts(value: string) {
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  return {
    hour: String(hour % 12 || 12).padStart(2, "0"),
    minute: String(Number(minuteText)).padStart(2, "0"),
    period: hour < 12 ? ("am" as const) : ("pm" as const),
  };
}

function buildScheduleTime(hourText: string, minuteText: string, period: "am" | "pm") {
  let hour = Number(hourText) % 12;
  if (period === "pm") hour += 12;
  return String(hour).padStart(2, "0") + ":" + minuteText;
}

export default function Onboarding({
  editMode = false,
}: Partial<RouteComponentProps> & { editMode?: boolean }) {
  const reduceMotion = useReducedMotion();
  const [, setLocation] = useLocation();
  const auth = trpc.auth.me.useQuery(undefined, { retry: false });
  const profile = trpc.studentProfile.get.useQuery(undefined, { enabled: Boolean(auth.data) });
  const utils = trpc.useUtils();
  const [isEditingProfile, setIsEditingProfile] = useState(!editMode);

  const complete = trpc.studentProfile.complete.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.auth.me.invalidate(), utils.studentProfile.get.invalidate()]);
      toast.success(editMode ? "تم تحديث اختيارات ملفك الدراسي." : "اكتمل إعداد حسابك الدراسي.");
      if (editMode) {
        setIsEditingProfile(false);
        setStep(0);
      } else {
        setLocation("/study");
      }
    },
    onError: error => toast.error(error.message || "تعذر حفظ بيانات الحساب."),
  });

  const [step, setStep] = useState(editMode ? 0 : 1);
  const [subjectSetupIndex, setSubjectSetupIndex] = useState(0);
  const [teacherDirectorySearch, setTeacherDirectorySearch] = useState("");
  const [setupCoachDismissed, setSetupCoachDismissed] = useState(false);
  const [form, setForm] = useState<FormState>({
    studentName: "",
    phone: "",
    systemId: "",
    gradeYear: "",
    trackId: "",
    electiveSubjectId: "",
    teacherSelections: {},
    checkpointSelections: {},
    courseModes: {},
    customTeacherNames: {},
    customTeacherProfiles: {},
    teacherSchedules: {},
    teacherScheduleUnfixed: {},
    teacherAccessRequirements: {},
    teacherHomeworkPolicy: {},
    teacherHomeworkRequiredBeforeNextLecture: {},
    teacherPreLectureExamRequired: {},
  });

  useEffect(() => {
    const saved = (profile.data as any)?.selection ?? null;
    const teacherSelections: Record<string, string> = {
      ...((saved?.teacherChoices as Record<string, string> | undefined) ?? {}),
      ...form.teacherSelections,
    };
    const teacherScheduleUnfixed: Record<string, boolean> = {
      ...Object.fromEntries(
        (saved?.teacherScheduleUnfixedSubjectIds ?? []).map((subjectId: string) => [
          subjectId,
          true,
        ]),
      ),
      ...(saved?.teacherScheduleUnfixed ?? {}),
      ...form.teacherScheduleUnfixed,
    };
    const teacherSchedules: TeacherScheduleMap = {
      ...((saved?.teacherSchedules as TeacherScheduleMap | undefined) ?? {}),
      ...form.teacherSchedules,
    };
    for (const [subjectId, teacherId] of Object.entries(teacherSelections)) {
      if (teacherScheduleUnfixed[subjectId]) continue;
      const suggested = getSIETeacher(teacherId)?.suggestedDefaultSchedule ?? [];
      if (suggested.length) {
        teacherSchedules[subjectId] = mergeSuggestedTeacherScheduleSlots(
          teacherSchedules[subjectId],
          suggested,
        );
      }
    }
    setForm(current => ({
      ...current,
      studentName:
        current.studentName || (profile.data as any)?.studentName || auth.data?.name || "",
      phone: current.phone || auth.data?.phone || "",
      systemId: current.systemId || saved?.systemId || "",
      gradeYear:
        current.gradeYear || (profile.data as any)?.gradeYear || saved?.gradeYear || "",
      trackId: current.trackId || saved?.trackId || "",
      electiveSubjectId: current.electiveSubjectId || saved?.electiveSubjectId || "",
      teacherSelections,
      checkpointSelections: {
        ...(saved?.teacherFrontiers ?? {}),
        ...current.checkpointSelections,
      },
      courseModes: { ...(saved?.courseModes ?? {}), ...current.courseModes },
      customTeacherNames: {
        ...(saved?.customTeacherNames ?? {}),
        ...current.customTeacherNames,
      },
      customTeacherProfiles: {
        ...(saved?.customTeacherProfiles ?? {}),
        ...current.customTeacherProfiles,
      },
      teacherSchedules,
      teacherScheduleUnfixed,
      teacherAccessRequirements: {
        ...(saved?.teacherAccessRequirements ?? {}),
        ...current.teacherAccessRequirements,
      },
      teacherHomeworkPolicy: {
        ...(saved?.teacherHomeworkPolicy ?? {}),
        ...current.teacherHomeworkPolicy,
      },
      teacherHomeworkRequiredBeforeNextLecture: {
        ...(saved?.teacherHomeworkRequiredBeforeNextLecture ?? {}),
        ...current.teacherHomeworkRequiredBeforeNextLecture,
      },
      teacherPreLectureExamRequired: {
        ...(saved?.teacherPreLectureExamRequired ?? {}),
        ...current.teacherPreLectureExamRequired,
      },
    }));
  }, [auth.data, profile.data]);

  const hasAccountIdentity = Boolean(
    auth.data?.name?.trim() && isValidPhone(auth.data?.phone ?? ""),
  );
  useEffect(() => {
    if (!editMode && auth.isSuccess) setStep(hasAccountIdentity ? 1 : 0);
  }, [editMode, auth.isSuccess, hasAccountIdentity]);

  const system = SIE_SYSTEMS.find(item => item.systemId === form.systemId);
  const tracks = form.systemId ? getSIETracks(form.systemId) : [];
  const supportedGradeYears = Array.from(new Set(tracks.map(item => item.gradeYear)));
  const track = form.trackId ? getSIETrack(form.trackId) : undefined;
  const electiveGroups = track ? getSIEElectiveGroups(track.trackId) : [];
  const firstElectiveGroup = electiveGroups[0] ?? [];
  const fixedSubjects = track ? getSIESubjectsForTrack(track.trackId) : [];
  const selectedSubjects = useMemo(() => {
    if (!track) return [];
    if (track.fixedSubjectIds) return fixedSubjects;
    const elective = firstElectiveGroup.find(
      item => item.subjectId === form.electiveSubjectId,
    );
    return [
      ...track.requiredSubjectIds
        .map(getSIESubject)
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      ...(elective ? [elective] : []),
    ];
  }, [track, fixedSubjects, firstElectiveGroup, form.electiveSubjectId]);

  const identityStepRequired = editMode || !hasAccountIdentity;
  const activeSteps = identityStepRequired ? steps : steps.slice(1);
  const progressStep = identityStepRequired ? step + 1 : step;
  const activeStepIndex = progressStep - 1;
  const currentSetupSubject = selectedSubjects[subjectSetupIndex] ?? selectedSubjects[0];
  const currentSetupSubjectId = currentSetupSubject?.subjectId ?? "";

  const currentVisibleBranches = useMemo(
    () => (currentSetupSubjectId ? getSIEStudentVisibleBranches(currentSetupSubjectId) : []),
    [currentSetupSubjectId],
  );

  const setupCoachIsNewAccount = !editMode && profile.isSuccess && profile.data == null;
  const setupCoachHasTeacher = Boolean(form.teacherSelections[currentSetupSubjectId]);
  const setupCoachHasMethod = Boolean(form.courseModes[currentSetupSubjectId]);
  const setupCoachHasSchedule = Boolean(
    form.teacherScheduleUnfixed[currentSetupSubjectId] ||
      (form.teacherSchedules[currentSetupSubjectId] ?? []).length > 0,
  );
  const setupCoachStage = !setupCoachHasTeacher
    ? "teacher"
    : !setupCoachHasMethod
      ? "method"
      : !setupCoachHasSchedule
        ? "schedule"
        : "continue";
  const showSetupCoach =
    setupCoachIsNewAccount && !setupCoachDismissed && step === 5 && Boolean(currentSetupSubject);
  useEffect(() => setSetupCoachDismissed(false), [currentSetupSubjectId]);

  const setupTeacherOptions =
    currentSetupSubjectId && form.systemId
      ? getSIETeachersForSubject(currentSetupSubjectId, form.systemId)
      : [];

  const sharedTeacherDirectory = trpc.teacherDirectory.list.useQuery(
    {
      subjectId: currentSetupSubjectId || "__none__",
      systemId: (form.systemId || "EG_BACCALAUREATE") as
        | "EG_BACCALAUREATE"
        | "EG_GENERAL_SECONDARY",
      gradeYear: form.gradeYear || SIE_CATALOG_META.gradeYear,
    },
    {
      enabled: Boolean(currentSetupSubjectId && form.systemId),
      staleTime: 30_000,
    },
  );

  const sharedTeacherOptions = (sharedTeacherDirectory.data ?? []).filter(entry => {
    const normalize = (value: string) =>
      value
        .normalize("NFKC")
        .toLocaleLowerCase("ar-EG")
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/[ً-ٟـ]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    const query = normalize(teacherDirectorySearch);
    const matchesSearch = !query || normalize(entry.nameAr + " " + entry.brandName).includes(query);
    const existsInOfficialList = setupTeacherOptions.some(
      teacher =>
        normalize(teacher.nameAr) === normalize(entry.nameAr) ||
        normalize(teacher.brandName || "") === normalize(entry.brandName),
    );
    return matchesSearch && !existsInOfficialList;
  });

  useEffect(() => setTeacherDirectorySearch(""), [currentSetupSubjectId]);

  const selectedSetupTeacherId =
    form.teacherSelections[currentSetupSubjectId] &&
    form.teacherSelections[currentSetupSubjectId] !== SKIP_TEACHER
      ? form.teacherSelections[currentSetupSubjectId]
      : "";

  const teacherFacts = trpc.teacherDirectory.facts.useQuery(
    {
      teacherId: selectedSetupTeacherId || "__none__",
      subjectId: currentSetupSubjectId || "__none__",
      systemId: (form.systemId || "EG_BACCALAUREATE") as
        | "EG_BACCALAUREATE"
        | "EG_GENERAL_SECONDARY",
      gradeYear: form.gradeYear || SIE_CATALOG_META.gradeYear,
    },
    {
      enabled: Boolean(selectedSetupTeacherId && currentSetupSubjectId && form.systemId),
      refetchInterval: query => (query.state.data?.state === "researching" ? 4_000 : false),
      staleTime: 60_000,
    },
  );

  const discoverTeacher = trpc.teacherDirectory.discover.useMutation({
    onSuccess: async (result, variables) => {
      if (!result.found) {
        toast.error(
          "ملقيناش مصدرًا عامًا كافيًا يحدد المدرس ده. تقدر تحتفظ بالاسم وتختار طريقة متابعتك بنفسك.",
        );
        return;
      }
      const discoveredProfile: CustomTeacherProfile = {
        nameAr: variables.teacherName.trim(),
        brandName: result.brandName || variables.teacherName.trim(),
        sourceUrl: result.sourceUrl,
        availableModes: result.availableModes,
        confidence: result.confidence,
        evidence: result.evidence,
        notes: result.notes,
      };
      setForm(current => ({
        ...current,
        teacherSelections: { ...current.teacherSelections, [variables.subjectId]: SKIP_TEACHER },
        customTeacherNames: {
          ...current.customTeacherNames,
          [variables.subjectId]: discoveredProfile.nameAr,
        },
        customTeacherProfiles: {
          ...current.customTeacherProfiles,
          [variables.subjectId]: discoveredProfile,
        },
        courseModes:
          discoveredProfile.availableModes.length === 1
            ? { ...current.courseModes, [variables.subjectId]: discoveredProfile.availableModes[0] }
            : current.courseModes,
      }));
      await utils.teacherDirectory.list.invalidate({
        subjectId: variables.subjectId,
        systemId: variables.systemId,
        gradeYear: variables.gradeYear,
      });
      toast.success("لقينا مصادر مرتبطة بالمدرس وأضفناه لدليل StudyFlow المشترك.");
    },
    onError: error => toast.error(error.message || "تعذر البحث عن المدرس الآن."),
  });

  const customTeacherProfile = form.customTeacherProfiles[currentSetupSubjectId];
  const researchedModes = customTeacherProfile
    ? customTeacherProfile.confidence === "low"
      ? []
      : customTeacherProfile.availableModes
    : teacherFacts.data?.state === "verified" || teacherFacts.data?.state === "partial"
      ? teacherFacts.data.facts.availableModes
      : [];
  const modeResearchConfirmed = researchedModes.length > 0;

  useEffect(() => {
    const result = teacherFacts.data;
    if (
      !result ||
      result.state === "researching" ||
      result.state === "insufficient_evidence" ||
      result.facts.isStale ||
      !currentSetupSubjectId
    ) {
      return;
    }
    setForm(current => {
      const subjectId = currentSetupSubjectId;
      const next = { ...current };
      if (
        (result.state === "verified" || result.state === "partial") &&
        result.facts.availableModes.length === 1 &&
        current.courseModes[subjectId] !== result.facts.availableModes[0]
      ) {
        next.courseModes = { ...current.courseModes, [subjectId]: result.facts.availableModes[0] };
      }
      const updateWhenUnknown = (
        map: Record<string, TeacherRequirementState>,
        value: TeacherRequirementState,
      ) => (!map[subjectId] || map[subjectId] === "unknown" ? { ...map, [subjectId]: value } : map);
      next.teacherHomeworkPolicy = updateWhenUnknown(
        current.teacherHomeworkPolicy,
        result.facts.homeworkPolicy,
      );
      next.teacherHomeworkRequiredBeforeNextLecture = updateWhenUnknown(
        current.teacherHomeworkRequiredBeforeNextLecture,
        result.facts.homeworkRequiredBeforeNextLecture,
      );
      next.teacherPreLectureExamRequired = updateWhenUnknown(
        current.teacherPreLectureExamRequired,
        result.facts.preLectureExamRequired,
      );
      return next;
    });
  }, [teacherFacts.data, currentSetupSubjectId]);

  useEffect(() => {
    if (step !== 4 || firstElectiveGroup.length !== 1) return;
    const onlyElectiveId = firstElectiveGroup[0].subjectId;
    if (form.electiveSubjectId !== onlyElectiveId) {
      setForm(current => ({ ...current, electiveSubjectId: onlyElectiveId }));
    }
  }, [step, firstElectiveGroup, form.electiveSubjectId]);

  const isIdentityValid =
    form.studentName.trim().length >= 2 &&
    form.studentName.trim().length <= 120 &&
    isValidPhone(form.phone);

  const stepValid =
    step === 0
      ? isIdentityValid
      : step === 1
        ? Boolean(form.systemId)
        : step === 2
          ? Boolean(form.gradeYear && supportedGradeYears.includes(form.gradeYear))
          : step === 3
            ? Boolean(track && track.gradeYear === form.gradeYear)
            : step === 4
              ? Boolean(
                  track &&
                    (track.fixedSubjectIds ||
                      firstElectiveGroup.length === 0 ||
                      firstElectiveGroup.some(item => item.subjectId === form.electiveSubjectId)),
                )
              : Boolean(
                  currentSetupSubject &&
                    form.courseModes[currentSetupSubject.subjectId] &&
                    (form.teacherScheduleUnfixed[currentSetupSubject.subjectId] ||
                      (form.teacherSchedules[currentSetupSubject.subjectId] ?? []).length > 0),
                );

  const next = () => {
    if (!stepValid) {
      if (step === 0) toast.error("اكتب اسمك ورقم هاتف صحيحًا أولًا.");
      else if (step === 1) toast.error("اختر النظام الدراسي.");
      else if (step === 2) toast.error("اختر السنة الدراسية المتاحة للنظام.");
      else if (step === 3) toast.error("اختر المسار أو الشعبة.");
      else if (step === 4) toast.error("اختر المادة التخصصية المطلوبة لمسارك.");
      else if (step === 5) {
        toast.error(
          "أضف موعد محاضرة واحدًا على الأقل لهذه المادة، أو حدّد أن مواعيدها غير ثابتة حاليًا.",
        );
      }
      return;
    }
    if (step === 5) {
      if (subjectSetupIndex < selectedSubjects.length - 1) setSubjectSetupIndex(index => index + 1);
      else save();
      return;
    }
    setStep(current => Math.min(steps.length - 1, current + 1));
  };

  const previous = () => {
    if (step === 5 && subjectSetupIndex > 0) {
      setSubjectSetupIndex(index => Math.max(0, index - 1));
      return;
    }
    setStep(current => Math.max(identityStepRequired ? 0 : 1, current - 1));
  };

  const chooseSystem = (systemId: SIESystemId) => {
    setSubjectSetupIndex(0);
    setForm(current => ({
      ...current,
      systemId,
      gradeYear: "",
      trackId: "",
      electiveSubjectId: "",
      teacherSelections: {},
      checkpointSelections: {},
      courseModes: {},
      customTeacherNames: {},
      teacherSchedules: {},
      teacherScheduleUnfixed: {},
      teacherAccessRequirements: {},
      teacherHomeworkPolicy: {},
      teacherHomeworkRequiredBeforeNextLecture: {},
      teacherPreLectureExamRequired: {},
    }));
  };

  const chooseTrack = (trackId: string) => {
    setSubjectSetupIndex(0);
    setForm(current => ({
      ...current,
      trackId,
      electiveSubjectId: "",
      teacherSelections: {},
      checkpointSelections: {},
      courseModes: {},
      customTeacherNames: {},
      teacherSchedules: {},
      teacherScheduleUnfixed: {},
      teacherAccessRequirements: {},
    }));
  };

  const save = () => {
    if (!track || selectedSubjects.length === 0 || !isIdentityValid) {
      toast.error("راجع بياناتك واختياراتك قبل الحفظ.");
      return;
    }
    const missingCourseMode = selectedSubjects.find(
      subject => !form.courseModes[subject.subjectId],
    );
    if (missingCourseMode) {
      setSubjectSetupIndex(
        selectedSubjects.findIndex(subject => subject.subjectId === missingCourseMode.subjectId),
      );
      toast.error(`حدد طريقة دراسة مادة ${missingCourseMode.nameAr} أولًا.`);
      return;
    }
    const teacherSelections = Object.fromEntries(
      Object.entries(form.teacherSelections).filter(
        ([, teacherId]) => teacherId && teacherId !== SKIP_TEACHER,
      ),
    );
    const missingSchedule = selectedSubjects.find(
      subject =>
        !(form.teacherSchedules[subject.subjectId] ?? []).length &&
        !form.teacherScheduleUnfixed[subject.subjectId],
    );
    if (missingSchedule) {
      setSubjectSetupIndex(
        selectedSubjects.findIndex(subject => subject.subjectId === missingSchedule.subjectId),
      );
      toast.error(
        "سجّل موعد المحاضرة لمادة " +
          missingSchedule.nameAr +
          " أو حدّد أن مواعيدها غير ثابتة حاليًا.",
      );
      return;
    }
    complete.mutate({
      studentName: form.studentName.trim(),
      phone: normalizeEgyptianPhone(form.phone),
      systemId: form.systemId as SIESystemId,
      gradeYear: form.gradeYear,
      trackId: track.trackId,
      subjectIds: selectedSubjects.map(subject => subject.subjectId),
      teacherSelections,
      skippedTeacherSubjectIds: selectedSubjects
        .filter(subject => !teacherSelections[subject.subjectId])
        .map(subject => subject.subjectId),
      courseModes: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          form.courseModes[subject.subjectId] ?? "online",
        ]),
      ),
      customTeacherNames: Object.fromEntries(
        Object.entries(form.customTeacherNames)
          .filter(
            ([id, name]) =>
              selectedSubjects.some(subject => subject.subjectId === id) && name.trim(),
          )
          .map(([id, name]) => [id, name.trim()]),
      ),
      customTeacherProfiles: Object.fromEntries(
        Object.entries(form.customTeacherProfiles).filter(([id]) =>
          selectedSubjects.some(subject => subject.subjectId === id),
        ),
      ),
      teacherSchedules: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          (form.teacherSchedules[subject.subjectId] ?? []).map(slot => ({
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
          })),
        ]),
      ),
      teacherScheduleUnfixedSubjectIds: selectedSubjects
        .filter(subject => form.teacherScheduleUnfixed[subject.subjectId])
        .map(subject => subject.subjectId),
      teacherAccessRequirements: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          form.teacherAccessRequirements[subject.subjectId] ?? "unknown",
        ]),
      ),
      teacherHomeworkPolicy: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          form.teacherHomeworkPolicy[subject.subjectId] ?? "unknown",
        ]),
      ),
      teacherHomeworkRequiredBeforeNextLecture: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          form.teacherHomeworkRequiredBeforeNextLecture[subject.subjectId] ?? "unknown",
        ]),
      ),
      teacherPreLectureExamRequired: Object.fromEntries(
        selectedSubjects.map(subject => [
          subject.subjectId,
          form.teacherPreLectureExamRequired[subject.subjectId] ?? "unknown",
        ]),
      ),
      teacherFrontierReports: Object.fromEntries(
        selectedSubjects
          .map(
            subject => [subject.subjectId, form.checkpointSelections[subject.subjectId] ?? ""] as const,
          )
          .filter(([, report]) => Boolean(report)),
      ),
    });
  };

  return (
    <DashboardLayout
      title={editMode ? "ملفك الدراسي" : "إعداد حسابك"}
      description={
        editMode
          ? "راجع النظام والمسار والمواد والمدرسين المرتبطين بحسابك."
          : "بيانات أساسية قليلة، وبعدها تختار من قوائم جاهزة بدل كتابة تفاصيل دراستك يدويًا."
      }
    >
      {auth.isLoading || (Boolean(auth.data) && profile.isLoading) ? (
        <SurfaceCard className="mx-auto max-w-3xl p-10 text-center text-sm text-muted-foreground" role="status">
          <Loader2 className="mx-auto mb-3 size-5 animate-spin text-[var(--sf-gold)]" />
          نحمّل حسابك واختياراتك…
        </SurfaceCard>
      ) : editMode && !isEditingProfile ? (
        <StudentProfileOverview
          profile={profile.data as any}
          onEdit={() => {
            setIsEditingProfile(true);
            setStep(0);
          }}
          onOpenStudy={() => setLocation("/study")}
        />
      ) : (
        <div dir="rtl" className="sf-onboarding-shell mx-auto max-w-4xl min-w-0 space-y-5 pb-6">
          {/* Charcoal/Gold/Wine Hero Progress Banner */}
          <GlassPanel intensity="strong" accent="gold" padding="lg">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="eyebrow">إعداد الطالب · {SIE_CATALOG_META.academicYear}</p>
                <h2 className="mt-1.5 text-xl font-extrabold text-foreground sm:text-2xl">
                  {editMode ? "اختياراتك الدراسية." : "خلّينا نضبط مسارك."}
                </h2>
                <p className="mt-2 max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
                  {identityStepRequired
                    ? "بياناتك الأساسية لربط الحساب بالمسار الدراسي. بعد حفظها لن تحتاج إلى إدخالها مرة أخرى."
                    : "بيانات الاسم ورقم الهاتف محفوظة في حسابك بالفعل. أكمل إعداد مسارك وموادك ومدرسيك."}
                </p>
              </div>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                <GraduationCap className="size-6" />
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>{editMode ? "تعديل ملفك الدراسي" : "إعداد حسابك الدراسي"}</span>
              <span className="sf-gold-pill num">
                الخطوة {progressStep} من {activeSteps.length}
              </span>
            </div>
            <Progress
              value={(progressStep / activeSteps.length) * 100}
              className="mt-3 h-2 bg-[var(--sf-bg-base)]"
            />
            <div className="mt-3 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3 lg:grid-cols-6">
              {activeSteps.map((label, index) => (
                <span
                  key={label}
                  className={cn(
                    "truncate rounded-lg px-2 py-1 text-center",
                    index === activeStepIndex
                      ? "bg-[var(--sf-gold-subtle)] font-bold text-[var(--sf-gold-bright)]"
                      : index < activeStepIndex
                        ? "text-foreground"
                        : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              ))}
            </div>
          </GlassPanel>

          {/* Active Step Card */}
          <SurfaceCard variant="elevated" padding="none" className="overflow-hidden">
            <header className="border-b border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-4 py-4 sm:px-7 sm:py-5">
              <p className="eyebrow">
                الخطوة {progressStep} من {activeSteps.length}
              </p>
              <h3 className="mt-1 text-lg font-bold text-foreground sm:text-xl">
                {steps[step]}
              </h3>
            </header>

            <div className="min-h-[340px] p-4 sm:p-7">
              {step === 0 && (
                <div className="mx-auto max-w-2xl space-y-5">
                  <div className="flex items-center gap-3 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4">
                    <ShieldCheck className="size-5 shrink-0 text-[var(--sf-gold)]" />
                    <p className="text-xs leading-6 text-foreground sm:text-sm">
                      بياناتك الأساسية لربط حسابك بالمسار الدراسي. تسجيل الدخول يتم من داخل StudyFlow.
                    </p>
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold">اسمك</label>
                    <Input
                      autoFocus
                      name="name"
                      type="text"
                      inputMode="text"
                      autoComplete="name"
                      autoCapitalize="words"
                      enterKeyHint="next"
                      value={form.studentName}
                      onChange={event =>
                        setForm(current => ({ ...current, studentName: event.target.value }))
                      }
                      placeholder="اكتب اسمك"
                      maxLength={120}
                      className="min-h-[48px] rounded-xl bg-[var(--sf-bg-base)]"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-semibold">رقم هاتفك</label>
                    <Input
                      value={form.phone}
                      onChange={event =>
                        setForm(current => ({ ...current, phone: event.target.value }))
                      }
                      placeholder="01xxxxxxxxx أو +20xxxxxxxxxx"
                      name="tel"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      enterKeyHint="next"
                      className="min-h-[48px] rounded-xl bg-[var(--sf-bg-base)]"
                    />
                    <p className="mt-2 text-xs leading-6 text-muted-foreground">
                      يُحفظ الرقم كما أدخلته بعد توحيده للصيغة الدولية.
                    </p>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {SIE_SYSTEMS.map(item => (
                    <ChoiceCard
                      key={item.systemId}
                      selected={form.systemId === item.systemId}
                      onClick={() => chooseSystem(item.systemId)}
                      icon={<GraduationCap className="size-6" />}
                      title={item.nameAr}
                      subtitle={item.description}
                      note={item.verificationNote}
                    />
                  ))}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4">
                    <p className="eyebrow">تحديد السنة الدراسية</p>
                    <h4 className="mt-1 text-lg font-bold">أنت في سنة كام؟</h4>
                    <p className="mt-1.5 text-xs leading-6 text-muted-foreground sm:text-sm">
                      نُظهر هنا السنوات التي يوجد لها فهرس ومسارات متاحة فعليًا داخل StudyFlow.
                    </p>
                  </div>
                  {supportedGradeYears.length ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {supportedGradeYears.map(gradeYear => (
                        <ChoiceCard
                          key={gradeYear}
                          selected={form.gradeYear === gradeYear}
                          onClick={() =>
                            setForm(current => ({
                              ...current,
                              gradeYear,
                              trackId: "",
                              electiveSubjectId: "",
                            }))
                          }
                          icon={<GraduationCap className="size-5" />}
                          title={gradeYear}
                          subtitle="منهج متاح في فهرس StudyFlow"
                          note="سيتم استخدام هذه السنة في اختيار المدرسين وبناء خطة المذاكرة."
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyStateCard
                      compact
                      title="لا توجد سنوات متاحة لهذا النظام حتى الآن"
                      description="جرّب اختيار النظام الدراسي الآخر."
                    />
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <p className="text-sm leading-7 text-muted-foreground">
                    اختر المسار المرتبط بنظامك. ستظهر لك المواد المناسبة له تلقائيًا.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {tracks.map(item => (
                      <ChoiceCard
                        key={item.trackId}
                        selected={form.trackId === item.trackId}
                        onClick={() => chooseTrack(item.trackId)}
                        icon={<BookOpen className="size-5" />}
                        title={item.nameAr}
                        subtitle={item.note || "مسار دراسي"}
                      />
                    ))}
                  </div>
                </div>
              )}

              {step === 4 && track && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4">
                    <p className="text-sm font-bold text-foreground">
                      {system?.nameAr} · {track.nameAr}
                    </p>
                    <p className="mt-1 text-xs leading-6 text-muted-foreground">
                      {track.fixedSubjectIds
                        ? "المواد التالية مرتبطة بالشعبة المختارة، ولا تحتاج إلى إدخالها واحدةً واحدة."
                        : firstElectiveGroup.length === 0
                          ? "المواد المطلوبة لمسارك محددة مسبقًا، ولا توجد مادة تخصصية أخرى للاختيار."
                          : "المواد الأساسية تُضاف تلقائيًا. اختر مادة تخصصية واحدة من الاختيارات المتاحة لمسارك."}
                    </p>
                  </div>

                  {track.fixedSubjectIds ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {fixedSubjects.map(subject => (
                        <div
                          key={subject.subjectId}
                          className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                        >
                          <p className="font-bold">{subject.nameAr}</p>
                          <StatusBadge
                            status="not_configured"
                            label="فهرس المنهج لم يُحمّل بعد"
                            size="sm"
                            className="mt-2"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="mb-3 text-sm font-bold">
                          {track.trackId === "BAC_ARTS_HUM"
                            ? "المواد الأساسية والمادة التخصصية المقررة"
                            : "المواد الأساسية المضافة تلقائيًا"}
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {track.requiredSubjectIds.map(id => {
                            const subject = getSIESubject(id);
                            if (!subject) return null;
                            const visibleBranches = getSIEStudentVisibleBranches(id);
                            return (
                              <div
                                key={id}
                                className="rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4"
                              >
                                <Check className="mb-2 size-4 text-[var(--sf-gold)]" />
                                <p className="font-bold text-foreground">{subject.nameAr}</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {id === "PSYCHOLOGY_G2_BAC_PENDING"
                                    ? "المادة التخصصية المقررة"
                                    : "مادة أساسية"}
                                </p>
                                {visibleBranches.length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-1">
                                    {visibleBranches.map(b => (
                                      <span
                                        key={b.branchId}
                                        className="rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                                      >
                                        {b.branchTitle}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      {firstElectiveGroup.length > 0 && (
                        <div>
                          <p className="mb-3 text-sm font-bold">
                            {firstElectiveGroup.length === 1
                              ? "المادة التخصصية لهذا المسار"
                              : "اختر مادة تخصصية واحدة"}
                          </p>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {firstElectiveGroup.map(subject => (
                              <ChoiceCard
                                key={subject.subjectId}
                                selected={form.electiveSubjectId === subject.subjectId}
                                onClick={() =>
                                  setForm(current => ({
                                    ...current,
                                    electiveSubjectId: subject.subjectId,
                                    teacherSelections: {},
                                    checkpointSelections: {},
                                  }))
                                }
                                icon={<BookOpen className="size-5" />}
                                title={subject.nameAr}
                                note={
                                  subject.curriculumAvailable
                                    ? subject.note
                                    : "اختيارها متاح، لكن فهرسها التفصيلي لم يُحمّل في الحزمة بعد."
                                }
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {step === 5 && currentSetupSubject && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-3 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="eyebrow">إعداد مادة واحدة في كل مرة</p>
                      <h4 className="mt-1 text-xl font-extrabold">{currentSetupSubject.nameAr}</h4>
                      <p className="mt-1 text-xs leading-6 text-muted-foreground sm:text-sm">
                        المادة {subjectSetupIndex + 1} من {selectedSubjects.length}. مواضع تقدمك وموضع الشرح تُسجل بشكل مستقل لكل فرع في صفحة المذاكرة.
                      </p>
                      {currentVisibleBranches.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {currentVisibleBranches.map(branch => (
                            <span
                              key={branch.branchId}
                              className="rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 py-0.5 text-[11px] font-semibold text-foreground"
                            >
                              {branch.branchTitle}
                              {currentSetupSubjectId === "ENG1_G2_BAC" && branch.choices[0]
                                ? ` · ${getEnglishCategoryBadgeLabel(
                                    getEnglishLessonCategory(branch.choices[0]),
                                  )}`
                                : ""}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="sf-gold-pill num shrink-0">
                      {subjectSetupIndex + 1} / {selectedSubjects.length}
                    </span>
                  </div>

                  <AnimatePresence initial={false}>
                    {showSetupCoach && (
                      <motion.aside
                        key={setupCoachStage + "::" + currentSetupSubjectId}
                        id="sf-setup-coach"
                        className="rounded-2xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] p-4"
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        initial={reduceMotion ? false : { opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <span className="sf-wine-badge text-[11px]">
                              {setupCoachStage === "teacher"
                                ? "١ / ٤ · دليل الإعداد"
                                : setupCoachStage === "method"
                                  ? "٢ / ٤ · دليل الإعداد"
                                  : setupCoachStage === "schedule"
                                    ? "٣ / ٤ · دليل الإعداد"
                                    : "٤ / ٤ · دليل الإعداد"}
                            </span>
                            <strong className="mt-2 block text-sm font-bold text-foreground">
                              {setupCoachStage === "teacher"
                                ? "اختار المدرس اللي بتتابعه"
                                : setupCoachStage === "method"
                                  ? "حدّد طريقة متابعتك"
                                  : setupCoachStage === "schedule"
                                    ? "سجّل موعد المحاضرة"
                                    : "تمام، إعداد المادة اكتمل"}
                            </strong>
                            <p className="mt-1 text-xs leading-6 text-muted-foreground">
                              {setupCoachStage === "teacher"
                                ? "اضغط على بطاقة المدرس في دليل المادة، أو اكتب اسمه، أو اختر إنك لم تحدد مدرسًا بعد."
                                : setupCoachStage === "method"
                                  ? "اختَر أونلاين أو سنتر / حضور حسب طريقتك الفعلية."
                                  : setupCoachStage === "schedule"
                                    ? "اختر يوم المحاضرة ووقتها، أو فعّل خيار «مواعيد المحاضرات غير ثابتة»."
                                    : subjectSetupIndex < selectedSubjects.length - 1
                                      ? "اضغط «التالي» أسفل النموذج للانتقال للمادة التالية."
                                      : "اضغط «إكمال إعداد الحساب» أسفل النموذج للانتقال لتسجيل تقدمك."}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-[44px] rounded-xl text-xs"
                            onClick={() => setSetupCoachDismissed(true)}
                          >
                            إخفاء الدليل
                          </Button>
                        </div>
                      </motion.aside>
                    )}
                  </AnimatePresence>

                  {/* Teacher Picker */}
                  <section
                    className="space-y-4 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4 sm:p-5"
                    data-setup-coach-focus={
                      showSetupCoach && setupCoachStage === "teacher" ? "true" : undefined
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="eyebrow">ملف المدرس</p>
                        <h4 className="mt-1 text-base font-bold">
                          مين المدرس اللي بتتابع معاه {currentSetupSubject.nameAr}؟
                        </h4>
                      </div>
                      <span className="sf-gold-pill">{currentSetupSubject.nameAr}</span>
                    </div>

                    {setupTeacherOptions.length ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {setupTeacherOptions.map(teacher => {
                          const selected =
                            form.teacherSelections[currentSetupSubjectId] === teacher.teacherId;
                          return (
                            <button
                              key={teacher.teacherId}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                setForm(current => {
                                  if (
                                    current.teacherSelections[currentSetupSubjectId] ===
                                    teacher.teacherId
                                  ) {
                                    return current;
                                  }
                                  const nextState = resetTeacherSpecificChoices(
                                    current,
                                    currentSetupSubjectId,
                                  );
                                  const suggestedSchedule = teacher.suggestedDefaultSchedule ?? [];
                                  const mergedSchedule = mergeSuggestedTeacherScheduleSlots(
                                    nextState.teacherSchedules[currentSetupSubjectId],
                                    suggestedSchedule,
                                  );
                                  return {
                                    ...nextState,
                                    teacherSelections: {
                                      ...current.teacherSelections,
                                      [currentSetupSubjectId]: teacher.teacherId,
                                    },
                                    customTeacherNames: {
                                      ...current.customTeacherNames,
                                      [currentSetupSubjectId]: "",
                                    },
                                    customTeacherProfiles: withoutSubject(
                                      current.customTeacherProfiles,
                                      currentSetupSubjectId,
                                    ),
                                    teacherSchedules: mergedSchedule.length
                                      ? {
                                          ...nextState.teacherSchedules,
                                          [currentSetupSubjectId]: mergedSchedule,
                                        }
                                      : nextState.teacherSchedules,
                                  };
                                })
                              }
                              className={cn(
                                "flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border p-4 text-right transition",
                                selected
                                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] hover:border-[var(--sf-gold-border)]",
                              )}
                            >
                              <div className="min-w-0">
                                <b className="block truncate text-sm text-foreground">
                                  {teacher.nameAr}
                                </b>
                                {teacher.brandName &&
                                  teacher.brandName.trim() !== teacher.nameAr.trim() && (
                                    <small className="block truncate text-xs text-[var(--sf-gold)]">
                                      {teacher.brandName}
                                    </small>
                                  )}
                                <small className="block text-[11px] text-muted-foreground">
                                  {selected ? "تم اختيار المدرس" : "اضغط للاختيار"}
                                </small>
                              </div>
                              {selected && (
                                <Check className="size-5 shrink-0 text-[var(--sf-gold)]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] p-3 text-xs leading-6 text-muted-foreground">
                        لا توجد أسماء مدرسين مُدرجة لهذه المادة في القائمة حاليًا. يمكنك كتابة الاسم يدويًا.
                      </p>
                    )}

                    {sharedTeacherDirectory.data && sharedTeacherDirectory.data.length > 0 && (
                      <div className="space-y-3 rounded-2xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-foreground">
                              مدرسون أضافهم طلاب StudyFlow
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              متاحون لنفس المادة والسنة الدراسية.
                            </p>
                          </div>
                          <span className="sf-gold-pill num">
                            {sharedTeacherDirectory.data.length}
                          </span>
                        </div>
                        <Input
                          value={teacherDirectorySearch}
                          onChange={event => setTeacherDirectorySearch(event.target.value)}
                          placeholder="ابحث بالاسم أو اسم القناة..."
                          aria-label="البحث في دليل المدرسين المشترك"
                          className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                        />
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {sharedTeacherOptions.map(entry => {
                            const selected =
                              form.teacherSelections[currentSetupSubjectId] === SKIP_TEACHER &&
                              form.customTeacherNames[currentSetupSubjectId] === entry.nameAr;
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                  setForm(current => {
                                    const nextState = resetTeacherSpecificChoices(
                                      current,
                                      currentSetupSubjectId,
                                    );
                                    const entryProfile: CustomTeacherProfile = {
                                      nameAr: entry.nameAr,
                                      brandName: entry.brandName,
                                      sourceUrl: entry.sourceUrl,
                                      availableModes: entry.availableModes,
                                      confidence: entry.confidence,
                                      evidence: entry.evidence,
                                      notes: entry.notes,
                                    };
                                    return {
                                      ...nextState,
                                      teacherSelections: {
                                        ...current.teacherSelections,
                                        [currentSetupSubjectId]: SKIP_TEACHER,
                                      },
                                      customTeacherNames: {
                                        ...current.customTeacherNames,
                                        [currentSetupSubjectId]: entry.nameAr,
                                      },
                                      customTeacherProfiles: {
                                        ...nextState.customTeacherProfiles,
                                        [currentSetupSubjectId]: entryProfile,
                                      },
                                      courseModes:
                                        entry.availableModes.length === 1
                                          ? {
                                              ...nextState.courseModes,
                                              [currentSetupSubjectId]: entry.availableModes[0],
                                            }
                                          : nextState.courseModes,
                                    };
                                  })
                                }
                                className={cn(
                                  "flex min-h-[64px] items-center justify-between gap-3 rounded-xl border p-3.5 text-right transition",
                                  selected
                                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]",
                                )}
                              >
                                <div className="min-w-0">
                                  <b className="block truncate text-sm">{entry.nameAr}</b>
                                  {entry.brandName !== entry.nameAr && (
                                    <small className="block truncate text-xs text-[var(--sf-gold)]">
                                      {entry.brandName}
                                    </small>
                                  )}
                                  <small className="block text-[11px] text-muted-foreground">
                                    {entry.confidence === "high"
                                      ? "مطابقة قوية للمصادر"
                                      : entry.confidence === "medium"
                                        ? "مصادر مرتبطة"
                                        : "مطابقة أولية"}
                                  </small>
                                </div>
                                {selected && (
                                  <Check className="size-4 shrink-0 text-[var(--sf-gold)]" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Custom Teacher Search */}
                    <div className="space-y-2.5">
                      <label
                        htmlFor="sf-custom-teacher-name"
                        className="block text-sm font-semibold"
                      >
                        مش لاقي المدرس؟ اكتب اسمه
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          id="sf-custom-teacher-name"
                          name="teacherName"
                          type="text"
                          value={form.customTeacherNames[currentSetupSubjectId] ?? ""}
                          onChange={event =>
                            setForm(current => ({
                              ...resetTeacherSpecificChoices(current, currentSetupSubjectId),
                              customTeacherNames: {
                                ...current.customTeacherNames,
                                [currentSetupSubjectId]: event.target.value,
                              },
                              teacherSelections: {
                                ...current.teacherSelections,
                                [currentSetupSubjectId]: event.target.value.trim()
                                  ? SKIP_TEACHER
                                  : (current.teacherSelections[currentSetupSubjectId] ?? ""),
                              },
                            }))
                          }
                          placeholder="اكتب الاسم المعروف بيه"
                          maxLength={120}
                          className="min-h-[44px] flex-1 rounded-xl bg-[var(--sf-bg-elevated)]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-[44px] shrink-0 rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
                          disabled={
                            discoverTeacher.isPending ||
                            (form.customTeacherNames[currentSetupSubjectId] ?? "").trim().length < 2
                          }
                          onClick={() =>
                            discoverTeacher.mutate({
                              teacherName: (
                                form.customTeacherNames[currentSetupSubjectId] ?? ""
                              ).trim(),
                              subjectId: currentSetupSubjectId,
                              systemId: form.systemId as
                                | "EG_BACCALAUREATE"
                                | "EG_GENERAL_SECONDARY",
                              gradeYear: form.gradeYear || SIE_CATALOG_META.gradeYear,
                            })
                          }
                        >
                          {discoverTeacher.isPending ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <CircleHelp className="size-4" />
                          )}
                          {discoverTeacher.isPending ? "بنبحث..." : "ابحث عنه"}
                        </Button>
                      </div>
                      {customTeacherProfile && (
                        <div className="rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-3 text-xs">
                          <b className="block text-sm">{customTeacherProfile.nameAr}</b>
                          <p className="mt-1 text-muted-foreground">
                            {customTeacherProfile.confidence === "high"
                              ? "ثقة عالية"
                              : customTeacherProfile.confidence === "medium"
                                ? "ثقة متوسطة"
                                : "مطابقة أولية تحتاج تأكيدك"}
                          </p>
                          {customTeacherProfile.evidence[0]?.url && (
                            <a
                              href={customTeacherProfile.evidence[0].url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-block font-bold text-[var(--sf-gold-bright)] underline"
                            >
                              راجع المصدر الذي عثرنا عليه
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-pressed={
                        form.teacherSelections[currentSetupSubjectId] === SKIP_TEACHER &&
                        !form.customTeacherNames[currentSetupSubjectId]?.trim()
                      }
                      onClick={() =>
                        setForm(current => ({
                          ...resetTeacherSpecificChoices(current, currentSetupSubjectId),
                          teacherSelections: {
                            ...current.teacherSelections,
                            [currentSetupSubjectId]: SKIP_TEACHER,
                          },
                          customTeacherNames: {
                            ...current.customTeacherNames,
                            [currentSetupSubjectId]: "",
                          },
                        }))
                      }
                      className={cn(
                        "min-h-[44px] w-full rounded-xl border px-3 py-2.5 text-xs font-bold transition",
                        form.teacherSelections[currentSetupSubjectId] === SKIP_TEACHER &&
                          !form.customTeacherNames[currentSetupSubjectId]?.trim()
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-foreground"
                          : "border-[var(--sf-border-default)] text-muted-foreground hover:border-[var(--sf-gold-border)]",
                      )}
                    >
                      لم أحدد مدرسًا لهذه المادة بعد
                    </button>
                  </section>

                  {/* Course Mode */}
                  <section
                    className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4 sm:p-5"
                    data-setup-coach-focus={
                      showSetupCoach && setupCoachStage === "method" ? "true" : undefined
                    }
                  >
                    <div>
                      <p className="eyebrow">اختيار واحد واضح</p>
                      <h4 className="mt-1 text-base font-bold">طريقة متابعتك للمادة</h4>
                    </div>
                    {modeResearchConfirmed && researchedModes.length === 1 ? (
                      <div className="flex items-center gap-3 rounded-xl border border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)] p-3.5">
                        <Check className="size-5 shrink-0 text-[var(--sf-state-completed)]" />
                        <div>
                          <b className="block text-sm">
                            {researchedModes[0] === "online" ? "أونلاين فقط" : "سنتر / حضور فقط"}
                          </b>
                          <span className="text-xs text-muted-foreground">
                            المصادر الموثقة تشير إلى هذه الطريقة.
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="طريقة متابعة المادة">
                        {(modeResearchConfirmed
                          ? researchedModes
                          : (["online", "center"] as Array<"online" | "center">)
                        ).map(modeOption => {
                          const selected = form.courseModes[currentSetupSubjectId] === modeOption;
                          return (
                            <button
                              key={modeOption}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                setForm(current => ({
                                  ...current,
                                  courseModes: {
                                    ...current.courseModes,
                                    [currentSetupSubjectId]: modeOption,
                                  },
                                }))
                              }
                              className={cn(
                                "flex min-h-[64px] items-center justify-between gap-3 rounded-xl border p-4 text-right transition",
                                selected
                                  ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                                  : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]",
                              )}
                            >
                              <div>
                                <b className="block text-sm">
                                  {modeOption === "center" ? "سنتر / حضور" : "أونلاين"}
                                </b>
                                <span className="text-xs text-muted-foreground">
                                  {modeOption === "center"
                                    ? "محاضرات في مجموعة أو مكان"
                                    : "كورس أو محاضرات عبر الإنترنت"}
                                </span>
                              </div>
                              {selected && (
                                <Check className="size-4 shrink-0 text-[var(--sf-gold)]" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Schedule Slots */}
                  <section
                    className="space-y-4 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4 sm:p-5"
                    data-setup-coach-focus={
                      showSetupCoach && setupCoachStage === "schedule" ? "true" : undefined
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="eyebrow">موعد الحصص الأسبوعي</p>
                        <h4 className="mt-1 text-base font-bold">
                          مواعيد محاضرات {currentSetupSubject.nameAr}
                        </h4>
                      </div>
                      <span className="sf-gold-pill num">
                        {(form.teacherSchedules[currentSetupSubjectId] ?? []).length} مواعيد
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-pressed={Boolean(form.teacherScheduleUnfixed[currentSetupSubjectId])}
                      onClick={() =>
                        setForm(current => {
                          const nextFlag = !current.teacherScheduleUnfixed[currentSetupSubjectId];
                          return {
                            ...current,
                            teacherScheduleUnfixed: {
                              ...current.teacherScheduleUnfixed,
                              [currentSetupSubjectId]: nextFlag,
                            },
                            teacherSchedules: nextFlag
                              ? { ...current.teacherSchedules, [currentSetupSubjectId]: [] }
                              : current.teacherSchedules,
                          };
                        })
                      }
                      className={cn(
                        "flex min-h-[52px] w-full items-center gap-3 rounded-xl border p-3.5 text-right transition",
                        form.teacherScheduleUnfixed[currentSetupSubjectId]
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md border",
                          form.teacherScheduleUnfixed[currentSetupSubjectId]
                            ? "border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]"
                            : "border-[var(--sf-border-default)]",
                        )}
                      >
                        {form.teacherScheduleUnfixed[currentSetupSubjectId] && (
                          <Check className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <b className="block text-sm">مواعيد المحاضرات غير ثابتة</b>
                        <small className="text-xs text-muted-foreground">
                          اختَر ده لو المدرس بيعلن مواعيد كل محاضرة بشكل منفصل.
                        </small>
                      </div>
                    </button>

                    {!form.teacherScheduleUnfixed[currentSetupSubjectId] && (
                      <div className="space-y-3">
                        {(form.teacherSchedules[currentSetupSubjectId] ?? []).map(
                          (slot, slotIndex) => {
                            const parts = getScheduleTimeParts(slot.startTime);
                            const minuteOptions = Array.from({ length: 60 }, (_, index) =>
                              String(index).padStart(2, "0"),
                            );
                            const updateTime = (
                              hour: string,
                              minute: string,
                              period: "am" | "pm",
                            ) =>
                              setForm(current => ({
                                ...current,
                                teacherSchedules: {
                                  ...current.teacherSchedules,
                                  [currentSetupSubjectId]: (
                                    current.teacherSchedules[currentSetupSubjectId] ?? []
                                  ).map((item, index) =>
                                    index === slotIndex
                                      ? { ...item, startTime: buildScheduleTime(hour, minute, period) }
                                      : item,
                                  ),
                                },
                              }));

                            return (
                              <div
                                key={slotIndex}
                                className="space-y-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] p-3.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <b className="text-sm">الموعد {slotIndex + 1}</b>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="min-h-[44px] rounded-xl text-xs text-[var(--sf-state-danger)]"
                                    onClick={() =>
                                      setForm(current => ({
                                        ...current,
                                        teacherSchedules: {
                                          ...current.teacherSchedules,
                                          [currentSetupSubjectId]: (
                                            current.teacherSchedules[currentSetupSubjectId] ?? []
                                          ).filter((_, index) => index !== slotIndex),
                                        },
                                      }))
                                    }
                                  >
                                    <X className="size-4" />
                                    حذف
                                  </Button>
                                </div>
                                <div
                                  className="sf-schedule-day-grid"
                                  role="group"
                                  aria-label={`اختيار يوم الموعد ${slotIndex + 1}`}
                                >
                                  {WEEK_DAYS.map((day, dayIndex) => (
                                    <button
                                      key={day}
                                      type="button"
                                      aria-pressed={slot.dayOfWeek === dayIndex}
                                      className="min-h-[44px]"
                                      onClick={() =>
                                        setForm(current => ({
                                          ...current,
                                          teacherSchedules: {
                                            ...current.teacherSchedules,
                                            [currentSetupSubjectId]: (
                                              current.teacherSchedules[currentSetupSubjectId] ?? []
                                            ).map((item, index) =>
                                              index === slotIndex
                                                ? { ...item, dayOfWeek: dayIndex }
                                                : item,
                                            ),
                                          },
                                        }))
                                      }
                                    >
                                      {day}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3">
                                  <Clock3 className="size-4 text-[var(--sf-gold)]" />
                                  <span className="text-xs font-bold text-muted-foreground">
                                    {displayArabicScheduleTime(slot.startTime)}
                                  </span>
                                  <div className="mr-auto flex flex-wrap items-center gap-2">
                                    <select
                                      aria-label={`ساعة المحاضرة ${slotIndex + 1}`}
                                      value={parts.hour}
                                      onChange={e =>
                                        updateTime(e.target.value, parts.minute, parts.period)
                                      }
                                      className="min-h-[44px] rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 text-sm"
                                    >
                                      {Array.from({ length: 12 }, (_, idx) =>
                                        String(idx + 1).padStart(2, "0"),
                                      ).map(h => (
                                        <option key={h} value={h}>
                                          {Number(h).toLocaleString("ar-EG")}
                                        </option>
                                      ))}
                                    </select>
                                    <span>:</span>
                                    <select
                                      aria-label={`دقائق المحاضرة ${slotIndex + 1}`}
                                      value={parts.minute}
                                      onChange={e =>
                                        updateTime(parts.hour, e.target.value, parts.period)
                                      }
                                      className="min-h-[44px] rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 text-sm"
                                    >
                                      {minuteOptions.map(m => (
                                        <option key={m} value={m}>
                                          {Number(m).toLocaleString("ar-EG", {
                                            minimumIntegerDigits: 2,
                                          })}
                                        </option>
                                      ))}
                                    </select>
                                    <div className="flex rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] p-0.5">
                                      {(["am", "pm"] as const).map(p => (
                                        <button
                                          key={p}
                                          type="button"
                                          aria-pressed={parts.period === p}
                                          onClick={() => updateTime(parts.hour, parts.minute, p)}
                                          className={cn(
                                            "min-h-[40px] rounded-lg px-2.5 text-xs font-bold",
                                            parts.period === p
                                              ? "bg-[var(--sf-gold)] text-[#0B0B0D]"
                                              : "text-muted-foreground",
                                          )}
                                        >
                                          {p === "am" ? "صباحًا" : "مساءً"}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          },
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-[44px] w-full rounded-xl border-dashed"
                          onClick={() =>
                            setForm(current => ({
                              ...current,
                              teacherSchedules: {
                                ...current.teacherSchedules,
                                [currentSetupSubjectId]: [
                                  ...(current.teacherSchedules[currentSetupSubjectId] ?? []),
                                  { dayOfWeek: 0, startTime: "18:00" },
                                ],
                              },
                            }))
                          }
                        >
                          + إضافة موعد محاضرة
                        </Button>
                      </div>
                    )}
                  </section>

                  {/* Homework / Pre-lecture Exam Policy */}
                  <section className="space-y-4 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4 sm:p-5">
                    <div>
                      <p className="text-sm font-bold">نظام الواجب والامتحان عند المدرس</p>
                      <p className="mt-1 text-xs leading-6 text-muted-foreground">
                        3 معلومات منفصلة تُستخدم في تتبّع حالات الواجب والاختبار بدقة.
                      </p>
                    </div>
                    {(
                      [
                        {
                          key: "teacherHomeworkPolicy",
                          title: "هل المدرس بيحدد واجب على المحاضرات؟",
                        },
                        {
                          key: "teacherHomeworkRequiredBeforeNextLecture",
                          title: "هل حل الواجب شرط قبل المحاضرة التالية؟",
                        },
                        {
                          key: "teacherPreLectureExamRequired",
                          title: "هل فيه امتحان إلزامي قبل المحاضرة التالية؟",
                        },
                      ] as const
                    ).map(field => (
                      <div
                        key={field.key}
                        className="border-t border-[var(--sf-border-subtle)] pt-3"
                      >
                        <p className="text-xs font-bold text-foreground">{field.title}</p>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {(
                            [
                              ["yes", "نعم"],
                              ["no", "لا"],
                              ["varies", "حسب المحاضرة"],
                              ["unknown", "مش متأكد"],
                            ] as const
                          ).map(([val, label]) => {
                            const selected = form[field.key][currentSetupSubjectId] === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                aria-pressed={selected}
                                onClick={() =>
                                  setForm(current => ({
                                    ...current,
                                    [field.key]: {
                                      ...current[field.key],
                                      [currentSetupSubjectId]: val,
                                    },
                                  }))
                                }
                                className={cn(
                                  "min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-bold transition",
                                  selected
                                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]"
                                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-foreground",
                                )}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </section>
                </div>
              )}
            </div>

            <footer className="flex flex-col-reverse gap-3 border-t border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <Button
                type="button"
                variant="outline"
                onClick={previous}
                disabled={step <= (identityStepRequired ? 0 : 1) || complete.isPending}
                className="min-h-[44px] rounded-xl"
              >
                <ArrowRight className="size-4" />
                رجوع
              </Button>
              {step < steps.length - 1 ? (
                <Button
                  type="button"
                  onClick={next}
                  disabled={!stepValid || complete.isPending}
                  className="sf-btn-gold min-h-[44px] rounded-xl"
                >
                  التالي <ArrowLeft className="size-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={next}
                  disabled={
                    !stepValid ||
                    complete.isPending ||
                    !track ||
                    selectedSubjects.length === 0
                  }
                  className="sf-btn-gold min-h-[44px] rounded-xl"
                >
                  {complete.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" /> نحفظ اختياراتك…
                    </>
                  ) : subjectSetupIndex < selectedSubjects.length - 1 ? (
                    <>
                      التالي: {selectedSubjects[subjectSetupIndex + 1]?.nameAr ?? "المادة التالية"}{" "}
                      <ArrowLeft className="size-4" />
                    </>
                  ) : (
                    <>
                      <Check className="size-4" />{" "}
                      {editMode ? "حفظ تعديلات الملف" : "إكمال إعداد الحساب"}
                    </>
                  )}
                </Button>
              )}
            </footer>
          </SurfaceCard>

          <p className="mx-auto flex max-w-3xl items-center justify-center gap-2 text-center text-xs leading-6 text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0 text-[var(--sf-gold)]" />
            لا نطلب OTP أو كلمة مرور SIE. ولا نعتبر المحتوى المنشور للمدرس دليلًا على أنك شاهدته.
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}

function StudentProfileOverview({
  profile,
  onEdit,
  onOpenStudy,
}: {
  profile: any;
  onEdit: () => void;
  onOpenStudy: () => void;
}) {
  const selection = (profile?.selection ?? {}) as Record<string, any>;
  const teacherChoices = (selection.teacherChoices ?? {}) as Record<string, string>;
  const courseModes = (selection.courseModes ?? {}) as Record<string, "center" | "online">;
  const customTeacherNames = (selection.customTeacherNames ?? {}) as Record<string, string>;
  const subjectIds =
    Array.isArray(selection.subjectIds) && selection.subjectIds.length
      ? (selection.subjectIds as string[])
      : Object.keys(teacherChoices);
  const system = SIE_SYSTEMS.find(item => item.systemId === selection.systemId);
  const track = selection.trackId ? getSIETrack(selection.trackId) : undefined;
  const subjectNames = subjectIds.map(id => getSIESubject(id)?.nameAr ?? id);
  const learning = trpc.learning.get.useQuery(undefined, { staleTime: 30_000 });
  const gapBySubject = ((learning.data as any)?.gapByBranch ?? {}) as Record<
    string,
    Record<string, any>
  >;

  return (
    <div dir="rtl" className="mx-auto max-w-5xl min-w-0 space-y-5 pb-6">
      <GlassPanel intensity="strong" accent="gold" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <p className="eyebrow">ملفك الدراسي الحالي</p>
            <h2 className="mt-1.5 text-2xl font-extrabold text-foreground sm:text-3xl">
              {profile?.studentName || "بيانات الطالب"}
            </h2>
            <p className="mt-2 text-xs text-muted-foreground sm:text-sm">
              {system?.nameAr ?? profile?.educationSystem ?? "النظام الدراسي غير محدد"} ·{" "}
              {profile?.gradeYear ?? selection.gradeYear ?? "السنة غير محددة"} ·{" "}
              {track?.nameAr ?? profile?.track ?? "المسار غير محدد"}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {subjectNames.map(name => (
                <span key={name} className="sf-gold-pill">
                  {name}
                </span>
              ))}
            </div>
          </div>
          <Button
            onClick={onEdit}
            className="sf-btn-gold min-h-[44px] shrink-0 rounded-xl text-xs"
          >
            <Pencil className="size-4" />
            تعديل بيانات الملف
          </Button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <MetricTile label="المواد المحددة" value={subjectIds.length} tone="gold" />
          <MetricTile
            label="المدرسون المختارون"
            value={Object.values(teacherChoices).filter(id => id && id !== "__SKIP__").length}
            tone="wine"
          />
          <MetricTile
            label="تاريخ إنشاء الملف"
            value={
              profile?.completedAt
                ? new Date(profile.completedAt).toLocaleDateString("ar-EG")
                : "محفوظ"
            }
            tone="completed"
          />
        </div>
      </GlassPanel>

      <SurfaceCard padding="lg">
        <SectionHeader
          eyebrow="المدرسون"
          title="المدرس المختار لكل مادة"
          description="أسماء المدرسين وطريقة المتابعة المرتبطة بموادك الحالية."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {subjectIds.map(subjectId => {
            const subject = getSIESubject(subjectId);
            const teacherId = teacherChoices[subjectId];
            const teacher =
              teacherId && teacherId !== "__SKIP__" ? getSIETeacher(teacherId) : undefined;
            const modeLabel =
              courseModes[subjectId] === "center"
                ? "سنتر"
                : courseModes[subjectId] === "online"
                  ? "أونلاين"
                  : "غير محددة";
            const teacherName =
              customTeacherNames[subjectId]?.trim() ||
              teacher?.nameAr ||
              "لم يتم اختيار مدرس";
            return (
              <div
                key={subjectId}
                className="flex flex-col gap-1.5 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm font-bold text-foreground">
                  {subject?.nameAr ?? subjectId}
                </span>
                <span className="text-xs text-muted-foreground">
                  {modeLabel} · {teacherName}
                </span>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg">
        <SectionHeader
          eyebrow="قياس التقدم"
          title="التراكم المحسوب حسب فروع المنهج"
          description="الفجوة تُحسب داخل كل فرع مستقل بدون خلط الفروع، مع التزام اللغة العربية بالفروع الأربعة الأساسية وتصنيف الإنجليزية حسب نوع الدرس."
          action={
            <Button
              onClick={onOpenStudy}
              className="sf-btn-gold min-h-[44px] shrink-0 rounded-xl text-xs"
            >
              <BookOpen className="size-4" />
              إدارة التقدم
            </Button>
          }
        />
        <div className="mt-4 space-y-4">
          {learning.isLoading ? (
            <div className="sf-skeleton-shimmer h-28 w-full" />
          ) : learning.error ? (
            <p className="text-sm text-[var(--sf-state-danger)]">
              تعذر تحميل قياس التراكم. افتح صفحة المذاكرة والتقدم وأعد المحاولة.
            </p>
          ) : (
            subjectIds.map(subjectId => {
              const subject = getSIESubject(subjectId);
              const branches = getSIEStudentVisibleBranches(subjectId);
              const subjectGaps = gapBySubject[subjectId] ?? {};
              return (
                <div
                  key={subjectId}
                  className="rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                >
                  <h4 className="text-sm font-extrabold text-foreground">
                    {subject?.nameAr ?? subjectId}
                  </h4>
                  <div className="mt-3 space-y-2">
                    {branches.length ? (
                      branches.map(branch => {
                        const gap = subjectGaps[branch.branchId];
                        const options = getSIECheckpointProgressOptions(
                          subjectId,
                          branch.branchId,
                        );
                        const visiblePosition = (position: number | null | undefined) =>
                          position == null
                            ? null
                            : options.filter(option => {
                                const rawIndex = branch.choices.findIndex(
                                  choice => choice.nodeId === option.value,
                                );
                                return rawIndex >= 0 && rawIndex < position;
                              }).length;
                        const studentPosition = visiblePosition(gap?.studentPosition);
                        const referencePosition = visiblePosition(gap?.referencePosition);
                        const visibleGap =
                          studentPosition === null || referencePosition === null
                            ? null
                            : Math.max(0, referencePosition - studentPosition);
                        const visibleAhead =
                          studentPosition === null || referencePosition === null
                            ? null
                            : Math.max(0, studentPosition - referencePosition);
                        const pointLabel =
                          branch.branchType === "official_section" ? "موضوع" : "درس";
                        const reference =
                          gap?.referenceSource === "teacher"
                            ? "المدرس"
                            : gap?.referenceSource === "school"
                              ? "المدرسة"
                              : "لا يوجد مرجع";
                        const result =
                          gap?.status === "calculated"
                            ? visibleGap! > 0
                              ? `متأخر بـ ${visibleGap} ${pointLabel}`
                              : visibleAhead! > 0
                                ? `متقدم بـ ${visibleAhead} ${pointLabel}`
                                : "مواكب للمرجع"
                            : gap?.status === "student_position_missing"
                              ? "موضعك الدراسي غير محدد"
                              : "موضع المدرس والمدرسة غير مكتمل";

                        const englishTag =
                          subjectId === "ENG1_G2_BAC" && branch.choices[0]
                            ? getEnglishCategoryBadgeLabel(
                                getEnglishLessonCategory(branch.choices[0]),
                              )
                            : null;

                        return (
                          <div
                            key={branch.branchId}
                            className="flex flex-col gap-1.5 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {branch.branchTitle}
                              </span>
                              {englishTag && (
                                <span className="sf-wine-badge text-[10px]">
                                  {englishTag}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-muted-foreground">
                              {result} · المرجع: {reference}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        لا توجد فروع منهج متاحة لهذه المادة بعد.
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SurfaceCard>
    </div>
  );
}

function ChoiceCard({
  selected,
  onClick,
  icon,
  title,
  subtitle,
  note,
}: {
  selected: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  note?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "min-h-[72px] rounded-2xl border p-4 text-right transition sm:p-5",
        selected
          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] hover:border-[var(--sf-gold-border)]",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl border",
            selected
              ? "border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]"
              : "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] text-[var(--sf-gold)]",
          )}
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2 font-bold text-foreground">
            {title}
            {selected && <Check className="size-4 shrink-0 text-[var(--sf-gold)]" />}
          </span>
          {subtitle && (
            <span className="mt-1 block text-xs leading-6 text-muted-foreground">
              {subtitle}
            </span>
          )}
          {note && (
            <span className="mt-1.5 block text-[11px] leading-5 text-muted-foreground">
              {note}
            </span>
          )}
        </span>
      </div>
    </button>
  );
}
