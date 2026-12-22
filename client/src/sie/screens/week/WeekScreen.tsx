import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { EmptyState, ErrorState, Skeleton } from "../../primitives";
import { addDays } from "./calendarGrid";
import { WeekBoard } from "./WeekBoard";
import { MonthCalendar } from "./MonthCalendar";
import { NodeSheet, type SheetNode } from "../canvas2/NodeSheet";
import { CapturedLectures } from "../board/CapturedLectures";
import { buildMonthViewModel, buildWeekViewModel } from "@/features/week/domain/weekSelectors";
import type { TaskItem, WeekViewMode } from "@/features/week/domain/types";
import { WeekPageShell } from "@/features/week/components/WeekPageShell";
import { WeekTopBar } from "@/features/week/components/WeekTopBar";
import { ProfileCompletionNudge } from "@/features/week/components/ProfileCompletionNudge";
import { WeekPulseHeader } from "@/features/week/components/WeekPulseHeader";
import { SevenDayRhythmStrip } from "@/features/week/components/SevenDayRhythmStrip";
import styles from "./WeekScreen.module.css";

const VIEW_STORAGE_KEY = "mehwar.calendar.view";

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

function toSheetNode(task: TaskItem): SheetNode {
  return {
    id: task.id,
    title: task.title,
    subjectName: task.subjectName,
    kind: task.kind,
    estimateMin: task.estimateMin,
    status: task.rawStatus,
    lessonLabels: task.lessonLabels,
    skillTitles: task.skillTitles,
    resources: task.resources,
    source: task.sourceLabel
      ? {
          label: task.sourceLabel,
          teacherName: task.teacherName ?? "",
          platform: task.platform ?? "other",
          openedAt: task.openedAt,
        }
      : null,
  };
}

