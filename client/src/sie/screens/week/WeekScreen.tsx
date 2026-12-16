import React, { useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import { MonthCalendar, type CalendarDay } from "./MonthCalendar";
import styles from "./WeekScreen.module.css";

/**
 * الأسبوع as a calendar: a month grid that owns the screen, a week strip for
 * the week you are standing in, and the selected day's plan underneath it.
 * The selected date lives in the URL, so a reload returns to the same day.
 */
export function WeekScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const rootRef = useRef<HTMLDivElement>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${snapshot?.plan.days.length ?? 0}`);

  const days = snapshot?.plan.days ?? [];
  const todayIso = days[0]?.date ?? "";
  const fromUrl = new URLSearchParams(search).get("date");
  const selectedIso = fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : todayIso;

  const select = (iso: string) => setLocation(`/week?date=${iso}`);

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }
    if (days.length === 0) {
      return (
        <EmptyState
          body={AR.week.emptyBody}
          actionLabel={AR.states.emptyAction}
          onAction={() => setLocation("/welcome")}
        />
      );
    }

    const calendarDays: CalendarDay[] = days.map((day) => ({
      date: day.date,
      dayLabel: day.dayLabel,
      capMin: day.capMin,
      loadMin: day.loadMin,
      isBuffer: day.isBuffer,
      examIds: day.examIds,
      nodes: day.nodes.map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        lessonLabels: node.lessonLabels,
        source: node.source
          ? { label: node.source.label, teacherName: node.source.teacherName, platform: node.source.platform }
          : null,
        reasonText: node.reason?.text,
      })),
    }));

    return (
      <div className={styles.weekWrap} ref={rootRef}>
        <MonthCalendar
          days={calendarDays}
          todayIso={todayIso}
          mode={snapshot.plan.mode}
          selectedIso={selectedIso}
          onSelect={select}
        />
      </div>
    );
  };

  return (
    <AppShell title={AR.week.screenTitle} accent="none" activeRoute="/week" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default WeekScreen;
