import { useAuthSession } from "@/contexts/AuthSessionContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import BrandMark from "@/components/BrandMark";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";
import { toSafeDisplayText, toUserErrorMessage } from "@shared/safe-display";
import { gsap } from "gsap";
import { useTheme } from "@/contexts/ThemeContext";
import {
  BarChart3, BookOpenCheck, BookOpenText, BrainCircuit, CalendarDays, CalendarRange, MessageCircle, Network, Bell, BellRing, X as XIcon,
  CheckSquare2, ChevronLeft, Goal, LayoutDashboard, LibraryBig, LogOut,
  Menu, Moon, Settings2, Sparkles, Sun, 
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { createContext, startTransition, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type NavigationGroup = {
  label: string;
  items: { label: string; path: string; icon: typeof LayoutDashboard }[];
};

const aiReconciliationStartedForSession = new Set<string>();

const navigation: NavigationGroup[] = [
  { label: "مساحة اليوم", items: [
    { label: "لوحة اليوم", path: "/", icon: LayoutDashboard },
    { label: "المهام", path: "/tasks", icon: CheckSquare2 },
    { label: "روتيني", path: "/routines", icon: Sparkles },
    { label: "التقويم", path: "/calendar", icon: CalendarDays },
  ] },
  { label: "التعلّم", items: [
    { label: "المكتبة", path: "/books", icon: LibraryBig },
    { label: "المذاكرة والتقدم", path: "/study", icon: BookOpenText },
    { label: "تحديثات المدرسين", path: "/teacher-updates", icon: BellRing },
    { label: "جلسة SQ3R", path: "/sq3r", icon: BookOpenCheck },
    { label: "خريطة المنهج", path: "/learning-map", icon: Network },
    { label: "المساعد الدراسي الذكي", path: "/assistant", icon: MessageCircle },
  ] },
  { label: "التخطيط", items: [
    { label: "الأهداف", path: "/goals", icon: Goal },
    { label: "المخطط الذكي", path: "/planner", icon: CalendarRange },
    { label: "أنشطة الذكاء الاصطناعي", path: "/ai-activity", icon: BrainCircuit },
    { label: "تحليل الأداء", path: "/analytics", icon: BarChart3 },
  ] },
  { label: "إدارة المساحة", items: [
    { label: "التذكيرات", path: "/reminders", icon: CalendarDays },
    { label: "الملف الدراسي", path: "/settings", icon: Settings2 },
  ] },
];

type DashboardLayoutProps = {
  title: string;
  description: string;
  children: ReactNode;
  action?: ReactNode;
};

type DashboardPagePresentation = Pick<DashboardLayoutProps, "title" | "description" | "action">;
type RegisterDashboardPage = (presentation: DashboardPagePresentation) => void;

const PersistentDashboardPageContext = createContext<RegisterDashboardPage | null>(null);

/**
 * The application-level shell. Route pages may keep their existing
 * <DashboardLayout> wrapper; inside this provider it only registers the page
 * heading/actions and returns the route content.
 */
export function PersistentDashboardLayout({ children }: { children: ReactNode }) {
  const [presentation, setPresentation] = useState<DashboardPagePresentation>({
    title: "مساحة العمل",
    description: "منظومة ذكاء الطالب",
  });

  const registerPage = useCallback((next: DashboardPagePresentation) => {
    setPresentation(current => (
      current.title === next.title
      && current.description === next.description
      && current.action === next.action
        ? current
        : next
    ));
  }, []);

  return (
    <PersistentDashboardPageContext.Provider value={registerPage}>
      <DashboardShell {...presentation}>{children}</DashboardShell>
    </PersistentDashboardPageContext.Provider>
  );
}

function normalizeAccountPhone(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return "+" + digits;
  if (digits.startsWith("0020")) return "+" + digits.slice(2);
  if (digits.startsWith("20")) return "+" + digits;
  if (digits.startsWith("0")) return "+20" + digits.slice(1);
  return "+" + digits;
}

function isValidAccountPhone(value: string) {
  return /^\+[1-9]\d{7,14}$/.test(normalizeAccountPhone(value));
}

function DashboardShell({ title, description, children, action }: DashboardLayoutProps) {
  const { user, loading, logout, error: authError, refresh: refreshAuth } = useAuthSession();
  const trpcUtils = trpc.useUtils();
  const [location, setLocation] = useLocation();
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [registerName, setRegisterName] = useState("");
  const [registerPhone, setRegisterPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authFormError, setAuthFormError] = useState("");
  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: (authenticatedUser) => {
      trpcUtils.auth.me.setData(undefined, authenticatedUser);
      void trpcUtils.invalidate().then(() => setLocation("/"), () => setLocation("/"));
    },
  });
  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: (authenticatedUser) => {
      trpcUtils.auth.me.setData(undefined, authenticatedUser);
      void trpcUtils.invalidate();
    },
  });
  const [isMobileNavOpen, setMobileNavOpen] = useState(false);
  const [showLogoutConfirm,setShowLogoutConfirm]=useState(false);
  const pageContentRef = useRef<HTMLDivElement>(null);
  const desktopDockItems = [
    { label: "اليوم", path: "/", icon: LayoutDashboard, group: "مساحة اليوم" },
    { label: "المهام", path: "/tasks", icon: CheckSquare2, group: "مساحة اليوم" },
    { label: "المذاكرة", path: "/study", icon: BookOpenText, group: "التعلّم" },
    { label: "المساعد", path: "/assistant", icon: MessageCircle, group: "التعلّم" },
    { label: "الخطة", path: "/planner", icon: CalendarRange, group: "التخطيط" },
  ];
  const studentProfile = trpc.studentProfile.get.useQuery(undefined, { enabled: Boolean(user) });
  const aiInbox = trpc.ai.inbox.useQuery(undefined, {
    enabled: Boolean(user),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const aiInboxUtils = trpc.useUtils();
  const [aiInboxOpen, setAIInboxOpen] = useState(false);
  const [aiInboxFilter, setAIInboxFilter] = useState<"all" | "unread">("all");
  const inboxItems = aiInbox.data?.items ?? [];
  const unreadAIInboxCount = aiInbox.data?.unreadCount ?? 0;
  const filteredAIInboxItems = useMemo(
    () => aiInboxFilter === "unread" ? inboxItems.filter(message => !message.read) : inboxItems,
    [inboxItems, aiInboxFilter],
  );
  const notifiedAIMessageIds = useRef(new Set<number>());
  const reconcileCurriculumTasks = trpc.ai.reconcileCurriculumTasks.useMutation({
    onSuccess: async result => {
      if (result.resolvedCount || result.questionsCreated) {
        await Promise.all([
          aiInboxUtils.ai.inbox.invalidate(),
          aiInboxUtils.tasks.list.invalidate(),
          aiInboxUtils.plans.currentDaily.invalidate(),
          aiInboxUtils.dashboard.summary.invalidate(),
        ]);
      }
    },
  });
  const markAIMessageRead = trpc.ai.markInboxMessageRead.useMutation({
    onSuccess: () => void aiInboxUtils.ai.inbox.invalidate(),
  });
  const respondToAIMessage = trpc.ai.respondToInboxMessage.useMutation({
    onSuccess: async () => {
      await Promise.all([
        aiInboxUtils.ai.inbox.invalidate(),
        aiInboxUtils.tasks.list.invalidate(),
        aiInboxUtils.goals.list.invalidate(),
        aiInboxUtils.plans.currentDaily.invalidate(),
        aiInboxUtils.dashboard.summary.invalidate(),
      ]);
    },
    onError: error => toast.error(toUserErrorMessage(error, "تعذّر تسجيل الرد على الرسالة.")),
  });
  const { theme, toggleTheme } = useTheme();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!user) return;
    const sessionKey = String(user.id);
    if (aiReconciliationStartedForSession.has(sessionKey)) return;
    aiReconciliationStartedForSession.add(sessionKey);
    reconcileCurriculumTasks.mutate(undefined, {
      onError: error => {
        aiReconciliationStartedForSession.delete(sessionKey);
        console.warn("[SIE AI] Startup task reconciliation could not finish:", error.message);
      },
    });
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)
      || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    for (const message of aiInbox.data?.items ?? []) {
      if (message.read || notifiedAIMessageIds.current.has(message.id)) continue;
      notifiedAIMessageIds.current.add(message.id);
      new Notification(toSafeDisplayText(message.title, "رسالة من SIE"), {
        body: toSafeDisplayText(message.message, "لديك سؤال يحتاج إلى ردك."),
        tag: "studyflow-ai-" + message.id,
      });
    }
  }, [aiInbox.data?.items]);

  const enableBrowserAINotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast.info("المتصفح الحالي لا يدعم إشعارات النظام. ستظل الرسائل ظاهرة داخل المنصة.");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      toast.success("تم تفعيل إشعارات الرسائل على هذا المتصفح.");
    } else {
      toast.info("لم يتم تفعيل إشعارات النظام. يمكنك متابعة الرسائل من صندوق الرسائل داخل المنصة.");
    }
  };

  useEffect(() => {
    if (isMobileNavOpen) document.body.dataset.studyflowSectionsOpen = "true";
    else delete document.body.dataset.studyflowSectionsOpen;
    return () => { delete document.body.dataset.studyflowSectionsOpen; };
  }, [isMobileNavOpen]);

  useEffect(() => {
    const scope = pageContentRef.current;
    if (!scope || typeof window === "undefined" || !window.matchMedia("(pointer: fine)").matches) return;

    const selector = [
      ".app-card", '[data-slot="card"]', ".sf-stat-card", ".sf-home-study-map",
      ".sf-home-exam-item", ".sf-study-hero", ".sf-study-subject-selector",
      ".sf-study-curriculum-card", ".sf-sp-hero", ".sf-sp-plan-board",
      ".sf-sp-panel", ".sf-exam-mission-scene", ".sf-map-hero",
      ".sf-task-overview", ".sf-session-finish-dialog", ".sf-plan-loading",
    ].join(", ");
    const surfaces = Array.from(scope.querySelectorAll<HTMLElement>(selector));
    surfaces.forEach(surface => { surface.dataset.sfLiquidSurface = "true"; });
    let activeSurface: HTMLElement | null = null;

    const clearSurface = (surface: HTMLElement | null) => {
      if (!surface) return;
      surface.style.setProperty("--sf-glare-opacity", "0");
      surface.style.setProperty("--sf-glare-x", "50%");
      surface.style.setProperty("--sf-glare-y", "50%");
      surface.style.setProperty("--sf-tilt-x", "0deg");
      surface.style.setProperty("--sf-tilt-y", "0deg");
    };

    const handlePointerMove = (event: PointerEvent) => {
      const target = event.target;
      const surface = target instanceof Element
        ? target.closest<HTMLElement>('[data-sf-liquid-surface="true"]')
        : null;
      if (!surface || !scope.contains(surface)) {
        if (activeSurface) clearSurface(activeSurface);
        activeSurface = null;
        return;
      }
      if (activeSurface !== surface) clearSurface(activeSurface);
      activeSurface = surface;
      const rect = surface.getBoundingClientRect();
      const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100));
      const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100));
      surface.style.setProperty("--sf-glare-x", x.toFixed(2) + "%");
      surface.style.setProperty("--sf-glare-y", y.toFixed(2) + "%");
      surface.style.setProperty("--sf-tilt-x", ((50 - y) * 0.044).toFixed(2) + "deg");
      surface.style.setProperty("--sf-tilt-y", ((x - 50) * 0.056).toFixed(2) + "deg");
      surface.style.setProperty("--sf-glare-opacity", "1");
    };

    const handlePointerLeave = () => {
      clearSurface(activeSurface);
      activeSurface = null;
    };

    scope.addEventListener("pointermove", handlePointerMove, { passive: true });
    scope.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      scope.removeEventListener("pointermove", handlePointerMove);
      scope.removeEventListener("pointerleave", handlePointerLeave);
      surfaces.forEach(surface => {
        delete surface.dataset.sfLiquidSurface;
        clearSurface(surface);
      });
    };
  }, [location]);

  useEffect(() => {
    const scope = pageContentRef.current;
    if (!scope) return;

    // Scroll reveals are triggered once per element when the element enters the viewport.
    const selector = [
      ".sf-page > section:not(.sf-map-branches)",
      ".sf-page .app-card",
      ".sf-page .sf-map-branches .sf-map-branch-card",
      ".sf-page [data-scroll-reveal]",
    ].join(", ");
    const candidates = Array.from(scope.querySelectorAll<HTMLElement>(selector));
    const targets = candidates.filter(element => !element.parentElement?.closest(selector));

    if (reduceMotion) {
      gsap.set(targets, { clearProps: "opacity,visibility,transform,filter" });
      return;
    }

    const reveal = (elements: HTMLElement[]) => {
      if (!elements.length) return;
      // Keep route content visible: reveal motion may translate/defocus slightly,
      // but must never set opacity or visibility to zero during navigation.
      gsap.fromTo(
        elements,
        { y: 10, filter: "blur(2px)" },
        {
          y: 0,
          filter: "blur(0px)",
          duration: 0.42,
          stagger: 0.04,
          ease: "power3.out",
          clearProps: "transform,filter",
        },
      );
    };

    if (typeof IntersectionObserver === "undefined") {
      reveal(targets);
      return;
    }

    const observer = new IntersectionObserver(entries => {
      const entering = entries
        .filter(entry => entry.isIntersecting)
        .map(entry => entry.target as HTMLElement);
      entering.forEach(element => observer.unobserve(element));
      reveal(entering);
    }, { threshold: 0.01, rootMargin: "0px 0px -5% 0px" });

    targets.forEach(element => {
      const rect = element.getBoundingClientRect();
      if (rect.top <= window.innerHeight * 0.92 && rect.bottom > 0) {
        reveal([element]);
      } else {
        gsap.set(element, { y: 10, filter: "blur(2px)" });
        observer.observe(element);
      }
    });

    return () => {
      observer.disconnect();
      gsap.killTweensOf(targets);
      gsap.set(targets, { clearProps: "opacity,visibility,transform,filter" });
    };
  }, [location, reduceMotion]);

  useEffect(() => {
    const scope = pageContentRef.current;
    if (!scope) return;

    const formatter = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 0 });
    const tweens = new Map<HTMLElement, gsap.core.Tween>();
    const animateCounter = (element: HTMLElement) => {
      const rawTarget = element.dataset.countUp;
      const target = rawTarget === undefined ? NaN : Number(rawTarget);
      if (!Number.isFinite(target)) return;
      if (element.dataset.countUpCompleted === String(target)) return;
      if (reduceMotion) {
        element.dataset.countUpCompleted = String(target);
        element.dataset.countUpValue = String(target);
        element.textContent = formatter.format(target);
        return;
      }

      tweens.get(element)?.kill();
      const start = element.dataset.countUpCompleted === undefined
        ? 0
        : Number(element.dataset.countUpValue ?? element.dataset.countUpCompleted);
      const state = { value: Number.isFinite(start) ? start : 0 };
      element.dataset.countUpCompleted = String(target);
      if (start === 0 && element.dataset.countUpValue === undefined) element.textContent = formatter.format(0);
      tweens.set(element, gsap.to(state, {
        value: target,
        duration: .92,
        ease: "power3.out",
        onUpdate: () => {
          element.dataset.countUpValue = String(state.value);
          element.textContent = formatter.format(Math.round(state.value));
        },
        onComplete: () => {
          element.dataset.countUpValue = String(target);
          element.textContent = formatter.format(target);
          tweens.delete(element);
        },
      }));
    };

    const scan = (node: Node) => {
      if (node instanceof HTMLElement && node.matches("[data-count-up]")) animateCounter(node);
      if (node instanceof Element) node.querySelectorAll<HTMLElement>("[data-count-up]").forEach(animateCounter);
    };

    scan(scope);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes" && record.target instanceof HTMLElement) {
          animateCounter(record.target);
        }
        record.addedNodes.forEach(scan);
      }
    });
    observer.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-count-up"] });

    return () => {
      observer.disconnect();
      tweens.forEach(tween => tween.kill());
      tweens.clear();
    };
  }, [location, reduceMotion]);

  useEffect(() => {
    if (user && studentProfile.isSuccess && studentProfile.data == null && location !== "/onboarding") {
      setLocation("/onboarding");
    }
  }, [location, setLocation, studentProfile.data, studentProfile.isSuccess, user]);

  if (loading) {
    return (
      <div className="sf-session-check-loading" role="status" aria-label="جارٍ التحقق من الجلسة" aria-busy="true">
        <span />
        <p>جارٍ التحقق من جلسة الدخول</p>
      </div>
    );
  }

  if (!user && authError) return (
    <div className="sf-auth-screen">
      <div className="sf-auth-frame sf-auth-error">
        <div className="sf-auth-logo"><BrandMark className="size-7" /></div>
        <QueryErrorNotice onRetry={() => void refreshAuth()} label="تعذّر التحقق من جلسة الدخول. لم يتم تسجيل خروجك؛ أعد المحاولة." />
      </div>
    </div>
  );

  if (!user) return (
    <div className="sf-login-screen sf-shell-v3">
      <div className="sf-login-marble-backdrop" aria-hidden="true" />
      <div className="sf-login-frame sf-login-frame-v4">
        <section className="sf-login-form-side">
          <div className="sf-login-form-card">
            <div className="sf-login-brand-v4">
              <span className="sf-login-brand-mark-v4"><BrandMark className="size-5" /></span>
              <span><b>SIE</b><small>Student Intelligence Ecosystem</small></span>
            </div>
            <div className="sf-login-form-heading">
              <p className="sf-auth-eyebrow">{authMode === "register" ? "إنشاء حساب جديد" : "الدخول إلى مساحة العمل"}</p>
              <h2>{authMode === "register" ? "ابدأ مساحتك الدراسية" : "أهلًا بعودتك"}</h2>
              <p>{authMode === "register" ? "أنشئ حسابًا مستقلًا لحفظ خطتك وبياناتك وتقدمك." : "سجّل الدخول للوصول إلى مساحتك الدراسية وبياناتك المحفوظة."}</p>
            </div>
            <div className="sf-auth-mode-tabs" role="tablist" aria-label="نوع الدخول">
              <button type="button" role="tab" aria-selected={authMode === "login"} aria-pressed={authMode === "login"} onClick={() => { setAuthMode("login"); setAuthFormError(""); }}>تسجيل الدخول</button>
              <button type="button" role="tab" aria-selected={authMode === "register"} aria-pressed={authMode === "register"} onClick={() => { setAuthMode("register"); setAuthFormError(""); }}>إنشاء حساب</button>
            </div>
            <form onSubmit={(event) => {
              event.preventDefault(); setAuthFormError("");
              if (authMode === "register") {
                if (registerName.trim().length < 2) { setAuthFormError("اكتب اسمك الكامل أولًا."); return; }
                if (!isValidAccountPhone(registerPhone)) { setAuthFormError("أدخل رقم هاتف صحيحًا مع كود الدولة."); return; }
                if (loginPassword.length < 10) { setAuthFormError("كلمة المرور يجب ألا تقل عن 10 أحرف."); return; }
                if (loginPassword !== confirmPassword) { setAuthFormError("كلمتا المرور غير متطابقتين."); return; }
                registerMutation.mutate({ name: registerName.trim(), phone: normalizeAccountPhone(registerPhone), password: loginPassword }); return;
              }
              if (!loginIdentifier.trim()) { setAuthFormError("اكتب رقم الهاتف أو اسم المستخدم."); return; }
              const identifier = isValidAccountPhone(loginIdentifier)
                ? normalizeAccountPhone(loginIdentifier)
                : loginIdentifier.trim();
              loginMutation.mutate({ identifier, password: loginPassword });
            }} className="sf-login-form">
              {authMode === "register" && <>
                <div className="space-y-2">
                  <Label htmlFor="studyflow-register-name">اسمك الكامل</Label>
                  <Input id="studyflow-register-name" name="name" type="text" inputMode="text" value={registerName} onChange={event => setRegisterName(event.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="next" placeholder="اكتب اسمك الكامل" required minLength={2} maxLength={80} className="sf-auth-input" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="studyflow-register-phone">رقم الهاتف</Label>
                  <Input id="studyflow-register-phone" name="tel" value={registerPhone} onChange={event => setRegisterPhone(event.target.value)} autoComplete="tel" inputMode="tel" type="tel" enterKeyHint="next" placeholder="01xxxxxxxxx أو +20xxxxxxxxxx" required className="sf-auth-input" />
                  <p className="text-xs leading-6 text-muted-foreground">سيُحفظ رقمك مع الحساب ويُستخدم تلقائيًا في ملفك الدراسي؛ لن نطلب إدخاله مرة أخرى بعد التسجيل.</p>
                </div>
              </>}
              {authMode === "login" && (
                <div className="space-y-2">
                  <Label htmlFor="studyflow-login-identifier">رقم الهاتف أو اسم المستخدم</Label>
                  <Input id="studyflow-login-identifier" name="username" type="text" inputMode="text"
                    value={loginIdentifier} onChange={event => setLoginIdentifier(event.target.value)}
                    autoComplete="username" autoCapitalize="none" spellCheck={false}
                    placeholder="01xxxxxxxxx أو اسم المستخدم" dir="ltr"
                    required className="sf-auth-input text-left" />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="studyflow-password">كلمة المرور</Label>
                <Input id="studyflow-password" name="password" type="password" value={loginPassword} onChange={event => setLoginPassword(event.target.value)} autoComplete={authMode === "register" ? "new-password" : "current-password"} enterKeyHint={authMode === "register" ? "next" : "go"} placeholder={authMode === "register" ? "10 أحرف على الأقل" : "اكتب كلمة المرور"} required minLength={authMode === "register" ? 10 : 1} className="sf-auth-input" />
              </div>
              {authMode === "register" && <div className="space-y-2">
                <Label htmlFor="studyflow-confirm-password">تأكيد كلمة المرور</Label>
                <Input id="studyflow-confirm-password" name="new-password" type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" enterKeyHint="go" placeholder="أعد كتابة كلمة المرور" required minLength={10} className="sf-auth-input" />
              </div>}
              {(authFormError || (authMode === "register" ? registerMutation.error?.message : loginMutation.error?.message)) && <p role="alert" className="sf-auth-error-message">{authFormError || (authMode === "register" ? registerMutation.error?.message : loginMutation.error?.message)}</p>}
              <Button type="submit" disabled={loginMutation.isPending || registerMutation.isPending} size="lg" className="sf-auth-submit pressable w-full rounded-2xl font-bold">
                {registerMutation.isPending ? "جارٍ إنشاء الحساب..." : loginMutation.isPending ? "جارٍ تسجيل الدخول..." : authMode === "register" ? "إنشاء حساب" : "دخول"}
                <ChevronLeft className="size-4" />
              </Button>
            </form>
            <button type="button" className="sf-auth-mode-switch" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setAuthFormError(""); }}>
              {authMode === "login" ? "ليس لديك حساب؟ أنشئ حسابًا جديدًا" : "لديك حساب بالفعل؟ سجّل الدخول"}
            </button>
            <div className="sf-login-security"><span className="sf-security-mark"><span /></span><p>بيانات حسابك وملفك الدراسي محفوظة بشكل مستقل.</p></div>
          </div>
        </section>
      </div>
    </div>
  );

  const initial = user.name?.trim().charAt(0) || "م";
  const currentPath = location.split("?")[0];
  const isActive = (path: string) => path === "/" ? currentPath === "/" : currentPath === path || currentPath.startsWith(path + "/");
  const navigate = (path: string) => {
    // Keep the current route visible while a destination's lazy chunk suspends.
    startTransition(() => setLocation(path));
    setMobileNavOpen(false);
  };

  const pageKey = (location.split("?")[0].split("/")[1] || "home").replace(/[^a-z0-9-]/gi, "");
  const mobileDockItems = [
    { label: "اليوم", path: "/", icon: LayoutDashboard },
    { label: "المهام", path: "/tasks", icon: CheckSquare2 },
    { label: "المذاكرة", path: "/study", icon: BookOpenText },
    { label: "الخطة", path: "/planner", icon: CalendarRange },
  ];

  const renderNavigation = (mobile = false) => (
    <nav className={cn("sf-nav-list", mobile && "sf-nav-list-mobile")} aria-label="التنقل الرئيسي">
      {navigation.map(group => (
        <section key={group.label} className="sf-nav-group">
          <h2>{group.label}</h2>
          <div className="sf-nav-items">
            {group.items.map(item => {
              const active = isActive(item.path);
              return (
                <motion.button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  aria-current={active ? "page" : undefined}
                  className={cn("sf-nav-item pressable", active && "is-active")}
                  aria-label={item.label}
                  title={item.label}
                  whileHover={{ x: -3 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <item.icon className="sf-nav-icon" color={active ? "#D1B77B" : "#C8BBAF"} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </motion.button>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );

  const account = (
    <div className="sf-account">
      <span className="sf-account-avatar">{initial}</span>
      <div className="sf-account-copy">
        <b>{user.name || "مستخدم التطبيق"}</b>
        <span>مساحتك الشخصية</span>
      </div>
      <Button variant="ghost" size="icon" onClick={() => setShowLogoutConfirm(true)} className="sf-account-logout" aria-label="تسجيل الخروج" title="تسجيل الخروج">
        <LogOut className="size-4" />
      </Button>
    </div>
  );

  return (
    <div className="sf-app-shell sf-shell-v3" data-testid="studyflow-persistent-shell">
      <div className="sf-app-frame" data-page={pageKey}>
        <div className="sf-app-main">
          <a className="sf-skip-link" href="#main-content">تخطي إلى المحتوى الرئيسي</a>
          <motion.header
            className="sf-topbar sf-topbar-editorial"
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 25 }}
          >
            <div className="sf-header-start">
              <button onClick={() => navigate("/")} className="sf-brand" aria-label="العودة إلى لوحة اليوم">
                <span className="sf-brand-mark"><BrandMark className="size-5" /></span>
                <span className="sf-brand-copy"><b>SIE</b><small>منظومة ذكاء الطالب</small></span>
              </button>
              <span className="sf-header-divider" />
              <div className="sf-heading-copy">
                <p className="sf-topbar-kicker">SIE <span>/</span> STUDENT INTELLIGENCE ECOSYSTEM</p>
                <h1>{title}</h1>
                <p className="sf-page-description">{description}</p>
              </div>
            </div>

            <nav className="sf-desktop-dock" aria-label="التنقل السريع">
              {desktopDockItems.map(item => {
                const active = isActive(item.path);
                return (
                  <motion.button
                    key={item.path}
                    type="button"
                    className={cn("sf-dock-item", active && "is-active")}
                    onClick={() => navigate(item.path)}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    whileHover={{ y: -5, scale: 1.05 }}
                    whileTap={{ scale: 0.92 }}
                    transition={{ type: "spring", stiffness: 340, damping: 18 }}
                  >
                    <span className="sf-dock-icon"><item.icon size={18} strokeWidth={1.9} color={active ? "#D1B77B" : "#C8BBAF"} /></span>
                    <span className="sf-dock-tooltip"><b>{item.label}</b><small>{item.group}</small></span>
                    {active && <motion.i layoutId="sf-active-dock" className="sf-dock-active" transition={{ type: "spring", stiffness: 380, damping: 28 }} />}
                  </motion.button>
                );
              })}
            </nav>

            <div className="sf-topbar-actions">
              {action ? <div className="dashboard-header-actions">{action}</div> : null}
              <Button
                type="button"
                variant="outline"
                className="sf-ai-inbox-trigger"
                aria-label={"الرسائل" + (unreadAIInboxCount ? "، " + unreadAIInboxCount + " غير مقروءة" : "")}
                aria-haspopup="dialog"
                aria-expanded={aiInboxOpen}
                aria-controls="sf-ai-inbox-sheet"
                title="افتح الرسائل"
                onClick={() => {
                  setAIInboxFilter("all");
                  setAIInboxOpen(true);
                  void aiInbox.refetch();
                }}
              >
                <span className="sf-ai-inbox-trigger-icon" aria-hidden="true">
                  {unreadAIInboxCount ? <BellRing className="size-[18px]" /> : <Bell className="size-[18px]" />}
                </span>
                <span className="sf-ai-inbox-trigger-label">الرسائل</span>
                {unreadAIInboxCount > 0 && (
                  <span className="sf-ai-inbox-count" aria-label={unreadAIInboxCount + " رسالة غير مقروءة"}>
                    {unreadAIInboxCount > 99 ? "99+" : unreadAIInboxCount}
                  </span>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="sf-sections-trigger hidden md:inline-flex"
                onClick={() => setMobileNavOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isMobileNavOpen}
                aria-label="عرض كل أقسام SIE"
              >
                <Menu className="size-4" />
                <span>كل الأقسام</span>
              </Button>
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
              <button
                type="button"
                className="sf-topbar-avatar"
                onClick={() => navigate("/settings")}
                aria-label="فتح الملف الشخصي"
                title="الملف الشخصي"
              >{initial}</button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="sf-topbar-logout"
                onClick={() => setShowLogoutConfirm(true)}
                aria-label="تسجيل الخروج"
                title="تسجيل الخروج"
              ><LogOut className="size-4" /></Button>
            </div>
          </motion.header>

          <main id="main-content" tabIndex={-1} className={"sf-main sf-main-" + pageKey}>
            <div ref={pageContentRef} className={"sf-page sf-page-" + pageKey} data-page={pageKey}>
              {studentProfile.isError && (
                <QueryErrorNotice onRetry={() => void studentProfile.refetch()} label="تعذّر التحقق من ملفك الدراسي. بياناتك لم تُحذف؛ أعد المحاولة." />
              )}
              {children}
            </div>
          </main>
        </div>
      </div>

      <nav className="sf-mobile-dock" aria-label="التنقل السريع">
        {mobileDockItems.map(item => {
          const active = isActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={active ? "page" : undefined}
              className={cn("sf-mobile-dock-item", active && "is-active")}
            >
              <item.icon className="size-[18px]" color={active ? "#D1B77B" : "#C8BBAF"} strokeWidth={1.9} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button type="button" className="sf-mobile-dock-item" onClick={() => setMobileNavOpen(true)} aria-label="عرض كل الأقسام">
          <Menu className="size-[18px]" />
          <span>الأقسام</span>
        </button>
      </nav>

      <Sheet open={aiInboxOpen} onOpenChange={setAIInboxOpen}>
        <SheetContent
          id="sf-ai-inbox-sheet"
          side="right"
          className="sf-ai-inbox-sheet"
          aria-describedby="sf-ai-inbox-description"
        >
          <SheetHeader className="sf-ai-inbox-header">
            <div className="sf-ai-inbox-heading">
              <span className="sf-ai-inbox-mark"><BrainCircuit className="size-5" /></span>
              <div className="sf-ai-inbox-heading-copy">
                <span className="sf-ai-inbox-kicker">مركز الرسائل</span>
                <SheetTitle>الرسائل</SheetTitle>
                <SheetDescription id="sf-ai-inbox-description">رسائل وتنبيهات وتوصيات قد تحتاج إلى مراجعتك أو قرارك.</SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <section className="sf-ai-inbox-summary" aria-label="ملخص صندوق الرسائل">
            <div className="sf-ai-inbox-summary-copy">
              <span>حالة الصندوق</span>
              <strong>{unreadAIInboxCount > 0 ? "لديك رسائل تحتاج إلى مراجعتك" : "أنت على اطلاع"}</strong>
              <small>{inboxItems.length.toLocaleString("ar-EG")} رسالة محفوظة في حسابك</small>
            </div>
            <span className="sf-ai-inbox-summary-count" aria-label={unreadAIInboxCount + " غير مقروءة"}>
              {unreadAIInboxCount.toLocaleString("ar-EG")}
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
                الكل <span>{inboxItems.length.toLocaleString("ar-EG")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={aiInboxFilter === "unread"}
                className={aiInboxFilter === "unread" ? "is-active" : ""}
                onClick={() => setAIInboxFilter("unread")}
              >
                غير مقروءة <span>{unreadAIInboxCount.toLocaleString("ar-EG")}</span>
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

          <div className="sf-ai-inbox-list" aria-live="polite">
            {aiInbox.isLoading ? (
              <div className="sf-ai-inbox-loading" role="status" aria-label="جارٍ تحميل الرسائل">
                <span /><span /><span />
              </div>
            ) : aiInbox.isError ? (
              <div className="sf-ai-inbox-empty is-error" role="alert">
                <span className="sf-ai-inbox-empty-mark"><Bell className="size-5" /></span>
                <strong>تعذّر تحميل الرسائل</strong>
                <p>تحقق من اتصالك ثم حاول تحديث الصندوق.</p>
                <Button type="button" variant="outline" onClick={() => void aiInbox.refetch()}>إعادة المحاولة</Button>
              </div>
            ) : filteredAIInboxItems.length === 0 ? (
              <div className="sf-ai-inbox-empty">
                <span className="sf-ai-inbox-empty-mark"><BrainCircuit className="size-6" /></span>
                <strong>{aiInboxFilter === "unread" ? "لا توجد رسائل غير مقروءة" : "صندوقك هادئ حاليًا"}</strong>
                <p>{aiInboxFilter === "unread"
                  ? "راجعت كل الرسائل."
                  : "عندما يرصد النظام قرارًا يحتاج مراجعتك أو معلومة ناقصة، ستظهر الرسالة هنا."}</p>
                {aiInboxFilter === "unread" && inboxItems.length > 0 && (
                  <Button type="button" variant="outline" onClick={() => setAIInboxFilter("all")}>عرض كل الرسائل</Button>
                )}
              </div>
            ) : (
              filteredAIInboxItems.map(message => (
                <article
                  key={message.id}
                  className={
                    "sf-ai-inbox-message" +
                    (!message.read ? " is-unread" : "") +
                    (message.answered ? " is-answered" : "")
                  }
                >
                  <div className="sf-ai-inbox-message-top">
                    <span className={"sf-ai-inbox-status" + (!message.read ? " is-new" : message.answered ? " is-answered" : "")}>
                      {message.answered ? "تم الرد" : message.read ? "مقروءة" : "تحتاج ردك"}
                    </span>
                    <time dateTime={new Date(message.createdAt).toISOString()}>
                      {new Intl.DateTimeFormat("ar-EG", {
                        day: "numeric", month: "short", year: "numeric",
                        hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Cairo",
                      }).format(new Date(message.createdAt))}
                    </time>
                  </div>
                  <h3>{toSafeDisplayText(message.title, "رسالة من SIE")}</h3>
                  <p>{toSafeDisplayText(message.message, "التفاصيل غير متاحة حاليًا.")}</p>
                  {(message.actions.length > 0 || !message.read) && (
                    <div className="sf-ai-inbox-actions">
                      {!message.read && (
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
                      )}
                      {!message.answered && message.actions.map(action => (
                        <Button
                          key={action.id}
                          type="button"
                          size="sm"
                          className="sf-ai-inbox-response"
                          variant={action.id === "mark_done" ? "default" : "outline"}
                          disabled={respondToAIMessage.isPending}
                          onClick={() => respondToAIMessage.mutate({
                            messageId: message.id,
                            action: action.id as "mark_done" | "keep_open",
                          })}
                        >
                          {action.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          <footer className="sf-ai-inbox-footer">
            <span className="sf-ai-inbox-footer-mark"><Bell className="size-4" /></span>
            <p>ستجد رسائلك محفوظة هنا. ويمكنك تفعيل إشعارات المتصفح للتنبيه عند وصول رسالة جديدة.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void enableBrowserAINotifications()}>
              تفعيل إشعارات المتصفح
            </Button>
          </footer>
        </SheetContent>
      </Sheet>

      {showLogoutConfirm&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setShowLogoutConfirm(false);}}>
        <section role="alertdialog" aria-modal="true" aria-labelledby="sf-logout-title" className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="eyebrow">الحساب</p><h2 id="sf-logout-title" className="mt-1 text-lg font-bold">تسجيل الخروج</h2></div><Button type="button" variant="ghost" size="icon" onClick={()=>setShowLogoutConfirm(false)} aria-label="إغلاق"><XIcon className="size-4"/></Button></div>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">متأكد إنك عايز تسجل خروج؟ بياناتك وخطتك هتفضل محفوظة، وتقدر ترجع لها لما تسجل الدخول تاني.</p>
          <div className="mt-5 flex gap-2"><Button type="button" variant="outline" className="flex-1 rounded-xl" onClick={()=>setShowLogoutConfirm(false)}>إلغاء</Button><Button type="button" className="flex-1 rounded-xl" onClick={()=>{setShowLogoutConfirm(false);void logout();}}>تأكيد الخروج</Button></div>
        </section>
      </div>}
            <Sheet open={isMobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="bottom" className="sf-mobile-sheet rounded-t-3xl border-x-0 border-b-0 p-0 text-sidebar-foreground">
          <SheetHeader className="sf-mobile-sheet-header">
            <SheetTitle>كل أقسام SIE</SheetTitle>
            <SheetDescription>اختر المساحة التي تريد الانتقال إليها.</SheetDescription>
          </SheetHeader>
          <div className="sf-mobile-sheet-body">
            {renderNavigation(true)}
            {account}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function DashboardLayout(props: DashboardLayoutProps) {
  const registerPage = useContext(PersistentDashboardPageContext);

  useLayoutEffect(() => {
    registerPage?.({
      title: props.title,
      description: props.description,
      action: props.action,
    });
  }, [registerPage, props.title, props.description, props.action]);

  // The page-level wrappers stay source-compatible but no longer create shells
  // or re-run auth/session checks when the route changes.
  if (registerPage) return <>{props.children}</>;

  // Preserve standalone use outside the application-level persistent shell.
  return <DashboardShell {...props} />;
}
