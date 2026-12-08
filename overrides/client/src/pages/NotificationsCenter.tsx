import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type InboxTab = "all" | "approvals" | "followups" | "reminders" | "scheduler";

const PROPOSAL_TYPE_LABELS: Record<string, string> = {
  reschedule_task: "إعادة جدولة مهمة",
  reprioritize_task: "تعديل أولوية مهمة",
  create_task: "إنشاء مهمة",
  update_task: "تحديث مهمة",
  rebalance_day: "تخفيف ضغط اليوم",
  apply_plan_patch: "تعديل الخطة",
};

function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "غير محدد بعد";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function NotificationsCenter() {
  const utils = trpc.useUtils();

  const notificationsQuery = trpc.reminders.notifications.useQuery();
  const settingsQuery = trpc.reminders.settings.useQuery();
  const followupsQuery = trpc.teacherClassFollowups.due.useQuery();
  const approvalsQuery = trpc.approvals.list.useQuery({ status: "pending" });

  const [activeTab, setActiveTab] = useState<InboxTab>("all");
  const [enabled, setEnabled] = useState(false);
  const [dailyTime, setDailyTime] = useState("08:00");
  const [timezone, setTimezone] = useState("Africa/Cairo");
  const [schedulerError, setSchedulerError] = useState<string | null>(null);

  const [followupBranches, setFollowupBranches] = useState<Record<string, string[]>>({});
  const [followupFrontiers, setFollowupFrontiers] = useState<Record<string, Record<string, string>>>({});
  const [busyFollowupKey, setBusyFollowupKey] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setEnabled(settingsQuery.data.enabled);
    setDailyTime(settingsQuery.data.dailyTime);
    setTimezone(settingsQuery.data.timezone || "Africa/Cairo");
  }, [settingsQuery.data]);

  const markRead = trpc.reminders.markRead.useMutation({
    onSuccess: () => void utils.reminders.notifications.invalidate(),
    onError: (error) => toast.error(error.message || "تعذّر تعليم الإشعار كمقروء."),
  });

  const configureReminder = trpc.reminders.configure.useMutation({
    onSuccess: async () => {
      setSchedulerError(null);
      await Promise.all([
        utils.reminders.settings.invalidate(),
        utils.reminders.notifications.invalidate(),
      ]);
      toast.success(enabled ? "تم تفعيل التذكير اليومي." : "تم إيقاف التذكير اليومي.");
    },
    onError: (error) => {
      const msg = error.message || "تعذّر الاتصال بخدمة الجدولة الخارجية.";
      setSchedulerError(msg);
      toast.error(msg);
    },
  });

  const completeFollowup = trpc.teacherClassFollowups.complete.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.teacherClassFollowups.due.invalidate(),
        utils.learning.get.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.calendar.list.invalidate(),
        utils.studentProfile.get.invalidate(),
      ]);
      setBusyFollowupKey(null);
      toast.success("تم تسجيل متابعة الحصة وتحديث جدولك.");
    },
    onError: (error) => {
      setBusyFollowupKey(null);
      toast.error(error.message || "تعذّر تسجيل متابعة الحصة.");
    },
  });

  const snoozeFollowup = trpc.teacherClassFollowups.snooze.useMutation({
    onSuccess: async () => {
      await utils.teacherClassFollowups.due.invalidate();
      setBusyFollowupKey(null);
      toast.info("تم تأجيل المتابعة لمدة 4 ساعات.");
    },
    onError: (error) => {
      setBusyFollowupKey(null);
      toast.error(error.message || "تعذّر تأجيل المتابعة.");
    },
  });

  const approveProposal = trpc.approvals.approve.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.approvals.list.invalidate(),
        utils.tasks.list.invalidate(),
        utils.plans.currentDaily.invalidate(),
        utils.orchestration.diagnostics.invalidate(),
      ]);
      toast.success("تم اعتماد المقترح وتطبيقه.");
    },
    onError: (error) => toast.error(error.message || "تعذّر اعتماد المقترح."),
  });

  const rejectProposal = trpc.approvals.reject.useMutation({
    onSuccess: async () => {
      await utils.approvals.list.invalidate();
      toast.info("تم رفض المقترح دون أي تعديل على خطتك.");
    },
    onError: (error) => toast.error(error.message || "تعذّر رفض المقترح."),
  });

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const dueFollowups = followupsQuery.data ?? [];
  const pendingApprovals = approvalsQuery.data ?? [];

  const isLoadingAny =
    notificationsQuery.isLoading &&
    settingsQuery.isLoading &&
    followupsQuery.isLoading &&
    approvalsQuery.isLoading;

  const isFetchingAny =
    notificationsQuery.isFetching ||
    settingsQuery.isFetching ||
    followupsQuery.isFetching ||
    approvalsQuery.isFetching;

  const refreshAll = () => {
    void Promise.all([
      notificationsQuery.refetch(),
      settingsQuery.refetch(),
      followupsQuery.refetch(),
      approvalsQuery.refetch(),
    ]);
  };

  const toggleBranch = (key: string, branchId: string, checked: boolean) => {
    setFollowupBranches((prev) => {
      const current = prev[key] ?? [];
      return {
        ...prev,
        [key]: checked
          ? [...new Set([...current, branchId])]
          : current.filter((id) => id !== branchId),
      };
    });
    if (!checked) {
      setFollowupFrontiers((prev) => {
        const nextForKey = { ...(prev[key] ?? {}) };
        delete nextForKey[branchId];
        return { ...prev, [key]: nextForKey };
      });
    }
  };

  return (
    <DashboardLayout
      title="مركز الإشعارات والتنبيهات"
      description="صندوق تشغيلي موحّد يجمع مقترحات الموافقة البشرية، متابعات حصص المدرسين، وتنبيهات التذكير اليومي."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={refreshAll}
          disabled={isFetchingAny}
          className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <RefreshCw className={cn("size-4", isFetchingAny && "animate-spin")} />
          تحديث الصندوق
        </Button>
      }
    >
      <div data-testid="notifications-center-page" dir="rtl" className="min-w-0 space-y-5 pb-8">
        {(notificationsQuery.isError ||
          settingsQuery.isError ||
          followupsQuery.isError ||
          approvalsQuery.isError) && (
          <QueryErrorNotice onRetry={refreshAll} label="تعذّر تحميل بعض أقسام مركز الإشعارات." />
        )}

        {/* Metrics Summary */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="ملخص التنبيهات">
          <MetricTile
            label="مقترحات بانتظار موافقتك"
            value={pendingApprovals.length}
            hint="تعديلات تقترحها وحدة التنسيق"
            icon={<ShieldCheck className="size-4" />}
            tone={pendingApprovals.length > 0 ? "warning" : "default"}
            loading={approvalsQuery.isLoading}
          />
          <MetricTile
            label="متابعات حصص مستحقة"
            value={dueFollowups.length}
            hint="تسجيل ما شُرح في الحصة"
            icon={<GraduationCap className="size-4" />}
            tone={dueFollowups.length > 0 ? "wine" : "default"}
            loading={followupsQuery.isLoading}
          />
          <MetricTile
            label="إشعارات غير مقروءة"
            value={unreadCount}
            hint={`من إجمالي ${notifications.length} تنبيهًا`}
            icon={<BellRing className="size-4" />}
            tone="gold"
            loading={notificationsQuery.isLoading}
          />
          <MetricTile
            label="التذكير اليومي المجدول"
            value={settingsQuery.data?.enabled ? dailyTime : "متوقف"}
            hint={settingsQuery.data?.timezone || "Africa/Cairo"}
            icon={<Clock3 className="size-4" />}
            tone={settingsQuery.data?.enabled ? "completed" : "default"}
            loading={settingsQuery.isLoading}
          />
        </section>

        {/* Filter Tabs */}
        <GlassPanel padding="sm" accent="gold">
          <div role="tablist" aria-label="تصفية مركز الإشعارات" className="flex flex-wrap gap-2">
            {(
              [
                ["all", "كل التنبيهات"],
                ["approvals", `الموافقات (${pendingApprovals.length})`],
                ["followups", `متابعة الحصص (${dueFollowups.length})`],
                ["reminders", `الإشعارات (${notifications.length})`],
                ["scheduler", "إعداد التذكير اليومي"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition",
                  activeTab === tab
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </GlassPanel>

        {isLoadingAny ? (
          <RouteSkeleton variant="page" cards={3} />
        ) : (
          <div className="space-y-5">
            {/* 1. Pending AI Approval Proposals */}
            {(activeTab === "all" || activeTab === "approvals") && (
              <SurfaceCard variant="default" padding="lg" className="space-y-4">
                <SectionHeader
                  eyebrow="بوابة الاعتماد البشري"
                  title="مقترحات تعديل الخطة والمهام"
                  description="لا يُنفّذ المساعد أي تعديل على مهامك أو خطتك إلا بعد موافقتك الصريحة."
                  badge={
                    <StatusBadge
                      status={pendingApprovals.length > 0 ? "awaiting_approval" : "ready"}
                      label={
                        pendingApprovals.length > 0
                          ? `${pendingApprovals.length} معلّق`
                          : "لا توجد مقترحات معلقة"
                      }
                    />
                  }
                />

                {pendingApprovals.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<ShieldCheck className="size-5" />}
                    title="لا توجد مقترحات بانتظار المراجعة"
                    description="عندما يقترح المساعد التشغيلي إعادة جدولة أو تعديل أولوية مهمة سيظهر هنا."
                  />
                ) : (
                  <div className="space-y-3">
                    {pendingApprovals.map((proposal) => (
                      <article
                        key={proposal.id}
                        className="rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="sf-gold-pill text-[10px]">
                                {PROPOSAL_TYPE_LABELS[proposal.proposalType] ?? proposal.proposalType}
                              </span>
                              <span className="text-[11px] text-[var(--sf-ink-muted)]">
                                {formatDateTime(proposal.createdAt)}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                              {proposal.title}
                            </h3>
                          </div>
                          <StatusBadge status="pending" size="sm" />
                        </div>

                        <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                          {proposal.rationale}
                        </p>
                        <p className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2 text-xs text-[var(--sf-gold-bright)]">
                          الأثر المتوقع: {proposal.impactSummary}
                        </p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            type="button"
                            disabled={approveProposal.isPending || rejectProposal.isPending}
                            onClick={() => approveProposal.mutate({ proposalId: proposal.id })}
                            className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                          >
                            <CheckCircle2 className="size-4" />
                            اعتماد وتنفيذ
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={approveProposal.isPending || rejectProposal.isPending}
                            onClick={() => rejectProposal.mutate({ proposalId: proposal.id })}
                            className="min-h-[44px] rounded-xl border-[var(--sf-wine-border)] text-xs text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                          >
                            <XCircle className="size-4" />
                            رفض المقترح
                          </Button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* 2. Due Teacher Class Follow-ups */}
            {(activeTab === "all" || activeTab === "followups") && (
              <SurfaceCard variant="wine" padding="lg" className="space-y-4">
                <SectionHeader
                  eyebrow="متابعة بعد الحصة"
                  title="حصص المدرسين المستحقة للتسجيل"
                  description="سجّل الفروع أو الدروس التي شرحها المدرس لتحديث خريطة المنهج والموعد القادم."
                  badge={
                    <StatusBadge
                      status={dueFollowups.length > 0 ? "in_progress" : "completed"}
                      label={`${dueFollowups.length} حصة مستحقة`}
                    />
                  }
                />

                {dueFollowups.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<GraduationCap className="size-5" />}
                    title="لا توجد متابعات حصص مستحقة حاليًا"
                    description="عندما ينتهي موعد محاضرة مجدولة في جدولك ستظهر هنا للمراجعة."
                  />
                ) : (
                  <div className="space-y-4">
                    {dueFollowups.map((item) => {
                      const selected = followupBranches[item.key] ?? [];
                      const frontiers = followupFrontiers[item.key] ?? {};
                      const isBusy = busyFollowupKey === item.key;

                      return (
                        <article
                          key={item.key}
                          className="space-y-3 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                                {item.subjectName} — {item.teacherName}
                              </h3>
                              <p className="flex items-center gap-1.5 text-xs text-[var(--sf-ink-secondary)]">
                                <CalendarClock className="size-3.5 text-[var(--sf-gold)]" />
                                موعد الحصة: {formatDateTime(item.classStartAt)}
                              </p>
                            </div>
                            <StatusBadge status="awaiting_approval" size="sm" label="بانتظار التسجيل" />
                          </div>

                          {item.requiresTopicSelection && item.branches.length > 0 ? (
                            <div className="space-y-2">
                              <p className="text-xs font-semibold text-[var(--sf-ink-secondary)]">
                                حدد الفروع التي شُرحت في هذه الحصة:
                              </p>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {item.branches.map((branch) => {
                                  const checked = selected.includes(branch.branchId);
                                  return (
                                    <div
                                      key={branch.branchId}
                                      className={cn(
                                        "rounded-xl border p-3 transition",
                                        checked
                                          ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                                          : "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)]",
                                      )}
                                    >
                                      <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs font-bold">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={(e) =>
                                            toggleBranch(item.key, branch.branchId, e.target.checked)
                                          }
                                          className="size-4 accent-[var(--sf-gold)]"
                                        />
                                        <span>{branch.branchTitle}</span>
                                      </label>
                                      {checked && branch.choices.length > 0 && (
                                        <select
                                          value={frontiers[branch.branchId] ?? ""}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setFollowupFrontiers((prev) => ({
                                              ...prev,
                                              [item.key]: {
                                                ...(prev[item.key] ?? {}),
                                                ...(val ? { [branch.branchId]: val } : {}),
                                              },
                                            }));
                                          }}
                                          aria-label={`آخر درس لفرع ${branch.branchTitle}`}
                                          className="mt-2 min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-2.5 text-xs"
                                        >
                                          <option value="">سجّل الفرع فقط</option>
                                          {branch.choices.map((c) => (
                                            <option key={c.nodeId} value={c.nodeId}>
                                              {c.title}
                                            </option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}

                          <div className="flex flex-wrap gap-2 pt-1">
                            {item.requiresTopicSelection ? (
                              <>
                                <Button
                                  type="button"
                                  disabled={isBusy || selected.length === 0}
                                  onClick={() => {
                                    setBusyFollowupKey(item.key);
                                    completeFollowup.mutate({
                                      key: item.key,
                                      outcome: "covered",
                                      coveredBranches: selected,
                                      branchFrontiers: frontiers,
                                    });
                                  }}
                                  className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                                >
                                  {isBusy ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                                  تأكيد ما شُرح
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setBusyFollowupKey(item.key);
                                    completeFollowup.mutate({
                                      key: item.key,
                                      outcome: "no_new_topics",
                                      coveredBranches: [],
                                      branchFrontiers: {},
                                    });
                                  }}
                                  className="min-h-[44px] rounded-xl text-xs"
                                >
                                  مراجعة / بدون جديد
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setBusyFollowupKey(item.key);
                                    completeFollowup.mutate({
                                      key: item.key,
                                      outcome: "cancelled",
                                      coveredBranches: [],
                                      branchFrontiers: {},
                                    });
                                  }}
                                  className="min-h-[44px] rounded-xl text-xs text-[var(--sf-state-danger)]"
                                >
                                  أُلغيت الحصة
                                </Button>
                              </>
                            ) : (
                              <Button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setBusyFollowupKey(item.key);
                                  completeFollowup.mutate({
                                    key: item.key,
                                    outcome: "scheduled_only",
                                    coveredBranches: [],
                                    branchFrontiers: {},
                                  });
                                }}
                                className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                              >
                                <CheckCircle2 className="size-4" />
                                تأكيد مرور الحصة
                              </Button>
                            )}

                            <Button
                              type="button"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => {
                                setBusyFollowupKey(item.key);
                                snoozeFollowup.mutate({ key: item.key, hours: 4 });
                              }}
                              className="min-h-[44px] rounded-xl text-xs"
                            >
                              <Clock3 className="size-4" />
                              تأجيل 4 ساعات
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* 3. Reminder Notifications Feed */}
            {(activeTab === "all" || activeTab === "reminders") && (
              <SurfaceCard variant="default" padding="lg" className="space-y-4">
                <SectionHeader
                  eyebrow="سجل التنبيهات"
                  title="تنبيهات التذكير اليومي"
                  description="التنبيهات الصادرة عن مراجعة المهام والمواعيد والروتين."
                  badge={<span className="sf-gold-pill num">{notifications.length} تنبيه</span>}
                />

                {notifications.length === 0 ? (
                  <EmptyStateCard
                    compact
                    icon={<Bell className="size-5" />}
                    title="لا توجد تنبيهات تذكير بعد"
                    description="عند وصول تذكير يومي أو تنبيه مستحق سيظهر هنا مع إمكانية تعليمه كمقروء."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {notifications.map((item) => (
                      <article
                        key={item.id}
                        className={cn(
                          "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-start sm:justify-between",
                          item.readAt
                            ? "border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] opacity-85"
                            : "border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)]",
                        )}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <BellRing className="size-4 shrink-0 text-[var(--sf-gold-bright)]" />
                            <h3 className="text-sm font-bold text-[var(--sf-ink-primary)]">
                              {item.title}
                            </h3>
                            {!item.readAt && (
                              <StatusBadge status="todo" size="sm" label="جديد" />
                            )}
                          </div>
                          <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                            {item.content}
                          </p>
                          <p className="text-[11px] text-[var(--sf-ink-muted)]">
                            {formatDateTime(item.deliveredAt ?? item.createdAt)}
                          </p>
                        </div>

                        {!item.readAt && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={markRead.isPending}
                            onClick={() => markRead.mutate({ id: item.id })}
                            className="min-h-[44px] shrink-0 gap-1.5 rounded-xl border-[var(--sf-gold-border)] text-xs"
                          >
                            <CheckCheck className="size-4" />
                            تمت القراءة
                          </Button>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            )}

            {/* 4. Reminder Scheduler Configuration */}
            {(activeTab === "all" || activeTab === "scheduler") && (
              <SurfaceCard variant="elevated" padding="lg" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <SectionHeader
                    eyebrow="جدولة النبض اليومي"
                    title="إعدادات التذكير اليومي"
                    description="يعتمد على خدمة الجدولة الخلفية إن كانت مهيأة، مع معالجة آمنة في حالة غياب المجدول الخارجي."
                  />
                  <div className="flex min-h-[44px] items-center gap-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3.5">
                    <span className="text-xs font-semibold text-[var(--sf-ink-primary)]">
                      {enabled ? "مفعّل" : "متوقف"}
                    </span>
                    <div dir="ltr">
                      <Switch
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        aria-label="تفعيل التذكير اليومي"
                      />
                    </div>
                  </div>
                </div>

                {schedulerError && (
                  <SurfaceCard variant="wine" padding="sm" role="alert" className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--sf-ink-primary)]">
                        <ShieldAlert className="size-4 text-[var(--sf-state-danger)]" />
                        <span>المجدول الخارجي غير متاح حاليًا</span>
                      </div>
                      <StatusBadge status="blocked_missing_credentials" size="sm" label="جدولة خارجية غير مهيأة" />
                    </div>
                    <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                      {schedulerError} — يمكنك متابعة التنبيهات مباشرة داخل المنصة أو عبر موجز التقويم (.ics) في مركز التكاملات.
                    </p>
                  </SurfaceCard>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="nc-daily-time" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      وقت التذكير اليومي
                    </label>
                    <Input
                      id="nc-daily-time"
                      type="time"
                      value={dailyTime}
                      onChange={(e) => setDailyTime(e.target.value)}
                      disabled={!enabled}
                      className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="nc-timezone" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      المنطقة الزمنية
                    </label>
                    <Input
                      id="nc-timezone"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      placeholder="Africa/Cairo"
                      disabled={!enabled}
                      dir="ltr"
                      className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-base)] text-left"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3.5 text-xs text-[var(--sf-ink-secondary)]">
                  <span className="inline-flex items-center gap-2">
                    <Clock3 className="size-4 text-[var(--sf-gold)]" />
                    التشغيل التالي: {formatDateTime(settingsQuery.data?.nextExecutionAt)}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle className="size-4 text-[var(--sf-gold)]" />
                    لا تتكرر رسالة التذكير أكثر من مرة يوميًا.
                  </span>
                </div>

                <Button
                  type="button"
                  disabled={configureReminder.isPending}
                  onClick={() => configureReminder.mutate({ enabled, dailyTime, timezone })}
                  className="sf-btn-gold min-h-[44px] rounded-xl px-5 text-xs font-bold"
                >
                  {configureReminder.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      جارٍ الحفظ…
                    </>
                  ) : (
                    <>
                      <Send className="size-4" />
                      حفظ إعدادات التذكير
                    </>
                  )}
                </Button>
              </SurfaceCard>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
