import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CapOption, CoreBootstrapSnapshot, MissCause, PlanIntensity, PlanMode, StudyWindow } from "@core/types";
import { fetchPlanBrief, type PlanBriefPayload } from "./aiClient";
import { fetchViewer, type Viewer } from "./auth";
import { bootMark } from "../../lib/bootMarks";
import { coreApiClient, readDevQueryParam } from "./client";

function makeIdemKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `k_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Who is signed in. The planner is only shown to a signed-in account: the
 * screen reads this and sends an anonymous visitor to the account gate.
 */
export function useViewer() {
  return useQuery<Viewer>({
    queryKey: ["sie", "viewer"],
    queryFn: fetchViewer,
    staleTime: 30_000,
    retry: 0,
  });
}

/**
 * The model's brief for the current plan. It is asked once per plan version and
 * a failure is a normal outcome, not an error state: the deterministic plan is
 * already on screen.
 */
export function usePlanBrief(enabled: boolean, planVersion: number) {
  return useQuery<PlanBriefPayload>({
    queryKey: ["sie", "brief", planVersion],
    queryFn: () => fetchPlanBrief(),
    enabled,
    staleTime: 10 * 60_000,
    retry: 0,
  });
}

export function useBootstrap() {
  const scenario = readDevQueryParam("scenario");
  const forcedState = readDevQueryParam("state");

  const query = useQuery<CoreBootstrapSnapshot>({
    queryKey: ["sie", "bootstrap", scenario ?? "default", forcedState ?? "live"],
    queryFn: async () => {
      if (forcedState === "loading") {
        // Hold in loading state intentionally for QA inspection of skeletons
        return new Promise<CoreBootstrapSnapshot>(() => {});
      }
      bootMark("state-start");
      const snap = await coreApiClient.getBootstrap(scenario);
      bootMark("state-end");
      return snap;
    },
    /* التنقل بين الشاشات مش سبب لنداء جديد: دقيقة كاملة بنفس الخطة، وأي
       كتابة بتحدّث الكاش فورًا بـsetQueryData. */
    staleTime: 60_000,
    /* الطلب نفسه ليه سقف ٨ ثواني ومحاولة تانية جواه، فإعادة react-query
       بتضاعف الانتظار بدل ما تساعده: الطالب بيقعد قدام skeleton بدل ما يشوف
       «جرّب تاني». محاولة واحدة بس، وبعدها الشاشة بتقول الحقيقة. */
    retry: 0,
  });

  return query;
}

export function useCoreActions() {
  const qc = useQueryClient();
  const scenario = readDevQueryParam("scenario");
  const key = ["sie", "bootstrap", scenario ?? "default", readDevQueryParam("state") ?? "live"] as const;

  const setSnapshot = (snap: CoreBootstrapSnapshot) => {
    qc.setQueryData(key, snap);
  };

  const completeNode = useMutation({
    mutationFn: ({ nodeId, actualMin }: { nodeId: string; actualMin?: number }) =>
      coreApiClient.completeNode(nodeId, makeIdemKey(), actualMin),
    onMutate: async ({ nodeId }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CoreBootstrapSnapshot>(key);
      if (prev) {
        const next: CoreBootstrapSnapshot = {
          ...prev,
          plan: {
            ...prev.plan,
            days: prev.plan.days.map((d) => ({
              ...d,
              nodes: d.nodes.map((n) => (n.id === nodeId ? { ...n, status: "done" } : n)),
            })),
          },
        };
        qc.setQueryData(key, next);
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (res, vars) => {
      /* Success is the server's answer and the change in the data, not the
         click. A 2xx that leaves the node exactly as it was is a failure the
         student must hear about, not a green toast. */
      const saved = res.snapshot.plan.days.some((day) =>
        day.nodes.some((n) => n.id === vars.nodeId && n.status === "done"),
      );
      if (!saved) {
        qc.invalidateQueries({ queryKey: key });
        throw new Error("complete-not-saved");
      }
      setSnapshot(res.snapshot);
    },
  });

  /* Ticking a study step: applied on the card at once, then written on the
     server, so a second device sees the same tick. */
  const toggleMethodStep = useMutation({
    mutationFn: ({ nodeId, stepId, done }: { nodeId: string; stepId: string; done: boolean }) =>
      coreApiClient.toggleMethodStep(nodeId, stepId, done, makeIdemKey()),
    onMutate: async ({ nodeId, stepId, done }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CoreBootstrapSnapshot>(key);
      if (prev) {
        const next: CoreBootstrapSnapshot = {
          ...prev,
          plan: {
            ...prev.plan,
            days: prev.plan.days.map((d) => ({
              ...d,
              nodes: d.nodes.map((n) =>
                n.id === nodeId && n.method
                  ? {
                      ...n,
                      method: {
                        ...n.method,
                        steps: n.method.steps.map((st) =>
                          st.id === stepId ? { ...st, done, doneAt: done ? new Date().toISOString() : null } : st,
                        ),
                      },
                    }
                  : n,
              ),
            })),
          },
        };
        qc.setQueryData(key, next);
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const setNodeMethod = useMutation({
    mutationFn: ({ nodeId, methodId, variant }: { nodeId: string; methodId: string; variant?: "full" | "quick" }) =>
      coreApiClient.setNodeMethod(nodeId, methodId, makeIdemKey(), variant),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  /* طريقتك إنت: بتتحفظ على السيرفر، ومحتواها كله من كلامه. */
  const saveCustomMethod = useMutation({
    mutationFn: (input: {
      id?: string;
      nameAr: string;
      steps: { label: string; hint?: string; minutes?: number }[];
      subjectKinds?: string[];
      nodeKinds?: string[];
    }) => coreApiClient.saveCustomMethod(input, makeIdemKey()),
    onSuccess: (res) => {
      setSnapshot(res.snapshot);
      void qc.invalidateQueries({ queryKey: ["sie", "methods"] });
    },
  });

  const deleteCustomMethod = useMutation({
    mutationFn: ({ methodId }: { methodId: string }) => coreApiClient.deleteCustomMethod(methodId),
    onSuccess: (res) => {
      setSnapshot(res.snapshot);
      void qc.invalidateQueries({ queryKey: ["sie", "methods"] });
    },
  });

  const draftMethod = useMutation({
    mutationFn: (input: { descriptionAr?: string; subjectName?: string; minutes?: number; nodeKind?: string }) =>
      coreApiClient.draftMethod(input),
  });

  const checkinEnergy = useMutation({
    mutationFn: ({ level }: { level: 1 | 2 | 3 }) => coreApiClient.checkinEnergy(level, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const setExamDate = useMutation({
    mutationFn: ({ examId, date }: { examId: string; date: string | null }) =>
      coreApiClient.setExamDate(examId, date, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  /* Taking a finished step back: the row keeps its control, so a wrong tap is
     one tap away from being undone, on the server. */
  const reopenNode = useMutation({
    mutationFn: ({ nodeId }: { nodeId: string }) => coreApiClient.reopenNode(nodeId, makeIdemKey()),
    onMutate: async ({ nodeId }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CoreBootstrapSnapshot>(key);
      if (prev) {
        const next: CoreBootstrapSnapshot = {
          ...prev,
          plan: {
            ...prev.plan,
            days: prev.plan.days.map((d) => ({
              ...d,
              nodes: d.nodes.map((n) => (n.id === nodeId ? { ...n, status: "active" } : n)),
            })),
          },
        };
        qc.setQueryData(key, next);
      }
      return { prev };
    },
    onSuccess: (res) => setSnapshot(res.snapshot),
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
  });

  const markMissed = useMutation({
    mutationFn: ({ nodeId, cause }: { nodeId: string; cause: MissCause }) =>
      coreApiClient.markMissedOrNotUnderstood(nodeId, cause, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const reschedule = useMutation({
    mutationFn: ({ nodeId, targetDate }: { nodeId: string; targetDate: string }) =>
      coreApiClient.rescheduleNode(nodeId, targetDate, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const undo = useMutation({
    mutationFn: (changeId: string) => coreApiClient.undoChange(changeId, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const answerQuestion = useMutation({
    mutationFn: ({ questionId, choiceId }: { questionId: string; choiceId: string }) =>
      coreApiClient.answerQuestion(questionId, choiceId, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const submitInterview = useMutation({
    mutationFn: ({ answers, completed, step }: { answers: Record<string, string>; completed: boolean; step: number }) =>
      coreApiClient.submitInterview(answers, completed, step, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const updateSettings = useMutation({
    mutationFn: (patch: {
      mode?: PlanMode;
      capMin?: CapOption;
      intensity?: PlanIntensity;
      studyWindow?: StudyWindow;
      teacherChoice?: { subjectId: string; teacherName: string };
    }) => coreApiClient.updateSettings(patch, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const clearMemoryItem = useMutation({
    mutationFn: (memoryId: string) => coreApiClient.clearMemoryItem(memoryId),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  /* What he adds himself: one event per action, and the snapshot that comes
     back is the one every screen already reads, so the numbers above the list
     move with the list. */
  const addTask = useMutation({
    mutationFn: (input: { title: string; subjectId: string; minutes: number; date: string; lessonId?: string | null }) =>
      coreApiClient.addTask(input, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const renameTask = useMutation({
    mutationFn: ({ nodeId, title }: { nodeId: string; title: string }) =>
      coreApiClient.renameTask(nodeId, title, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const moveTask = useMutation({
    mutationFn: ({ nodeId, date }: { nodeId: string; date: string }) =>
      coreApiClient.moveTask(nodeId, date, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  const deleteTask = useMutation({
    mutationFn: ({ nodeId }: { nodeId: string }) => coreApiClient.deleteTask(nodeId, makeIdemKey()),
    onSuccess: (res) => setSnapshot(res.snapshot),
  });

  return {
    addTask,
    renameTask,
    moveTask,
    deleteTask,
    completeNode,
    toggleMethodStep,
    setNodeMethod,
    checkinEnergy,
    saveCustomMethod,
    deleteCustomMethod,
    draftMethod,
    reopenNode,
    setExamDate,
    markMissed,
    reschedule,
    undo,
    answerQuestion,
    submitInterview,
    updateSettings,
    clearMemoryItem,
  };
}
