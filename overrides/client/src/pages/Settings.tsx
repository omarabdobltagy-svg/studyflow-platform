import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
  type StudyFlowStatus,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenText,
  Cpu,
  Database,
  HardDrive,
  KeyRound,
  Moon,
  Palette,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

function mapCapabilityStatus(status: string): StudyFlowStatus {
  if (status === "ready") return "ready";
  if (status === "ready_zero_cost_fallback") return "configured_readonly";
  if (status === "retired") return "disconnected";
  return "not_configured";
}

export default function Settings() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { theme, toggleTheme } = useTheme();
  const profile = trpc.studentProfile.get.useQuery();
  const diagnostics = trpc.diagnostics.overview.useQuery();
  const utils = trpc.useUtils();

  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showAllCredentials, setShowAllCredentials] = useState(false);

  const changePassword = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      void utils.auth.me.invalidate();
      toast.success("تم تحديث كلمة المرور. الجلسة الحالية ما زالت آمنة.");
    },
    onError: (error) => toast.error(error.message),
  });

  const deleteAccount = trpc.auth.deleteAccount.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
      toast.success("تم حذف الحساب والبيانات المرتبطة به.");
      setLocation("/");
    },
    onError: (error) => toast.error(error.message),
  });

  const diag = diagnostics.data;

  return (
    <DashboardLayout
      title="الإعدادات وتشخيص النظام"
      description="تحكم في ملفك الدراسي ومظهر المساحة وأمان الحساب، وراجع حالة قاعدة البيانات والتخزين ومفاتيح التكامل بشفافية."
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-8">
        {profile.isError && (
          <QueryErrorNotice
            onRetry={() => void profile.refetch()}
            label="تعذّر تحميل ملخص ملفك الدراسي."
          />
        )}

        {/* Intro Banner */}
        <GlassPanel intensity="strong" accent="gold" padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="eyebrow">مساحتك · تفضيلاتك</p>
              <h2 className="text-lg font-extrabold text-[var(--sf-ink-primary)] sm:text-xl">
                StudyFlow مضبوط حسب طريقتك في المذاكرة
              </h2>
              <p className="text-xs leading-6 text-[var(--sf-ink-secondary)] sm:text-sm">
                إعدادات واضحة ومباشرة لحسابك وملفك الدراسي ومؤشرات التشغيل الفعلية دون كشف أي أسرار.
              </p>
            </div>
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
              <Palette className="size-6" />
            </span>
          </div>
        </GlassPanel>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Academic Profile Card */}
          <SurfaceCard variant="default" padding="lg" className="flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                  <UserRound className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                    الحساب والملف الدراسي
                  </h3>
                  <p className="mt-1 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                    بيانات حسابك واختياراتك التعليمية وموادك محفوظة في ملف واحد.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-4">
                <p className="text-xs text-[var(--sf-ink-muted)]">اسم الحساب</p>
                <p className="mt-1 text-sm font-bold text-[var(--sf-ink-primary)]">
                  {user?.name || "حساب StudyFlow"}
                </p>
                <div className="my-3.5 h-px bg-[var(--sf-border-subtle)]" />
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs text-[var(--sf-ink-secondary)]">
                    <BookOpenText className="size-4 text-[var(--sf-gold)]" />
                    المواد الدراسية المسجلة
                  </span>
                  <span className="num rounded-lg border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] px-3 py-1 text-sm font-bold text-[var(--sf-gold-bright)]">
                    {profile.isLoading ? "—" : profile.data?.subjects?.length ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setLocation("/settings/academic")}
              className="sf-btn-gold min-h-[44px] w-full justify-between rounded-xl px-4 text-xs font-bold"
            >
              <span>تعديل الملف الدراسي</span>
              <ArrowLeft className="size-4" />
            </Button>
          </SurfaceCard>

          {/* Theme Switch Card */}
          <SurfaceCard variant="default" padding="lg" className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                <Palette className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                  مظهر مساحة العمل
                </h3>
                <p className="mt-1 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  اختر بين الفحمي الداكن المريح للعين أو المظهر الفاتح. يُحفظ التفضيل على هذا الجهاز.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => theme === "light" && toggleTheme?.()}
                aria-pressed={theme === "dark"}
                className={cn(
                  "flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition",
                  theme === "dark"
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                )}
              >
                <Moon className="size-5" />
                <span className="text-sm font-bold">داكن فحمي</span>
                <small className="text-[11px] opacity-80">الوضع الافتراضي</small>
              </button>
              <button
                type="button"
                onClick={() => theme === "dark" && toggleTheme?.()}
                aria-pressed={theme === "light"}
                className={cn(
                  "flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition",
                  theme === "light"
                    ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                    : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                )}
              >
                <Sun className="size-5" />
                <span className="text-sm font-bold">فاتح دافئ</span>
                <small className="text-[11px] opacity-80">مساحة مشرقة</small>
              </button>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3 text-xs leading-5 text-[var(--sf-ink-secondary)]">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[var(--sf-gold)]" />
              <p>تغيير المظهر لا يؤثر على بياناتك الدراسية أو جلستك الحالية.</p>
            </div>
          </SurfaceCard>

          {/* Dedicated System, Storage & Credential Readiness Diagnostics Card */}
          <SurfaceCard
            variant="elevated"
            padding="lg"
            className="space-y-4 xl:col-span-2"
            data-testid="system-diagnostics-card"
          >
            <SectionHeader
              eyebrow="التشخيص الفعلي للبيئة (بدون كشف أسرار)"
              title="حالة النظام والتخزين وجاهزية الاعتماد"
              description="تقرير مباشر من الخادم يوضح تصنيف قاعدة البيانات، وضع التخزين الاحتياطي، جاهزية مزوّدات الذكاء الاصطناعي، وحالة التكاملات المنقّحة."
              badge={
                <StatusBadge
                  status="partial"
                  label={diag?.persistenceClassification ?? "TEMPORARY DEVELOPMENT ONLY"}
                />
              }
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void diagnostics.refetch()}
                  className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-gold-border)] text-xs"
                >
                  <RefreshCw className={cn("size-4", diagnostics.isFetching && "animate-spin")} />
                  فحص الآن
                </Button>
              }
            />

            {diagnostics.isError && (
              <QueryErrorNotice
                onRetry={() => void diagnostics.refetch()}
                label="تعذّر قراءة تقرير تشخيص النظام."
              />
            )}

            {diagnostics.isLoading ? (
              <RouteSkeleton variant="cards" cards={3} />
            ) : diag ? (
              <div className="space-y-4">
                {/* Prominent TEMPORARY DEVELOPMENT ONLY Notice */}
                <div
                  role="status"
                  className="flex flex-col gap-2 rounded-2xl border border-[var(--sf-state-warning-border)] bg-[var(--sf-state-warning-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[var(--sf-state-warning)]" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-extrabold text-[var(--sf-ink-primary)]">
                        تصنيف قاعدة البيانات:{" "}
                        <span className="num text-[var(--sf-state-warning)]">
                          {diag.database.persistenceClassification}
                        </span>
                      </p>
                      <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                        تُستخدم قاعدة بيانات تطويرية محلية مؤقتة حاليًا. لا تعتمد عليها كنسخة إنتاجية دائمة بدون نسخ احتياطي.
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    status={diag.database.connected ? "connected" : "error"}
                    label={
                      diag.database.connected
                        ? `متصلة (${diag.database.tableCount} جدولًا)`
                        : "غير متصلة"
                    }
                  />
                </div>

                {/* Infrastructure Metrics */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <MetricTile
                    label="قاعدة البيانات"
                    value={diag.database.connected ? "متصلة" : "منقطعة"}
                    hint={`${diag.database.tableCount} جدولًا · ${diag.database.persistenceClassification}`}
                    icon={<Database className="size-4" />}
                    tone={diag.database.connected ? "completed" : "danger"}
                  />
                  <MetricTile
                    label="وضع تخزين الملفات"
                    value={diag.storage.mode === "cloud_s3" ? "S3 السحابي" : "تخزين محلي"}
                    hint={
                      diag.storage.localFallbackEnabled
                        ? "التخزين المحلي الاحتياطي مفعّل (صفر تكلفة)"
                        : "التخزين المحلي الاحتياطي متوقف"
                    }
                    icon={<HardDrive className="size-4" />}
                    tone="gold"
                  />
                  <MetricTile
                    label="جاهزية المتغيرات"
                    value={`${diag.credentials.summary.configuredCount}/${diag.credentials.summary.total}`}
                    hint={
                      diag.credentials.allowExternalAi
                        ? "الذكاء الخارجي مسموح عند توفر المفتاح"
                        : "تشغيل محلي حتمي فقط"
                    }
                    icon={<Cpu className="size-4" />}
                    tone="wine"
                  />
                </div>

                {/* AI Providers Readiness */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-[var(--sf-gold)]">
                    جاهزية مزوّدات الذكاء الاصطناعي
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {diag.aiProviders.map((provider) => (
                      <div
                        key={provider.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--sf-ink-primary)]">
                            {provider.labelAr}
                          </span>
                          <StatusBadge
                            status={provider.available ? "ready" : "not_configured"}
                            size="sm"
                          />
                        </div>
                        <p className="num text-[11px] text-[var(--sf-ink-muted)]">
                          {provider.defaultModel} ·{" "}
                          {provider.zeroCost ? "صفر تكلفة" : "خارجي"}
                        </p>
                        {provider.blockedReason && (
                          <p className="text-[11px] leading-5 text-[var(--sf-ink-secondary)]">
                            {provider.blockedReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Redacted Capabilities / Integrations Readiness */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[var(--sf-gold)]">
                      حالة القدرات والتكاملات (منقّحة بدون قيم سرية)
                    </h4>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setShowAllCredentials((v) => !v)}
                      className="min-h-[44px] rounded-xl text-xs text-[var(--sf-gold-bright)]"
                    >
                      {showAllCredentials ? "إخفاء جدول المتغيرات" : "عرض تفاصيل المتغيرات المنقّحة"}
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                    {diag.credentials.capabilities.map((cap) => (
                      <div
                        key={cap.id}
                        className="space-y-1.5 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--sf-ink-primary)]">
                            {cap.label}
                          </span>
                          <StatusBadge
                            status={mapCapabilityStatus(cap.status)}
                            size="sm"
                            label={
                              cap.status === "ready"
                                ? "جاهز"
                                : cap.status === "ready_zero_cost_fallback"
                                  ? "بديل مجاني"
                                  : cap.status === "retired"
                                    ? "متوقف/قديم"
                                    : "غير مهيأ"
                            }
                          />
                        </div>
                        <p className="text-[11px] leading-5 text-[var(--sf-ink-secondary)]">
                          {cap.summary}
                        </p>
                      </div>
                    ))}
                  </div>

                  {showAllCredentials && (
                    <div className="space-y-2 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5">
                      <p className="text-[11px] text-[var(--sf-ink-muted)]">
                        تُعرض حالة التوافر فقط (مهيأ / غير مهيأ)؛ لا يتم إرسال أو عرض أي قيم مفاتيح أو كلمات مرور.
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {diag.credentials.items.map((item) => (
                          <div
                            key={item.envVar}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-elevated)] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p dir="ltr" className="num truncate font-bold text-[var(--sf-ink-primary)]">
                                {item.envVar}
                              </p>
                              <p className="truncate text-[11px] text-[var(--sf-ink-muted)]">
                                {item.provider}
                              </p>
                            </div>
                            <StatusBadge
                              status={item.effectiveConfigured ? "ready" : "not_configured"}
                              size="sm"
                              label={
                                item.configured
                                  ? "مهيأ"
                                  : item.effectiveConfigured
                                    ? "افتراضي"
                                    : "غير مهيأ"
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </SurfaceCard>

          {/* Change Password Card */}
          <SurfaceCard variant="default" padding="lg" className="space-y-4 xl:col-span-2">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                <KeyRound className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                  تغيير كلمة المرور
                </h3>
                <p className="mt-1 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف. عند التحديث تنتهي صلاحية الجلسات الأخرى تلقائيًا.
                </p>
              </div>
            </div>

            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (newPassword.length < 10) {
                  toast.error("كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف.");
                  return;
                }
                if (newPassword !== confirmNewPassword) {
                  toast.error("تأكيد كلمة المرور غير مطابق.");
                  return;
                }
                if (newPassword === currentPassword) {
                  toast.error("اختر كلمة مرور مختلفة عن الحالية.");
                  return;
                }
                changePassword.mutate({ currentPassword, newPassword });
              }}
            >
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="account-current-password" className="block text-xs font-semibold">
                  كلمة المرور الحالية
                </label>
                <Input
                  id="account-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="account-new-password" className="block text-xs font-semibold">
                  كلمة المرور الجديدة
                </label>
                <Input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="account-confirm-password" className="block text-xs font-semibold">
                  تأكيد كلمة المرور الجديدة
                </label>
                <Input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  required
                  className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <Button
                  type="submit"
                  disabled={
                    changePassword.isPending ||
                    !currentPassword ||
                    newPassword.length < 10 ||
                    newPassword !== confirmNewPassword
                  }
                  className="sf-btn-gold min-h-[44px] rounded-xl px-5 text-xs font-bold"
                >
                  {changePassword.isPending
                    ? "جارٍ تحديث كلمة المرور..."
                    : "حفظ كلمة المرور الجديدة"}
                </Button>
                <span className="text-xs text-[var(--sf-ink-muted)]">
                  لا نعرض كلمة المرور أو نرسلها في أي إشعار.
                </span>
              </div>
            </form>
          </SurfaceCard>

          {/* Delete Account Danger Zone */}
          <SurfaceCard variant="wine" padding="lg" className="space-y-4 xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="size-4 text-[var(--sf-state-danger)]" />
                  <p className="text-xs font-bold text-[var(--sf-state-danger)]">إدارة الحساب</p>
                </div>
                <h3 className="text-base font-bold text-[var(--sf-ink-primary)]">
                  حذف الحساب نهائيًا
                </h3>
                <p className="max-w-2xl text-xs leading-6 text-[var(--sf-ink-secondary)] sm:text-sm">
                  حذف الحساب يمسح ملفك الدراسي وخططك ومهامك وكتبك وسجلات تقدمك من قاعدة البيانات. لا يمكن التراجع عن الحذف.
                </p>
              </div>
              {!showDeleteForm && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setShowDeleteForm(true)}
                  className="min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold"
                >
                  حذف حسابي
                </Button>
              )}
            </div>

            {showDeleteForm && (
              <form
                className="grid gap-4 border-t border-[var(--sf-wine-border)] pt-4 sm:max-w-xl"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (deleteConfirmation.trim() !== "حذف حسابي") {
                    toast.error("اكتب «حذف حسابي» لتأكيد العملية.");
                    return;
                  }
                  deleteAccount.mutate({
                    password: deletePassword,
                    confirmation: "حذف حسابي",
                  });
                }}
              >
                <div className="space-y-1.5">
                  <label htmlFor="delete-account-password" className="block text-xs font-semibold">
                    أعد إدخال كلمة المرور
                  </label>
                  <Input
                    id="delete-account-password"
                    type="password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    required
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="delete-account-confirmation" className="block text-xs font-semibold">
                    اكتب «حذف حسابي» للتأكيد
                  </label>
                  <Input
                    id="delete-account-confirmation"
                    value={deleteConfirmation}
                    onChange={(event) => setDeleteConfirmation(event.target.value)}
                    required
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={
                      deleteAccount.isPending ||
                      !deletePassword ||
                      deleteConfirmation.trim() !== "حذف حسابي"
                    }
                    className="min-h-[44px] rounded-xl px-4 text-xs font-bold"
                  >
                    {deleteAccount.isPending ? "جارٍ حذف الحساب..." : "تأكيد حذف الحساب"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowDeleteForm(false);
                      setDeletePassword("");
                      setDeleteConfirmation("");
                    }}
                    className="min-h-[44px] rounded-xl text-xs"
                  >
                    إلغاء
                  </Button>
                </div>
                {deleteAccount.error && (
                  <p role="alert" className="text-xs text-[var(--sf-state-danger)]">
                    {deleteAccount.error.message}
                  </p>
                )}
              </form>
            )}
          </SurfaceCard>
        </div>
      </div>
    </DashboardLayout>
  );
}
