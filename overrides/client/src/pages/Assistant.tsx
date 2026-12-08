import { AIChatBox, type Message } from "@/components/AIChatBox";
import DashboardLayout from "@/components/DashboardLayout";
import {
  ConfirmationBadge,
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
  type StudyFlowStatus,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { getCairoSecondYearBaccalaureateExams } from "@shared/cairo-baccalaureate-exam-calendar";
import { getSIESubject } from "@shared/sie-catalog";
import { trpc } from "@/lib/trpc";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  Cpu,
  History,
  ListChecks,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

type ChatThread = {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
};

const STORAGE_KEY = "studyflow.operational_assistant.threads.v1";

const OPERATIONAL_PROMPTS = [
  "رتّب مهامي المتراكمة",
  "فحص استعداد الامتحانات",
  "حلّل الدروس المعلّقة",
];

const PROPOSAL_TYPE_LABELS: Record<string, string> = {
  reschedule_task: "إعادة جدولة مهمة",
  reprioritize_task: "تعديل أولوية مهمة",
  create_task: "إنشاء مهمة",
  update_task: "تحديث مهمة",
  rebalance_day: "تخفيف ضغط اليوم",
  apply_plan_patch: "تعديل الخطة",
};

const DIAGNOSTIC_KIND_LABELS: Record<string, string> = {
  schedule_conflict: "تعارض مواعيد",
  overloaded_day: "يوم مزدحم",
  overdue_or_blocked: "متأخر / متوقف",
  unmet_gate: "متطلب غير مكتمل",
  missing_data: "بيانات ناقصة",
};

function newThread(): ChatThread {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    title: "جلسة تشغيلية جديدة",
    messages: [],
    updatedAt: Date.now(),
  };
}

function loadThreads(): ChatThread[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item: unknown) => {
        if (!item || typeof item !== "object") return false;
        const record = item as Record<string, unknown>;
        return (
          typeof record.id === "string" &&
          typeof record.title === "string" &&
          Array.isArray(record.messages) &&
          typeof record.updatedAt === "number"
        );
      })
      .map((item: unknown) => {
        const record = item as Record<string, unknown>;
        const messages = (record.messages as unknown[])
          .filter((msg: unknown) => {
            if (!msg || typeof msg !== "object") return false;
            const entry = msg as Record<string, unknown>;
            return (
              ["user", "assistant"].includes(String(entry.role)) &&
              typeof entry.content === "string" &&
              (entry.content as string).length <= 12_000
            );
          })
          .map(msg => {
            const entry = msg as Record<string, unknown>;
            return {
              role: entry.role as "user" | "assistant",
              content: String(entry.content),
            };
          })
          .slice(-40);
        return {
          id: String(record.id),
          title: String(record.title).slice(0, 80),
          updatedAt: Number(record.updatedAt),
          messages,
        };
      })
      .slice(0, 30);
  } catch {
    return [];
  }
}

