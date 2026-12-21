import React, { lazy, Suspense } from "react";
import { Redirect, Route, Switch, useLocation, useSearch } from "wouter";
import { Skeleton } from "../primitives";
import { useBootstrap, useViewer } from "../core/hooks";
import { isOpenSession } from "../core/auth";
import { TERMS_VERSION } from "@shared/legal-doc";
import { useTheme } from "../theme/ThemeProvider";
import { consumeProfileReminder } from "../core/profileProgress";
import { ProfileBadge } from "../screens/profile/ProfileBadge";
import { ConnectionError, HomeSkeleton } from "./ConnectionError";
import { loadLastKnownSnapshot } from "../core/client";
import { PlanSkeleton } from "./PlanSkeleton";
import { CommandDock, type DockNavKey } from "../primitives";

/**
 * Lazy route loader that survives a stale cached index.html after a deploy.
 * When a hashed chunk no longer exists (404), reload once with a cache-busting query
 * so the browser fetches the current build instead of showing an error screen.
 *
 * The reload is a request, not a guarantee: a browser can refuse it, a worker can
 * hold the navigation, and a page that never finishes loading a chunk used to wait
 * on a promise that never settles, which is a skeleton with no error and no way
 * out. So the wait has a ceiling: if the page is still here 2.5s later, the error
 * screen with its retry takes over.
 */
const CHUNK_RELOAD_KEY = "sie:chunk-reload";
const CHUNK_RELOAD_AT = "sie:chunk-reload-at";
/* A tab left open across a deploy asks for a chunk that no longer exists. The
   answer is a reload, not an error screen: the student never sees the failure,
   and the counter only exists so a genuinely broken build cannot loop forever. */
const CHUNK_RELOAD_MAX = 3;

function reloadForNewBuild(): boolean {
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_AT) ?? "0");
    const count = now - last < 60_000 ? Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? "0") : 0;
    if (count >= CHUNK_RELOAD_MAX) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(count + 1));
    sessionStorage.setItem(CHUNK_RELOAD_AT, String(now));
  } catch {
    /* storage refused: reload once and let the reload speak for itself */
  }
  const url = new URL(window.location.href);
  url.searchParams.set("v", String(Date.now()));
  window.location.replace(url.toString());
  return true;
}

function lazyScreen<T extends { default: React.ComponentType<any> }>(factory: () => Promise<T>) {
  return lazy(() =>
    factory().then(
      (mod) => {
        try {
          sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          /* storage refused: nothing to clear */
        }
        return mod;
      },
      (error: unknown) => {
        /* The page is already navigating: hold the skeleton, never the error. */
        if (typeof window !== "undefined" && reloadForNewBuild()) {
          return new Promise<T>(() => {});
        }
        try {
          sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          /* nothing to clear */
        }
        throw error;
      },
    ),
  );
}

const WeekScreen = lazyScreen(() => import("../screens/week/WeekScreen"));
const YearScreen = lazyScreen(() => import("../screens/year/YearScreen"));
const ExamsScreen = lazyScreen(() => import("../screens/exams/ExamsScreen"));
const ChangesScreen = lazyScreen(() => import("../screens/changes/ChangesScreen"));
const ProgressScreen = lazyScreen(() => import("../screens/progress/ProgressScreen"));
/* The conversation page: its own screen, its own composer, no dock under it. */
const ChatScreen = lazyScreen(() => import("../screens/chat/ChatScreen"));
const InterviewScreen = lazyScreen(() => import("../screens/interview/InterviewScreen"));
const AccountGateScreen = lazyScreen(() => import("../screens/account/AccountGateScreen"));
/* حذف الحساب على شاشته، مش صف جوه الإعدادات: الإجراء الوحيد اللي مش بيتراجع
   محتاج شرح قبله وقفلين، مكانهش وسط صفوف. */
const DeleteAccountScreen = lazyScreen(() => import("../screens/account/DeleteAccountScreen"));
/* الاسترجاع وتأكيد البريد بيوصلوا من لينك في إيميل، فشاشاتهم بتفتح من غير
   جلسة، وبيتحققوا من التوكن بنفسهم. */
const ForgotPasswordScreen = lazyScreen(() => import("../screens/account/ForgotPasswordScreen"));
/* الشروط والخصوصية: صفحات نص، بتفتح من غير جلسة ومن أي مكان. */
const LegalScreen = lazyScreen(() => import("../screens/legal/LegalScreen"));
/* قايمة الانتظار: نظام مش مخدوم لسه — حساب حقيقي وحالة واضحة. */
const WaitlistScreen = lazyScreen(() => import("../screens/waitlist/WaitlistScreen"));
/* الموافقة على الشروط لحساب موجود: اتعمل قبل ما الموافقة تبقى جزء من التسجيل،
   أو نسخة النص اللي وافق عليها اتغيرت. */
