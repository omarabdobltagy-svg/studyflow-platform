import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  ConfirmationBadge,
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
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  BookOpenCheck,
  CalendarClock,
  CheckSquare2,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

type ToggleKey =
  | "enabled"
  | "showTaskCompletion"
  | "showExamDates"
  | "showCurriculumProgress"
  | "showScheduleConsistency";

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function GuardianPortal() {
  const utils = trpc.useUtils();
  const settingsQuery = trpc.guardian.getSettings.useQuery();
  const previewQuery = trpc.guardian.previewSummary.useQuery();

  const [guardianLabel, setGuardianLabel] = useState("ولي الأمر");
  const [localFlags, setLocalFlags] = useState({
    enabled: false,
    showTaskCompletion: true,
    showExamDates: true,
    showCurriculumProgress: true,
    showScheduleConsistency: true,
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    setGuardianLabel(settingsQuery.data.guardianLabel || "ولي الأمر");
    setLocalFlags({
      enabled: Boolean(settingsQuery.data.enabled),
      showTaskCompletion: Boolean(settingsQuery.data.showTaskCompletion),
      showExamDates: Boolean(settingsQuery.data.showExamDates),
      showCurriculumProgress: Boolean(settingsQuery.data.showCurriculumProgress),
      showScheduleConsistency: Boolean(settingsQuery.data.showScheduleConsistency),
    });
  }, [settingsQuery.data]);

  const updateSettings = trpc.guardian.updateSettings.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.guardian.getSettings.invalidate(),
        utils.guardian.previewSummary.invalidate(),
      ]);
      await previewQuery.refetch();
      toast.success("تم تحديث إعدادات بوابة ولي الأمر والمعاينة المباشرة.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر حفظ إعدادات الخصوصية.");
      void settingsQuery.refetch();
    },
  });

  const handleToggle = (key: ToggleKey, nextValue: boolean) => {
    setLocalFlags((prev) => ({ ...prev, [key]: nextValue }));
    updateSettings.mutate({ [key]: nextValue });
  };

  const handleSaveLabel = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = guardianLabel.trim() || "ولي الأمر";
    setGuardianLabel(cleaned);
    updateSettings.mutate({ guardianLabel: cleaned });
  };

  const summary = previewQuery.data;

  const toggleItems: Array<{
    key: Exclude<ToggleKey, "enabled">;
    title: string;
    description: string;
    icon: typeof CheckSquare2;
  }> = [
    {
      key: "showTaskCompletion",
      title: "معدل إنجاز المهام",
      description: "يعرض عدد المهام المفتوحة والمكتملة والمتأخرة فقط دون نصوص أو ملاحظات المهام.",
      icon: CheckSquare2,
    },
    {
      key: "showExamDates",
      title: "مواعيد الامتحانات القادمة",
      description: "يعرض اسم المادة وتاريخ الاختبار وحالته (مؤكد / تقديري) فقط.",
      icon: CalendarClock,
    },
    {
      key: "showCurriculumProgress",
      title: "تقدم المنهج حسب المادة",
      description: "يعرض أعداد الدروس المكتملة والجارية والمتوقفة بشكل إجمالي لكل مادة.",
      icon: BookOpenCheck,
    },
    {
      key: "showScheduleConsistency",
      title: "انتظام الجدول والخطة",
      description: "يعرض عدد الحصص الأسبوعية وخطوات الخطة النشطة دون أي تفاصيل سلوكية خاصة.",
      icon: UserCheck,
    },
  ];

  return (
    <DashboardLayout
      title="بوابة ولي الأمر المعزولة"
      description="شارك ملخصًا موجزًا وآمنًا للتقدم والمواعيد مع ولي الأمر مع عزل تام لمحادثاتك وملاحظاتك وبيانات اعتمادك."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void settingsQuery.refetch();
            void previewQuery.refetch();
          }}
          className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <RefreshCw
            className={cn(
              "size-4",
              (settingsQuery.isFetching || previewQuery.isFetching) && "animate-spin",
            )}
          />
          تحديث المعاينة
        </Button>
      }
    >
      <div data-testid="guardian-portal-page" dir="rtl" className="min-w-0 space-y-5 pb-8">
        {(settingsQuery.isError || previewQuery.isError) && (
          <QueryErrorNotice
            onRetry={() => {
              void settingsQuery.refetch();
              void previewQuery.refetch();
            }}
            label="تعذّر تحميل بيانات بوابة ولي الأمر."
          />
        )}

        {/* Prominent Privacy Shield Notice */}
        <GlassPanel intensity="strong" accent="wine" padding="lg" className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                <ShieldCheck className="size-5" />
              </span>
              <div className="space-y-1">
                <p className="eyebrow">درع الخصوصية الصارم (Privacy Shield)</p>
                <h2 className="text-base font-extrabold text-[var(--sf-ink-primary)] sm:text-lg">
                  بياناتك الخاصة معزولة بالكامل عن ملخص ولي الأمر
                </h2>
              </div>
            </div>
            <StatusBadge
              status={localFlags.enabled ? "connected" : "disconnected"}
              label={localFlags.enabled ? "المشاركة مفعّلة" : "المشاركة متوقفة"}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3 text-xs text-[var(--sf-ink-secondary)]">
              <Lock className="size-4 shrink-0 text-[var(--sf-gold)]" />
              <span>صفر نصوص من محادثات المساعد الذكي</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3 text-xs text-[var(--sf-ink-secondary)]">
              <Lock className="size-4 shrink-0 text-[var(--sf-gold)]" />
              <span>صفر ملاحظات دراسية خاصة أو عوائق شخصية</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3 text-xs text-[var(--sf-ink-secondary)]">
              <Lock className="size-4 shrink-0 text-[var(--sf-gold)]" />
              <span>صفر مفاتيح وصول أو بيانات اعتماد</span>
            </div>
          </div>
        </GlassPanel>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[0.95fr_1.05fr]">
          {/* Controls Column */}
          <SurfaceCard variant="default" padding="lg" className="space-y-5">
            <SectionHeader
              eyebrow="التحكم في الصلاحيات"
              title="خيارات مشاركة الملخص"
              description="أي تغيير في المفاتيح أدناه يحدّث المعاينة المباشرة فورًا."
            />

            {/* Master Enable Switch */}
            <div className="flex min-h-[60px] items-center justify-between gap-4 rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] p-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-[var(--sf-ink-primary)]">
                  تفعيل ملخص ولي الأمر الآمن
                </p>
                <p className="text-xs text-[var(--sf-ink-secondary)]">
                  عند الإيقاف يُحجب الملخص بالكامل ولا تُعرض أي مؤشرات.
                </p>
              </div>
              <div dir="ltr" className="shrink-0">
                <Switch
                  checked={localFlags.enabled}
                  onCheckedChange={(checked) => handleToggle("enabled", checked)}
                  disabled={updateSettings.isPending}
                  aria-label="تفعيل ملخص ولي الأمر"
                />
              </div>
            </div>

            {/* Guardian Label */}
            <form onSubmit={handleSaveLabel} className="space-y-2">
              <label htmlFor="gp-label" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                تسمية ولي الأمر
              </label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="gp-label"
                  value={guardianLabel}
                  onChange={(e) => setGuardianLabel(e.target.value)}
                  maxLength={120}
                  placeholder="ولي الأمر"
                  className="min-h-[44px] flex-1 rounded-xl bg-[var(--sf-bg-base)]"
                />
                <Button
                  type="submit"
                  disabled={updateSettings.isPending}
                  className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                >
                  <Save className="size-4" />
                  حفظ التسمية
                </Button>
              </div>
            </form>

            {/* 4 Granular Controls */}
            <div className="space-y-2.5">
              {toggleItems.map((item) => {
                const Icon = item.icon;
                const checked = localFlags[item.key];
                return (
                  <div
                    key={item.key}
                    className="flex min-h-[64px] items-center justify-between gap-4 rounded-2xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sf-bg-elevated)] text-[var(--sf-gold)]">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-[var(--sf-ink-primary)]">
                          {item.title}
                        </p>
                        <p className="text-xs leading-5 text-[var(--sf-ink-secondary)]">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <div dir="ltr" className="shrink-0">
                      <Switch
                        checked={checked}
                        onCheckedChange={(val) => handleToggle(item.key, val)}
                        disabled={updateSettings.isPending}
                        aria-label={item.title}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfaceCard>

          {/* Live Read-Only Preview Column */}
          <SurfaceCard variant="elevated" padding="lg" className="space-y-4">
            <SectionHeader
              eyebrow="معاينة فورية (للقراءة فقط)"
              title={`ما سيراه: ${summary?.guardianLabel ?? guardianLabel}`}
              description={summary?.privacyPolicyNoteAr}
              badge={
                summary?.enabled ? (
                  <StatusBadge status="ready" size="sm" label="معاينة نشطة" icon={<Eye className="size-3.5" />} />
                ) : (
                  <StatusBadge status="paused" size="sm" label="محجوب حاليًا" icon={<EyeOff className="size-3.5" />} />
                )
              }
            />

            {previewQuery.isLoading ? (
              <RouteSkeleton variant="cards" cards={3} />
            ) : !summary || !summary.enabled ? (
              <EmptyStateCard
                tone="warning"
                icon={<EyeOff className="size-5" />}
                title="مشاركة ولي الأمر معطّلة حاليًا"
                description="فعّل مفتاح المشاركة من اليمين لعرض المعاينة الحية لمؤشرات التقدم والمواعيد المصرح بها فقط."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[var(--sf-ink-primary)]">
                    الطالب: {summary.studentFirstName || "غير محدد"}
                    {summary.gradeYear ? ` · ${summary.gradeYear}` : ""}
                    {summary.track ? ` · ${summary.track}` : ""}
                  </span>
                  <span className="text-[var(--sf-ink-muted)]">
                    تحديث: {formatDateTime(summary.capturedAt)}
                  </span>
                </div>

                {/* Task Completion Section */}
                {summary.taskCompletion ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <MetricTile
                      label="مهام مكتملة"
                      value={summary.taskCompletion.completedCount}
                      tone="completed"
                    />
                    <MetricTile
                      label="مهام مفتوحة"
                      value={summary.taskCompletion.openCount}
                      tone="gold"
                    />
                    <MetricTile
                      label="مهام متأخرة"
                      value={summary.taskCompletion.overdueCount}
                      tone={summary.taskCompletion.overdueCount > 0 ? "danger" : "default"}
                    />
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] px-3 py-2.5 text-xs text-[var(--sf-ink-muted)]">
                    معدل إنجاز المهام مخفي حسب إعداداتك.
                  </p>
                )}

                {/* Exam Dates Section */}
                {summary.examDates ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[var(--sf-gold)]">مواعيد الامتحانات القادمة</h3>
                    {summary.examDates.length === 0 ? (
                      <p className="rounded-xl bg-[var(--sf-bg-base)] p-3 text-xs text-[var(--sf-ink-muted)]">
                        لا توجد امتحانات قادمة مسجلة حاليًا.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {summary.examDates.map((exam, idx) => (
                          <div
                            key={`${exam.dateKey}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] px-3 py-2.5 text-xs"
                          >
                            <span className="font-semibold text-[var(--sf-ink-primary)]">
                              {exam.title}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="num text-[var(--sf-ink-secondary)]">{exam.dateKey}</span>
                              <ConfirmationBadge status={exam.status} size="sm" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] px-3 py-2.5 text-xs text-[var(--sf-ink-muted)]">
                    مواعيد الامتحانات مخفية حسب إعداداتك.
                  </p>
                )}

                {/* Curriculum Progress Section */}
                {summary.curriculumProgress ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-[var(--sf-gold)]">تقدم المنهج حسب المادة</h3>
                    {summary.curriculumProgress.length === 0 ? (
                      <p className="rounded-xl bg-[var(--sf-bg-base)] p-3 text-xs text-[var(--sf-ink-muted)]">
                        لا توجد مواد مسجلة في الملف الدراسي بعد.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {summary.curriculumProgress.map((subj) => {
                          const pct = subj.totalLessons
                            ? Math.round((subj.completedLessons / subj.totalLessons) * 100)
                            : 0;
                          return (
                            <div
                              key={subj.subjectId}
                              className="space-y-1.5 rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3"
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[var(--sf-ink-primary)]">{subj.nameAr}</span>
                                <span className="num font-semibold text-[var(--sf-gold-bright)]">
                                  {subj.completedLessons}/{subj.totalLessons} ({pct}%)
                                </span>
                              </div>
                              <Progress value={pct} className="h-2 bg-[var(--sf-bg-elevated)]" />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] px-3 py-2.5 text-xs text-[var(--sf-ink-muted)]">
                    تقدم المنهج مخفي حسب إعداداتك.
                  </p>
                )}

                {/* Schedule Consistency Section */}
                {summary.scheduleConsistency ? (
                  <div className="rounded-xl border border-[var(--sf-border-subtle)] bg-[var(--sf-bg-base)] p-3.5 text-xs space-y-1.5">
                    <h3 className="font-bold text-[var(--sf-gold)]">انتظام الجدول والخطة</h3>
                    <div className="grid grid-cols-2 gap-2 text-[var(--sf-ink-secondary)]">
                      <span>
                        الخطة اليومية:{" "}
                        <strong className="text-[var(--sf-ink-primary)]">
                          {summary.scheduleConsistency.hasActivePlan ? "نشطة" : "غير منشأة"}
                        </strong>
                      </span>
                      <span>
                        خطوات الخطة:{" "}
                        <strong className="num text-[var(--sf-ink-primary)]">
                          {summary.scheduleConsistency.activePlanSteps}
                        </strong>
                      </span>
                      <span>
                        المواد المجدولة:{" "}
                        <strong className="num text-[var(--sf-ink-primary)]">
                          {summary.scheduleConsistency.scheduledSubjectsCount}
                        </strong>
                      </span>
                      <span>
                        الحصص الأسبوعية:{" "}
                        <strong className="num text-[var(--sf-ink-primary)]">
                          {summary.scheduleConsistency.totalWeeklySlots}
                        </strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-[var(--sf-border-default)] px-3 py-2.5 text-xs text-[var(--sf-ink-muted)]">
                    انتظام الجدول مخفي حسب إعداداتك.
                  </p>
                )}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>
    </DashboardLayout>
  );
}
