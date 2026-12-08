import { useAuth } from "@/_core/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpenCheck,
  BookOpenText,
  BrainCircuit,
  CalendarDays,
  CheckSquare2,
  Clock3,
  Command,
  Goal,
  GraduationCap,
  Image as ImageIcon,
  LayoutDashboard,
  LibraryBig,
  ListTodo,
  Moon,
  Pause,
  Play,
  PlaySquare,
  Plug,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Timer,
  WandSparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useLocation } from "wouter";

type HubCommand = {
  id: string;
  label: string;
  description: string;
  path: string;
  icon: LucideIcon;
};

const commands: HubCommand[] = [
  { id: "home", label: "لوحة اليوم", description: "نظرة عامة على يومك ومساحتك", path: "/", icon: LayoutDashboard },
  { id: "planner", label: "المخطط الذكي", description: "حوّل المطلوب إلى خطة قابلة للتنفيذ", path: "/planner", icon: ListTodo },
  { id: "tasks", label: "المهام", description: "راجع المهام وأنجز خطواتك", path: "/tasks", icon: CheckSquare2 },
  { id: "study", label: "المذاكرة والتقدم", description: "سجّل الدروس وتابع تقدمك", path: "/study", icon: BookOpenText },
  { id: "map", label: "خريطة المنهج", description: "موضعك وفجوات المنهج المسجلة", path: "/learning-map", icon: BrainCircuit },
  { id: "exams", label: "الامتحانات والمدرسين", description: "المواعيد المؤكدة والتقديرية وجداول الحصص", path: "/exams", icon: GraduationCap },
  { id: "assistant", label: "المساعد الذكي", description: "اسأل وراجع أفكارك الدراسية", path: "/assistant", icon: WandSparkles },
  { id: "images", label: "مساحة الصور", description: "المخططات الدراسية المجانية وإدارة المرفقات", path: "/images", icon: ImageIcon },
  { id: "ai-activity", label: "أنشطة الذكاء الاصطناعي", description: "سجل المساعد والتشخيص", path: "/ai-activity", icon: BrainCircuit },
  { id: "calendar", label: "التقويم", description: "الأحداث والمواعيد القادمة", path: "/calendar", icon: CalendarDays },
  { id: "goals", label: "الأهداف", description: "تابع أهدافك وتقدمك", path: "/goals", icon: Goal },
  { id: "routines", label: "الروتين", description: "عاداتك اليومية ومتابعتها", path: "/routines", icon: Sparkles },
  { id: "books", label: "المكتبة", description: "كتبك وفصولك ومرفقاتك", path: "/books", icon: LibraryBig },
  { id: "sq3r", label: "جلسة SQ3R", description: "مذاكرة مركزة بالخطوات الخمس", path: "/sq3r", icon: BookOpenCheck },
  { id: "youtube-reviews", label: "مراجعات يوتيوب", description: "مراجعات الدروس من المدرسين", path: "/youtube-reviews", icon: PlaySquare },
  { id: "analytics", label: "تحليل الأداء", description: "راجع مؤشرات تقدمك", path: "/analytics", icon: BarChart3 },
  { id: "notifications", label: "الإشعارات والتذكيرات", description: "التنبيهات والمراجعات والمقترحات المعلقة", path: "/notifications", icon: Bell },
  { id: "integrations", label: "التكاملات", description: "رابط التقويم (.ics) والمصادر الرسمية والذكاء", path: "/integrations", icon: Plug },
  { id: "guardian", label: "بوابة ولي الأمر", description: "ملخص المتابعة الصارم للقراءة فقط", path: "/guardian", icon: ShieldCheck },
  { id: "settings", label: "الملف الدراسي", description: "إدارة ملفك الدراسي وحسابك", path: "/settings", icon: Settings2 },
];

const quickIds = ["tasks", "planner", "map", "assistant", "books"];
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  return String(Math.floor(safe / 60)).padStart(2, "0") + ":" + String(safe % 60).padStart(2, "0");
}

