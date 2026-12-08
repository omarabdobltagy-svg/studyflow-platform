import type { CanonicalLessonProgressState } from "@shared/sie-lesson-state";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type CanonicalTaskDetailPayload = {
  taskId?: number;
  planTaskId?: string;
  title: string;
  description?: string | null;
  subjectId?: string | null;
  subjectName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  nodeId?: string | null;
  lessonTitle?: string | null;
  teacherName?: string | null;
  status?: string;
  lessonState?: CanonicalLessonProgressState;
  priority?: string;
  dueDate?: string | Date | null;
  estimatedMinutes?: number | null;
  source?: "daily_plan" | "tasks" | "study_map" | "curriculum" | "calendar" | "home";
  confirmationStatus?: "confirmed" | "estimated";
  reviewUrl?: string | null;
  notes?: string | null;
};

export type CanonicalLessonDetailPayload = {
  subjectId: string;
  subjectName?: string;
  branchId: string;
  branchName?: string;
  nodeId: string;
  lessonTitle: string;
  teacherId?: string | null;
  teacherName?: string | null;
  state?: CanonicalLessonProgressState;
  blockerReason?: string | null;
  homeworkCompleted?: boolean;
  examPassed?: boolean;
  masteryConfirmed?: boolean;
  linkedTaskId?: number;
  confirmationStatus?: "confirmed" | "estimated";
};

export type CanonicalActiveDetail =
  | { kind: "task"; data: CanonicalTaskDetailPayload }
  | { kind: "lesson"; data: CanonicalLessonDetailPayload }
  | null;

export type ShellContextValue = {
  isInsidePersistentShell: boolean;
  activeDetail: CanonicalActiveDetail;
  openTaskDetail: (payload: CanonicalTaskDetailPayload) => void;
  openLessonDetail: (payload: CanonicalLessonDetailPayload) => void;
  closeDetail: () => void;
  aiInboxOpen: boolean;
  setAiInboxOpen: (open: boolean) => void;
  openAiInbox: () => void;
};

const noop = () => {};

const fallbackShellContext: ShellContextValue = {
  isInsidePersistentShell: false,
  activeDetail: null,
  openTaskDetail: noop,
  openLessonDetail: noop,
  closeDetail: noop,
  aiInboxOpen: false,
  setAiInboxOpen: noop,
  openAiInbox: noop,
};

const ShellContext = createContext<ShellContextValue | null>(null);

export function ShellProvider({
  children,
  insidePersistentShell = true,
}: {
  children: ReactNode;
  insidePersistentShell?: boolean;
}) {
  const [activeDetail, setActiveDetail] = useState<CanonicalActiveDetail>(null);
  const [aiInboxOpen, setAiInboxOpen] = useState(false);

  const openTaskDetail = useCallback((payload: CanonicalTaskDetailPayload) => {
    setActiveDetail({ kind: "task", data: payload });
  }, []);

  const openLessonDetail = useCallback((payload: CanonicalLessonDetailPayload) => {
    setActiveDetail({ kind: "lesson", data: payload });
  }, []);

  const closeDetail = useCallback(() => {
    setActiveDetail(null);
  }, []);

  const openAiInbox = useCallback(() => {
    setAiInboxOpen(true);
  }, []);

  const value = useMemo<ShellContextValue>(
    () => ({
      isInsidePersistentShell: insidePersistentShell,
      activeDetail,
      openTaskDetail,
      openLessonDetail,
      closeDetail,
      aiInboxOpen,
      setAiInboxOpen,
      openAiInbox,
    }),
    [insidePersistentShell, activeDetail, openTaskDetail, openLessonDetail, closeDetail, aiInboxOpen],
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellContextValue {
  const ctx = useContext(ShellContext);
  return ctx ?? fallbackShellContext;
}

export const useShellContext = useShell;
