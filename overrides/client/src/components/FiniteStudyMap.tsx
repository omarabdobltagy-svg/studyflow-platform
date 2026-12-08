import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ConfirmationBadge,
  EmptyStateCard,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { trpc } from "@/lib/trpc";
import {
  getCairoMonthlyExamCompletionKey,
  getCairoSecondYearBaccalaureateExams,
} from "@shared/cairo-baccalaureate-exam-calendar";
import { getDateKeyInTimeZone } from "@shared/date-time";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointUnits,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
  matchSIECheckpointTask,
  type SIECheckpointChoice,
} from "@shared/sie-catalog";
import {
  CANONICAL_LESSON_PROGRESS_STATES,
  getCanonicalLessonProgressLabel,
  getEffectiveStudentLessonState,
  isCanonicalLessonProgressState,
  isStudentLessonState,
  summarizeCanonicalLessonStates,
  toCanonicalLessonProgressState,
  toLegacyStudentLessonState,
  type CanonicalLessonProgressState,
  type StudentLessonState,
} from "@shared/sie-lesson-state";
import {
  ArrowLeft,
  BookOpenCheck,
  Compass,
  Flag,
  GitBranch,
  MapPin,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";

export type FiniteStudyMapProps = {
  selectedSubjectId?: string;
  onSelectSubjectId?: (subjectId: string) => void;
  compact?: boolean;
  className?: string;
};

type ResolvedLessonNode = {
  subjectId: string;
  subjectName: string;
  branchId: string;
  branchTitle: string;
  nodeId: string;
  title: string;
  unitNumber?: number;
  unitTitle?: string;
  lessonNumber?: string;
  englishCategory?: ReturnType<typeof getEnglishLessonCategory>;
  englishCategoryLabel?: string;
  canonicalState: CanonicalLessonProgressState;
  blockerReason: string | null;
  homeworkCompleted: boolean;
  examPassed: boolean;
  masteryConfirmed: boolean;
  linkedTaskId?: number;
  isStudentFrontier: boolean;
  isTeacherFrontier: boolean;
};

type ResolvedUnitLane = {
  laneId: string;
  title: string;
  isOfficialUnit: boolean;
  branchBadges: string[];
  nodes: ResolvedLessonNode[];
};

const STATE_DOT_COLORS: Record<CanonicalLessonProgressState, string> = {
  not_started: "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-muted)]",
  in_progress: "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] shadow-[0_0_0_3px_rgba(212,175,106,0.14)]",
  completed: "border-[var(--sf-state-completed)] bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)]",
  blocked: "border-[var(--sf-state-danger)] bg-[var(--sf-state-danger-subtle)] text-[var(--sf-state-danger)]",
  awaiting_homework: "border-[var(--sf-state-warning)] bg-[var(--sf-state-warning-subtle)] text-[var(--sf-state-warning)]",
  awaiting_exam: "border-[var(--sf-burgundy)] bg-[var(--sf-wine-subtle)] text-[var(--sf-ink-primary)]",
  confirmed_mastery: "border-[var(--sf-state-mastery)] bg-[var(--sf-state-mastery-subtle)] text-[var(--sf-state-mastery)] shadow-[0_0_0_3px_rgba(232,201,135,0.2)]",
};

const STATE_CARD_BORDER: Record<CanonicalLessonProgressState, string> = {
  not_started: "border-[var(--sf-border-subtle)] hover:border-[var(--sf-border-default)]",
  in_progress: "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]/35 hover:border-[var(--sf-gold)]",
  completed: "border-[var(--sf-state-completed-border)] bg-[var(--sf-state-completed-subtle)]/35 hover:border-[var(--sf-state-completed)]",
  blocked: "border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)]/35 hover:border-[var(--sf-state-danger)]",
  awaiting_homework: "border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)]/35 hover:border-[var(--sf-state-warning)]",
  awaiting_exam: "border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)]/45 hover:border-[var(--sf-burgundy)]",
  confirmed_mastery: "border-[var(--sf-state-mastery-border)] bg-[var(--sf-state-mastery-subtle)]/40 hover:border-[var(--sf-state-mastery)]",
};

const JOURNEY_STAGES = [
  { id: "start", label: "نقطة البداية", sub: "الموضع المؤكد", icon: Compass },
  { id: "branches", label: "الفروع والوحدات", sub: "هيكل المادة", icon: GitBranch },
  { id: "nodes", label: "عقد الدروس بالحالات السبع", sub: "حالة كل درس", icon: BookOpenCheck },
  { id: "exam", label: "محطة الامتحان", sub: "الوجهة القادمة", icon: Flag },
] as const;

function resolveCanonicalLessonNode(params: {
  subjectId: string;
  subjectName: string;
  branchId: string;
  branchTitle: string;
  choice: SIECheckpointChoice;
  choices: SIECheckpointChoice[];
  dbRecord?: Record<string, any>;
  savedNode?: Record<string, any>;
  sq3rNode?: Record<string, any>;
  studentFrontierId: string;
  teacherFrontierId: string;
  lessonStateModelVersion: number;
  linkedTaskId?: number;
}): ResolvedLessonNode {
  const {
    subjectId,
    subjectName,
    branchId,
    branchTitle,
    choice,
    choices,
    dbRecord,
    savedNode = {},
    sq3rNode = {},
    studentFrontierId,
    teacherFrontierId,
    lessonStateModelVersion,
    linkedTaskId,
  } = params;

  const sq3rCompleted =
    Array.isArray(sq3rNode.completedSteps) && new Set(sq3rNode.completedSteps).size === 5;

  const legacyState: StudentLessonState =
    dbRecord?.legacyState && isStudentLessonState(dbRecord.legacyState)
      ? dbRecord.legacyState
      : dbRecord && isCanonicalLessonProgressState(dbRecord.state)
        ? toLegacyStudentLessonState(dbRecord.state)
        : isStudentLessonState(savedNode.state)
          ? savedNode.state
          : sq3rCompleted
            ? "studied"
            : getEffectiveStudentLessonState({
                choices,
                nodeId: choice.nodeId,
                studentFrontierId,
                lessonStateModelVersion,
                saved: savedNode,
              });

  const blockerReason =
    (typeof dbRecord?.blockerReason === "string" && dbRecord.blockerReason.trim()
      ? dbRecord.blockerReason.trim()
      : null) ??
    (typeof savedNode.blockerReason === "string" && savedNode.blockerReason.trim()
      ? savedNode.blockerReason.trim()
      : null);

  const rawBlocked =
    dbRecord?.state === "blocked" || Boolean(blockerReason) || savedNode.blocked === true;
  const rawAwaitingHomework =
    dbRecord?.state === "awaiting_homework" || savedNode.awaitingHomework === true;
  const rawAwaitingExam =
    dbRecord?.state === "awaiting_exam" || savedNode.awaitingExam === true;
  const homeworkCompleted = Boolean(dbRecord?.homeworkCompleted ?? savedNode.homeworkCompleted);
  const examPassed = Boolean(dbRecord?.examPassed ?? savedNode.examPassed);
  const masteryConfirmed = Boolean(dbRecord?.masteryConfirmed ?? savedNode.masteryConfirmed);

  const canonicalState: CanonicalLessonProgressState =
    dbRecord && isCanonicalLessonProgressState(dbRecord.state)
      ? dbRecord.state
      : isCanonicalLessonProgressState(savedNode.canonicalState)
        ? savedNode.canonicalState
        : toCanonicalLessonProgressState({
            legacyState,
            homeworkCompleted,
            examPassed,
            masteryConfirmed,
            blocked: rawBlocked,
            blockerReason,
            awaitingHomework: rawAwaitingHomework,
            awaitingExam: rawAwaitingExam,
          });

  const isEnglish = subjectId === "ENG1_G2_BAC" || subjectId === "ENG1_G2_GENERAL";
  const englishCategory = isEnglish ? getEnglishLessonCategory(choice) : undefined;
  const englishCategoryLabel = englishCategory
    ? getEnglishCategoryBadgeLabel(englishCategory)
    : undefined;

  return {
    subjectId,
    subjectName,
    branchId,
    branchTitle: displayBranchTitle(branchTitle),
    nodeId: choice.nodeId,
    title: isEnglish ? choice.title : displayCurriculumTitle(choice.title),
    unitNumber: choice.unitNumber,
    unitTitle: choice.unitTitle,
    lessonNumber: choice.lessonNumber,
    englishCategory,
    englishCategoryLabel,
    canonicalState,
    blockerReason,
    homeworkCompleted,
    examPassed,
    masteryConfirmed,
    linkedTaskId,
    isStudentFrontier: studentFrontierId === choice.nodeId,
    isTeacherFrontier: teacherFrontierId === choice.nodeId,
  };
}

export default function FiniteStudyMap({
  selectedSubjectId: controlledSubjectId,
  onSelectSubjectId,
  compact = false,
  className = "",
}: FiniteStudyMapProps) {
  const { openLessonDetail } = useShell();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogTitleId = useId();
  const [expanded, setExpanded] = useState(false);
  const [internalSubjectId, setInternalSubjectId] = useState<string>("");
  const [stateFilter, setStateFilter] = useState<CanonicalLessonProgressState | "all">("all");
  const [viewGroupMode, setViewGroupMode] = useState<"branches" | "units">("branches");

  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    staleTime: 15_000,
  });
  const subjectIds = useMemo(() => profile.data?.subjectIds ?? [], [profile.data?.subjectIds]);

  const learning = trpc.learning.get.useQuery(undefined, {
    staleTime: 15_000,
    enabled: subjectIds.length > 0,
  });
  const progressQuery = trpc.progress.list.useQuery(undefined, {
    staleTime: 15_000,
    enabled: subjectIds.length > 0,
  });
  const tasksQuery = trpc.tasks.list.useQuery(undefined, {
    staleTime: 15_000,
    enabled: subjectIds.length > 0,
  });

  const activeSubjectId = useMemo(() => {
    if (controlledSubjectId && subjectIds.includes(controlledSubjectId)) return controlledSubjectId;
    if (internalSubjectId && subjectIds.includes(internalSubjectId)) return internalSubjectId;
    return subjectIds[0] ?? "";
  }, [controlledSubjectId, internalSubjectId, subjectIds]);

  const handleSelectSubject = (nextId: string) => {
    setInternalSubjectId(nextId);
    onSelectSubjectId?.(nextId);
    setStateFilter("all");
  };

  // Sync native <dialog> top-layer modal open/close cleanly.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (expanded && !dialog.open) {
      dialog.showModal();
    } else if (!expanded && dialog.open) {
      dialog.close();
    }
  }, [expanded]);

  // Light-dismiss fallback for browsers lacking <dialog closedby="any"> (per Modern Web Guidance).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !expanded) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [expanded]);

  const selection = (profile.data?.selection ?? {}) as Record<string, any>;
  const teacherChoices = (selection.teacherChoices ?? profile.data?.teacherSelections ?? {}) as Record<
    string,
    string
  >;
  const customTeacherNames = (selection.customTeacherNames ?? {}) as Record<string, string>;

  const dbProgressMap = useMemo(() => {
    const map = new Map<string, Record<string, any>>();
    for (const record of progressQuery.data?.records ?? []) {
      map.set(`${record.subjectId}::${record.nodeId}`, record);
    }
    return map;
  }, [progressQuery.data?.records]);

  const taskIdBySubjectNode = useMemo(() => {
    const map = new Map<string, number>();
    if (!subjectIds.length) return map;
    for (const task of tasksQuery.data ?? []) {
      if (task.status === "done") continue;
      const match = matchSIECheckpointTask(subjectIds, [task.title, task.notes ?? ""].join(" "));
      if (match && !map.has(`${match.subjectId}::${match.nodeId}`)) {
        map.set(`${match.subjectId}::${match.nodeId}`, task.id);
      }
    }
    return map;
  }, [tasksQuery.data, subjectIds]);

  const activeSubjectMeta = activeSubjectId ? getSIESubject(activeSubjectId) : undefined;
  const activeSubjectName = activeSubjectMeta?.nameAr ?? activeSubjectId;
  const activeTeacherId = teacherChoices[activeSubjectId] ?? null;
  const activeTeacher = activeTeacherId ? getSIETeacher(activeTeacherId) : undefined;
  const activeTeacherName =
    activeTeacher?.nameAr ?? customTeacherNames[activeSubjectId] ?? null;

  const { branchLanes, unitLanes, allNodes, startPointLabel, teacherReferenceLabel } = useMemo(() => {
    if (!activeSubjectId) {
      return {
        branchLanes: [] as ResolvedUnitLane[],
        unitLanes: [] as ResolvedUnitLane[],
        allNodes: [] as ResolvedLessonNode[],
        startPointLabel: "اختر مادة من ملفك الدراسي",
        teacherReferenceLabel: null as string | null,
      };
    }

    // Arabic (ARB_G2_BAC) strictly exposes ONLY the 4 core branches: النحو، البلاغة، النصوص، التعبير.
    const visibleBranches = getSIEStudentVisibleBranches(activeSubjectId);
    const visibleBranchIds = new Set(visibleBranches.map(branch => branch.branchId));

    const courseProgress = (selection.learningCourseProgress ?? {}) as Record<string, any>;
    const subjectProgress = (courseProgress[activeSubjectId] ?? {}) as Record<string, any>;
    const branchRecords = (subjectProgress.branches ?? {}) as Record<string, Record<string, any>>;
    const subjectLessonProgress = (selection.subjectLessonProgress ?? {}) as Record<string, any>;
    const sq3rProgress = (selection.sq3rProgress ?? {}) as Record<string, any>;
    const sq3rSubject = {
      ...(subjectLessonProgress[activeSubjectId] ?? {}),
      ...(sq3rProgress[activeSubjectId] ?? {}),
    } as Record<string, any>;
    const gaps = ((learning.data as any)?.gapByBranch?.[activeSubjectId] ?? {}) as Record<
      string,
      any
    >;

    const nodeLookup = new Map<string, ResolvedLessonNode>();
    const resolvedBranchLanes: ResolvedUnitLane[] = visibleBranches.map(branch => {
      const savedBranch = branchRecords[branch.branchId] ?? {};
      const savedLessonStates = (savedBranch.lessonStates ?? {}) as Record<string, Record<string, any>>;
      const gap = gaps[branch.branchId];
      const studentFrontierId =
        typeof gap?.studentFrontierId === "string"
          ? gap.studentFrontierId
          : typeof savedBranch.lastCompletedLessonId === "string"
            ? savedBranch.lastCompletedLessonId
            : "__UNKNOWN__";
      const teacherFrontierId =
        typeof gap?.referenceFrontierId === "string"
          ? gap.referenceFrontierId
          : typeof savedBranch.teacherTeachingFrontierId === "string"
            ? savedBranch.teacherTeachingFrontierId
            : "__UNKNOWN__";
      const lessonStateModelVersion = Number(savedBranch.lessonStateModelVersion ?? 0);

      const nodes = branch.choices.map(choice => {
        const resolved = resolveCanonicalLessonNode({
          subjectId: activeSubjectId,
          subjectName: activeSubjectName,
          branchId: branch.branchId,
          branchTitle: branch.branchTitle,
          choice,
          choices: branch.choices,
          dbRecord: dbProgressMap.get(`${activeSubjectId}::${choice.nodeId}`),
          savedNode: savedLessonStates[choice.nodeId],
          sq3rNode: sq3rSubject[choice.nodeId],
          studentFrontierId,
          teacherFrontierId,
          lessonStateModelVersion,
          linkedTaskId: taskIdBySubjectNode.get(`${activeSubjectId}::${choice.nodeId}`),
        });
        nodeLookup.set(`${branch.branchId}::${choice.nodeId}`, resolved);
        return resolved;
      });

      const branchCategories = [
        ...new Set(nodes.map(node => node.englishCategoryLabel).filter((v): v is string => Boolean(v))),
      ];

      return {
        laneId: branch.branchId,
        title: displayBranchTitle(branch.branchTitle),
        isOfficialUnit: false,
        branchBadges: branchCategories,
        nodes,
      };
    });

    // Units view strictly filters to visible branches so ARB_G2_BAC never leaks non-core branches.
    const rawUnits = getSIECheckpointUnits(activeSubjectId);
    const resolvedUnitLanes: ResolvedUnitLane[] = rawUnits
      .map(unit => {
        const unitNodes: ResolvedLessonNode[] = [];
        const branchNames: string[] = [];
        for (const unitBranch of unit.branches) {
          if (!visibleBranchIds.has(unitBranch.branchId)) continue;
          const bTitle = displayBranchTitle(unitBranch.branchTitle);
          if (!branchNames.includes(bTitle)) branchNames.push(bTitle);
          for (const choice of unitBranch.choices) {
            const node = nodeLookup.get(`${unitBranch.branchId}::${choice.nodeId}`);
            if (node) unitNodes.push(node);
          }
        }
        return {
          laneId: unit.unitId,
          title:
            activeSubjectId === "ENG1_G2_BAC"
              ? unit.title
              : displayCurriculumTitle(unit.title),
          isOfficialUnit: unit.isOfficialUnit,
          branchBadges: branchNames,
          nodes: unitNodes,
        };
      })
      .filter(lane => lane.nodes.length > 0);

    const flatNodes = resolvedBranchLanes.flatMap(lane => lane.nodes);
    const frontierNode =
      flatNodes.find(node => node.isStudentFrontier) ??
      flatNodes.find(node => node.canonicalState === "in_progress") ??
      flatNodes.find(node => node.canonicalState === "not_started") ??
      null;
    const teacherNode = flatNodes.find(node => node.isTeacherFrontier) ?? null;

    return {
      branchLanes: resolvedBranchLanes,
      unitLanes: resolvedUnitLanes,
      allNodes: flatNodes,
      startPointLabel: frontierNode
        ? `${frontierNode.branchTitle} · ${frontierNode.title}`
        : flatNodes.length
          ? "بداية مسار المادة"
          : "لا توجد دروس مفهرسة لهذه المادة بعد",
      teacherReferenceLabel: teacherNode ? teacherNode.title : null,
    };
  }, [activeSubjectId, activeSubjectName, selection, learning.data, dbProgressMap, taskIdBySubjectNode]);

  const stateSummary = useMemo(
    () => summarizeCanonicalLessonStates(allNodes.map(node => node.canonicalState)),
    [allNodes],
  );

  const activeExamStation = useMemo(() => {
    if (!activeSubjectId) return null;
    const todayCairo = getDateKeyInTimeZone(new Date(), "Africa/Cairo");
    const completions = (selection.monthlyExamCompletions ?? {}) as Record<string, unknown>;
    const exams = getCairoSecondYearBaccalaureateExams(profile.data).filter(
      exam =>
        exam.subjectId === activeSubjectId &&
        exam.date >= todayCairo &&
        !completions[getCairoMonthlyExamCompletionKey(exam.subjectId, exam.date)],
    );
    return exams[0] ?? null;
  }, [activeSubjectId, profile.data, selection.monthlyExamCompletions]);

  const activeLanes = viewGroupMode === "units" && unitLanes.length > 0 ? unitLanes : branchLanes;
  const visibleLanes = useMemo(() => {
    const base = compact && !expanded ? activeLanes.slice(0, 4) : activeLanes;
    if (stateFilter === "all") return base;
    return base
      .map(lane => ({
        ...lane,
        nodes: lane.nodes.filter(node => node.canonicalState === stateFilter),
      }))
      .filter(lane => lane.nodes.length > 0);
  }, [activeLanes, compact, expanded, stateFilter]);

  const handleOpenNode = (node: ResolvedLessonNode) => {
    openLessonDetail({
      subjectId: node.subjectId,
      subjectName: node.subjectName,
      branchId: node.branchId,
      branchName: node.branchTitle,
      nodeId: node.nodeId,
      lessonTitle: node.title,
      teacherId: activeTeacherId,
      teacherName: activeTeacherName,
      state: node.canonicalState,
      blockerReason: node.blockerReason,
      homeworkCompleted: node.homeworkCompleted,
      examPassed: node.examPassed,
      masteryConfirmed: node.masteryConfirmed,
      linkedTaskId: node.linkedTaskId,
      confirmationStatus: activeExamStation?.schoolConfirmed ? "confirmed" : "estimated",
    });
  };

  const stateCountMap: Record<CanonicalLessonProgressState, number> = {
    not_started: stateSummary.notStarted,
    in_progress: stateSummary.inProgress,
    completed: stateSummary.completed,
    blocked: stateSummary.blocked,
    awaiting_homework: stateSummary.awaitingHomework,
    awaiting_exam: stateSummary.awaitingExam,
    confirmed_mastery: stateSummary.confirmedMastery,
  };

  const renderMapBody = (isFullModal: boolean) => (
    <div className="space-y-4">
      {/* 4-stage Finite Journey Rail */}
      <div
        className="grid grid-cols-1 gap-2 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)]/90 p-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-label="مراحل خريطة المذاكرة المحدودة"
      >
        {JOURNEY_STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          return (
            <div
              key={stage.id}
              className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2.5"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold)]">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="block truncate text-xs font-bold text-foreground">
                  {(idx + 1).toLocaleString("ar-EG")}. {stage.label}
                </span>
                <small className="block truncate text-[11px] text-muted-foreground">
                  {stage.id === "start"
                    ? startPointLabel
                    : stage.id === "exam" && activeExamStation
                      ? activeExamStation.date
                      : stage.sub}
                </small>
              </div>
              {idx < JOURNEY_STAGES.length - 1 && (
                <ArrowLeft
                  className="hidden size-3.5 shrink-0 text-[var(--sf-gold-muted)] lg:block"
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Subject Switcher + View Mode */}
      {subjectIds.length > 0 && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="اختر المادة">
            {subjectIds.map(id => {
              const meta = getSIESubject(id);
              const isSelected = id === activeSubjectId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectSubject(id)}
                  aria-pressed={isSelected}
                  className={
                    "min-h-9 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors " +
                    (isSelected
                      ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                      : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground hover:border-[var(--sf-gold-border)] hover:text-foreground")
                  }
                >
                  {meta?.nameAr ?? id}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex shrink-0 self-start rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-1"
            role="group"
            aria-label="تجميع المسار"
          >
            <button
              type="button"
              onClick={() => setViewGroupMode("branches")}
              aria-pressed={viewGroupMode === "branches"}
              className={
                "rounded-lg px-2.5 py-1 text-xs font-bold transition-colors " +
                (viewGroupMode === "branches"
                  ? "bg-[var(--sf-gold)] text-[#0B0B0D]"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              الفروع ({branchLanes.length.toLocaleString("ar-EG")})
            </button>
            <button
              type="button"
              onClick={() => setViewGroupMode("units")}
              aria-pressed={viewGroupMode === "units"}
              className={
                "rounded-lg px-2.5 py-1 text-xs font-bold transition-colors " +
                (viewGroupMode === "units"
                  ? "bg-[var(--sf-gold)] text-[#0B0B0D]"
                  : "text-muted-foreground hover:text-foreground")
              }
            >
              الوحدات ({unitLanes.length.toLocaleString("ar-EG")})
            </button>
          </div>
        </div>
      )}

      {/* 7 Canonical States Interactive Filter Legend */}
      {allNodes.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="تصفية الدروس بالحالات السبع"
        >
          <button
            type="button"
            onClick={() => setStateFilter("all")}
            aria-pressed={stateFilter === "all"}
            className={
              "min-h-8 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors " +
              (stateFilter === "all"
                ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-muted-foreground hover:text-foreground")
            }
          >
            الكل ({allNodes.length.toLocaleString("ar-EG")})
          </button>
          {CANONICAL_LESSON_PROGRESS_STATES.map(state => (
            <button
              key={state}
              type="button"
              onClick={() => setStateFilter(current => (current === state ? "all" : state))}
              aria-pressed={stateFilter === state}
              className={
                "inline-flex items-center gap-1 rounded-full transition-opacity " +
                (stateFilter !== "all" && stateFilter !== state ? "opacity-45 hover:opacity-85" : "")
              }
            >
              <StatusBadge
                status={state}
                size="sm"
                label={`${getCanonicalLessonProgressLabel(state)} (${stateCountMap[state].toLocaleString("ar-EG")})`}
              />
            </button>
          ))}
        </div>
      )}

      {/* Finite Map Canvas: Start Station -> Connected Branch/Unit Node Lanes -> Exam Destination */}
      {profile.isLoading || learning.isLoading ? (
        <div className="grid gap-3 py-2">
          <div className="sf-skeleton-shimmer h-24 w-full" />
          <div className="sf-skeleton-shimmer h-24 w-full" />
        </div>
      ) : !subjectIds.length ? (
        <EmptyStateCard
          compact
          title="ملفك الدراسي غير مكتمل"
          description="اختر المواد الدراسية من الإعدادات لتظهر خريطة المذاكرة المحدودة بدروسها الفعلية."
          action={
            <a
              href="/settings/academic"
              className="sf-btn-gold inline-flex min-h-10 items-center gap-2 text-xs"
            >
              استكمال الملف الدراسي
            </a>
          }
        />
      ) : allNodes.length === 0 ? (
        <EmptyStateCard
          compact
          title={`فهرس ${activeSubjectName} قيد الاستكمال`}
          description={
            activeSubjectMeta?.note ??
            "لم يُحمّل فهرس دروس تفصيلي لهذه المادة بعد؛ لا نضيف دروسًا غير موثقة في الخريطة."
          }
        />
      ) : (
        <div className="sf-map-canvas space-y-4 p-3.5 sm:p-4">
          {/* Start Station Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)]/95 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--sf-gold)] bg-[var(--sf-gold)] text-[#0B0B0D]">
                <MapPin className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block text-[11px] font-bold text-[var(--sf-gold)]">
                  نقطة البداية · {activeSubjectName}
                </span>
                <strong className="block truncate text-xs text-foreground sm:text-sm">
                  {startPointLabel}
                </strong>
              </div>
            </div>
            {teacherReferenceLabel && (
              <span className="sf-wine-badge max-w-full truncate">
                مرجع {activeTeacherName ?? "المدرس"}: {teacherReferenceLabel}
              </span>
            )}
          </div>

          {/* Connected Branch / Unit Tracks with Interactive SVG Connectors */}
          <div className="space-y-3">
            {visibleLanes.length === 0 ? (
              <EmptyStateCard
                compact
                title="لا توجد دروس بهذه الحالة"
                description="اختر حالة أخرى من شريط الحالات السبع لعرض الدروس المطابقة."
              />
            ) : (
              visibleLanes.map(lane => {
                const completedInLane = lane.nodes.filter(
                  n => n.canonicalState === "completed" || n.canonicalState === "confirmed_mastery",
                ).length;

                return (
                  <section
                    key={lane.laneId}
                    className="rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]/90 p-3 sm:p-4"
                  >
                    <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-foreground">{lane.title}</h3>
                        {lane.branchBadges.slice(0, 4).map(badge => (
                          <span
                            key={badge}
                            className="rounded-full border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                          >
                            {badge}
                          </span>
                        ))}
                      </div>
                      <span className="sf-gold-pill num text-[11px]">
                        {completedInLane}/{lane.nodes.length} مكتمل
                      </span>
                    </header>

                    {/* Connected SVG Path + Lesson Node Stations */}
                    <div
                      className={
                        isFullModal
                          ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
                          : "flex flex-wrap items-stretch gap-2"
                      }
                      role="list"
                      aria-label={`عقد دروس ${lane.title}`}
                    >
                      {lane.nodes.map((node, nodeIdx) => (
                        <div
                          key={`${lane.laneId}::${node.nodeId}`}
                          className={
                            isFullModal
                              ? "flex min-w-0 items-stretch"
                              : "flex min-w-0 max-w-full flex-1 basis-[210px] items-center gap-1.5"
                          }
                          role="listitem"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenNode(node)}
                            className={
                              "group flex w-full min-w-0 flex-col justify-between gap-2 rounded-xl border p-3 text-right transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-gold)] " +
                              STATE_CARD_BORDER[node.canonicalState]
                            }
                            aria-label={`${node.title} — ${getCanonicalLessonProgressLabel(node.canonicalState)}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className={
                                    "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold num " +
                                    STATE_DOT_COLORS[node.canonicalState]
                                  }
                                >
                                  {nodeIdx + 1}
                                </span>
                                <span className="line-clamp-2 text-xs font-bold leading-5 text-foreground group-hover:text-[var(--sf-gold-bright)]">
                                  {node.title}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <StatusBadge status={node.canonicalState} size="sm" />
                              {node.englishCategoryLabel && (
                                <span className="rounded-md border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                                  {node.englishCategoryLabel}
                                </span>
                              )}
                              {!node.englishCategoryLabel && viewGroupMode === "units" && (
                                <span className="text-[10px] text-muted-foreground">
                                  {node.branchTitle}
                                </span>
                              )}
                            </div>

                            {node.blockerReason && (
                              <p className="line-clamp-1 text-[11px] text-[var(--sf-state-danger)]">
                                سبب التوقف: {node.blockerReason}
                              </p>
                            )}
                          </button>

                          {!isFullModal && nodeIdx < lane.nodes.length - 1 && (
                            <svg
                              width="20"
                              height="16"
                              viewBox="0 0 20 16"
                              fill="none"
                              aria-hidden="true"
                              className="hidden shrink-0 sm:block"
                            >
                              <path
                                d="M18 8H4M4 8L8 4M4 8L8 12"
                                stroke="var(--sf-gold-muted)"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })
            )}
          </div>

          {compact && !expanded && activeLanes.length > 4 && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setExpanded(true)}
                className="rounded-xl border-[var(--sf-gold-border)] text-xs"
              >
                عرض جميع الفروع ({activeLanes.length.toLocaleString("ar-EG")}) في الخريطة الكاملة
              </Button>
            </div>
          )}

          {/* Exam Destination Station */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sf-wine-border)] bg-[linear-gradient(135deg,var(--sf-wine-subtle),var(--sf-bg-elevated))] px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine)] text-[#F5F2EC]">
                <Flag className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block text-[11px] font-bold text-[var(--sf-gold)]">
                  محطة الامتحان النهائية للمسار
                </span>
                {activeExamStation ? (
                  <strong className="block truncate text-xs font-bold text-foreground sm:text-sm">
                    امتحان {activeExamStation.subjectName} —{" "}
                    {new Intl.DateTimeFormat("ar-EG", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      timeZone: "Africa/Cairo",
                    }).format(new Date(activeExamStation.date + "T12:00:00"))}
                  </strong>
                ) : (
                  <strong className="block truncate text-xs font-bold text-foreground sm:text-sm">
                    وجهة امتحان {activeSubjectName} (يتأكد تاريخها من جدول المدرسة)
                  </strong>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ConfirmationBadge
                status={activeExamStation?.schoolConfirmed ? "confirmed" : "estimated"}
                label={
                  activeExamStation
                    ? activeExamStation.schoolConfirmed
                      ? "موعد مؤكد"
                      : "موعد تقديري (مديرية القاهرة)"
                    : "موعد غير مؤكد بعد"
                }
                size="sm"
              />
              <a
                href="/exams"
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] px-2.5 text-[11px] font-bold text-foreground hover:border-[var(--sf-gold)]"
              >
                مركز الامتحانات والجداول
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <style>{`
        dialog.sf-finite-map-dialog:modal {
          overscroll-behavior: contain;
        }
        dialog.sf-finite-map-dialog::backdrop {
          overflow: hidden;
          overscroll-behavior: contain;
          background: rgba(6, 6, 8, 0.84);
          backdrop-filter: blur(10px);
        }
      `}</style>

      <SurfaceCard
        variant="elevated"
        padding="md"
        className={"space-y-4 " + className}
        data-testid="finite-study-map"
      >
        <SectionHeader
          eyebrow="خريطة المسار المحدود"
          title="رحلة المذاكرة من البداية إلى الامتحان"
          description="انقر على أي درس لفتح تفاصيله وتحديث حالته ضمن الحالات السبع المعتمدة."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="expand-study-map"
              onClick={() => setExpanded(true)}
              className="min-h-10 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] text-xs font-bold hover:border-[var(--sf-gold)]"
            >
              <Maximize2 className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
              توسيع الخريطة الكاملة
            </Button>
          }
        />

        {renderMapBody(false)}
      </SurfaceCard>

      {/* Native Accessible Full-Map Expansion Dialog */}
      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby={dialogTitleId}
        onCancel={() => setExpanded(false)}
        onClose={() => setExpanded(false)}
        dir="rtl"
        className="sf-finite-map-dialog m-auto h-[min(94dvh,920px)] w-[min(96vw,1320px)] max-w-none overflow-y-auto rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] p-4 text-foreground shadow-2xl sm:p-6"
      >
        <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)]/95 pb-3 backdrop-blur-md">
          <div className="min-w-0">
            <span className="eyebrow block">العرض الكامل للخريطة</span>
            <h1 id={dialogTitleId} className="text-base font-bold text-foreground sm:text-lg">
              خريطة المذاكرة المحدودة — {activeSubjectName || "كل المواد"}
            </h1>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            autoFocus
            onClick={() => setExpanded(false)}
            aria-label="إغلاق الخريطة الكاملة"
            className="min-h-10 rounded-xl border-[var(--sf-gold-border)]"
          >
            <Minimize2 className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">إغلاق العرض الكامل</span>
            <X className="size-4 sm:hidden" aria-hidden="true" />
          </Button>
        </div>

        {expanded && renderMapBody(true)}
      </dialog>
    </>
  );
}
