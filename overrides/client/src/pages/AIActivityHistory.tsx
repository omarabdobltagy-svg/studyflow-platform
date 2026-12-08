import DashboardLayout from "@/components/DashboardLayout";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
  type StudyFlowStatus,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  Cpu,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import { useMemo, useState } from "react";

type ConsoleTab = "all" | "runs" | "providers" | "approvals" | "background";
type RunStatusFilter =
  | "all"
  | "running"
  | "completed"
  | "awaiting_approval"
  | "failed"
  | "blocked";

const WORKFLOW_LABELS: Record<string, string> = {
  operational_assistant_turn: "جلسة المساعد التشغيلي",
  operational_workflow: "مسار تنسيق تشغيلي",
  daily_plan_generation: "توليد خطة المذاكرة",
  plan_reconciliation: "مزامنة الخطة اليومية",
};

const STAGE_LABELS: Record<string, string> = {
  planning: "التخطيط",
  reasoning: "التحليل",
  decomposition: "التفكيك",
  execution: "التنفيذ",
  validation: "التحقق",
  verification: "المراجعة",
  synthesis: "التجميع",
  human_approval: "بوابة الموافقة البشرية",
};

const ROLE_LABELS: Record<string, string> = {
  planner: "مخطط",
  researcher: "باحث سياق",
  analyst: "محلل",
  executor: "منفذ",
  reviewer: "مراجع",
  validator: "مدقق",
};

const PROPOSAL_TYPE_LABELS: Record<string, string> = {
  reschedule_task: "إعادة جدولة مهمة",
  reprioritize_task: "تعديل أولوية مهمة",
  create_task: "إنشاء مهمة",
  update_task: "تحديث مهمة",
  rebalance_day: "تخفيف ضغط اليوم",
  apply_plan_patch: "تعديل الخطة",
};

const EVENT_LABELS: Record<string, string> = {
  "ai.background.started": "بدأت عملية خلفية",
  "ai.background.progress": "تقدم العملية الخلفية",
  "ai.background.completed": "اكتملت العملية الخلفية",
  "ai.background.failed": "تعذّر إكمال العملية الخلفية",
  "ai.activity.started": "بدأت عملية ذكاء اصطناعي",
  "ai.activity.progress": "تقدم التنفيذ",
  "ai.activity.completed": "اكتملت العملية",
  "ai.activity.failed": "تعذّر إكمال العملية",
  "ai.workflow.completed": "اكتمل مسار التنسيق",
  "ai.workflow.awaiting_approval": "مسار بانتظار موافقتك",
  "ai.workflow.failed": "تعذّر مسار التنسيق",
  "ai.workflow.blocked": "توقّف مسار التنسيق",
  "ai.proposal.approved": "تم اعتماد مقترح وتنفيذه",
  "ai.proposal.rejected": "تم رفض مقترح دون تعديل",
  "teacher.public_update_detected": "تحديث جديد من قناة المدرس",
  "teacher.video_analysis_completed": "اكتمل تحليل فيديو المدرس",
  "teacher.video_analysis_failed": "تعذّر تحليل فيديو المدرس",
  "teacher.alternative_review_accepted": "قبول مراجعة بديلة",
};

const CHARGE_RISK_LABELS: Record<string, string> = {
  none: "صفر تكلفة",
  free_tier_limited: "حصة مجانية محدودة",
  usage_billed: "مدفوع بالاستخدام",
};

