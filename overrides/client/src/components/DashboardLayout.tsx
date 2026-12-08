import { useAuth } from "@/_core/hooks/useAuth";
import BrandMark from "@/components/BrandMark";
import { EmptyStateCard, SectionHeader, SurfaceCard } from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ShellProvider, useShell } from "@/contexts/ShellContext";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  GraduationCap,
  Image as ImageIcon,
  Plug,
  ShieldCheck,
  BarChart3,
  Bell,
  BellRing,
  BookOpenCheck,
  BookOpenText,
  BrainCircuit,
  CalendarDays,
  CalendarRange,
  CheckSquare2,
  Goal,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Network,
  PlaySquare,
  Settings2,
  Sparkles,
  Sun,
  X as XIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

type NavigationItem = {
  label: string;
  path: string;
  matchPaths?: string[];
  icon: LucideIcon;
};

type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

const aiReconciliationStartedForSession = new Set<string>();

const navigationGroups: NavigationGroup[] = [
  {
    label: "مساحة اليوم",
    items: [
      { label: "لوحة اليوم", path: "/", icon: LayoutDashboard },
      { label: "المخطط الذكي", path: "/planner", icon: CalendarRange },
      { label: "المهام", path: "/tasks", icon: CheckSquare2 },
      { label: "روتيني", path: "/routines", icon: Sparkles },
      { label: "التقويم", path: "/calendar", icon: CalendarDays },
      { label: "الامتحانات والمدرسين", path: "/exams", icon: GraduationCap },
    ],
  },
  {
    label: "التعلّم والمنهج",
    items: [
      { label: "المذاكرة والتقدم", path: "/study", icon: BookOpenText },
      { label: "خريطة المنهج", path: "/learning-map", icon: Network },
      { label: "المكتبة", path: "/books", icon: LibraryBig },
      { label: "جلسة SQ3R", path: "/sq3r", icon: BookOpenCheck },
      { label: "مراجعات يوتيوب", path: "/youtube-reviews", matchPaths: ["/reviews"], icon: PlaySquare },
      { label: "المساعد الدراسي الذكي", path: "/assistant", icon: MessageCircle },
      { label: "مساحة الصور", path: "/images", icon: ImageIcon },
    ],
  },
  {
    label: "المتابعة والتخطيط",
    items: [
      { label: "الأهداف", path: "/goals", icon: Goal },
      { label: "أنشطة الذكاء الاصطناعي", path: "/ai-activity", icon: BrainCircuit },
      { label: "تحليل الأداء", path: "/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "إدارة المساحة",
    items: [
      { label: "الإشعارات والتذكيرات", path: "/notifications", matchPaths: ["/reminders"], icon: Bell },
      { label: "التكاملات", path: "/integrations", icon: Plug },
      { label: "بوابة ولي الأمر", path: "/guardian", icon: ShieldCheck },
      { label: "الملف الدراسي", path: "/settings", icon: Settings2 },
    ],
  },
];

const desktopDockItems: Array<{ label: string; group: string; path: string; icon: LucideIcon }> = [
  { label: "اليوم", group: "مساحة اليوم", path: "/", icon: LayoutDashboard },
  { label: "المخطط", group: "مساحة اليوم", path: "/planner", icon: CalendarRange },
  { label: "المهام", group: "مساحة اليوم", path: "/tasks", icon: CheckSquare2 },
  { label: "المذاكرة", group: "التعلّم", path: "/study", icon: BookOpenText },
  { label: "المساعد", group: "التعلّم", path: "/assistant", icon: MessageCircle },
];

const mobileDockItems: Array<{ label: string; path: string; icon: LucideIcon }> = [
  { label: "اليوم", path: "/", icon: LayoutDashboard },
  { label: "المخطط", path: "/planner", icon: CalendarRange },
  { label: "المهام", path: "/tasks", icon: CheckSquare2 },
  { label: "المذاكرة", path: "/study", icon: BookOpenText },
];

function isRouteMatch(currentPath: string, item: Pick<NavigationItem, "path" | "matchPaths">) {
  const candidates = [item.path, ...(item.matchPaths ?? [])];
  return candidates.some((candidate) =>
    candidate === "/"
      ? currentPath === "/"
      : currentPath === candidate || currentPath.startsWith(candidate + "/"),
  );
}

export function PersistentDashboardShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { aiInboxOpen, setAiInboxOpen } = useShell();
  const { theme, toggleTheme } = useTheme();
  const [location, setLocation] = useLocation();
  const trpcUtils = trpc.useUtils();

  const [isMobileNavOpen, setMobileNavOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [aiInboxFilter, setAIInboxFilter] = useState<"all" | "unread">("all");
  const notifiedAIMessageIds = useRef(new Set<number>());

  const studentProfile = trpc.studentProfile.get.useQuery(undefined, {
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const aiInbox = trpc.ai.inbox.useQuery(undefined, {
    enabled: Boolean(user),
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });

  const inboxItems = aiInbox.data?.items ?? [];
  const unreadAIInboxCount = aiInbox.data?.unreadCount ?? 0;
  const filteredAIInboxItems = useMemo(
    () => (aiInboxFilter === "unread" ? inboxItems.filter((message) => !message.read) : inboxItems),
    [inboxItems, aiInboxFilter],
  );

  const reconcileCurriculumTasks = trpc.ai.reconcileCurriculumTasks.useMutation({
    onSuccess: async (result) => {
      if (result.resolvedCount || result.questionsCreated) {
        await Promise.all([
          trpcUtils.ai.inbox.invalidate(),
          trpcUtils.tasks.list.invalidate(),
          trpcUtils.plans.currentDaily.invalidate(),
          trpcUtils.dashboard.summary.invalidate(),
        ]);
      }
    },
  });

  const markAIMessageRead = trpc.ai.markInboxMessageRead.useMutation({
    onSuccess: () => void trpcUtils.ai.inbox.invalidate(),
  });

  const respondToAIMessage = trpc.ai.respondToInboxMessage.useMutation({
    onSuccess: async () => {
      await Promise.all([
        trpcUtils.ai.inbox.invalidate(),
        trpcUtils.tasks.list.invalidate(),
        trpcUtils.goals.list.invalidate(),
        trpcUtils.plans.currentDaily.invalidate(),
        trpcUtils.dashboard.summary.invalidate(),
      ]);
    },
    onError: (error) => toast.error(error.message || "تعذّر تسجيل ردك للمساعد."),
  });

  useEffect(() => {
    if (!user) return;
    const sessionKey = String(user.id);
    if (aiReconciliationStartedForSession.has(sessionKey)) return;
    aiReconciliationStartedForSession.add(sessionKey);
    reconcileCurriculumTasks.mutate(undefined, {
      onError: (error) => {
        aiReconciliationStartedForSession.delete(sessionKey);
        console.warn("[StudyFlow AI] Startup task reconciliation could not finish:", error.message);
      },
    });
  }, [user?.id]);

  useEffect(() => {
    if (
      typeof window === "undefined"
      || !("Notification" in window)
      || Notification.permission !== "granted"
      || document.visibilityState === "visible"
    ) {
      return;
    }
    for (const message of aiInbox.data?.items ?? []) {
      if (message.read || notifiedAIMessageIds.current.has(message.id)) continue;
      notifiedAIMessageIds.current.add(message.id);
      new Notification(String(message.title || "رسالة من مساعد StudyFlow"), {
        body: String(message.message || "لديك سؤال يحتاج إلى ردك."),
        tag: "studyflow-ai-" + message.id,
      });
    }
  }, [aiInbox.data?.items]);

  useEffect(() => {
    if (user && studentProfile.isSuccess && studentProfile.data == null && location !== "/onboarding") {
      setLocation("/onboarding");
    }
  }, [location, setLocation, studentProfile.data, studentProfile.isSuccess, user]);

  useEffect(() => {
    if (isMobileNavOpen) document.body.dataset.studyflowSectionsOpen = "true";
    else delete document.body.dataset.studyflowSectionsOpen;
    return () => {
      delete document.body.dataset.studyflowSectionsOpen;
    };
  }, [isMobileNavOpen]);

  useEffect(() => {
    if (!showLogoutConfirm) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowLogoutConfirm(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showLogoutConfirm]);

  const enableBrowserAINotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.info("المتصفح الحالي لا يدعم إشعارات النظام. ستظل الرسائل ظاهرة داخل المنصة.");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      toast.success("تم تفعيل إشعارات المساعد على هذا المتصفح.");
    } else {
      toast.info("لم يتم تفعيل إشعارات النظام. يمكنك متابعة الرسائل من صندوق المساعد داخل المنصة.");
    }
  };

  const currentPath = location.split("?")[0] || "/";
  const pageKey = (currentPath.split("/")[1] || "home").replace(/[^a-z0-9-]/gi, "");
  const activeRouteItem = useMemo(
    () =>
      navigationGroups
        .flatMap((group) => group.items)
        .find((item) => isRouteMatch(currentPath, item)),
    [currentPath],
  );

  const navigate = (path: string) => {
    setLocation(path);
    setMobileNavOpen(false);
  };

  const initial = user?.name?.trim().charAt(0) || "ط";
  const profileSummaryLabel = useMemo(() => {
    const profile = studentProfile.data;
    if (!profile) return "مساحتك الشخصية";
    const parts = [profile.gradeYear, profile.track].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : "ملفك الدراسي";
  }, [studentProfile.data]);

  const renderNavigation = (mobile = false) => (
    <nav className={cn("sf-nav-list", mobile && "sf-nav-list-mobile")} aria-label="التنقل الرئيسي">
      {navigationGroups.map((group) => (
        <section key={group.label} className="sf-nav-group">
          <h2>{group.label}</h2>
          <div className="sf-nav-items">
            {group.items.map((item) => {
              const active = isRouteMatch(currentPath, item);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  aria-current={active ? "page" : undefined}
                  className={cn("sf-nav-item pressable", active && "is-active")}
                  aria-label={item.label}
                  title={item.label}
                >
                  <item.icon className="sf-nav-icon" strokeWidth={1.9} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );

  const studentSummaryCard = (
    <div className="sf-account rounded-xl border border-[var(--sidebar-border)] bg-[var(--sf-bg-base)]/65 px-3 py-2.5">
      <button
        type="button"
        onClick={() => navigate("/settings")}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-right"
        aria-label="فتح الملف الدراسي والإعدادات"
      >
        <span className="sf-account-avatar">{initial}</span>
        <span className="sf-account-copy">
          <b>{user?.name || "طالب StudyFlow"}</b>
          <span className="truncate">{profileSummaryLabel}</span>
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setShowLogoutConfirm(true)}
        className="min-h-10 min-w-10 shrink-0 rounded-lg text-[var(--sf-ink-secondary)] hover:bg-[var(--sf-wine-subtle)] hover:text-[var(--sf-ink-primary)]"
        aria-label="تسجيل الخروج"
        title="تسجيل الخروج"
      >
        <LogOut className="size-4" />
      </Button>
    </div>
  );

  return (
    <div className="sf-app-shell sf-shell-v3" dir="rtl">
      <div className="sf-app-frame" data-page={pageKey}>
        {/* Persistent Desktop Right Sidebar */}
        <aside className="sf-sidebar" dir="rtl" aria-label="القائمة الجانبية">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="sf-brand mb-4 w-full"
            aria-label="العودة إلى لوحة اليوم"
          >
            <span className="sf-brand-mark" aria-hidden="true">
              <BrandMark className="size-5" />
            </span>
            <span className="sf-brand-copy">
              <b>StudyFlow</b>
              <small>مسار التعلّم الذكي</small>
            </span>
          </button>

          <p className="sf-sidebar-caption">التنقل الدراسي</p>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pl-1">
            {renderNavigation(false)}
          </div>

          <div className="sf-sidebar-bottom">{studentSummaryCard}</div>
        </aside>

        {/* Main Shell Area */}
        <div className="sf-app-main">
          <header className="sf-topbar sf-topbar-editorial">
            <div className="sf-header-start">
              <button
                type="button"
                onClick={() => navigate("/")}
                className="sf-brand min-w-0 lg:hidden"
                aria-label="العودة إلى لوحة اليوم"
              >
                <span className="sf-brand-mark" aria-hidden="true">
                  <BrandMark className="size-5" />
                </span>
                <span className="sf-brand-copy">
                  <b>StudyFlow</b>
                  <small>مساحة الطالب</small>
                </span>
              </button>

              <div className="hidden min-w-0 items-center gap-2 lg:flex">
                <span className="sf-gold-pill">
                  {activeRouteItem?.label ?? "مساحة الدراسة"}
                </span>
                <span className="text-xs text-[var(--sf-ink-muted)]">
                  {profileSummaryLabel}
                </span>
              </div>
            </div>

            <nav className="sf-desktop-dock" aria-label="الوصول السريع">
              {desktopDockItems.map((item) => {
                const active = isRouteMatch(currentPath, item);
                return (
                  <button
                    key={item.path}
                    type="button"
                    className={cn("sf-dock-item pressable", active && "is-active")}
                    onClick={() => navigate(item.path)}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="sf-dock-icon">
                      <item.icon
                        size={18}
                        strokeWidth={1.9}
                        className={active ? "text-[var(--sf-gold-bright)]" : "text-[var(--sf-ink-secondary)]"}
                      />
                    </span>
                    <span className="sf-dock-tooltip">
                      <b>{item.label}</b>
                      <small>{item.group}</small>
                    </span>
                    {active ? <i className="sf-dock-active" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </nav>

            <div className="sf-topbar-actions">
              <Button
                type="button"
                variant="outline"
                className="sf-ai-inbox-trigger pressable"
                aria-label={
                  "رسائل المساعد"
                  + (unreadAIInboxCount ? `، ${unreadAIInboxCount} غير مقروءة` : "")
                }
                aria-haspopup="dialog"
                aria-expanded={aiInboxOpen}
                aria-controls="sf-ai-inbox-sheet"
                title="افتح رسائل المساعد الدراسي"
                onClick={() => {
                  setAIInboxFilter("all");
                  setAiInboxOpen(true);
                  void aiInbox.refetch();
                }}
              >
                <span className="sf-ai-inbox-trigger-icon" aria-hidden="true">
                  {unreadAIInboxCount ? (
                    <BellRing className="size-[18px]" />
                  ) : (
                    <Bell className="size-[18px]" />
                  )}
                </span>
                <span className="sf-ai-inbox-trigger-label">رسائل المساعد</span>
                {unreadAIInboxCount > 0 ? (
                  <span className="sf-ai-inbox-count num" aria-label={`${unreadAIInboxCount} رسالة غير مقروءة`}>
                    {unreadAIInboxCount > 99 ? "99+" : unreadAIInboxCount}
                  </span>
                ) : null}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="sf-sections-trigger hidden md:inline-flex"
                onClick={() => setMobileNavOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isMobileNavOpen}
                aria-label="عرض كل أقسام StudyFlow"
              >
                <Menu className="size-4" />
                <span>المزيد</span>
              </Button>

              {toggleTheme ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="sf-theme-button pressable"
                  onClick={toggleTheme}
                  aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
                  title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
                >
                  {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
              ) : null}

              <button
                type="button"
                className="sf-topbar-avatar"
                onClick={() => navigate("/settings")}
                aria-label="فتح الملف الشخصي"
                title="الملف الشخصي"
              >
                {initial}
              </button>

              <Button
                type="button"
                variant="outline"
                size="icon"
                className="sf-topbar-logout"
                onClick={() => setShowLogoutConfirm(true)}
                aria-label="تسجيل الخروج"
                title="تسجيل الخروج"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </header>

          <main className={"sf-main sf-main-" + pageKey}>
            <div className={"sf-page sf-page-" + pageKey} data-page={pageKey}>
              {studentProfile.isError ? (
                <EmptyStateCard
                  compact
                  tone="danger"
                  title="تعذّر التحقق من ملفك الدراسي"
                  description="بياناتك لم تُحذف؛ تحقق من الاتصال وأعد المحاولة."
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void studentProfile.refetch()}
                      className="min-h-10 rounded-xl"
                    >
                      إعادة المحاولة
                    </Button>
                  }
                />
              ) : null}
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* 360px-Safe 5-Item Mobile Bottom Dock */}
      <nav className="sf-mobile-dock" aria-label="التنقل السفلي السريع">
        {mobileDockItems.map((item) => {
          const active = isRouteMatch(currentPath, item);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={active ? "page" : undefined}
              className={cn("sf-mobile-dock-item", active && "is-active")}
            >
              <item.icon
                className={cn(
                  "size-[18px]",
                  active ? "text-[var(--sf-gold-bright)]" : "text-[var(--sf-ink-secondary)]",
                )}
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={cn("sf-mobile-dock-item", isMobileNavOpen && "is-active")}
          onClick={() => setMobileNavOpen(true)}
          aria-label="المزيد من الأقسام"
          aria-expanded={isMobileNavOpen}
        >
          <Menu className="size-[18px]" aria-hidden="true" />
          <span>المزيد</span>
        </button>
      </nav>

      {/* AI Inbox Sheet */}
      <Sheet open={aiInboxOpen} onOpenChange={setAiInboxOpen}>
        <SheetContent
          id="sf-ai-inbox-sheet"
          side="right"
          className="sf-ai-inbox-sheet overscroll-contain"
          style={{ overscrollBehavior: "contain" }}
          aria-describedby="sf-ai-inbox-description"
        >
          <SheetHeader className="sf-ai-inbox-header">
            <div className="sf-ai-inbox-heading">
              <span className="sf-ai-inbox-mark" aria-hidden="true">
                <BrainCircuit className="size-5" />
              </span>
              <div className="sf-ai-inbox-heading-copy">
                <span className="sf-ai-inbox-kicker">مركز الرسائل</span>
                <SheetTitle>رسائل مساعدك الدراسي</SheetTitle>
                <SheetDescription id="sf-ai-inbox-description">
                  متابعات وأسئلة تحتاج إلى مراجعتك أو ردك.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <section className="sf-ai-inbox-summary" aria-label="ملخص صندوق الرسائل">
            <div className="sf-ai-inbox-summary-copy">
              <span>حالة الصندوق</span>
              <strong>
                {unreadAIInboxCount > 0 ? "لديك رسائل تحتاج إلى مراجعتك" : "أنت على اطلاع"}
              </strong>
              <small>
                <span className="num">{inboxItems.length}</span> رسالة محفوظة في حسابك
              </small>
            </div>
            <span
              className="sf-ai-inbox-summary-count"
              aria-label={`${unreadAIInboxCount} غير مقروءة`}
            >
              <span className="num">{unreadAIInboxCount}</span>
              <small>غير مقروءة</small>
            </span>
          </section>

          <div className="sf-ai-inbox-toolbar">
            <div className="sf-ai-inbox-filters" role="tablist" aria-label="تصفية الرسائل">
              <button
                type="button"
                role="tab"
                aria-selected={aiInboxFilter === "all"}
                className={aiInboxFilter === "all" ? "is-active" : ""}
                onClick={() => setAIInboxFilter("all")}
              >
                الكل <span className="num">{inboxItems.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={aiInboxFilter === "unread"}
                className={aiInboxFilter === "unread" ? "is-active" : ""}
                onClick={() => setAIInboxFilter("unread")}
              >
                غير مقروءة <span className="num">{unreadAIInboxCount}</span>
              </button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="sf-ai-inbox-refresh"
              disabled={aiInbox.isFetching}
              onClick={() => void aiInbox.refetch()}
            >
              {aiInbox.isFetching ? "جارٍ التحديث" : "تحديث"}
            </Button>
          </div>

          <div
            className="sf-ai-inbox-list overscroll-contain"
            style={{ overscrollBehavior: "contain" }}
            aria-live="polite"
          >
            {aiInbox.isLoading ? (
              <div className="sf-ai-inbox-loading" role="status" aria-label="جارٍ تحميل الرسائل">
                <span />
                <span />
                <span />
              </div>
            ) : aiInbox.isError ? (
              <div className="sf-ai-inbox-empty is-error" role="alert">
                <span className="sf-ai-inbox-empty-mark">
                  <Bell className="size-5" />
                </span>
                <strong>تعذّر تحميل الرسائل</strong>
                <p>تحقق من اتصالك ثم حاول تحديث الصندوق.</p>
                <Button type="button" variant="outline" onClick={() => void aiInbox.refetch()}>
                  إعادة المحاولة
                </Button>
              </div>
            ) : filteredAIInboxItems.length === 0 ? (
              <div className="sf-ai-inbox-empty">
                <span className="sf-ai-inbox-empty-mark">
                  <BrainCircuit className="size-6" />
                </span>
                <strong>
                  {aiInboxFilter === "unread" ? "لا توجد رسائل غير مقروءة" : "صندوقك هادئ حاليًا"}
                </strong>
                <p>
                  {aiInboxFilter === "unread"
                    ? "راجعت كل الرسائل التي أرسلها لك المساعد."
                    : "عندما يحتاج المساعد إلى قرار منك أو يكتشف معلومة ناقصة، ستظهر الرسالة هنا."}
                </p>
                {aiInboxFilter === "unread" && inboxItems.length > 0 ? (
                  <Button type="button" variant="outline" onClick={() => setAIInboxFilter("all")}>
                    عرض كل الرسائل
                  </Button>
                ) : null}
              </div>
            ) : (
              filteredAIInboxItems.map((message) => (
                <article
                  key={message.id}
                  className={cn(
                    "sf-ai-inbox-message",
                    !message.read && "is-unread",
                    message.answered && "is-answered",
                  )}
                >
                  <div className="sf-ai-inbox-message-top">
                    <span
                      className={cn(
                        "sf-ai-inbox-status",
                        !message.read ? "is-new" : message.answered ? "is-answered" : "",
                      )}
                    >
                      {message.answered ? "تم الرد" : message.read ? "مقروءة" : "تحتاج ردك"}
                    </span>
                    <time dateTime={new Date(message.createdAt).toISOString()}>
                      {new Intl.DateTimeFormat("ar-EG", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                        timeZone: "Africa/Cairo",
                      }).format(new Date(message.createdAt))}
                    </time>
                  </div>
                  <h3>{message.title}</h3>
                  <p>{message.message}</p>
                  {(message.actions.length > 0 || !message.read) ? (
                    <div className="sf-ai-inbox-actions">
                      {!message.read ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="sf-ai-inbox-read"
                          disabled={markAIMessageRead.isPending}
                          onClick={() => markAIMessageRead.mutate({ messageId: message.id })}
                        >
                          تعليم كمقروءة
                        </Button>
                      ) : null}
                      {!message.answered &&
                        message.actions.map((itemAction) => (
                          <Button
                            key={itemAction.id}
                            type="button"
                            size="sm"
                            className="sf-ai-inbox-response"
                            variant={itemAction.id === "mark_done" ? "default" : "outline"}
                            disabled={respondToAIMessage.isPending}
                            onClick={() =>
                              respondToAIMessage.mutate({
                                messageId: message.id,
                                action: itemAction.id as "mark_done" | "keep_open",
                              })
                            }
                          >
                            {itemAction.label}
                          </Button>
                        ))}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>

          <footer className="sf-ai-inbox-footer">
            <span className="sf-ai-inbox-footer-mark" aria-hidden="true">
              <Bell className="size-4" />
            </span>
            <p>ستجد رسائلك محفوظة هنا. ويمكنك تفعيل إشعارات المتصفح للتنبيه عند وصول رسالة جديدة.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void enableBrowserAINotifications()}
            >
              تفعيل إشعارات المتصفح
            </Button>
          </footer>
        </SheetContent>
      </Sheet>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm ? (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center overflow-hidden bg-black/65 p-4 backdrop-blur-sm"
          style={{ overscrollBehavior: "contain" }}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowLogoutConfirm(false);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="sf-logout-title"
            className="w-full max-w-sm rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] p-5 text-[var(--sf-ink-primary)] shadow-[var(--sf-shadow-raised)]"
            style={{ overscrollBehavior: "contain" }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow">الحساب</p>
                <h2 id="sf-logout-title" className="mt-1 text-lg font-bold">
                  تسجيل الخروج
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11 rounded-xl"
                onClick={() => setShowLogoutConfirm(false)}
                aria-label="إغلاق"
              >
                <XIcon className="size-4" />
              </Button>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--sf-ink-secondary)]">
              هل تريد تسجيل الخروج؟ ستظل بياناتك وخطتك الدراسية محفوظة عند عودتك.
            </p>
            <div className="mt-5 flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1 rounded-xl"
                onClick={() => setShowLogoutConfirm(false)}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                className="sf-btn-wine min-h-11 flex-1 rounded-xl"
                onClick={() => {
                  setShowLogoutConfirm(false);
                  void logout();
                }}
              >
                تأكيد الخروج
              </Button>
            </div>
          </section>
        </div>
      ) : null}

      {/* "المزيد" Navigation Drawer */}
      <Sheet open={isMobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="bottom"
          className="sf-mobile-sheet rounded-t-3xl border-x-0 border-b-0 p-0 text-[var(--sf-ink-primary)] overscroll-contain"
          style={{ overscrollBehavior: "contain" }}
        >
          <SheetHeader className="sf-mobile-sheet-header">
            <SheetTitle>كل أقسام StudyFlow</SheetTitle>
            <SheetDescription>اختر المساحة أو الأداة التي تريد الانتقال إليها.</SheetDescription>
          </SheetHeader>
          <div
            className="sf-mobile-sheet-body overscroll-contain"
            style={{ overscrollBehavior: "contain" }}
          >
            {renderNavigation(true)}
            {studentSummaryCard}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

type DashboardLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
  action?: ReactNode;
};

export default function DashboardLayout({
  title,
  description,
  children,
  action,
}: DashboardLayoutProps) {
  const { isInsidePersistentShell } = useShell();

  const content = (
    <>
      <SurfaceCard variant="subtle" padding="md" className="sf-glass">
        <SectionHeader
          title={title}
          description={description}
          action={action}
          headingLevel="h1"
        />
      </SurfaceCard>
      {children}
    </>
  );

  if (isInsidePersistentShell) {
    return content;
  }

  return (
    <ShellProvider insidePersistentShell={true}>
      <PersistentDashboardShell>{content}</PersistentDashboardShell>
    </ShellProvider>
  );
}
