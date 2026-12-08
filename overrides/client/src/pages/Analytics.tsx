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
import { Progress } from "@/components/ui/progress";
import { trpc } from "@/lib/trpc";
import { BarChart3, CheckCircle2, Clock3, ShieldAlert, Target } from "lucide-react";

const periodLabels = {
  daily: "اليوم",
  weekly: "هذا الأسبوع",
  monthly: "هذا الشهر",
} as const;

export default function Analytics() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const analytics = trpc.dashboard.analytics.useQuery({ timeZone });
  const data = analytics.data;

  return (
    <DashboardLayout
      title="لوحة التقدم وتحليل النشاط"
      description="اقرأ نشاطك الفعلي كما هو: إنجاز المهام حسب المادة والفترة، بدون نسب مصطنعة أو ادعاء بقياس الإتقان الأكاديمي."
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-8">
        {analytics.isError && (
          <QueryErrorNotice
            onRetry={() => void analytics.refetch()}
            label="تعذّر تحميل مؤشرات التقدم."
          />
        )}

        {analytics.isLoading ? (
          <RouteSkeleton variant="page" cards={3} />
        ) : data ? (
          <>
            <section
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
              aria-label="ملخص إنجاز الفترات"
            >
              {(
                Object.entries(data.periods) as Array<
                  [keyof typeof periodLabels, typeof data.periods.daily]
                >
              ).map(([key, period]) => (
                <MetricTile
                  key={key}
                  label={periodLabels[key]}
                  value={period.completed}
                  hint="مهمة سُجّل إكمالها خلال هذه الفترة"
                  icon={
                    key === "daily" ? (
                      <Clock3 className="size-4" />
                    ) : key === "weekly" ? (
                      <BarChart3 className="size-4" />
                    ) : (
                      <Target className="size-4" />
                    )
                  }
                  tone={key === "daily" ? "gold" : key === "weekly" ? "wine" : "completed"}
                />
              ))}
            </section>

            <SurfaceCard variant="default" padding="none" className="overflow-hidden">
              <div className="border-b border-[var(--sf-border-subtle)] p-5 sm:px-6">
                <SectionHeader
                  eyebrow="تفصيل النشاط"
                  title="التقدم حسب المادة"
                  description="المادة هنا مأخوذة من تصنيف المهمة. عدّل التصنيف من صفحة المهام للحصول على قراءة أدق."
                  badge={<StatusBadge status="active" size="sm" label="نشاط الخطة" />}
                  action={<CheckCircle2 className="size-5 text-[var(--sf-gold)]" />}
                />
              </div>

              <div className="divide-y divide-[var(--sf-border-subtle)]">
                {data.subjects.length ? (
                  data.subjects.map((subject) => (
                    <div key={subject.name} className="space-y-2.5 p-5 sm:px-6">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--sf-ink-primary)]">
                            {subject.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--sf-ink-secondary)]">
                            <span className="num">{subject.completed}</span> مكتملة ·{" "}
                            <span className="num">{subject.overdue}</span> متأخرة ·{" "}
                            <span className="num">{subject.total}</span> إجمالي
                          </p>
                        </div>
                        <span className="num shrink-0 text-sm font-bold text-[var(--sf-gold-bright)]">
                          {subject.rate}%
                        </span>
                      </div>
                      <Progress
                        value={subject.rate}
                        className="h-2 bg-[var(--sf-bg-base)]"
                      />
                    </div>
                  ))
                ) : (
                  <div className="p-6">
                    <EmptyStateCard
                      compact
                      icon={<BarChart3 className="size-5" />}
                      title="لا توجد مهام مصنفة بعد"
                      description="ابدأ بإضافة مهمة مرتبطة بمادة لتظهر مؤشرات الإنجاز هنا."
                    />
                  </div>
                )}
              </div>
            </SurfaceCard>

            {/* Honest Non-Mastery Disclaimer */}
            <GlassPanel accent="wine" padding="md">
              <div className="flex items-start gap-3 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-[var(--sf-gold-bright)]" />
                <p>{data.disclaimer}</p>
              </div>
            </GlassPanel>
          </>
        ) : !analytics.isError ? (
          <EmptyStateCard
            icon={<BarChart3 className="size-5" />}
            title="لا توجد بيانات كافية لعرض التقدم الآن"
            description="أضف مهامًا وسجّل إكمالها ليبدأ عرض إحصاءات الفترات والمواد."
          />
        ) : null}
      </div>
    </DashboardLayout>
  );
}