export default function Assistant() {
  const utils = trpc.useUtils();
  const [initialThreads] = useState<ChatThread[]>(() => {
    const local = loadThreads();
    return local.length ? local : [newThread()];
  });
  const [threads, setThreads] = useState<ChatThread[]>(initialThreads);
  const [selectedId, setSelectedId] = useState(initialThreads[0]?.id ?? "");
  const [historyMode, setHistoryMode] = useState<"loading" | "remote" | "local">("loading");
  const historyHydrationRef = useRef(false);
  const [preferZeroCost, setPreferZeroCost] = useState(false);
  const [approvalFilter, setApprovalFilter] = useState<"all" | "pending" | "resolved">("all");
  const [lastTurnMode, setLastTurnMode] = useState<{
    providerUsed: string;
    modelUsed: string;
    isDeterministicFallback: boolean;
    workflowRunId?: number;
  } | null>(null);

  // Server Queries
  const threadsQuery = trpc.ai.threads.list.useQuery(undefined, {
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const saveThreadMutation = trpc.ai.threads.save.useMutation();
  const deleteThreadMutation = trpc.ai.threads.delete.useMutation();

  const providersQuery = trpc.orchestration.providers.useQuery(undefined, {
    staleTime: 20_000,
  });
  const diagnosticsQuery = trpc.orchestration.diagnostics.useQuery(undefined, {
    staleTime: 15_000,
  });
  const approvalsQuery = trpc.approvals.list.useQuery(undefined, {
    staleTime: 10_000,
  });

  // Grounding Context Queries
  const profileQuery = trpc.studentProfile.get.useQuery(undefined, {
    staleTime: 30_000,
  });
  const tasksQuery = trpc.tasks.list.useQuery(undefined, {
    staleTime: 15_000,
  });
  const progressSummaryQuery = trpc.progress.summary.useQuery(undefined, {
    staleTime: 15_000,
  });

  // Hydrate conversation threads from account storage
  useEffect(() => {
    if (historyHydrationRef.current) return;
    if (threadsQuery.isError) {
      historyHydrationRef.current = true;
      setHistoryMode("local");
      return;
    }
    if (!threadsQuery.isSuccess) return;

    historyHydrationRef.current = true;
    let cancelled = false;
    void (async () => {
      const serverThreads: ChatThread[] = threadsQuery.data.map(thread => ({
        id: thread.clientId,
        title: thread.title,
        messages: thread.messages,
        updatedAt:
          thread.updatedAt instanceof Date
            ? thread.updatedAt.getTime()
            : Date.parse(String(thread.updatedAt)) || Date.now(),
      }));
      const localThreads = loadThreads();
      const merged = new Map(serverThreads.map(t => [t.id, t]));
      const toMigrate: ChatThread[] = [];
      for (const localThread of localThreads) {
        const remote = merged.get(localThread.id);
        if (!remote || localThread.updatedAt > remote.updatedAt) {
          merged.set(localThread.id, localThread);
          toMigrate.push(localThread);
        }
      }
      const next = [...merged.values()]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 30);
      const resolved = next.length ? next : [newThread()];
      if (cancelled) return;
      setThreads(resolved);
      setSelectedId(current =>
        resolved.some(t => t.id === current) ? current : resolved[0].id,
      );

      try {
        for (const t of toMigrate) {
          const cleanMessages = t.messages
            .filter(m => (m.role === "user" || m.role === "assistant") && m.content.trim())
            .slice(-40)
            .map(m => ({ role: m.role as "user" | "assistant", content: m.content }));
          if (!cleanMessages.length) continue;
          await saveThreadMutation.mutateAsync({
            clientId: t.id,
            title: t.title || "جلسة تشغيلية",
            messages: cleanMessages,
          });
        }
        if (cancelled) return;
        setHistoryMode("remote");
        try {
          window.localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
      } catch {
        if (!cancelled) setHistoryMode("local");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [threadsQuery.data, threadsQuery.isError, threadsQuery.isSuccess]);

  useEffect(() => {
    if (historyMode === "remote") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(
          threads.slice(0, 30).map(t => ({
            ...t,
            messages: t.messages.map(m => ({ role: m.role, content: m.content })),
          })),
        ),
      );
    } catch {
      // ignore
    }
  }, [threads, historyMode]);

  const activeThread = useMemo(
    () => threads.find(t => t.id === selectedId) ?? threads[0],
    [threads, selectedId],
  );

  const persistThread = async (thread: ChatThread) => {
    if (historyMode !== "remote") return;
    const cleanMessages = thread.messages
      .filter(m => (m.role === "user" || m.role === "assistant") && m.content.trim())
      .slice(-40)
      .map(m => ({ role: m.role as "user" | "assistant", content: m.content }));
    if (!cleanMessages.length) return;
    try {
      await saveThreadMutation.mutateAsync({
        clientId: thread.id,
        title: (thread.title || "جلسة تشغيلية").slice(0, 80),
        messages: cleanMessages,
      });
    } catch {
      setHistoryMode("local");
    }
  };

  // Mutations: Operational Turn + Human Approvals
  const runTurnMutation = trpc.orchestration.runTurn.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
        utils.orchestration.runs.invalidate(),
        utils.orchestration.providers.invalidate(),
      ]);
    },
    onError: error => {
      toast.error(error.message || "تعذّر تشغيل المساعد التشغيلي.");
    },
  });

  const approveMutation = trpc.approvals.approve.useMutation({
    onSuccess: async result => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
        utils.orchestration.runs.invalidate(),
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.dashboard.summary.invalidate(),
        utils.progress.summary.invalidate(),
        utils.ai.history.invalidate(),
      ]);
      toast.success(`تم اعتماد وتنفيذ: ${result.proposal.title}`);
    },
    onError: error => {
      toast.error(error.message || "تعذّر اعتماد المقترح.");
    },
  });

  const rejectMutation = trpc.approvals.reject.useMutation({
    onSuccess: async result => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
        utils.orchestration.runs.invalidate(),
        utils.ai.history.invalidate(),
      ]);
      toast.info(`تم رفض المقترح دون أي تعديل: ${result.title}`);
    },
    onError: error => {
      toast.error(error.message || "تعذّر رفض المقترح.");
    },
  });

  const createConversation = () => {
    const t = newThread();
    setThreads(current => [t, ...current].slice(0, 30));
    setSelectedId(t.id);
  };

  const deleteConversation = async () => {
    if (!activeThread) return;
    const target = activeThread;
    const remaining = threads.filter(t => t.id !== target.id);
    const next = remaining.length ? remaining : [newThread()];
    setThreads(next);
    setSelectedId(next[0].id);
    if (historyMode === "remote" && target.messages.length > 0) {
      try {
        await deleteThreadMutation.mutateAsync({ clientId: target.id });
        toast.success("تم حذف الجلسة من سجل الحساب.");
      } catch {
        toast.error("تعذّر حذف الجلسة من السجل السحابي.");
      }
    }
  };

  const handleSendMessage = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || !activeThread || runTurnMutation.isPending) return;

    const threadId = activeThread.id;
    const userMessage: Message = { role: "user", content: trimmed };
    const nextTitle = activeThread.messages.length
      ? activeThread.title
      : trimmed.slice(0, 48);

    const optimisticMessages = [...activeThread.messages, userMessage].slice(-40);
    setThreads(current =>
      current.map(t =>
        t.id === threadId
          ? { ...t, title: nextTitle, messages: optimisticMessages, updatedAt: Date.now() }
          : t,
      ),
    );

    try {
      const result = await runTurnMutation.mutateAsync({
        message: trimmed,
        includeProposals: true,
        preferZeroCost,
      });

      setLastTurnMode({
        providerUsed: result.providerUsed,
        modelUsed: result.modelUsed,
        isDeterministicFallback: result.isDeterministicFallback,
        workflowRunId: result.workflowRunId,
      });

      const assistantMessage: Message = {
        role: "assistant",
        content: result.replyAr,
        meta: {
          providerUsed: result.providerUsed,
          modelUsed: result.modelUsed,
          isDeterministicFallback: result.isDeterministicFallback,
          workflowRunId: result.workflowRunId,
          workflowStatus: result.workflowStatus,
          proposalsCount: result.proposals.length,
        },
      };

      const completedMessages = [...optimisticMessages, assistantMessage].slice(-40);
      const completedThread: ChatThread = {
        ...activeThread,
        title: nextTitle,
        messages: completedMessages,
        updatedAt: Date.now(),
      };
      setThreads(current =>
        current.map(t => (t.id === threadId ? completedThread : t)),
      );
      await persistThread(completedThread);

      if (result.proposals.length > 0) {
        toast.info(
          `أُضيف ${result.proposals.length} مقترح تعديل بانتظار موافقتك الصريحة في لوحة الاعتماد.`,
        );
      }
    } catch {
      await persistThread({
        ...activeThread,
        title: nextTitle,
        messages: optimisticMessages,
        updatedAt: Date.now(),
      });
    }
  };

  // Context Grounding Computations
  const providers = providersQuery.data?.providers ?? [];
  const availableExternalProviders = providers.filter(
    p => p.id !== "deterministic_local" && p.available,
  );
  const effectiveMode = useMemo(() => {
    if (lastTurnMode) {
      return lastTurnMode.providerUsed === "deterministic_local"
        ? {
            modeKey: "deterministic_operational" as const,
            label: "deterministic_operational",
            title: "محرك تشغيلي حتمي (صفر تكلفة)",
            status: "ready" as StudyFlowStatus,
          }
        : {
            modeKey: "live_provider" as const,
            label: lastTurnMode.providerUsed,
            title: `مزوّد خارجي مباشر: ${lastTurnMode.modelUsed}`,
            status: "connected" as StudyFlowStatus,
          };
    }
    if (preferZeroCost || availableExternalProviders.length === 0) {
      return {
        modeKey: "deterministic_operational" as const,
        label: "deterministic_operational",
        title:
          availableExternalProviders.length === 0
            ? "محرك تشغيلي حتمي (لا توجد مفاتيح مزوّد خارجي مفعلة)"
            : "محرك تشغيلي حتمي (وضع صفر تكلفة مفعّل)",
        status: "ready" as StudyFlowStatus,
      };
    }
    const primary = availableExternalProviders[0];
    return {
      modeKey: "live_provider" as const,
      label: primary.id,
      title: `جاهز عبر ${primary.labelAr}`,
      status: "connected" as StudyFlowStatus,
    };
  }, [lastTurnMode, preferZeroCost, availableExternalProviders]);

  const activeSubjectIds = useMemo(
    () =>
      (profileQuery.data?.subjectIds ?? []).filter(
        id => id !== "SECOND_LANGUAGE_G2_BAC_PENDING",
      ),
    [profileQuery.data?.subjectIds],
  );
  const pendingTasksCount = useMemo(
    () => (tasksQuery.data ?? []).filter(t => t.status !== "done").length,
    [tasksQuery.data],
  );
  const blockedLessonsCount = progressSummaryQuery.data?.overall.blocked ?? 0;

  const selection = (profileQuery.data?.selection ?? {}) as Record<string, any>;
  const examsSummary = useMemo(() => {
    const cairoExams = getCairoSecondYearBaccalaureateExams(profileQuery.data);
    const customDates = (selection.examDates ?? {}) as Record<string, string>;
    const confirmedCount = Object.values(customDates).filter(
      v => typeof v === "string" && v.trim().length > 0,
    ).length;
    return {
      confirmedCount,
      estimatedDirectorateCount: cairoExams.length,
    };
  }, [profileQuery.data, selection.examDates]);

  const proposals = approvalsQuery.data ?? [];
  const pendingProposals = useMemo(
    () => proposals.filter(p => p.status === "pending"),
    [proposals],
  );
  const filteredProposals = useMemo(() => {
    if (approvalFilter === "pending") return pendingProposals;
    if (approvalFilter === "resolved") {
      return proposals.filter(p => p.status !== "pending");
    }
    return proposals;
  }, [proposals, pendingProposals, approvalFilter]);

  const diagnostics = diagnosticsQuery.data;

  return (
    <DashboardLayout
      title="المساعد التشغيلي للمذاكرة"
      description="تشخيص خطة المذاكرة، ترتيب المهام المتراكمة، فحص التعارضات واستعداد الامتحانات. مساعد تشغيلي غير تعليمي ولا يعدّل أي مهمة أو خطة دون موافقتك الصريحة."
      action={
        <Link href="/ai-activity">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[40px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
          >
            <History className="size-3.5 text-[var(--sf-gold)]" />
            سجل التنسيق والمزوّدات
          </Button>
        </Link>
      }
    >
      <div className="min-w-0 space-y-5" dir="rtl">
        {/* Top Operational Banner + Mode Indicator */}
        <GlassPanel accent="gold" padding="md" className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                <Bot className="size-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[var(--sf-ink-primary)] sm:text-lg">
                    غرفة العمليات والتشخيص
                  </h2>
                  <StatusBadge
                    size="sm"
                    status={effectiveMode.status}
                    label={effectiveMode.label}
                  />
                  <span className="sf-wine-badge">تشغيلي غير تعليمي</span>
                </div>
                <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  {effectiveMode.title} · يعمل من بياناتك الفعلية فقط، وكل اقتراح تعديل يتوقف عند بوابة الموافقة البشرية.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={preferZeroCost}
                onClick={() => setPreferZeroCost(v => !v)}
                className={
                  "min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition " +
                  (preferZeroCost
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]")
                }
              >
                {preferZeroCost
                  ? "وضع صفر تكلفة مفعّل"
                  : "تفضيل الوضع المحلي (صفر تكلفة)"}
              </button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void Promise.all([
                    diagnosticsQuery.refetch(),
                    providersQuery.refetch(),
                    approvalsQuery.refetch(),
                  ]);
                }}
                disabled={
                  diagnosticsQuery.isFetching ||
                  providersQuery.isFetching ||
                  approvalsQuery.isFetching
                }
                className="min-h-[38px] gap-1.5 rounded-xl border-[var(--sf-border-default)] text-xs"
              >
                <RefreshCw
                  className={
                    "size-3.5 " +
                    (diagnosticsQuery.isFetching ? "animate-spin" : "")
                  }
                />
                تحديث التشخيص
              </Button>
            </div>
          </div>

          {/* Grounding Context Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <MetricTile
              label="المواد النشطة"
              value={activeSubjectIds.length}
              hint={
                activeSubjectIds.length
                  ? activeSubjectIds
                      .slice(0, 2)
                      .map(id => getSIESubject(id)?.nameAr ?? id)
                      .join(" · ")
                  : "أضف موادك من الإعدادات"
              }
              tone="gold"
            />
            <MetricTile
              label="المهام المفتوحة"
              value={pendingTasksCount}
              hint="مهام قيد المتابعة حاليًا"
              tone={pendingTasksCount > 6 ? "warning" : "default"}
            />
            <MetricTile
              label="الدروس المتوقفة"
              value={blockedLessonsCount}
              hint="دروس بحالة متوقف (Blocked)"
              tone={blockedLessonsCount > 0 ? "danger" : "completed"}
            />
            <MetricTile
              label="الامتحانات"
              value={examsSummary.confirmedCount}
              hint={
                examsSummary.estimatedDirectorateCount > 0
                  ? `+ ${examsSummary.estimatedDirectorateCount} تقديرية بالجدول`
                  : "مؤكدة من الطالب"
              }
              badge={
                <ConfirmationBadge
                  size="sm"
                  status={
                    examsSummary.confirmedCount > 0 ? "confirmed" : "estimated"
                  }
                />
              }
              tone="wine"
            />
          </div>
        </GlassPanel>

        {/* Main Workspace: Chat + Threads on Left, Diagnostics + Approvals Rail on Right */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          {/* Left Column: Conversations + Operational Chat */}
          <div className="min-w-0 space-y-4">
            <SurfaceCard padding="sm" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="size-4 text-[var(--sf-gold)]" />
                  <span className="text-xs font-bold text-[var(--sf-ink-primary)]">
                    الجلسات التشغيلية ({threads.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={createConversation}
                    className="sf-btn-gold min-h-[36px] gap-1.5 rounded-xl px-3 text-xs"
                  >
                    <Plus className="size-3.5" />
                    جلسة جديدة
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void deleteConversation()}
                    disabled={!activeThread?.messages.length}
                    aria-label="حذف الجلسة الحالية"
                    className="min-h-[36px] gap-1 rounded-xl text-xs text-[var(--sf-ink-secondary)] hover:text-[var(--sf-state-danger)]"
                  >
                    <Trash2 className="size-3.5" />
                    حذف
                  </Button>
                </div>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {threads
                  .slice()
                  .sort((a, b) => b.updatedAt - a.updatedAt)
                  .map(thread => {
                    const isSelected = activeThread?.id === thread.id;
                    return (
                      <button
                        key={thread.id}
                        type="button"
                        onClick={() => setSelectedId(thread.id)}
                        className={
                          "min-h-[42px] min-w-[140px] max-w-[220px] shrink-0 rounded-xl border px-3 py-2 text-right transition " +
                          (isSelected
                            ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-ink-primary)]"
                            : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                        }
                      >
                        <span className="block truncate text-xs font-bold">
                          {thread.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-[var(--sf-ink-muted)]">
                          {thread.messages.at(-1)?.content || "جاهزة للأمر التشغيلي"}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </SurfaceCard>

            <AIChatBox
              key={activeThread?.id}
              messages={activeThread?.messages ?? []}
              onSendMessage={msg => void handleSendMessage(msg)}
              isLoading={runTurnMutation.isPending}
              height="min(62dvh, 580px)"
              placeholder="مثال: رتّب مهامي المتراكمة أو افحص استعداد الامتحانات..."
              emptyStateMessage="اطلب تشخيصًا تشغيليًا أو ترحيل مهام مزدحمة أو فحص استعداد الامتحان. سيتم توليد مقترحات للموافقة دون تعديل تلقائي."
              suggestedPrompts={OPERATIONAL_PROMPTS}
              quickPrompts={OPERATIONAL_PROMPTS}
            />
          </div>

          {/* Right Rail: Human Approval Cards + Diagnostics + Provider Readiness */}
          <aside className="min-w-0 space-y-5" aria-label="لوحة التشخيص والموافقات">
            {/* Human Approval Cards Section */}
            <SurfaceCard variant="wine" padding="md" className="space-y-4">
              <SectionHeader
                eyebrow="بوابة التحكم البشري"
                title="مقترحات بانتظار موافقتك"
                description="لا ينفّذ المساعد أي تعديل على المهام أو الخطة قبل ضغطك على «موافقة وتنفيذ»."
                badge={
                  <StatusBadge
                    size="sm"
                    status={pendingProposals.length > 0 ? "pending" : "ready"}
                    label={
                      pendingProposals.length > 0
                        ? `${pendingProposals.length} معلّق`
                        : "لا توجد معلقات"
                    }
                  />
                }
              />

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="تصفية المقترحات">
                {(
                  [
                    ["all", `الكل (${proposals.length})`],
                    ["pending", `المعلّقة (${pendingProposals.length})`],
                    ["resolved", `المحسومة (${proposals.length - pendingProposals.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={approvalFilter === key}
                    onClick={() => setApprovalFilter(key)}
                    className={
                      "min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition " +
                      (approvalFilter === key
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)]")
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>

              {approvalsQuery.isLoading ? (
                <div className="flex items-center gap-2 py-4 text-xs text-[var(--sf-ink-secondary)]">
                  <Loader2 className="size-4 animate-spin text-[var(--sf-gold)]" />
                  جارٍ تحميل مقترحات الموافقة…
                </div>
              ) : filteredProposals.length === 0 ? (
                <EmptyStateCard
                  compact
                  icon={<ShieldCheck className="size-5" />}
                  title={
                    proposals.length === 0
                      ? "لا توجد مقترحات تعديل حتى الآن"
                      : "لا توجد مقترحات ضمن هذا الفلتر"
                  }
                  description="جرّب إرسال «رتّب مهامي المتراكمة» أو «حلّل الدروس المعلّقة» لتوليد مقترحات قابلة للاعتماد."
                />
              ) : (
                <div className="max-h-[480px] space-y-3 overflow-y-auto overscroll-contain pl-0.5">
                  {filteredProposals.map(proposal => {
                    const isPending = proposal.status === "pending";
                    const isBusy =
                      (approveMutation.isPending &&
                        approveMutation.variables?.proposalId === proposal.id) ||
                      (rejectMutation.isPending &&
                        rejectMutation.variables?.proposalId === proposal.id);

                    return (
                      <article
                        key={proposal.id}
                        data-testid="ai-approval-card"
                        className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <span className="text-[11px] font-bold text-[var(--sf-gold)]">
                              {PROPOSAL_TYPE_LABELS[proposal.proposalType] ??
                                proposal.proposalType}
                            </span>
                            <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                              {proposal.title}
                            </h3>
                          </div>
                          <StatusBadge size="sm" status={proposal.status} />
                        </div>

                        <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                          {proposal.rationale}
                        </p>

                        <div className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2 text-[11px] leading-5 text-[var(--sf-ink-primary)]">
                          <strong className="text-[var(--sf-gold-bright)]">
                            الأثر المتوقع:{" "}
                          </strong>
                          {proposal.impactSummary}
                        </div>

                        {isPending ? (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                approveMutation.mutate({ proposalId: proposal.id })
                              }
                              className="sf-btn-gold min-h-[42px] w-full gap-1.5 rounded-xl text-xs"
                            >
                              {isBusy && approveMutation.isPending ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Check className="size-3.5" />
                              )}
                              موافقة وتنفيذ
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                rejectMutation.mutate({ proposalId: proposal.id })
                              }
                              className="min-h-[42px] w-full gap-1.5 rounded-xl border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)] text-xs font-semibold text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                            >
                              {isBusy && rejectMutation.isPending ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <X className="size-3.5" />
                              )}
                              رفض
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-2 text-[11px] text-[var(--sf-ink-muted)]">
                            <span>
                              {proposal.status === "approved"
                                ? "تم التنفيذ بعد موافقتك"
                                : proposal.status === "rejected"
                                  ? "مرفوض — لم يتغير شيء"
                                  : "منتهي الصلاحية"}
                            </span>
                            {proposal.decidedAt && (
                              <span>
                                {new Intl.DateTimeFormat("ar-EG", {
                                  timeZone: "Africa/Cairo",
                                  dateStyle: "short",
                                  timeStyle: "short",
                                }).format(new Date(proposal.decidedAt))}
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>

            {/* Operational Diagnostics Rail */}
            <SurfaceCard padding="md" className="space-y-3">
              <SectionHeader
                eyebrow="التشخيص التشغيلي المباشر"
                title="ملاحظات الحالة الحالية"
                badge={
                  <StatusBadge
                    size="sm"
                    status={
                      (diagnostics?.counts.total ?? 0) > 0 ? "partial" : "completed"
                    }
                    label={
                      diagnostics
                        ? `${diagnostics.counts.total} ملاحظة`
                        : "جارٍ الفحص"
                    }
                  />
                }
              />

              {diagnostics?.summaryAr && (
                <p className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  {diagnostics.summaryAr}
                </p>
              )}

              {diagnostics && diagnostics.items.length > 0 ? (
                <div className="space-y-2.5">
                  {diagnostics.items.slice(0, 5).map(item => (
                    <article
                      key={item.id}
                      className="space-y-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--sf-gold)]">
                          <AlertTriangle className="size-3.5" />
                          {DIAGNOSTIC_KIND_LABELS[item.kind] ?? item.kind}
                        </span>
                        <StatusBadge
                          size="sm"
                          status={
                            item.severity === "high" ? "error" : "partial"
                          }
                          label={
                            item.severity === "high"
                              ? "أولوية عالية"
                              : "متابعة"
                          }
                        />
                      </div>
                      <h4 className="text-xs font-bold text-[var(--sf-ink-primary)]">
                        {item.titleAr}
                      </h4>
                      <p className="text-[11px] leading-5 text-[var(--sf-ink-secondary)]">
                        {item.detailAr}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={runTurnMutation.isPending}
                        onClick={() =>
                          void handleSendMessage(
                            `حلّل هذه الملاحظة واقترح خطوة تشغيلية آمنة: ${item.titleAr}`,
                          )
                        }
                        className="min-h-[34px] w-full justify-center gap-1.5 rounded-lg border-[var(--sf-gold-border)] text-[11px] text-[var(--sf-gold-bright)]"
                      >
                        <Sparkles className="size-3" />
                        {item.suggestedActionLabelAr}
                      </Button>
                    </article>
                  ))}
                </div>
              ) : (
                !diagnosticsQuery.isLoading && (
                  <p className="text-xs text-[var(--sf-ink-muted)]">
                    لا توجد تعارضات مواعيد أو أيام مزدحمة أو عوائق مسجلة حاليًا.
                  </p>
                )
              )}
            </SurfaceCard>

            {/* Provider Readiness Card */}
            <SurfaceCard variant="subtle" padding="md" className="space-y-3">
              <SectionHeader
                eyebrow="جاهزية المزوّدات"
                title="حالة محركات الذكاء الاصطناعي"
              />
              <div className="space-y-2">
                {providers.map(provider => (
                  <div
                    key={provider.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[var(--sf-ink-primary)]">
                        <Cpu className="size-3.5 text-[var(--sf-gold)]" />
                        <span className="truncate">{provider.labelAr}</span>
                      </p>
                      {provider.blockedReason ? (
                        <p className="mt-0.5 text-[10px] text-[var(--sf-ink-muted)]">
                          {provider.blockedReason}
                        </p>
                      ) : (
                        <p className="mt-0.5 font-mono text-[10px] text-[var(--sf-ink-muted)]" dir="ltr">
                          {provider.defaultModel}
                        </p>
                      )}
                    </div>
                    <StatusBadge
                      size="sm"
                      status={
                        provider.available
                          ? "ready"
                          : provider.configured
                            ? "paused"
                            : "not_configured"
                      }
                    />
                  </div>
                ))}
              </div>
            </SurfaceCard>
          </aside>
        </div>
      </div>
    </DashboardLayout>
  );
}
