export default function RouteContentSkeleton() {
  const bar = "rounded-full bg-white/[0.075] motion-safe:animate-pulse";
  const panel = "rounded-2xl border border-white/[0.08] bg-[#111214]/85 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.16)] sm:p-5";

  return (
    <section
      className="min-h-[68svh] w-full px-3 py-5 sm:px-6 sm:py-7"
      dir="rtl"
      role="status"
      aria-label="جارٍ تحميل محتوى الصفحة"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">جارٍ تجهيز مساحة العمل</span>
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <header className="space-y-3 border-b border-white/[0.07] pb-5">
          <div className={bar + " h-2.5 w-24"} />
          <div className={bar + " h-7 w-2/5 max-w-64"} />
          <div className={bar + " h-3 w-3/4 max-w-xl"} />
        </header>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map(item => (
            <div key={item} className={panel + " space-y-4"}>
              <div className={bar + " h-2.5 w-20"} />
              <div className={bar + " h-7 w-2/5"} />
              <div className={bar + " h-2.5 w-3/4"} />
            </div>
          ))}
        </div>

        <div className={panel + " space-y-5"}>
          <div className="flex items-center justify-between gap-4">
            <div className={bar + " h-4 w-32"} />
            <div className={bar + " h-2.5 w-16"} />
          </div>
          {[0, 1, 2, 3].map(item => (
            <div key={item} className="flex items-center gap-3">
              <div className={bar + " size-9 shrink-0 rounded-xl"} />
              <div className="min-w-0 flex-1 space-y-2">
                <div className={bar + " h-3 w-2/5"} />
                <div className={bar + " h-2.5 w-3/4"} />
              </div>
              <div className={bar + " h-2.5 w-12 shrink-0"} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