const ConsentGateScreen = lazyScreen(() => import("../screens/account/ConsentGateScreen"));
const ResetPasswordScreen = lazyScreen(() => import("../screens/account/ResetPasswordScreen"));
const VerifyEmailScreen = lazyScreen(() => import("../screens/account/VerifyEmailScreen"));
const StartFlow = lazyScreen(() => import("../screens/start/StartFlow"));
const ChoiceScreen = lazyScreen(() => import("../screens/onboard/ChoiceScreen"));
const CanvasScreen = lazyScreen(() => import("../screens/canvas/CanvasScreen"));
/* /canvas keeps the screen it had before the plan moved to one line, so the
   two can be compared side by side. */
const PlanScreen = lazyScreen(() => import("../screens/week/PlanScreen"));
const NotFoundScreen = lazyScreen(() => import("../screens/notfound/NotFoundScreen"));
const FollowScreen = lazyScreen(() => import("../screens/follow/FollowScreen"));
const OnboardingWizard = lazyScreen(() => import("../screens/onboarding/OnboardingWizard"));
const ProfileScreen = lazyScreen(() => import("../screens/profile/ProfileScreen"));
const ProfileGapsScreen = lazyScreen(() => import("../screens/profile/ProfileGapsScreen"));
const CurriculumScreen = lazyScreen(() => import("../screens/curriculum/CurriculumScreen"));
const SettingsScreen = lazyScreen(() => import("../screens/settings/SettingsScreen"));
const PlatformsScreen = lazyScreen(() => import("../screens/platforms/PlatformsScreen"));
const TeachersScreen = lazyScreen(() => import("../screens/teachers/TeachersScreen"));
const PrimitivesShowcase = import.meta.env.DEV
  ? lazy(() => import("../primitives/PrimitivesShowcase").then((m) => ({ default: m.PrimitivesShowcase })))
  : null;

function RouteFallback() {
  /* على شاشات الخطة بنعرض شكل الخطة نفسها، مش بطاقة عامة: الانتقال من
     الـskeleton للمحتوى يبقى في نفس المكان بدل ما الشكل يتغيّر مرتين. */
  const [location] = useLocation();
  const planRoute = location === "/horizon" || location === "/week" || location === "/";
  if (planRoute) return <PlanSkeleton />;
  return (
    <div className="container-sie">
      <HomeSkeleton />
    </div>
  );
}

/**
 * The planner belongs to an account. A visitor who is not signed in and has not
 * chosen to look around gets the account gate, not a demo of someone else's
 * plan. /welcome, /start and /account stay open so there is somewhere to land.
 *
 * A signed-in student who has not been through the platform step yet lands on it
 * once: connecting the platforms he studies on is part of entering the app, not
 * a setting buried three taps deep.
 */
