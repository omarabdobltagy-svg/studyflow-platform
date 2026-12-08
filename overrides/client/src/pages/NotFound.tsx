import BrandMark from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { BookOpenText, CalendarRange, CheckSquare2, Home } from "lucide-react";
import { useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div
      dir="rtl"
      className="sf-shell-v3 flex min-h-screen flex-col items-center justify-center bg-[#060B0E] px-4 py-10 text-[#EEF4F6]"
    >
      <div className="w-full max-w-xl rounded-3xl border border-[#E5BA6B]/25 bg-[#0D161C]/95 p-7 text-center shadow-2xl sm:p-10">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-[#E5BA6B]/30 bg-[#E5BA6B]/10 text-[#E5BA6B]">
          <BrandMark className="size-7" />
        </div>

        <p className="text-xs font-bold tracking-wide text-[#E5BA6B]">صفحة غير موجودة · ٤٠٤</p>
        <h1 className="mt-2 text-2xl font-extrabold text-[#EEF4F6] sm:text-3xl">
          الصفحة دي مش موجودة
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#9DB1BC]">
          ممكن يكون الرابط اتغيّر أو اتحذف. تقدر ترجع للوحة اليوم أو تفتح أهم الأقسام مباشرة من هنا.
        </p>

        <div className="mt-6 flex justify-center">
          <Button
            type="button"
            onClick={() => setLocation("/")}
            className="min-h-11 rounded-2xl bg-gradient-to-l from-[#F5D58E] to-[#E5BA6B] px-6 text-sm font-bold text-[#081014] hover:brightness-105"
          >
            <Home className="size-4" />
            ارجع لليوم
          </Button>
        </div>

        <nav aria-label="أهم الأقسام" className="mt-7 grid grid-cols-1 gap-2.5 border-t border-white/10 pt-6 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setLocation("/tasks")}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 text-xs font-bold text-[#EEF4F6] transition hover:border-[#E5BA6B]/45 hover:bg-white/10"
          >
            <CheckSquare2 className="size-4 text-[#E5BA6B]" />
            المهام
          </button>
          <button
            type="button"
            onClick={() => setLocation("/study")}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 text-xs font-bold text-[#EEF4F6] transition hover:border-[#E5BA6B]/45 hover:bg-white/10"
          >
            <BookOpenText className="size-4 text-[#2DD4BF]" />
            المذاكرة
          </button>
          <button
            type="button"
            onClick={() => setLocation("/planner")}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 text-xs font-bold text-[#EEF4F6] transition hover:border-[#E5BA6B]/45 hover:bg-white/10"
          >
            <CalendarRange className="size-4 text-[#E5BA6B]" />
            خطة المذاكرة
          </button>
        </nav>
      </div>
    </div>
  );
}
