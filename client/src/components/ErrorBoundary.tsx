import { cn } from "@/lib/utils";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="sf-shell-v3 flex min-h-screen items-center justify-center bg-[#060B0E] p-6 text-[#EEF4F6]"
        >
          <section
            role="alert"
            className="w-full max-w-lg rounded-3xl border border-[#E5BA6B]/30 bg-[#0D161C]/95 p-7 text-center shadow-2xl"
          >
            <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-[#E5BA6B]/35 bg-[#E5BA6B]/12 text-[#E5BA6B]">
              <AlertTriangle className="size-7" />
            </div>

            <h1 className="text-xl font-extrabold text-[#EEF4F6]">
              حصل خطأ غير متوقع في الصفحة
            </h1>
            <p className="mt-2 text-sm leading-7 text-[#9DB1BC]">
              بياناتك ودروسك محفوظة بأمان. تقدر ترجع للوحة اليوم أو تعيد تحميل الصفحة.
            </p>

            {import.meta.env.DEV && this.state.error?.stack ? (
              <details className="mt-4 rounded-xl border border-white/10 bg-black/35 p-3 text-right">
                <summary className="cursor-pointer text-xs font-semibold text-[#E5BA6B]">
                  تفاصيل الخطأ للمطور
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto text-left text-xs text-slate-300 whitespace-break-spaces">
                  {this.state.error.stack}
                </pre>
              </details>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.assign("/")}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold",
                  "bg-gradient-to-l from-[#F5D58E] to-[#E5BA6B] text-[#081014] hover:brightness-105 cursor-pointer"
                )}
              >
                <Home className="size-4" />
                ارجع لليوم
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#EEF4F6]",
                  "hover:bg-white/10 cursor-pointer"
                )}
              >
                <RotateCcw className="size-4" />
                إعادة تحميل الصفحة
              </button>
            </div>
          </section>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