function RequireAccount({ children }: { children: React.ReactNode }) {
  const { data: viewer, isLoading, isError, error, refetch } = useViewer();
  /* الخطة بتبدأ تتحمّل في نفس لحظة سؤال «مين الطالب» بدل ما تستنى ردّه:
     الطلبان مستقلان، وكان كل صفحة بتدفع مجموعهما (٩٤ + ١٧٥ مللي) بدل
     أطولهم. react-query بيوحّد الطلب مع طلب الشاشة اللي جوه. */
  useBootstrap();
  const [location] = useLocation();
  /* آخر نسخة محفوظة على الجهاز: بتمنع شاشة خطأ كاملة على أبليكيشن دراسة. */
  const cachedPlan = React.useMemo(() => loadLastKnownSnapshot(), []);
  /* الشاشات اللي بتفتح من غير جلسة: البوابة، وبداية الإعداد، والترحيب،
     والشاشتين اللي بيوصلوا من لينك في إيميل (استرجاع كلمة السر وتأكيد
     البريد). دول بالظبط اللي بيدخلهم طالب مش قادر يدخل حسابه.
     وكمان الشروط وسياسة الخصوصية وقايمة الانتظار: المستندين دول بيتوافق
     عليهم من غير تسجيل دخول، فمايصحّش إن اللينك بتاعهم يرجّع لواحد مش مسجّل
     على شاشة الترحيب — ده إقرار على حاجة مش مقروءة. */
  const openRoutes = [
    "/account",
    "/account/forgot",
    "/start",
    "/reset-password",
    "/verify-email",
    "/terms",
    "/privacy",
    "/waitlist",
    "/login",
  ];
  const isOpen = openRoutes.includes(location) || location.startsWith("/welcome");
  if (isOpen) return <>{children}</>;
  if (isLoading) return <RouteFallback />;
  /* لو فيه خطة محفوظة على الجهاز، الطالب بيشوف شغله مش شاشة خطأ: شريط صغير
     «بنجدد…» فوق، والشاشة بتكمل من آخر نسخة. */
  /* الزائر مش بيدخل شاشة الخطة أصلاً: أول بيكسل بيشوفه لازم يبقى الترحيب.
     كان الترتيب بيحط شاشة «في مشكلة عندنا إحنا» قبل الفحص ده، فأول فتح من
     غير حساب — لو النداء اتأخر أو فشل — بيقول للطالب إن المنتج بايظ. */
  if (!isOpenSession(viewer)) return <Redirect to="/welcome" />;
  if (isError && !cachedPlan)
    return (
      <ConnectionError
        onRetry={() => void refetch()}
        detail={error instanceof Error ? error.message.split("|")[1] ?? null : null}
      />
    );
  /* No account, no gate: a visitor who was never here is sent to the welcome
     screen, not to a sign-in form he has no reason to want yet. */
  /* الموافقة على الشروط بتتسجل على الحساب. الحساب اللي موافقته مش مسجلة (اتعمل
     قبل ما الموافقة تبقى جزء من التسجيل، أو نسخة النص اللي وافق عليها اتغيرت)
     بيسأل مرة واحدة، وبعدها بيدخل عادي. الحساب اللي على جهازه بس ما بيسألش: مفيش
     سيرفر يكتب الموافقة فيه، والسؤال كان هيبقى حبر على ورق. */
  const termsOnFile = viewer?.termsVersion ?? null;
  const consentPending = Boolean(viewer?.authenticated && viewer.mode === "server" && termsOnFile !== TERMS_VERSION);
  if (consentPending) {
    if (location !== "/consent") return <Redirect to="/consent" />;
  } else if (location === "/consent") {
    /* خلص: مفيش حاجة توقف هنا. */
    return <Redirect to="/horizon" />;
  }
  /* The profile step is offered once after signing in. Skipping it does not
     lock anything; it is reminded once on a later visit, then left alone. */
  if (viewer?.authenticated && !consentPending && consumeProfileReminder()) return <Redirect to="/profile" />;
  /* نظام لسه مش مفتوح: الحساب بيقف على شاشة القايمة بدل خطة مبنية لنظام تاني
     (البكالوريا). بياناته وشاشته الشخصية لسه بيوصلهم. */
  if (
    viewer?.waitlistTrack &&
    location !== "/waitlist" &&
    location !== "/profile" &&
    location !== "/profile/gaps"
  ) {
    return <Redirect to="/waitlist" />;
  }
  /* Signing in lands on the screen itself. The platform step used to interrupt
     here, so every session opened on a setup page before the student saw
     anything; connecting a platform is offered from settings instead. */
  return (
    <>
      {isError && cachedPlan ? (
        <div
          data-offline-bar
          style={{
            position: "fixed",
            insetInline: 0,
            top: 0,
            zIndex: 60,
            padding: "6px 12px",
            textAlign: "center",
            fontSize: 12,
            fontWeight: 700,
            color: "#ffd2b8",
            background: "rgba(230, 85, 24, 0.16)",
            borderBottom: "1px solid rgba(230, 85, 24, 0.35)",
            backdropFilter: "blur(8px)",
          }}
        >
          بنجدد… بنعرض آخر نسخة محفوظة على جهازك
        </div>
      ) : null}
      {children}
    </>
  );
}

/**
 * The dock is mounted here, not inside a shell: the canvas screen is its own
 * full-bleed page with no AppShell, and it is the home destination. One dock for
 * every screen, whichever shell that screen brings with it.
 */
function DockLayer() {
  const [location] = useLocation();
  const path = location.split("?")[0];
  const { themeId } = useTheme();
  /* The calendar item is named by the view, not by the route: a screen whose
     title says «اليوم» cannot have a dock that says «الأسبوع» is active. */
  const search = useSearch();
  const view = new URLSearchParams(search).get("view");
  const calendarLabel = path === "/week" ? (view === "month" ? "الشهر" : "الأسبوع") : undefined;
  /* في liquid-zen الدوك جزء من الشيل العائم، فالدوك القديم مابيرسمش خالص.
     الشرط بعد كل الـhooks، مش قبلهم. */
  if (themeId === "liquid-zen") return null;
  /* The board owns the whole window: it is a canvas, not a page with a dock
     under it. Its own controls sit on the canvas. */
  /* «المساعد» بياخد الشاشة كلها: الكومبوزر تحت، والدوك مشترك معاه على نفس
     الحتة. */
  const hidden = ["/account", "/start", "/welcome", "/onboarding", "/profile", "/profile/gaps", "/platforms", "/curriculum", "/", "/ai", "/terms", "/privacy", "/waitlist", "/consent", "/login"];
  if (hidden.includes(path)) return null;
  const active: DockNavKey =
    path === "/week"
      ? "week"
      : path === "/progress"
        ? "progress"
        : path === "/teachers"
          ? "teachers"
          : path === "/settings"
            ? "settings"
            : path === "/" || path === "/horizon"
              ? "canvas"
              : "more";
  return (
    <>
      {/* The profile is never a wall, but it is never silent either: while it is
          incomplete this notice sits on the app and leads to the missing step. */}
      {/* The canvas has its own column of numbers on the right; the badge used to
          float on top of the coverage card there. It keeps to the other screens. */}
      {path === "/horizon" || path === "/" ? null : <ProfileBadge />}
      <CommandDock active={active} calendarLabel={calendarLabel} />
    </>
  );
}

