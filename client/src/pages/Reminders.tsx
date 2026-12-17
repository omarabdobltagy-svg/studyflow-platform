import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatArabicNumber } from "@/lib/arabic-numbers";
import { trpc } from "@/lib/trpc";
import { BellRing, CheckCheck, Clock3, Loader2, Send, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

function detectBrowserTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved !== "UTC" && resolved !== "Etc/UTC") return resolved;
  } catch {}
  return "Africa/Cairo";
}

const ARABIC_TIMEZONE_NAMES: Record<string, string> = {
  "Africa/Cairo": "القاهرة",
  "Asia/Riyadh": "الرياض",
  "Asia/Dubai": "دبي",
  "Asia/Amman": "عمّان",
  "Asia/Kuwait": "الكويت",
  "Africa/Casablanca": "الدار البيضاء",
};

function formatTimezoneDisplay(tz: string): string {
  const clean = (tz || "").trim();
  if (!clean) return "القاهرة";
  const ar = ARABIC_TIMEZONE_NAMES[clean];
  return ar ? `${ar} (${clean})` : clean;
}

function formatDate(value: Date | string | null) {
  if (!value) return "لم يُحدَّد بعد";
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function Reminders() {
  const utils = trpc.useUtils();
  const settingsQuery = trpc.reminders.settings.useQuery();
  const notificationsQuery = trpc.reminders.notifications.useQuery();
  const browserTz = useMemo(() => detectBrowserTimezone(), []);
  const [enabled, setEnabled] = useState(false);
  const [dailyTime, setDailyTime] = useState("20:00");
  const [timezone, setTimezone] = useState(() => browserTz);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setEnabled(Boolean(settingsQuery.data.enabled));
    if (settingsQuery.data.dailyTime) setDailyTime(settingsQuery.data.dailyTime);
    const savedTz = (settingsQuery.data.timezone || "").trim();
    setTimezone(savedTz && savedTz !== "UTC" && savedTz !== "Etc/UTC" ? savedTz : browserTz);
  }, [settingsQuery.data, browserTz]);

  const configure = trpc.reminders.configure.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.reminders.settings.invalidate(), utils.reminders.notifications.invalidate()]);
      toast.success(enabled ? "تم تفعيل تذكيرك اليومي." : "تم إيقاف التذكير اليومي.");
    },
    onError: error => toast.error(error.message || "تعذّر تحديث التذكير."),
  });
  const markRead = trpc.reminders.markRead.useMutation({ onSuccess: () => utils.reminders.notifications.invalidate() });

  const save = () => configure.mutate({ enabled, dailyTime, timezone: timezone.trim() || browserTz });
  const isLoading = settingsQuery.isLoading || notificationsQuery.isLoading;
  const saveDisabled = configure.isPending || isLoading || (!enabled && !settingsQuery.data?.enabled);

  return (
    <DashboardLayout title="التذكيرات" description="اضبط تذكيرًا يوميًا يراجع مهامك ومواعيدك وروتينك، واقرأ تنبيهاتك من هنا دون أن تفوت الأولويات.">
      {(settingsQuery.isError || notificationsQuery.isError) && (
        <QueryErrorNotice
          label="تعذّر تحميل إعدادات التذكيرات"
          onRetry={() => { void settingsQuery.refetch(); void notificationsQuery.refetch(); }}
        />
      )}
      <div className="grid gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <section className="app-card overflow-hidden p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary border border-primary/25">
                <BellRing className="size-5" />
              </span>
              <div>
                <p className="eyebrow">تذكير يومي</p>
                <h2 className="mt-1 text-xl font-bold">تذكير واحد، يوم أوضح</h2>
                <p className="mt-2 max-w-md text-sm leading-7 text-muted-foreground">
                  يُرسل التذكير في الخلفية حسب توقيتك المحلي، ويجمع المستحق اليوم وروتينك النشط في إشعار واضح داخل المنصة.
                </p>
              </div>
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="تفعيل التذكيرات اليومية" />
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              وقت التذكير
              <Input
                type="time"
                value={dailyTime}
                onChange={event => setDailyTime(event.target.value)}
                className="mt-2 h-12 rounded-xl"
                disabled={!enabled || isLoading}
              />
            </label>
            <label className="block text-sm font-semibold">
              المنطقة الزمنية ({formatTimezoneDisplay(timezone)})
              <Input
                value={timezone}
                onChange={event => setTimezone(event.target.value)}
                className="mt-2 h-12 rounded-xl"
                placeholder="Africa/Cairo"
                dir="ltr"
                disabled={!enabled || isLoading}
              />
            </label>
          </div>
          <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-muted/65 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 text-muted-foreground">
              <Clock3 className="size-4 text-primary" />
              هيتنفّذ امتى: {enabled ? formatDate(settingsQuery.data?.nextExecutionAt ?? null) : "متوقف حاليًا"}
            </span>
            <span className="flex items-center gap-2 text-muted-foreground">
              <ShieldCheck className="size-4 text-emerald-400" />
              مش هيتكرر أكتر من مرة في اليوم.
            </span>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              onClick={save}
              disabled={saveDisabled}
              className="pressable h-11 rounded-xl bg-primary px-5 font-bold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="size-4" />
              {configure.isPending ? "يُحفظ الإعداد…" : "حفظ التذكير"}
            </Button>
            {!enabled && !settingsQuery.data?.enabled && (
              <p className="text-xs text-muted-foreground">فعّل زر التذكير اليومي فوق الأول عشان تحفظ الموعد.</p>
            )}
          </div>
        </section>

        <section className="app-card p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow">سجل التنبيهات</p>
              <h2 className="mt-1 text-xl font-bold">إيه اللي محتاج انتباهك؟</h2>
            </div>
            <span className="rounded-xl bg-muted px-3 py-1.5 text-xs font-semibold text-foreground/85">
              {formatArabicNumber(notificationsQuery.data?.length ?? 0)} تنبيه
            </span>
          </div>
          <div className="mt-5 space-y-3">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="size-6 animate-spin text-muted-foreground" />
              </div>
            ) : notificationsQuery.data?.length ? (
              notificationsQuery.data.map(notification => (
                <article key={notification.id} className="rounded-2xl border border-border/70 bg-card p-4">
                  <div className="flex gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                      <BellRing className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">{notification.title}</h3>
                        <span className="text-xs text-muted-foreground">{formatDate(notification.deliveredAt)}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{notification.content}</p>
                      {!notification.readAt && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => markRead.mutate({ id: notification.id })}
                          className="pressable mt-2 h-9 rounded-lg px-3 text-xs text-primary hover:bg-primary/10"
                        >
                          <CheckCheck className="size-3.5" />
                          تمت القراءة
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-border/80 bg-muted/40 px-5 py-10 text-center">
                <BellRing className="mx-auto size-6 text-primary/80" />
                <p className="mt-3 font-bold text-foreground">مفيش تنبيهات لسه</p>
                <p className="mt-1.5 text-sm leading-6 text-foreground/80">
                  فعّل التذكير اليومي وهيوصلك ملخص مهامك ومواعيدك هنا في الموعد اللي اخترته.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
