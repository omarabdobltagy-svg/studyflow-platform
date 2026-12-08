import { GlassPanel, StatusBadge } from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Compass, Home } from "lucide-react";
import { Link, useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div
      dir="rtl"
      className="flex min-h-[70dvh] w-full items-center justify-center px-4 py-10"
    >
      <GlassPanel
        intensity="strong"
        accent="wine"
        padding="lg"
        className="w-full max-w-md space-y-5 text-center"
      >
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
          <Compass className="size-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <div className="flex justify-center">
            <StatusBadge status="partial" label="خطأ 404" />
          </div>
          <h1 className="num text-4xl font-extrabold tracking-tight text-[var(--sf-gold-bright)]">
            404
          </h1>
          <h2 className="text-lg font-bold text-[var(--sf-ink-primary)]">
            هذه الصفحة غير موجودة
          </h2>
          <p className="text-xs leading-6 text-[var(--sf-ink-secondary)] sm:text-sm">
            ربما تغيّر مسار الصفحة أو كُتب الرابط بشكل غير صحيح. يمكنك العودة فورًا إلى لوحة اليوم.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Button
            type="button"
            onClick={() => setLocation("/")}
            className="sf-btn-gold min-h-[44px] rounded-xl px-5 text-xs font-bold"
          >
            <Home className="size-4" />
            العودة إلى لوحة اليوم
          </Button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-4 text-xs font-semibold text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)] hover:text-[var(--sf-ink-primary)]"
          >
            فتح الصفحة الرئيسية
          </Link>
        </div>
      </GlassPanel>
    </div>
  );
}