export function SieRoutes() {
  return (
    <RequireAccount>
      <Suspense fallback={<RouteFallback />}>
        <Switch>
        {/* «المحور» is the plan and it is the home screen: the canvas was a
            second home reachable only from the logo, so it goes. */}
        <Route path="/"><Redirect to="/horizon" /></Route>
        <Route path="/pipeline"><Redirect to="/horizon" /></Route>
        <Route path="/plan"><Redirect to="/horizon" /></Route>
        <Route path="/week" component={WeekScreen} />
        <Route path="/year" component={YearScreen} />
        <Route path="/exams" component={ExamsScreen} />
        <Route path="/changes" component={ChangesScreen} />
        <Route path="/progress" component={ProgressScreen} />
        {/* One page for progress: the reading is a section inside «التقدّم»,
            so a link to the old page lands there instead of on a second one. */}
        {/* «المساعد»: صفحة الكلام مع الـAI. كانت بتحوّل على «التقدّم»، وبقت
            شاشتها هي. الراوت نفسه موجود في SPA_ROUTES في الـworker. */}
        <Route path="/ai" component={ChatScreen} />
        <Route path="/waitlist" component={WaitlistScreen} />
        <Route path="/consent" component={ConsentGateScreen} />
        <Route path="/terms" component={() => <LegalScreen kind="terms" />} />
        <Route path="/privacy" component={() => <LegalScreen kind="privacy" />} />
        <Route path="/welcome" component={ChoiceScreen} />
        <Route path="/curriculum" component={CurriculumScreen} />
        {/* The deep setup: teacher and lecture times per subject. Reached from
            the profile step and from settings, so it is a step of the same
            journey, not a second onboarding nobody lands on. */}
        <Route path="/onboarding" component={OnboardingWizard} />
        <Route path="/profile" component={ProfileScreen} />
        <Route path="/profile/gaps" component={ProfileGapsScreen} />
        <Route path="/start" component={StartFlow} />
        {/* The old artboard was a second canvas reachable only by URL, and it
            looked nothing like the product. One canvas: the plan.
            لكن الشاشة نفسها (لوحة الطريقة والخطوات) كانت مقطوعة من الراوتر
            بـ`Redirect` ثابت: الكومبوننت موجود ومحمّل ومحدش بيشوفه. */}
        {/* الشاشة نفسها جاهزة، بس نص الخطوة فيها بيركب على الصفوف اللي تحته
            (التايم لاين بارتفاع ثابت). الراوتر بيفضل مقفول لحد ما الارتفاع
            يتحوّل لحسب المحتوى. */}
        <Route path="/canvas" component={CanvasScreen} />
        {/* The term map: the plan laid on real dates. Reached from the week
            screen by a link, not from the dock, because the dock is his. */}
        {/* The plan as a map: steps as cards, the order drawn between them. The
            dated term map it replaced is kept in TermMap.tsx. */}
        <Route path="/horizon" component={PlanScreen} />
        <Route path="/follow" component={FollowScreen} />
        <Route path="/account" component={AccountGateScreen} />
        {/* الدخول اسمه عند الناس «login»، والشاشة الحقيقية اسمها «الحساب».
            الراوت ده بيوصّل للشاشة نفسها بدل 404 على عنوان محدش يعرف غيره. */}
        <Route path="/login">
          <Redirect to="/account" />
        </Route>
        <Route path="/account/delete" component={DeleteAccountScreen} />
        <Route path="/account/forgot" component={ForgotPasswordScreen} />
        {/* The two the email opens: reachable while signed out, because a
            student who cannot get in is exactly who needs them. */}
        <Route path="/reset-password" component={ResetPasswordScreen} />
        <Route path="/verify-email" component={VerifyEmailScreen} />
        <Route path="/platforms" component={PlatformsScreen} />
        <Route path="/settings" component={SettingsScreen} />
        <Route path="/teachers" component={TeachersScreen} />
        {import.meta.env.DEV && PrimitivesShowcase && (
          <Route path="/__primitives" component={PrimitivesShowcase} />
        )}
          <Route component={NotFoundScreen} />
        </Switch>
        <DockLayer />
      </Suspense>
    </RequireAccount>
  );
}