export default function WorkspaceInteractionHub() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [quickOpen, setQuickOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [timerMode, setTimerMode] = useState<"focus" | "break">("focus");
  const [remaining, setRemaining] = useState(FOCUS_SECONDS);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [quickMenuPosition, setQuickMenuPosition] = useState<{
    left: number;
    bottom: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const completedEndAt = useRef<number | null>(null);
  const hubRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);

  const filteredCommands = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("ar");
    if (!term) return commands;
    return commands.filter((item) =>
      (item.label + " " + item.description + " " + item.id).toLocaleLowerCase("ar").includes(term),
    );
  }, [query]);

  const quickCommands = useMemo(() => commands.filter((item) => quickIds.includes(item.id)), []);

  const closeAll = () => {
    setQuickOpen(false);
    setPaletteOpen(false);
    setFocusOpen(false);
  };

  const navigate = (path: string) => {
    setLocation(path);
    closeAll();
    setQuery("");
    setActiveIndex(0);
  };

  const openPalette = () => {
    setQuickOpen(false);
    setFocusOpen(false);
    setPaletteOpen(true);
    setQuery("");
    setActiveIndex(0);
  };

  const openFocus = () => {
    setQuickOpen(false);
    setPaletteOpen(false);
    setFocusOpen(true);
  };

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setQuickOpen(false);
        setFocusOpen(false);
        setPaletteOpen(true);
        setQuery("");
        setActiveIndex(0);
      } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && key === "f") {
        event.preventDefault();
        setQuickOpen(false);
        setPaletteOpen(false);
        setFocusOpen(true);
      } else if (event.key === "Escape") {
        const restoreToolsFocus = quickOpen;
        setQuickOpen(false);
        setPaletteOpen(false);
        setFocusOpen(false);
        if (restoreToolsFocus) window.requestAnimationFrame(() => launcherRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickOpen, user]);

  useLayoutEffect(() => {
    if (!quickOpen) {
      setQuickMenuPosition(null);
      return;
    }
    const updatePosition = () => {
      const trigger = launcherRef.current;
      if (!trigger) return;

      const rect = trigger.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const compact = viewportWidth <= 900;
      const width = Math.min(compact ? 310 : 330, viewportWidth - 24);
      const preferredLeft = rect.right - width;
      const left = Math.max(12, Math.min(viewportWidth - width - 12, preferredLeft));
      const maxHeight = Math.max(180, Math.min(430, rect.top - 24));

      setQuickMenuPosition({
        left,
        bottom: Math.max(14, window.innerHeight - rect.top + 10),
        width,
        maxHeight,
      });
    };

    const visualViewport = window.visualViewport;
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("orientationchange", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    visualViewport?.addEventListener("resize", updatePosition);
    visualViewport?.addEventListener("scroll", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("orientationchange", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      visualViewport?.removeEventListener("resize", updatePosition);
      visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [quickOpen]);

  useEffect(() => {
    if (!quickOpen) return;
    const onOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && hubRef.current && !hubRef.current.contains(target)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener("pointerdown", onOutsidePointer);
    return () => document.removeEventListener("pointerdown", onOutsidePointer);
  }, [quickOpen]);

  useEffect(() => {
    if (endAt === null) return;
    const update = () => {
      const next = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setRemaining(next);
      if (next === 0 && completedEndAt.current !== endAt) {
        completedEndAt.current = endAt;
        setEndAt(null);
        toast.success(timerMode === "focus" ? "انتهت جلسة التركيز" : "انتهت الاستراحة", {
          description:
            timerMode === "focus"
              ? "خذ استراحة قصيرة قبل الجلسة التالية."
              : "ارجع إلى خطوتك التالية عندما تكون جاهزًا.",
        });
      }
    };
    update();
    const timerId = window.setInterval(update, 1000);
    return () => window.clearInterval(timerId);
  }, [endAt, timerMode]);

  useEffect(() => {
    if (paletteOpen) setActiveIndex(0);
  }, [query, paletteOpen]);

  const duration = timerMode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
  const progress = Math.min(1, Math.max(0, 1 - remaining / duration));
  const circumference = 2 * Math.PI * 67;
  const isRunning = endAt !== null;
  const startTimer = () => {
    if (remaining > 0) setEndAt(Date.now() + remaining * 1000);
  };
  const pauseTimer = () => {
    if (endAt === null) return;
    setRemaining(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    setEndAt(null);
  };
  const resetTimer = () => {
    setEndAt(null);
    setRemaining(duration);
  };
  const changeTimerMode = (mode: "focus" | "break") => {
    setTimerMode(mode);
    setEndAt(null);
    setRemaining(mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS);
  };

  const chooseCommand = (item: HubCommand) => navigate(item.path);
  const handlePaletteKeys = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(filteredCommands.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && filteredCommands[activeIndex]) {
      event.preventDefault();
      chooseCommand(filteredCommands[activeIndex]);
    }
  };

  if (!user) return null;

  return createPortal(
    <>
      <div
        ref={hubRef}
        className="sf-hub-root max-md:!bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-md:!right-3"
        dir="rtl"
      >
        {quickOpen ? (
          <section
            id="sf-hub-quick-menu"
            className="sf-hub-quick-menu overscroll-contain"
            role="region"
            aria-label="الإجراءات السريعة"
            style={{
              overscrollBehavior: "contain",
              ...(quickMenuPosition
                ? {
                    position: "fixed",
                    left: quickMenuPosition.left,
                    bottom: quickMenuPosition.bottom,
                    width: quickMenuPosition.width,
                    maxHeight: quickMenuPosition.maxHeight,
                  }
                : {}),
            }}
          >
            <div className="sf-hub-menu-heading">
              <span>
                <Sparkles size={15} aria-hidden="true" /> اختصارات مساحتك
              </span>
              <small className="text-[var(--sf-ink-muted)]">انتقل مباشرة</small>
            </div>
            <div className="sf-hub-quick-grid">
              {quickCommands.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="sf-hub-quick-item pressable"
                  onClick={() => chooseCommand(item)}
                >
                  <span className="sf-hub-quick-icon" aria-hidden="true">
                    <item.icon size={16} />
                  </span>
                  <span className="truncate">{item.label}</span>
                  <ArrowLeft size={13} className="sf-hub-quick-arrow" aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="sf-hub-menu-tools">
              <button type="button" onClick={openPalette} className="pressable">
                <Search size={15} aria-hidden="true" />
                <span>بحث وتنقل</span>
                <kbd className="hidden sm:inline">Ctrl K</kbd>
              </button>
              <button type="button" onClick={openFocus} className="pressable">
                <Timer size={15} aria-hidden="true" />
                <span>جلسة تركيز</span>
                <kbd className="num">25:00</kbd>
              </button>
            </div>
          </section>
        ) : null}

        <div className="sf-hub-launcher-row">
          <button
            ref={launcherRef}
            type="button"
            className="sf-hub-launcher pressable min-h-11"
            onClick={() => setQuickOpen((value) => !value)}
            aria-controls="sf-hub-quick-menu"
            aria-expanded={quickOpen}
            aria-pressed={quickOpen}
            aria-label={quickOpen ? "إغلاق أدوات StudyFlow" : "فتح أدوات StudyFlow"}
          >
            {quickOpen ? <X size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            <span>{quickOpen ? "إغلاق" : "أدوات"}</span>
          </button>
        </div>
      </div>

      {paletteOpen ? (
        <div
          className="sf-command-backdrop overscroll-contain"
          style={{ overscrollBehavior: "contain" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPaletteOpen(false);
          }}
        >
          <section
            className="sf-command-panel max-w-[calc(100vw-1.5rem)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sf-command-title"
            dir="rtl"
            style={{ overscrollBehavior: "contain" }}
          >
            <header className="sf-command-header justify-between">
              <div className="flex items-center gap-3">
                <span className="sf-command-mark" aria-hidden="true">
                  <Command size={17} />
                </span>
                <div>
                  <h2 id="sf-command-title" className="text-sm font-bold text-[var(--sf-ink-primary)]">
                    التنقل السريع
                  </h2>
                  <p className="text-xs text-[var(--sf-ink-secondary)]">
                    اكتب اسم الصفحة أو القسم الذي تريد فتحه.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                aria-label="إغلاق التنقل السريع"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)]"
              >
                <X size={18} />
              </button>
            </header>

            <div className="sf-command-search">
              <Search size={18} className="text-[var(--sf-gold)]" aria-hidden="true" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handlePaletteKeys}
                placeholder="ابحث عن المهام، المكتبة، الخريطة..."
                aria-label="ابحث عن صفحة"
                aria-activedescendant={filteredCommands.length ? "sf-command-" + activeIndex : undefined}
              />
              <kbd className="text-xs text-[var(--sf-ink-muted)]">↵</kbd>
            </div>

            <div className="sf-command-list overscroll-contain" role="listbox" aria-label="نتائج التنقل">
              {filteredCommands.length ? (
                filteredCommands.map((item, index) => (
                  <button
                    id={"sf-command-" + index}
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    className={cn("sf-command-item", activeIndex === index && "is-active")}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => chooseCommand(item)}
                  >
                    <span className="sf-command-item-icon" aria-hidden="true">
                      <item.icon size={17} />
                    </span>
                    <span className="sf-command-item-copy">
                      <b>{item.label}</b>
                      <small>{item.description}</small>
                    </span>
                    <ArrowLeft size={15} className="sf-command-item-arrow" aria-hidden="true" />
                  </button>
                ))
              ) : (
                <div className="sf-command-empty flex flex-col items-center gap-1.5 py-6 text-center text-xs text-[var(--sf-ink-secondary)]">
                  <Search size={19} className="text-[var(--sf-gold)]" />
                  <b>لا توجد صفحة مطابقة</b>
                  <span>جرّب كلمة أقصر أو اسم قسم مختلف.</span>
                </div>
              )}
            </div>

            <footer className="sf-command-footer">
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd> للتنقل
              </span>
              <span>
                <kbd>Enter</kbd> للفتح
              </span>
              <span>
                <kbd>Esc</kbd> للإغلاق
              </span>
            </footer>
          </section>
        </div>
      ) : null}

      {focusOpen ? (
        <div
          className="sf-focus-backdrop overscroll-contain"
          style={{ overscrollBehavior: "contain" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFocusOpen(false);
          }}
        >
          <section
            className="sf-focus-panel max-w-[calc(100vw-1.5rem)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sf-focus-title"
            dir="rtl"
            style={{ overscrollBehavior: "contain" }}
          >
            <header className="sf-focus-header">
              <div>
                <span className="sf-focus-kicker">STUDYFLOW / FOCUS MODE</span>
                <h2 id="sf-focus-title" className="text-base font-bold text-[var(--sf-ink-primary)]">
                  مساحة تركيز هادئة
                </h2>
                <p className="text-xs text-[var(--sf-ink-secondary)]">جلسة واضحة، ثم استراحة قصيرة.</p>
              </div>
              <button
                type="button"
                onClick={() => setFocusOpen(false)}
                aria-label="إغلاق مؤقت التركيز"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)]"
              >
                <X size={18} />
              </button>
            </header>

            <div className="sf-focus-mode-switch" role="group" aria-label="نوع الجلسة">
              <button
                type="button"
                aria-pressed={timerMode === "focus"}
                onClick={() => changeTimerMode("focus")}
              >
                تركيز · 25 دقيقة
              </button>
              <button
                type="button"
                aria-pressed={timerMode === "break"}
                onClick={() => changeTimerMode("break")}
              >
                استراحة · 5 دقائق
              </button>
            </div>

            <div className="sf-focus-clock">
              <svg viewBox="0 0 160 160" aria-hidden="true">
                <circle
                  cx="80"
                  cy="80"
                  r="67"
                  fill="none"
                  stroke="var(--sf-border-default)"
                  strokeWidth="5"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="67"
                  fill="none"
                  stroke="var(--sf-gold)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - progress)}
                  transform="rotate(-90 80 80)"
                />
              </svg>
              <div className="sf-focus-clock-copy">
                <strong role="timer" aria-live="off" className="num">
                  {formatTime(remaining)}
                </strong>
                <span>
                  {isRunning ? "الجلسة تعمل الآن" : remaining === 0 ? "انتهى الوقت" : "جاهز للبدء"}
                </span>
              </div>
            </div>

            <div className="sf-focus-controls">
              {isRunning ? (
                <button type="button" className="sf-focus-primary pressable min-h-11" onClick={pauseTimer}>
                  <Pause size={17} /> إيقاف مؤقت
                </button>
              ) : (
                <button
                  type="button"
                  className="sf-focus-primary pressable min-h-11"
                  onClick={startTimer}
                  disabled={remaining === 0}
                >
                  <Play size={17} /> ابدأ الجلسة
                </button>
              )}
              <button type="button" className="sf-focus-reset pressable min-h-11" onClick={resetTimer}>
                <RotateCcw size={16} /> إعادة ضبط
              </button>
            </div>

            <p className="sf-focus-footnote">
              <Moon size={14} aria-hidden="true" /> المؤقت يستمر أثناء انتقالك بين صفحات StudyFlow.
            </p>
          </section>
        </div>
      ) : null}
    </>,
    document.body,
  );
}
