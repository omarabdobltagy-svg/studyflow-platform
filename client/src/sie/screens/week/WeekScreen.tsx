import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import type { CoreBootstrapSnapshot } from "@core/types";
import { arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { addDays } from "./calendarGrid";
import {
  buildMonthViewModel,
  buildWeekViewModel,
  normalizeTitle,
} from "@/features/week/domain/weekSelectors";
import type { TaskItem, WeekViewMode } from "@/features/week/domain/types";
import { WeekPageShell } from "@/features/week/components/WeekPageShell";
import { WeekTopBar } from "@/features/week/components/WeekTopBar";
import { ProfileCompletionNudge } from "@/features/week/components/ProfileCompletionNudge";
import { WeekPulseHeader } from "@/features/week/components/WeekPulseHeader";
import { SevenDayRhythmStrip } from "@/features/week/components/SevenDayRhythmStrip";
import { WeekAgendaList } from "@/features/week/components/WeekAgendaList";
import { UnscheduledLecturesAccordion } from "@/features/week/components/UnscheduledLecturesAccordion";
import { MonthGridView } from "@/features/week/components/MonthGridView";
import { MonthSelectedDayPanel } from "@/features/week/components/MonthSelectedDayPanel";
import { TaskDetailSheet } from "@/features/week/components/TaskDetailSheet";
import {
  WeekAsideSkeleton,
  WeekMobileHeroSkeleton,
  WeekPrimarySkeleton,
} from "@/features/week/components/WeekSkeleton";
import { WeekEmptyState } from "@/features/week/components/WeekEmptyState";
import { WeekErrorState } from "@/features/week/components/WeekErrorState";
import styles from "./WeekScreen.module.css";

const VIEW_STORAGE_KEY = "mehwar.calendar.view";
const UNDO_TOAST_MS = 4000;

type WeekToastState =
  | { kind: "undo"; taskId: string; title: string }
  | { kind: "error"; message: string }
  | null;

function useIsWideWeek(): boolean {
  const query = "(min-width: 1024px)";
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return wide;
}

export function WeekScreen() {
  const { data: snapshot, isLoading, isError, isFetching, refetch } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const isWide = useIsWideWeek();

  const [moreOpen, setMoreOpen] = useState(false);
  const [openSheetTaskId, setOpenSheetTaskId] = useState<string | null>(null);
  const [pinnedTaskId, setPinnedTaskId] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [focusSeq, setFocusSeq] = useState(0);

  // Synchronous optimistic overrides so drawer, dots, and pulse update in the same frame (< 50ms)
  const [optimisticStatusById, setOptimisticStatusById] = useState<
    Record<string, "done" | "active">
  >({});
  const [optimisticStepsByKey, setOptimisticStepsByKey] = useState<
    Record<string, boolean>
  >({});
  const [toast, setToast] = useState<WeekToastState>(null);
  const toastTimerRef = useRef<number | null>(null);

  const clearToastTimer = () => {
    if (toastTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearToastTimer();
  }, []);

  const effectiveSnapshot = useMemo<CoreBootstrapSnapshot | null | undefined>(() => {
    if (!snapshot) return snapshot;
    const hasStatusOverrides = Object.keys(optimisticStatusById).length > 0;
    const hasStepOverrides = Object.keys(optimisticStepsByKey).length > 0;
    if (!hasStatusOverrides && !hasStepOverrides) return snapshot;

    return {
      ...snapshot,
      plan: {
        ...snapshot.plan,
        days: snapshot.plan.days.map((day) => ({
          ...day,
          nodes: day.nodes.map((node) => {
            const statusOverride = optimisticStatusById[node.id];
            let nextMethod = node.method;
            if (hasStepOverrides && node.method?.steps?.length) {
              let changed = false;
              const nextSteps = node.method.steps.map((st) => {
                const key = `${node.id}::${st.id}`;
                if (key in optimisticStepsByKey) {
                  changed = true;
                  return { ...st, done: optimisticStepsByKey[key] };
                }
                return st;
              });
              if (changed) {
                nextMethod = { ...node.method, steps: nextSteps };
              }
            }
            if (!statusOverride && nextMethod === node.method) return node;
            return {
              ...node,
              ...(statusOverride ? { status: statusOverride } : {}),
              method: nextMethod,
            };
          }),
        })),
      },
    };
  }, [snapshot, optimisticStatusById, optimisticStepsByKey]);

  const days = effectiveSnapshot?.plan.days ?? [];
  const todayIso = effectiveSnapshot?.todayIso ?? days[0]?.date ?? "2026-12-22";

  const params = useMemo(() => new URLSearchParams(search), [search]);
  const fromUrl = params.get("date");
  const selectedIso = fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : todayIso;

  const rawView = params.get("view");
  const rememberedView = useMemo<WeekViewMode | null>(() => {
    try {
      const saved = localStorage.getItem(VIEW_STORAGE_KEY);
      return saved === "month" || saved === "week" ? saved : null;
    } catch {
      return null;
    }
  }, []);

  const view: WeekViewMode =
    rawView === "month" || rawView === "week"
      ? rawView
      : rememberedView === "month"
        ? "month"
        : "week";

  const wantsDay = rawView === "day";
  useEffect(() => {
    if (wantsDay) setLocation(`/horizon${selectedIso === todayIso ? "" : `?date=${selectedIso}`}`);
  }, [wantsDay, selectedIso, todayIso, setLocation]);

  const [stageReady, setStageReady] = useState(true);
  const prevViewRef = useRef<WeekViewMode>(view);
  useEffect(() => {
    if (prevViewRef.current === view) return;
    prevViewRef.current = view;
    setStageReady(false);
    const id = window.requestAnimationFrame(() => {
      setStageReady(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [view]);

  const selectDate = (iso: string, nextView: WeekViewMode = view) => {
    setLocation(`/week?date=${iso}&view=${nextView}`);
  };

  const handleViewChange = (next: WeekViewMode) => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* private mode: continue with URL state */
    }
    selectDate(selectedIso, next);
  };

  const handleShiftPeriod = (delta: -1 | 1) => {
    if (view === "month") {
      const [y, m] = selectedIso.split("-").map(Number);
      const nextMonth = m + delta;
      const year = nextMonth < 1 ? y - 1 : nextMonth > 12 ? y + 1 : y;
      const month = nextMonth < 1 ? 12 : nextMonth > 12 ? 1 : nextMonth;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const wanted = Number(selectedIso.slice(8, 10)) || 1;
      selectDate(
        `${year}-${String(month).padStart(2, "0")}-${String(Math.min(wanted, lastDay)).padStart(2, "0")}`,
      );
      return;
    }
    selectDate(addDays(selectedIso, 7 * delta));
  };

  const handleJumpToday = () => {
    setOpenDay(todayIso);
    selectDate(todayIso);
  };

  // Single Source of Truth selectors
  const weekVm = useMemo(
    () => buildWeekViewModel(effectiveSnapshot, selectedIso),
    [effectiveSnapshot, selectedIso],
  );
  const monthVm = useMemo(
    () => buildMonthViewModel(effectiveSnapshot, selectedIso),
    [effectiveSnapshot, selectedIso],
  );
  const activeVm = view === "month" ? monthVm : weekVm;

  const allActiveTasks = useMemo(
    () => activeVm.days.flatMap((d) => d.tasks),
    [activeVm.days],
  );

  // Live resolved task for mobile Bottom Sheet
  const activeSheetTask = useMemo<TaskItem | null>(() => {
    if (!openSheetTaskId) return null;
    return (
      allActiveTasks.find((t) => t.id === openSheetTaskId) ??
      weekVm.days.flatMap((d) => d.tasks).find((t) => t.id === openSheetTaskId) ??
      monthVm.days.flatMap((d) => d.tasks).find((t) => t.id === openSheetTaskId) ??
      null
    );
  }, [openSheetTaskId, allActiveTasks, weekVm.days, monthVm.days]);

  // Live resolved task for desktop sticky aside drawer
  const activeAsideTask = useMemo<TaskItem | null>(() => {
    if (pinnedTaskId) {
      const found = allActiveTasks.find((t) => t.id === pinnedTaskId);
      if (found) return found;
    }
    const dayTasks = activeVm.selectedDay?.tasks ?? [];
    return (
      dayTasks.find((t) => t.status === "upcoming") ??
      dayTasks[0] ??
      allActiveTasks.find((t) => t.status === "upcoming") ??
      allActiveTasks[0] ??
      null
    );
  }, [activeVm.selectedDay, allActiveTasks, pinnedTaskId]);

  const handleCompleteTask = (nodeId: string, actualMin: number, title?: string) => {
    clearToastTimer();
    setOptimisticStatusById((prev) => ({ ...prev, [nodeId]: "done" }));
    setToast({
      kind: "undo",
      taskId: nodeId,
      title: title ?? "المهمة",
    });
    if (typeof window !== "undefined") {
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) =>
          cur && cur.kind === "undo" && cur.taskId === nodeId ? null : cur,
        );
        toastTimerRef.current = null;
      }, UNDO_TOAST_MS);
    }

    actions.completeNode.mutate(
      { nodeId, actualMin },
      {
        onSuccess: () => {
          setOptimisticStatusById((prev) => {
            if (!(nodeId in prev)) return prev;
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
        },
        onError: () => {
          clearToastTimer();
          setOptimisticStatusById((prev) => {
            if (!(nodeId in prev)) return prev;
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
          setToast({
            kind: "error",
            message: "ما قدرناش نحفظ الإنجاز دلوقتي — رجّعنا المهمة لحالتها.",
          });
        },
      },
    );
  };

  const handleReopenTask = (nodeId: string) => {
    clearToastTimer();
    setToast(null);
    setOptimisticStatusById((prev) => ({ ...prev, [nodeId]: "active" }));

    actions.reopenNode.mutate(
      { nodeId },
      {
        onSuccess: () => {
          setOptimisticStatusById((prev) => {
            if (!(nodeId in prev)) return prev;
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
        },
        onError: () => {
          setOptimisticStatusById((prev) => {
            if (!(nodeId in prev)) return prev;
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
          setToast({
            kind: "error",
            message: "ما قدرناش ننفّذ التراجع دلوقتي — جرّب تاني.",
          });
        },
      },
    );
  };

  const handleToggleStep = (nodeId: string, stepId: string, done: boolean) => {
    const key = `${nodeId}::${stepId}`;
    setOptimisticStepsByKey((prev) => ({ ...prev, [key]: done }));
    actions.toggleMethodStep.mutate(
      { nodeId, stepId, done },
      {
        onSuccess: () => {
          setOptimisticStepsByKey((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
          });
        },
        onError: () => {
          setOptimisticStepsByKey((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
          });
        },
      },
    );
  };

  const handleGoToPrerequisite = (task: TaskItem) => {
    const targetNorm = task.prerequisiteLessonTitle
      ? normalizeTitle(task.prerequisiteLessonTitle)
      : "";
    const planDays = effectiveSnapshot?.plan.days ?? [];
    for (const day of planDays) {
      for (const node of day.nodes) {
        const matchesId = Boolean(
          task.prerequisiteLessonId && node.id === task.prerequisiteLessonId,
        );
        const matchesTitle = Boolean(
          targetNorm &&
            (normalizeTitle(node.title) === targetNorm ||
              (node.lessonLabels ?? []).some((lbl) => normalizeTitle(lbl) === targetNorm)),
        );
        if (matchesId || matchesTitle) {
          setPinnedTaskId(node.id);
          if (!isWide) setOpenSheetTaskId(node.id);
          selectDate(day.date, view);
          return;
        }
      }
    }
    setOpenSheetTaskId(null);
    setLocation("/horizon");
  };

  const deviceLimit = (effectiveSnapshot?.viewer?.trialStatus ?? null) === "device_limit";
  const trialDaysLeft = useMemo(() => {
    const endsAt = effectiveSnapshot?.viewer?.trialEndsAt ?? null;
    if (!endsAt || !effectiveSnapshot?.todayIso) return null;
    const msLeft = Date.parse(endsAt) - Date.parse(`${effectiveSnapshot.todayIso}T00:00:00Z`);
    if (Number.isNaN(msLeft)) return null;
    return Math.max(0, Math.ceil(msLeft / 86400000));
  }, [effectiveSnapshot?.viewer?.trialEndsAt, effectiveSnapshot?.todayIso]);

  const trialNotice =
    deviceLimit || trialDaysLeft !== null ? (
      <div className={styles.trialBanner}>
        <span>
          {deviceLimit
            ? "الجهاز ده خد تجربته المجانية قبل كده. حسابك شغال وكل حاجة فيه محفوظة، ومفيش فترة تجريبية على الحساب ده."
            : trialDaysLeft !== null && trialDaysLeft > 0
              ? `فاضل ${arDigits(trialDaysLeft)} ${trialDaysLeft === 1 ? "يوم" : "أيام"} في تجربتك المجانية — وكل حاجة عندك بتفضل زي ما هي.`
              : "تجربتك المجانية خلصت — وكل حاجة عندك بتفضل زي ما هي."}
        </span>
        <a href="/terms" target="_blank" rel="noreferrer">
          الشروط
        </a>
      </div>
    ) : null;

  const topBar = (
    <WeekTopBar
      view={view}
      periodLabelAr={activeVm.periodLabelAr}
      selectedIso={selectedIso}
      todayIso={todayIso}
      isCurrentPeriod={activeVm.isCurrentPeriod}
      onViewChange={handleViewChange}
      onShiftPeriod={handleShiftPeriod}
      onSelectDate={(iso) => {
        setOpenDay(iso);
        selectDate(iso);
      }}
      onJumpToday={handleJumpToday}
      onOpenMore={() => setMoreOpen(true)}
    />
  );

  if (isLoading && !effectiveSnapshot) {
    return (
      <WeekPageShell
        snapshot={effectiveSnapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        mobileHero={!isWide ? <WeekMobileHeroSkeleton view={view} /> : null}
        primaryContent={<WeekPrimarySkeleton view={view} isWide={isWide} />}
        desktopAside={isWide ? <WeekAsideSkeleton /> : undefined}
      />
    );
  }

  if (!effectiveSnapshot && isError) {
    return (
      <WeekPageShell
        snapshot={effectiveSnapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        primaryContent={
          <WeekErrorState
            variant="full"
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        }
      />
    );
  }

  if (!effectiveSnapshot) {
    return (
      <WeekPageShell
        snapshot={effectiveSnapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        primaryContent={
          <WeekErrorState
            variant="full"
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        }
      />
    );
  }

  const refreshErrorBanner =
    isError || effectiveSnapshot.plan.lastKnown ? (
      <WeekErrorState
        variant="banner"
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    ) : null;

  if (days.length === 0) {
    return (
      <WeekPageShell
        snapshot={effectiveSnapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        statusBanner={refreshErrorBanner}
        nudge={
          <ProfileCompletionNudge
            interviewCompleted={effectiveSnapshot.settings.interviewCompleted}
          />
        }
        primaryContent={
          <div className={styles.emptyWrap}>
            {trialNotice}
            <WeekEmptyState
              variant="empty"
              onAction={() => setLocation("/welcome")}
            />
          </div>
        }
      />
    );
  }

  const handleRhythmDayClick = (iso: string) => {
    setOpenDay(iso);
    setFocusSeq((n) => n + 1);
    if (iso !== selectedIso) selectDate(iso, "week");
  };

  const handleTaskOpen = (task: TaskItem) => {
    setPinnedTaskId(task.id);
    if (!isWide) {
      setOpenSheetTaskId(task.id);
    }
  };

  const pulseNode = (
    <WeekPulseHeader
      pulseSentenceAr={activeVm.pulseSentenceAr}
      formattedTotalDuration={activeVm.formattedTotalDuration}
      nearestExam={activeVm.nearestExam}
      momentum={activeVm.momentum}
    />
  );

  const rhythmStripNode =
    view === "week" ? (
      <SevenDayRhythmStrip
        days={weekVm.days}
        selectedIso={openDay ?? selectedIso}
        onSelectDay={handleRhythmDayClick}
      />
    ) : null;

  const mobileHero = !isWide ? (
    <div className={styles.mobileHero} data-week-mobile-hero="true">
      {pulseNode}
      {rhythmStripNode}
    </div>
  ) : null;

  const desktopAside = isWide ? (
    <>
      {pulseNode}

      {activeVm.upcomingExams.length > 0 ? (
        <section className={styles.asideCard} aria-label="الامتحانات القادمة" data-aside-exams="true">
          <div className={styles.asideHead}>
            <h2 className={styles.asideTitle}>الامتحانات القادمة</h2>
            <span className={styles.asideSub}>{arDigits(activeVm.upcomingExams.length)}</span>
          </div>
          <ul className={styles.examList}>
            {activeVm.upcomingExams.slice(0, 3).map((exam) => (
              <li key={exam.id} className={styles.examRow} data-status={exam.status}>
                <span className={styles.examSubject}>{exam.subjectName}</span>
                <span className={styles.examDate}>
                  {exam.status === "estimated" ? `تقديري · ${exam.dateLabel}` : exam.dateLabel}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <TaskDetailSheet
        task={activeAsideTask}
        mode="inline"
        open={Boolean(activeAsideTask)}
        onClose={() => {}}
        onComplete={(task) => handleCompleteTask(task.id, task.knownMinutes, task.title)}
        onReopen={(task) => handleReopenTask(task.id)}
        onToggleStep={handleToggleStep}
        onGoToPrerequisite={handleGoToPrerequisite}
      />
    </>
  ) : undefined;

  const primaryContent = (
    <>
      {isWide ? rhythmStripNode : null}
      {trialNotice}

      {view === "week" && weekVm.totalTasks > 0 && !weekVm.hasArabicInWeek ? (
        <div className={styles.waitingNote}>
          <b>اللغة العربية مش في خطة الأسبوع</b>
          <span>المنصة اللي بتنزّل محاضرات العربي مش بتنشر دلوقتي، فمفيش حصص عربي في الأسبوع ده.</span>
        </div>
      ) : null}

      <div
        key={view}
        data-view={view}
        data-week-view-stage="true"
        data-ready={stageReady ? "true" : "false"}
      >
        {view === "week" ? (
          <div className={styles.monthStack}>
            {weekVm.totalTasks === 0 ? (
              <WeekEmptyState
                variant="empty"
                onAction={() => setLocation("/horizon")}
                secondaryLabel={!weekVm.isCurrentPeriod ? "ارجع للنهاردة" : undefined}
                onSecondaryAction={!weekVm.isCurrentPeriod ? handleJumpToday : undefined}
              />
            ) : weekVm.doneTasks >= weekVm.totalTasks ? (
              <WeekEmptyState
                variant="allDone"
                doneTasks={weekVm.doneTasks}
                formattedDuration={weekVm.formattedTotalDuration}
                onNextWeek={() => handleShiftPeriod(1)}
              />
            ) : null}

            <WeekAgendaList
              days={weekVm.days}
              todayIso={todayIso}
              focusedIso={openDay}
              focusSeq={focusSeq}
              selectedTaskId={activeAsideTask?.id ?? null}
              onCompleteTask={(nodeId, actualMin) => {
                const found = allActiveTasks.find((t) => t.id === nodeId);
                handleCompleteTask(nodeId, actualMin, found?.title);
              }}
              onReopenTask={handleReopenTask}
              onOpenTask={handleTaskOpen}
              onSelectPinTask={(task) => setPinnedTaskId(task.id)}
            />
          </div>
        ) : (
          <div className={styles.monthStack} data-month-view="true">
            <MonthGridView
              viewModel={monthVm}
              onSelectDay={(iso) => selectDate(iso, "month")}
            />
            <MonthSelectedDayPanel
              day={monthVm.selectedDay}
              todayIso={todayIso}
              selectedTaskId={activeAsideTask?.id ?? null}
              onCompleteTask={(nodeId, actualMin) => {
                const found = monthVm.selectedDay.tasks.find((t) => t.id === nodeId);
                handleCompleteTask(nodeId, actualMin, found?.title);
              }}
              onReopenTask={handleReopenTask}
              onOpenTask={handleTaskOpen}
              onSelectPinTask={(task) => setPinnedTaskId(task.id)}
            />
          </div>
        )}
      </div>

      <UnscheduledLecturesAccordion archive={activeVm.lectureArchive} />

      {!isWide ? (
        <TaskDetailSheet
          task={activeSheetTask}
          mode="sheet"
          open={Boolean(activeSheetTask)}
          onClose={() => setOpenSheetTaskId(null)}
          onComplete={(task) => handleCompleteTask(task.id, task.knownMinutes, task.title)}
          onReopen={(task) => handleReopenTask(task.id)}
          onToggleStep={handleToggleStep}
          onGoToPrerequisite={handleGoToPrerequisite}
        />
      ) : null}

      {toast ? (
        <div
          className={styles.toastBar}
          role={toast.kind === "error" ? "alert" : "status"}
          aria-live={toast.kind === "error" ? "assertive" : "polite"}
          data-week-toast={toast.kind}
        >
          <p className={styles.toastText}>
            {toast.kind === "undo"
              ? `تم إنجاز «${toast.title}»`
              : toast.message}
          </p>
          {toast.kind === "undo" ? (
            <button
              type="button"
              className={styles.toastActionBtn}
              data-toast-undo-btn="true"
              onClick={() => handleReopenTask(toast.taskId)}
            >
              تراجع
            </button>
          ) : (
            <button
              type="button"
              className={styles.toastActionBtn}
              data-toast-dismiss-btn="true"
              onClick={() => setToast(null)}
            >
              إغلاق
            </button>
          )}
        </div>
      ) : null}
    </>
  );

  return (
    <WeekPageShell
      snapshot={effectiveSnapshot}
      moreOpen={moreOpen}
      onMoreOpenChange={setMoreOpen}
      topBar={topBar}
      statusBanner={refreshErrorBanner}
      mobileHero={mobileHero}
      nudge={
        <ProfileCompletionNudge
          interviewCompleted={effectiveSnapshot.settings.interviewCompleted}
        />
      }
      primaryContent={primaryContent}
      desktopAside={desktopAside}
    />
  );
}

export default WeekScreen;