function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "غير متاح";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "وقت غير متاح";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} ث`;
}

function mapStageStatus(status: string): StudyFlowStatus {
  if (
    status === "completed" ||
    status === "running" ||
    status === "failed" ||
    status === "awaiting_approval"
  ) {
    return status;
  }
  if (status === "blocked") return "error";
  return "queued";
}

function mapRunStatus(status: string): StudyFlowStatus {
  if (
    status === "running" ||
    status === "completed" ||
    status === "failed" ||
    status === "awaiting_approval"
  ) {
    return status;
  }
  if (status === "blocked") return "error";
  return "pending";
}

function mapBackgroundEventStatus(
  eventType: string,
  metadata: Record<string, unknown>,
): StudyFlowStatus {
  const raw = String(metadata.status ?? "");
  if (
    eventType.endsWith(".failed") ||
    eventType.endsWith("_failed") ||
    raw === "failed"
  ) {
    return "failed";
  }
  if (eventType.endsWith(".started") || raw === "running") return "running";
  if (
    eventType.endsWith(".awaiting_approval") ||
    raw === "awaiting_approval"
  ) {
    return "awaiting_approval";
  }
  if (
    eventType.endsWith(".completed") ||
    eventType.endsWith("_completed") ||
    eventType === "ai.proposal.approved" ||
    raw === "complete" ||
    raw === "completed"
  ) {
    return "completed";
  }
  if (eventType === "ai.proposal.rejected") return "rejected";
  return "ready";
}

export default function AIActivityHistory() {
  const [activeTab, setActiveTab] = useState<ConsoleTab>("all");
  const [runFilter, setRunFilter] = useState<RunStatusFilter>("all");

  const runsQuery = trpc.orchestration.runs.useQuery(
    { limit: 40 },
    {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      refetchInterval: query =>
        query.state.data?.some(run => run.status === "running") ? 3_000 : false,
    },
  );
  const providersQuery = trpc.orchestration.providers.useQuery(undefined, {
    staleTime: 15_000,
  });
  const approvalsQuery = trpc.approvals.list.useQuery(undefined, {
    staleTime: 10_000,
  });
  const liveActivityQuery = trpc.ai.activity.useQuery(undefined, {
    staleTime: 8_000,
    refetchInterval: query =>
      (query.state.data?.active?.length ?? 0) > 0 ? 3_000 : false,
  });
  const historyQuery = trpc.ai.history.useQuery(
    { limit: 40 },
    { staleTime: 15_000 },
  );

  const runs = runsQuery.data ?? [];
  const providers = providersQuery.data?.providers ?? [];
  const usage = providersQuery.data?.usage;
  const approvals = approvalsQuery.data ?? [];
  const liveActive = liveActivityQuery.data?.active ?? [];
  const liveRecent = liveActivityQuery.data?.recent ?? [];
  const historyEvents = historyQuery.data ?? [];

  const filteredRuns = useMemo(() => {
    if (runFilter === "all") return runs;
    return runs.filter(run => run.status === runFilter);
  }, [runs, runFilter]);

  const usageByProviderId = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof usage>["providers"][number]
    >();
    for (const entry of usage?.providers ?? []) {
      map.set(entry.providerId, entry);
    }
    return map;
  }, [usage]);

  const approvalStats = useMemo(() => {
    return {
      total: approvals.length,
      pending: approvals.filter(p => p.status === "pending").length,
      approved: approvals.filter(p => p.status === "approved").length,
      rejected: approvals.filter(p => p.status === "rejected").length,
    };
  }, [approvals]);

  const isFetchingAny =
    runsQuery.isFetching ||
    providersQuery.isFetching ||
    approvalsQuery.isFetching ||
    liveActivityQuery.isFetching ||
    historyQuery.isFetching;

  const refreshAll = () => {
    void Promise.all([
      runsQuery.refetch(),
      providersQuery.refetch(),
      approvalsQuery.refetch(),
      liveActivityQuery.refetch(),
      historyQuery.refetch(),
    ]);
  };

  const initialLoading =
    runsQuery.isLoading && providersQuery.isLoading && approvalsQuery.isLoading;

  const totalTokens =
    (usage?.totalPromptTokens ?? 0) + (usage?.totalCompletionTokens ?? 0);

  return (
    <DashboardLayout
      title="وحدة متابعة الذكاء والتنسيق"
      description="مراقبة مسارات التنسيق متعددة المراحل، جاهزية المزوّدات، استهلاك التوكنز الفعلي، وسجل الموافقات البشرية بشفافية كاملة."
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refreshAll}
          disabled={isFetchingAny}
          className="min-h-[40px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <RefreshCw
            className={"size-3.5 " + (isFetchingAny ? "animate-spin" : "")}
          />
          تحديث السجل
        </Button>
      }
    >
      <div className="min-w-0 space-y-5" dir="rtl">
        {/* Hero Header */}
        <GlassPanel accent="gold" padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="Multi-Stage AI Orchestration & Usage Console"
            title="سجل التنسيق واستهلاك المزوّدات"
            description="كل رقم توكن أو مرحلة أو حالة مزوّد معروضة هنا مأخوذة مباشرة من التنفيذ الفعلي في قاعدة البيانات — لا توجد تقديرات أو أرقام مصطنعة."
            badge={
              liveActive.length > 0 ? (
                <StatusBadge
                  status="running"
                  label={`${liveActive.length} نشط الآن`}
                />
              ) : (
                <StatusBadge status="ready" label="المراقبة متصلة" />
              )
            }
          />

          {/* Console Tab Navigation */}
          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label="أقسام وحدة مراقبة الذكاء"
          >
            {(
              [
                ["all", "النظرة الشاملة"],
                ["runs", `مسارات التنسيق (${runs.length})`],
                ["providers", `المزوّدات (${providers.length})`],
                ["approvals", `تدقيق الموافقات (${approvals.length})`],
                ["background", `النشاط الخلفي (${historyEvents.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={
                  "min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition " +
                  (activeTab === key
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                }
              >
                {label}
              </button>
            ))}
          </div>
        </GlassPanel>

        {initialLoading ? (
          <RouteSkeleton variant="page" cards={4} />
        ) : (
          <>
            {/* Top Metrics Strip */}
            <section
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
              aria-label="ملخص استخدام التنسيق"
            >
              <MetricTile
                label="إجمالي جلسات التنسيق"
                value={usage?.totalRuns ?? runs.length}
                hint={`خلال آخر ${usage?.windowDays ?? 30} يومًا`}
                icon={<Workflow className="size-4" />}
                tone="gold"
              />
              <MetricTile
                label="تشغيل محلي vs خارجي"
                value={`${usage?.deterministicRuns ?? 0} / ${usage?.externalRuns ?? 0}`}
                hint="محرك محلي حتمي مقابل مزوّدات خارجية"
                icon={<Cpu className="size-4" />}
                tone="default"
              />
              <MetricTile
                label="التوكنز الفعلية المسجلة"
                value={totalTokens}
                hint={
                  totalTokens === 0
                    ? "0 توكن (التشغيل المحلي لا يستهلك توكنز خارجية)"
                    : `إدخال ${usage?.totalPromptTokens ?? 0} · إخراج ${usage?.totalCompletionTokens ?? 0}`
                }
                icon={<Sparkles className="size-4" />}
                tone="completed"
              />
              <MetricTile
                label="بوابة الموافقات البشرية"
                value={`${approvalStats.pending} معلّق`}
                hint={`معتمد: ${approvalStats.approved} · مرفوض: ${approvalStats.rejected}`}
                icon={<ShieldCheck className="size-4" />}
                tone={approvalStats.pending > 0 ? "warning" : "wine"}
              />
            </section>

            {/* Live AI Activity Snapshot */}
            {(activeTab === "all" || activeTab === "background") &&
              (liveActive.length > 0 || liveRecent.length > 0) && (
                <SurfaceCard variant="wine" padding="md" className="space-y-3">
                  <SectionHeader
                    eyebrow="مراقب العمليات الفوري"
                    title="عمليات الذكاء الخلفية النشطة والحديثة"
                    badge={
                      <StatusBadge
                        status={liveActive.length > 0 ? "running" : "completed"}
                        label={
                          liveActive.length > 0
                            ? `${liveActive.length} قيد التنفيذ`
                            : `${liveRecent.length} حديثة`
                        }
                      />
                    }
                  />
                  <div className="grid gap-3 md:grid-cols-2">
                    {[...liveActive, ...liveRecent].map(item => (
                      <article
                        key={item.id}
                        className="rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                              {item.title}
                            </h3>
                            <p className="mt-1 text-xs text-[var(--sf-ink-secondary)]">
                              {item.stage} — {item.detail}
                            </p>
                          </div>
                          <StatusBadge
                            size="sm"
                            status={
                              item.status === "complete"
                                ? "completed"
                                : item.status
                            }
                          />
                        </div>
                        {item.events.length > 0 && (
                          <ol className="mt-3 space-y-1.5 border-t border-[var(--sf-border-subtle)] pt-2.5 text-[11px] text-[var(--sf-ink-secondary)]">
                            {item.events.slice(-4).map((ev, idx) => (
                              <li
                                key={idx}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate">
                                  • {ev.stage}: {ev.detail}
                                </span>
                                <StatusBadge
                                  size="sm"
                                  status={
                                    ev.status === "complete"
                                      ? "completed"
                                      : ev.status === "active"
                                        ? "running"
                                        : "failed"
                                  }
                                />
                              </li>
                            ))}
                          </ol>
                        )}
                      </article>
                    ))}
                  </div>
                </SurfaceCard>
              )}

            {/* Provider Readiness & Real Usage */}
            {(activeTab === "all" || activeTab === "providers") && (
              <SurfaceCard padding="md" className="space-y-4">
                <SectionHeader
                  eyebrow="حالة المزوّدات والسياسة"
                  title="جاهزية المزوّدات واستهلاك كل مزوّد"
                  description="يعرض المزوّدات المُهيأة فعليًا وسبب الحظر لأي مزوّد غير متاح، مع عداد التشغيل والتوكنز الفعلي."
                />
                {providersQuery.isError ? (
                  <EmptyStateCard
                    tone="danger"
                    compact
                    title="تعذّر تحميل بيانات المزوّدات"
                    description="أعد المحاولة بعد قليل."
                  />
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {providers.map(provider => {
                      const entry = usageByProviderId.get(provider.id);
                      const statusBadge: StudyFlowStatus = provider.available
                        ? "ready"
                        : provider.configured
                          ? "paused"
                          : "not_configured";
                      return (
                        <article
                          key={provider.id}
                          className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                        >
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                                  {provider.labelAr}
                                </h3>
                                <p
                                  className="mt-0.5 truncate font-mono text-[11px] text-[var(--sf-ink-muted)]"
                                  dir="ltr"
                                >
                                  {provider.id} · {provider.defaultModel}
                                </p>
                              </div>
                              <StatusBadge size="sm" status={statusBadge} />
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span className="sf-gold-pill">
                                {CHARGE_RISK_LABELS[provider.chargeRisk] ??
                                  provider.chargeRisk}
                              </span>
                              {provider.fallbackTarget && (
                                <span className="rounded-full border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-2.5 py-0.5 text-[var(--sf-ink-secondary)]">
                                  البديل: {provider.fallbackTarget}
                                </span>
                              )}
                            </div>

                            {provider.blockedReason && (
                              <p className="rounded-xl border border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)] px-2.5 py-2 text-[11px] leading-5 text-[var(--sf-state-warning)]">
                                {provider.blockedReason}
                              </p>
                            )}
                          </div>

                          <dl className="grid grid-cols-2 gap-2 border-t border-[var(--sf-border-subtle)] pt-3 text-[11px]">
                            <div>
                              <dt className="text-[var(--sf-ink-muted)]">
                                التشغيلات
                              </dt>
                              <dd className="num mt-0.5 font-bold text-[var(--sf-ink-primary)]">
                                {entry?.runCount ?? 0}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--sf-ink-muted)]">
                                التوكنز (إدخال/إخراج)
                              </dt>
                              <dd className="num mt-0.5 font-bold text-[var(--sf-ink-primary)]">
                                {entry
                                  ? `${entry.totalPromptTokens}/${entry.totalCompletionTokens}`
                                  : "0/0"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--sf-ink-muted)]">
                                إجمالي المدة
                              </dt>
                              <dd className="num mt-0.5 font-semibold text-[var(--sf-ink-secondary)]">
                                {entry
                                  ? formatDuration(entry.totalDurationMs)
                                  : "—"}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--sf-ink-muted)]">
                                آخر استخدام
                              </dt>
                              <dd className="mt-0.5 truncate text-[var(--sf-ink-secondary)]">
                                {entry?.lastUsedAt
                                  ? formatDateTime(entry.lastUsedAt)
                                  : "لم يُستخدم"}
                              </dd>
                            </div>
                          </dl>
                        </article>
                      );
                    })}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* Multi-Stage Orchestration Runs */}
            {(activeTab === "all" || activeTab === "runs") && (
              <SurfaceCard padding="md" className="space-y-4">
                <SectionHeader
                  eyebrow="سلسلة المراحل والتحولات"
                  title="سجل مسارات التنسيق متعددة المراحل"
                  description="كل جلسة تنسيق تعرض المراحل التي مرّت بها (التخطيط ← التحليل ← التنفيذ ← التحقق ← بوابة الموافقة) والمزوّد الفعلي المستخدم."
                />

                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="تصفية مسارات التنسيق"
                >
                  {(
                    [
                      ["all", "الكل"],
                      ["running", "قيد التنفيذ"],
                      ["awaiting_approval", "بانتظار الموافقة"],
                      ["completed", "مكتملة"],
                      ["failed", "متعثرة"],
                      ["blocked", "محظورة"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={runFilter === key}
                      onClick={() => setRunFilter(key)}
                      className={
                        "min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition " +
                        (runFilter === key
                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                          : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]")
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {runsQuery.isError ? (
                  <EmptyStateCard
                    tone="danger"
                    compact
                    title="تعذّر تحميل مسارات التنسيق"
                    description="تحقق من الاتصال ثم أعد المحاولة."
                  />
                ) : filteredRuns.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<Layers className="size-5" />}
                    title={
                      runs.length
                        ? "لا توجد مسارات بهذه الحالة"
                        : "لا توجد مسارات تنسيق مسجلة حتى الآن"
                    }
                    description="عند إرسال أي طلب عبر المساعد التشغيلي ستظهر تفاصيل كل مرحلة وزمنها ومزوّدها هنا."
                  />
                ) : (
                  <div className="space-y-3">
                    {filteredRuns.map(run => {
                      const isFallbackLocal =
                        run.providerId === "deterministic_local";
                      return (
                        <article
                          key={run.id}
                          className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                                  {WORKFLOW_LABELS[run.workflowType] ??
                                    run.workflowType}
                                </h3>
                                <span className="num rounded-md border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--sf-ink-muted)]">
                                  #{run.id}
                                </span>
                                <span
                                  className={
                                    isFallbackLocal
                                      ? "sf-gold-pill"
                                      : "sf-wine-badge"
                                  }
                                >
                                  {isFallbackLocal
                                    ? "محرك محلي حتمي (Fallback/Zero-Cost)"
                                    : `${run.providerId} · ${run.modelId}`}
                                </span>
                              </div>
                              <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                                <strong className="text-[var(--sf-ink-primary)]">
                                  المدخل:
                                </strong>{" "}
                                {run.inputSummary}
                              </p>
                              {run.outputSummary && (
                                <p className="line-clamp-2 text-xs leading-6 text-[var(--sf-ink-muted)]">
                                  <strong className="text-[var(--sf-ink-secondary)]">
                                    المخرج:
                                  </strong>{" "}
                                  {run.outputSummary}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <StatusBadge status={mapRunStatus(run.status)} />
                              <span className="text-[11px] text-[var(--sf-ink-muted)]">
                                {formatDateTime(run.createdAt)}
                              </span>
                            </div>
                          </div>

                          {/* Metrics Row */}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--sf-ink-secondary)]">
                            <span>
                              المدة:{" "}
                              <strong className="num text-[var(--sf-ink-primary)]">
                                {formatDuration(run.durationMs)}
                              </strong>
                            </span>
                            <span>
                              توكنز الإدخال:{" "}
                              <strong className="num text-[var(--sf-ink-primary)]">
                                {run.promptTokens ?? 0}
                              </strong>
                            </span>
                            <span>
                              توكنز الإخراج:{" "}
                              <strong className="num text-[var(--sf-ink-primary)]">
                                {run.completionTokens ?? 0}
                              </strong>
                            </span>
                          </div>

                          {run.errorMessage && (
                            <p className="rounded-xl border border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)] px-3 py-2 text-xs text-[var(--sf-state-danger)]">
                              {run.errorMessage}
                            </p>
                          )}

                          {/* Stage Transitions Timeline */}
                          {run.stages.length > 0 && (
                            <div className="space-y-2 border-t border-[var(--sf-border-subtle)] pt-3">
                              <p className="text-[11px] font-bold text-[var(--sf-ink-secondary)]">
                                انتقالات المراحل ({run.stages.length})
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {run.stages.map((stage, sIdx) => (
                                  <div
                                    key={`${run.id}-${stage.stage}-${sIdx}`}
                                    className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] p-2.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                                      <span className="text-xs font-bold text-[var(--sf-ink-primary)]">
                                        {sIdx + 1}.{" "}
                                        {STAGE_LABELS[stage.stage] ??
                                          stage.stage}
                                      </span>
                                      <StatusBadge
                                        size="sm"
                                        status={mapStageStatus(stage.status)}
                                      />
                                    </div>
                                    <p className="text-[11px] leading-5 text-[var(--sf-ink-secondary)]">
                                      {stage.detailAr}
                                    </p>
                                    <div className="flex items-center justify-between text-[10px] text-[var(--sf-ink-muted)]">
                                      <span>
                                        الدور:{" "}
                                        {ROLE_LABELS[stage.role] ?? stage.role}
                                      </span>
                                      <span className="num">
                                        {formatDuration(stage.durationMs)}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* Approvals Audit Log */}
            {(activeTab === "all" || activeTab === "approvals") && (
              <SurfaceCard padding="md" className="space-y-4">
                <SectionHeader
                  eyebrow="تدقيق الموافقات البشرية"
                  title="سجل قرارات الموافقة والرفض"
                  description="يعرض جميع مقترحات التعديل التشغيلية مع مبررها وأثرها ونتيجة تنفيذها الفعلية بعد موافقة الطالب."
                  badge={
                    approvalStats.pending > 0 ? (
                      <StatusBadge
                        status="pending"
                        label={`${approvalStats.pending} بانتظار القرار`}
                      />
                    ) : undefined
                  }
                />
                {approvalsQuery.isError ? (
                  <EmptyStateCard
                    tone="danger"
                    compact
                    title="تعذّر تحميل سجل الموافقات"
                    description="حاول تحديث الصفحة."
                  />
                ) : approvals.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<ShieldAlert className="size-5" />}
                    title="لا توجد مقترحات موافقة مسجلة بعد"
                    description="عندما يقترح المساعد التشغيلي تعديلاً على مهامك أو خطتك سيظهر هنا للموافقة أو الرفض."
                  />
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {approvals.map(proposal => (
                      <article
                        key={proposal.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-bold text-[var(--sf-gold)]">
                                {PROPOSAL_TYPE_LABELS[proposal.proposalType] ??
                                  proposal.proposalType}
                              </span>
                              <h3 className="mt-0.5 text-sm font-bold text-[var(--sf-ink-primary)]">
                                {proposal.title}
                              </h3>
                            </div>
                            <StatusBadge size="sm" status={proposal.status} />
                          </div>
                          <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                            {proposal.rationale}
                          </p>
                          <p className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2 text-[11px] text-[var(--sf-ink-primary)]">
                            <strong>الأثر:</strong> {proposal.impactSummary}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-2.5 text-[11px] text-[var(--sf-ink-muted)]">
                          <span>أُنشئ: {formatDateTime(proposal.createdAt)}</span>
                          {proposal.decidedAt && (
                            <span>
                              القرار: {formatDateTime(proposal.decidedAt)}
                            </span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* Background Activity Log */}
            {(activeTab === "all" || activeTab === "background") && (
              <SurfaceCard padding="md" className="space-y-4">
                <SectionHeader
                  eyebrow="سجل الأحداث الخلفية"
                  title="أحداث المزامنة ومتابعة المدرسين"
                  description="سجل تاريخي للأحداث الخلفية المسجلة لحسابك مثل تحديث الخطة ومراقبة مصادر المدرسين."
                />
                {historyQuery.isError ? (
                  <EmptyStateCard
                    tone="danger"
                    compact
                    title="تعذّر تحميل سجل الأحداث الخلفية"
                  />
                ) : historyEvents.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<Clock3 className="size-5" />}
                    title="لا توجد أحداث خلفية مسجلة حتى الآن"
                  />
                ) : (
                  <div className="space-y-2.5">
                    {historyEvents.slice(0, 25).map(event => {
                      const metadata = (event.metadata ?? {}) as Record<
                        string,
                        unknown
                      >;
                      const badgeStatus = mapBackgroundEventStatus(
                        event.eventType,
                        metadata,
                      );
                      return (
                        <article
                          key={event.id}
                          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Activity className="size-3.5 text-[var(--sf-gold)]" />
                              <h3 className="text-xs font-bold text-[var(--sf-ink-primary)] sm:text-sm">
                                {EVENT_LABELS[event.eventType] ??
                                  event.eventType}
                              </h3>
                            </div>
                            <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                              {event.summary}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <StatusBadge size="sm" status={badgeStatus} />
                            <span className="text-[10px] text-[var(--sf-ink-muted)]">
                              {formatDateTime(event.createdAt)}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </SurfaceCard>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
