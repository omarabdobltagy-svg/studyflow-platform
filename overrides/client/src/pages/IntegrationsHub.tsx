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
  type StudyFlowStatus,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Plug,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const COST_TIER_LABELS: Record<string, string> = {
  free: "مجاني بالكامل",
  free_tier: "فئة مجانية / اختياري",
  optional_paid: "خارجي اختياري",
  mixed: "محلي مجاني + خارجي اختياري",
};

const CATEGORY_LABELS: Record<string, string> = {
  content_feed: "خلاصات المحتوى",
  api_enrichment: "إثراء البحث",
  official_updates: "تحديثات رسمية",
  calendar_sync: "مزامنة التقويم",
  notifications: "التنبيهات",
  storage: "التخزين",
  ai_models: "الذكاء الاصطناعي",
};

function mapIntegrationStatus(status: string): StudyFlowStatus {
  if (
    status === "connected" ||
    status === "configured_readonly" ||
    status === "not_configured" ||
    status === "disconnected" ||
    status === "error" ||
    status === "requires_authorization"
  ) {
    return status;
  }
  return "not_configured";
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "لم تتم المزامنة بعد";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function IntegrationsHub() {
  const utils = trpc.useUtils();
  const integrationsQuery = trpc.integrations.list.useQuery();
  const calendarFeedQuery = trpc.integrations.calendarFeedUrl.useQuery();

  const [copiedFeed, setCopiedFeed] = useState(false);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);

  const toggleMutation = trpc.integrations.toggle.useMutation({
    onSuccess: async (updated) => {
      await Promise.all([
        utils.integrations.list.invalidate(),
        utils.integrations.calendarFeedUrl.invalidate(),
      ]);
      setBusyProvider(null);
      if (updated) {
        toast.success(
          updated.enabled ? `تم تفعيل «${updated.titleAr}».` : `تم إيقاف «${updated.titleAr}».`,
        );
      }
    },
    onError: (error) => {
      setBusyProvider(null);
      toast.error(error.message || "تعذّر تحديث حالة التكامل.");
    },
  });

  const syncMutation = trpc.integrations.sync.useMutation({
    onSuccess: async (result) => {
      await utils.integrations.list.invalidate();
      setBusyProvider(null);
      if (result.rateLimited) {
        toast.info(result.summaryAr);
        return;
      }
      if (result.ok) {
        toast.success(result.summaryAr);
      } else {
        toast.error(result.summaryAr);
      }
    },
    onError: (error) => {
      setBusyProvider(null);
      toast.error(error.message || "تعذّر تنفيذ المزامنة.");
    },
  });

  const revokeMutation = trpc.integrations.revoke.useMutation({
    onSuccess: async (updated) => {
      await Promise.all([
        utils.integrations.list.invalidate(),
        utils.integrations.calendarFeedUrl.invalidate(),
      ]);
      setBusyProvider(null);
      toast.success(
        updated?.providerKey === "calendar_ics_feed"
          ? "تم إلغاء توقيع رابط التقويم السابق وإبطال صلاحيته."
          : "تم إلغاء صلاحية التكامل.",
      );
    },
    onError: (error) => {
      setBusyProvider(null);
      toast.error(error.message || "تعذّر إلغاء الصلاحية.");
    },
  });

  const integrations = integrationsQuery.data ?? [];
  const connectedCount = integrations.filter(
    (item) => item.status === "connected" || item.status === "configured_readonly",
  ).length;
  const unconfiguredCount = integrations.filter(
    (item) => item.status === "not_configured" || item.status === "requires_authorization",
  ).length;

  const calendarInfo = calendarFeedQuery.data;
  const fullCalendarUrl =
    typeof window !== "undefined" && calendarInfo?.feedPath
      ? `${window.location.origin}${calendarInfo.feedPath}`
      : calendarInfo?.feedPath ?? "";

  const handleCopyCalendarUrl = async () => {
    if (!fullCalendarUrl) return;
    try {
      await navigator.clipboard.writeText(fullCalendarUrl);
      setCopiedFeed(true);
      toast.success("تم نسخ رابط اشتراك التقويم (.ics).");
      window.setTimeout(() => setCopiedFeed(false), 2500);
    } catch {
      toast.error("تعذّر النسخ التلقائي؛ يمكنك تحديد الرابط ونسخه يدويًا.");
    }
  };

  return (
    <DashboardLayout
      title="مركز التكاملات والربط"
      description="إدارة روابط التقويم، خلاصات المعلمين، وبوابات التعليم الرسمية بشفافية كاملة دون أي بيانات مزامنة مصطنعة."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void integrationsQuery.refetch();
            void calendarFeedQuery.refetch();
          }}
          className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <RefreshCw
            className={cn(
              "size-4",
              (integrationsQuery.isFetching || calendarFeedQuery.isFetching) && "animate-spin",
            )}
          />
          تحديث الحالة
        </Button>
      }
    >
      <div data-testid="integrations-hub-page" dir="rtl" className="min-w-0 space-y-5 pb-8">
        {(integrationsQuery.isError || calendarFeedQuery.isError) && (
          <QueryErrorNotice
            onRetry={() => {
              void integrationsQuery.refetch();
              void calendarFeedQuery.refetch();
            }}
            label="تعذّر تحميل حالة التكاملات."
          />
        )}

        {/* Overview Strip */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="ملخص التكاملات">
          <MetricTile
            label="تكاملات نشطة / قراءة فقط"
            value={connectedCount}
            hint="تعمل حاليًا بدون مفاتيح مدفوعة"
            icon={<Plug className="size-4" />}
            tone="completed"
            loading={integrationsQuery.isLoading}
          />
          <MetricTile
            label="تتطلب تهيئة أو تفويض"
            value={unconfiguredCount}
            hint="تعرض حالتها بوضوح حتى إعدادها"
            icon={<KeyRound className="size-4" />}
            tone="warning"
            loading={integrationsQuery.isLoading}
          />
          <MetricTile
            label="إصدار رابط التقويم (.ics)"
            value={calendarInfo ? `v${calendarInfo.tokenVersion}` : "—"}
            hint={calendarInfo?.enabled ? "اشتراك موقّع نشط" : "معطّل / ملغى"}
            icon={<CalendarDays className="size-4" />}
            tone="gold"
            loading={calendarFeedQuery.isLoading}
          />
        </section>

        {/* Highlighted Revocable .ics Calendar Feed */}
        <GlassPanel intensity="strong" accent="gold" padding="lg" className="space-y-4">
          <SectionHeader
            eyebrow="مزامنة التقويم الخارجية"
            title="موجز التقويم الشخصي القابل للإلغاء (iCal .ics)"
            description="اشترك بهذا الرابط الموقّع بـ HMAC في تقويم Google أو Apple أو Outlook لتظهر مواعيدك ومهامك تلقائيًا. يمكنك تدوير التوقيع أو إيقافه في أي لحظة."
            badge={
              calendarInfo?.enabled && calendarInfo?.feedPath ? (
                <StatusBadge status="connected" label="رابط نشط" />
              ) : (
                <StatusBadge status="disconnected" label="ملغى / متوقف" />
              )
            }
          />

          {calendarFeedQuery.isLoading ? (
            <RouteSkeleton variant="list" cards={1} />
          ) : calendarInfo?.enabled && calendarInfo?.feedPath ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-3.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sf-ink-muted)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sf-gold-bright)]">
                    <Link2 className="size-3.5" />
                    رابط اشتراك iCalendar الموقّع
                  </span>
                  <span className="num">الإصدار: v{calendarInfo.tokenVersion}</span>
                </div>
                <p
                  dir="ltr"
                  className="num break-all rounded-lg border border-[var(--sf-border-subtle)] bg-[#0B0B0D] px-3 py-2 text-xs text-[var(--sf-ink-primary)]"
                >
                  {fullCalendarUrl}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  onClick={() => void handleCopyCalendarUrl()}
                  className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                >
                  {copiedFeed ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copiedFeed ? "تم النسخ" : "نسخ رابط التقويم"}
                </Button>

                <a
                  href={calendarInfo.feedPath}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] px-4 text-xs font-semibold text-[var(--sf-ink-primary)] hover:border-[var(--sf-gold-border)]"
                >
                  <ExternalLink className="size-4" />
                  فتح / تنزيل ملف .ics
                </a>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busyProvider === "calendar_ics_feed"}
                  onClick={() => {
                    setBusyProvider("calendar_ics_feed");
                    toggleMutation.mutate({
                      providerKey: "calendar_ics_feed",
                      enabled: false,
                    });
                  }}
                  className="min-h-[44px] gap-2 rounded-xl text-xs"
                >
                  <Power className="size-4" />
                  إيقاف مؤقت
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busyProvider === "calendar_ics_feed"}
                  onClick={() => {
                    setBusyProvider("calendar_ics_feed");
                    revokeMutation.mutate({ providerKey: "calendar_ics_feed" });
                  }}
                  className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] text-xs font-semibold text-[var(--sf-ink-primary)]"
                >
                  <RotateCcw className="size-4" />
                  إبطال وتدوير التوقيع
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--sf-ink-primary)]">
                  تم إيقاف أو إبطال رابط التقويم الحالي
                </p>
                <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  أي اشتراك خارجي بالرابط السابق لم يعد صالحًا.
                  {calendarInfo?.revokedAt ? ` (آخر إبطال: ${formatDateTime(calendarInfo.revokedAt)})` : ""}
                </p>
              </div>
              <Button
                type="button"
                disabled={busyProvider === "calendar_ics_feed"}
                onClick={() => {
                  setBusyProvider("calendar_ics_feed");
                  toggleMutation.mutate({
                    providerKey: "calendar_ics_feed",
                    enabled: true,
                  });
                }}
                className="sf-btn-gold min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold"
              >
                <RotateCcw className="size-4" />
                تفعيل وإصدار رابط جديد
              </Button>
            </div>
          )}
        </GlassPanel>

        {/* All Integrations Grid */}
        <section className="space-y-3" aria-label="قائمة التكاملات">
          <SectionHeader
            eyebrow="التكاملات المتاحة"
            title="اتصالات المنصة ومصادر البيانات"
            description="التكاملات غير المهيأة تُظهر حالتها الحقيقية والأذونات المطلوبة دون أي محاكاة أو نشاط وهمي."
          />

          {integrationsQuery.isLoading ? (
            <RouteSkeleton variant="cards" cards={4} />
          ) : integrations.length === 0 ? (
            <EmptyStateCard
              icon={<Plug className="size-5" />}
              title="لا توجد تكاملات مسجلة"
              description="تحقق من اتصال الخادم وأعد تحديث الصفحة."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {integrations.map((item) => {
                const isBusy = busyProvider === item.providerKey;
                const isUnconfigured =
                  item.status === "not_configured" || item.status === "requires_authorization";
                return (
                  <SurfaceCard
                    key={item.providerKey}
                    variant={item.status === "error" ? "wine" : "default"}
                    padding="md"
                    className="flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="sf-gold-pill text-[10px]">
                              {CATEGORY_LABELS[item.category] ?? item.category}
                            </span>
                            <span className="text-[11px] text-[var(--sf-ink-muted)]">
                              {COST_TIER_LABELS[item.costTier] ?? item.costTier}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                            {item.titleAr}
                          </h3>
                        </div>
                        <StatusBadge status={mapIntegrationStatus(item.status)} size="sm" />
                      </div>

                      <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                        {item.descriptionAr}
                      </p>

                      {item.permissions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.permissions.map((perm) => (
                            <span
                              key={perm}
                              dir="ltr"
                              className="num rounded-lg border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-2 py-0.5 text-[11px] text-[var(--sf-ink-muted)]"
                            >
                              {perm}
                            </span>
                          ))}
                        </div>
                      )}

                      {isUnconfigured && item.missingEnvVars.length > 0 && (
                        <div className="rounded-xl border border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)] p-3 text-xs leading-6 text-[var(--sf-ink-primary)]">
                          <p className="font-semibold">يتطلب إعداد متغيرات البيئة التالية للتشغيل:</p>
                          <p dir="ltr" className="num mt-1 text-[11px] text-[var(--sf-gold-bright)]">
                            {item.missingEnvVars.join(" · ")}
                          </p>
                        </div>
                      )}

                      {item.lastError && (
                        <p className="flex items-start gap-1.5 rounded-xl border border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)] p-2.5 text-xs text-[var(--sf-state-danger)]">
                          <AlertCircle className="mt-0.5 size-4 shrink-0" />
                          <span>{item.lastError}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-subtle)] pt-3">
                      <span className="text-[11px] text-[var(--sf-ink-muted)]">
                        آخر مزامنة: {formatDateTime(item.lastSyncAt)}
                      </span>

                      <div className="flex flex-wrap gap-2">
                        {item.canSync && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isBusy || isUnconfigured}
                            onClick={() => {
                              setBusyProvider(item.providerKey);
                              syncMutation.mutate({ providerKey: item.providerKey });
                            }}
                            className="min-h-[44px] gap-1.5 rounded-xl border-[var(--sf-gold-border)] text-xs"
                          >
                            <RefreshCw className={cn("size-3.5", isBusy && syncMutation.isPending && "animate-spin")} />
                            مزامنة الآن
                          </Button>
                        )}

                        {item.canToggle && (
                          <Button
                            type="button"
                            variant={item.enabled ? "outline" : "default"}
                            disabled={isBusy || isUnconfigured}
                            onClick={() => {
                              setBusyProvider(item.providerKey);
                              toggleMutation.mutate({
                                providerKey: item.providerKey,
                                enabled: !item.enabled,
                              });
                            }}
                            className={cn(
                              "min-h-[44px] gap-1.5 rounded-xl text-xs",
                              !item.enabled && "sf-btn-gold",
                            )}
                          >
                            <Power className="size-3.5" />
                            {item.enabled ? "إيقاف" : "تفعيل"}
                          </Button>
                        )}

                        {item.canRevoke && (
                          <Button
                            type="button"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyProvider(item.providerKey);
                              revokeMutation.mutate({ providerKey: item.providerKey });
                            }}
                            className="min-h-[44px] gap-1.5 rounded-xl text-xs text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                          >
                            <RotateCcw className="size-3.5" />
                            إبطال
                          </Button>
                        )}

                        {!item.canSync && !item.canToggle && !item.canRevoke && (
                          <span className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs text-[var(--sf-ink-muted)]">
                            <ShieldCheck className="size-3.5 text-[var(--sf-gold)]" />
                            تُدار من إعدادات البيئة
                          </span>
                        )}
                      </div>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