export function WeekScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const isWide = useIsWideWeek();

  const [moreOpen, setMoreOpen] = useState(false);
  const [sheetTask, setSheetTask] = useState<TaskItem | null>(null);
  const [pinnedTaskId, setPinnedTaskId] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const days = snapshot?.plan.days ?? [];
  const todayIso = snapshot?.todayIso ?? days[0]?.date ?? "2026-12-22";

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
    () => buildWeekViewModel(snapshot, selectedIso),
    [snapshot, selectedIso],
  );
  const monthVm = useMemo(
    () => buildMonthViewModel(snapshot, selectedIso),
    [snapshot, selectedIso],
  );
  const activeVm = view === "month" ? monthVm : weekVm;

  // Keep pinned desktop aside task synced with live snapshot
  const activeAsideTask = useMemo<TaskItem | null>(() => {
    const allTasks = activeVm.days.flatMap((d) => d.tasks);
    if (pinnedTaskId) {
      const found = allTasks.find((t) => t.id === pinnedTaskId);
      if (found) return found;
    }
    const dayTasks = activeVm.selectedDay?.tasks ?? [];
    return (
      dayTasks.find((t) => t.status === "upcoming") ??
      dayTasks[0] ??
      allTasks.find((t) => t.status === "upcoming") ??
      allTasks[0] ??
      null
    );
  }, [activeVm, pinnedTaskId]);

  const deviceLimit = (snapshot?.viewer?.trialStatus ?? null) === "device_limit";
  const trialDaysLeft = useMemo(() => {
    const endsAt = snapshot?.viewer?.trialEndsAt ?? null;
    if (!endsAt || !snapshot?.todayIso) return null;
    const msLeft = Date.parse(endsAt) - Date.parse(`${snapshot.todayIso}T00:00:00Z`);
    if (Number.isNaN(msLeft)) return null;
    return Math.max(0, Math.ceil(msLeft / 86400000));
  }, [snapshot?.viewer?.trialEndsAt, snapshot?.todayIso]);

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

  if (isLoading) {
    return (
      <WeekPageShell
        snapshot={snapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        primaryContent={<Skeleton variant="list" />}
      />
    );
  }

  if (isError || !snapshot) {
    return (
      <WeekPageShell
        snapshot={snapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        primaryContent={
          <ErrorState
            message={error instanceof Error ? error.message : AR.states.errorTitle}
            onRetry={() => void refetch()}
          />
        }
      />
    );
  }

  if (days.length === 0) {
    return (
      <WeekPageShell
        snapshot={snapshot}
        moreOpen={moreOpen}
        onMoreOpenChange={setMoreOpen}
        topBar={topBar}
        nudge={<ProfileCompletionNudge interviewCompleted={snapshot.settings.interviewCompleted} />}
        primaryContent={
          <div className={styles.emptyWrap}>
            {trialNotice}
            <EmptyState
              body={AR.week.emptyBody}
              actionLabel={AR.states.emptyAction}
              onAction={() => setLocation("/welcome")}
            />
          </div>
        }
      />
    );
  }

  const handleRhythmDayClick = (iso: string) => {
    setOpenDay(iso);
    if (iso !== selectedIso) selectDate(iso, "week");
    const target = document.querySelector<HTMLElement>(`[data-day="${iso}"]`);
    if (target) {
      const reduce =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    }
  };

  const handleTaskOpen = (task: TaskItem) => {
    setPinnedTaskId(task.id);
    if (!isWide) {
      setSheetTask(task);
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

      {activeAsideTask ? (
        <section className={styles.asideCard} aria-label="تفاصيل المهمة المفتوحة" data-aside-task="true">
          <div className={styles.asideHead}>
            <h2 className={styles.asideTitle}>المهمة المختارة</h2>
            <span className={styles.asideSub}>
              {activeAsideTask.subjectName}
              {activeAsideTask.formattedDuration ? ` · ${activeAsideTask.formattedDuration}` : ""}
            </span>
          </div>
          <p className={styles.taskTitle} dir="auto">
            {activeAsideTask.title}
          </p>
          {activeAsideTask.teacherName ? (
            <p className={styles.taskMeta}>المدرس: {activeAsideTask.teacherName}</p>
          ) : null}
          {activeAsideTask.status === "locked" && activeAsideTask.prerequisiteLessonTitle ? (
            <p className={styles.taskLockNote}>
              مرتبطة بـ «{activeAsideTask.prerequisiteLessonTitle}» — خلّصه الأول عشان تتفتح.
            </p>
          ) : activeAsideTask.reasonText ? (
            <p className={styles.taskMeta}>{activeAsideTask.reasonText}</p>
          ) : null}
          <div className={styles.taskActions}>
            {activeAsideTask.status === "done" ? (
              <span className={styles.doneBadge}>خلصت</span>
            ) : activeAsideTask.status === "upcoming" ? (
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={actions.completeNode.isPending}
                onClick={() =>
                  actions.completeNode.mutate({
                    nodeId: activeAsideTask.id,
                    actualMin: activeAsideTask.knownMinutes,
                  })
                }
              >
                خلصت
              </button>
            ) : null}
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setSheetTask(activeAsideTask)}
            >
              التفاصيل والخطوات
            </button>
          </div>
        </section>
      ) : null}
    </>
  ) : undefined;

  const primaryContent = (
    <>
      {isWide ? rhythmStripNode : null}
      {trialNotice}

      {view === "week" && !weekVm.hasArabicInWeek ? (
        <div className={styles.waitingNote}>
          <b>اللغة العربية مش في خطة الأسبوع</b>
          <span>المنصة اللي بتنزّل محاضرات العربي مش بتنشر دلوقتي، فمفيش حصص عربي في الأسبوع ده.</span>
        </div>
      ) : null}

      <div key={view} data-view={view}>
        {view === "week" ? (
          <WeekBoard
            days={weekVm.days}
            todayIso={todayIso}
            openIso={openDay}
            selectedNodeId={activeAsideTask?.id ?? null}
            onToggleDay={(iso) => setOpenDay((prev) => (prev === iso ? null : iso))}
            onSelect={(iso) => setLocation(`/horizon?date=${iso}`)}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
            onOpen={handleTaskOpen}
          />
        ) : (
          <MonthCalendar
            viewModel={monthVm}
            onSelect={(iso) => selectDate(iso, "month")}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
            onOpenTask={handleTaskOpen}
            hideHead
          />
        )}
      </div>

      <CapturedLectures archive={activeVm.lectureArchive} />

      <NodeSheet
        node={sheetTask ? toSheetNode(sheetTask) : null}
        active={Boolean(sheetTask && sheetTask.status !== "done")}
        open={Boolean(sheetTask)}
        onOpenChange={(open) => {
          if (!open) setSheetTask(null);
        }}
        completing={actions.completeNode.isPending}
        onComplete={(node) => {
          actions.completeNode.mutate({
            nodeId: node.id,
            actualMin: sheetTask?.knownMinutes ?? node.estimateMin,
          });
          setSheetTask(null);
        }}
        onReopen={(node) => {
          actions.reopenNode.mutate({ nodeId: node.id });
          setSheetTask(null);
        }}
      />
    </>
  );

  return (
    <WeekPageShell
      snapshot={snapshot}
      moreOpen={moreOpen}
      onMoreOpenChange={setMoreOpen}
      topBar={topBar}
      mobileHero={mobileHero}
      nudge={<ProfileCompletionNudge interviewCompleted={snapshot.settings.interviewCompleted} />}
      primaryContent={primaryContent}
      desktopAside={desktopAside}
    />
  );
}

export default WeekScreen;
