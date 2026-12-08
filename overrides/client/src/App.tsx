import { useAuth } from "@/_core/hooks/useAuth";
import AuthScreen from "@/components/AuthScreen";
import CanonicalTaskDetailSheet from "@/components/CanonicalTaskDetailSheet";
import { PersistentDashboardShell } from "@/components/DashboardLayout";
import { RouteSkeleton } from "@/components/design-system";
import ErrorBoundary from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ShellProvider } from "@/contexts/ShellContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { Component, lazy, Suspense, type ReactNode } from "react";
import { Route, Switch, Router as WouterRouter } from "wouter";

const WorkspaceInteractionHub = lazy(() => import("@/components/WorkspaceInteractionHub"));
const TeacherClassFollowup = lazy(() => import("@/components/TeacherClassFollowup"));
const AIActivityHistory = lazy(() => import("@/pages/AIActivityHistory"));
const Analytics = lazy(() => import("@/pages/Analytics"));
const Assistant = lazy(() => import("@/pages/Assistant"));
const Books = lazy(() => import("@/pages/Books"));
const Calendar = lazy(() => import("@/pages/Calendar"));
const CurriculumMap = lazy(() => import("@/pages/CurriculumMap"));
const ExamsAndTeachers = lazy(() => import("@/pages/ExamsAndTeachers"));
const GuardianPortal = lazy(() => import("@/pages/GuardianPortal"));
const ImageWorkspace = lazy(() => import("@/pages/ImageWorkspace"));
const IntegrationsHub = lazy(() => import("@/pages/IntegrationsHub"));
const NotificationsCenter = lazy(() => import("@/pages/NotificationsCenter"));
const Goals = lazy(() => import("@/pages/Goals"));
const Home = lazy(() => import("@/pages/Home"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const Planner = lazy(() => import("@/pages/Planner"));
const Routines = lazy(() => import("@/pages/Routines"));
const Settings = lazy(() => import("@/pages/Settings"));
const SQ3R = lazy(() => import("@/pages/SQ3R"));
const Study = lazy(() => import("@/pages/Study"));
const Tasks = lazy(() => import("@/pages/Tasks"));
const YouTubeReviews = lazy(() => import("@/pages/YouTubeReviews"));

type PageRecoveryBoundaryState = { failed: boolean };

class PageRecoveryBoundary extends Component<{ children: ReactNode }, PageRecoveryBoundaryState> {
  state: PageRecoveryBoundaryState = { failed: false };

  static getDerivedStateFromError(): PageRecoveryBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error("[StudyFlow] Page render failed:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="min-h-[60vh] grid place-items-center p-5">
          <section className="sf-card w-full max-w-lg rounded-2xl border border-[var(--sf-gold-border)] p-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-[var(--sf-wine-subtle)] text-[var(--sf-gold)] font-bold">
              !
            </div>
            <h1 className="mt-4 text-lg font-extrabold text-[var(--sf-ink-primary)]">
              حصلت مشكلة أثناء فتح الصفحة
            </h1>
            <p className="mt-2 text-sm leading-7 text-[var(--sf-ink-secondary)]">
              لم نفقد تقدمك المحفوظ. أعد تحميل الصفحة لإعادة تشغيل الجزء الذي تعذّر عرضه.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="sf-btn-gold min-h-11 rounded-xl px-4 text-sm font-bold"
              >
                إعادة تحميل الصفحة
              </button>
              <a
                href="/"
                className="inline-flex min-h-11 items-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-4 text-sm font-semibold text-[var(--sf-ink-primary)]"
              >
                العودة للرئيسية
              </a>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/planner" component={Planner} />
      <Route path="/tasks" component={Tasks} />
      <Route path="/study" component={Study} />
      <Route path="/learning-map" component={CurriculumMap} />
      <Route path="/assistant" component={Assistant} />
      <Route path="/ai-activity" component={AIActivityHistory} />
      <Route path="/calendar" component={Calendar} />
      <Route path="/goals" component={Goals} />
      <Route path="/routines" component={Routines} />
      <Route path="/books/:id" component={Books} />
      <Route path="/books" component={Books} />
      <Route path="/sq3r" component={SQ3R} />
      <Route path="/youtube-reviews" component={YouTubeReviews} />
      <Route path="/reviews" component={YouTubeReviews} />
      <Route path="/analytics" component={Analytics} />
      <Route path="/exams" component={ExamsAndTeachers} />
      <Route path="/images" component={ImageWorkspace} />
      <Route path="/integrations" component={IntegrationsHub} />
      <Route path="/notifications" component={NotificationsCenter} />
      <Route path="/reminders" component={NotificationsCenter} />
      <Route path="/guardian" component={GuardianPortal} />
      <Route path="/onboarding" component={Onboarding} />
      <Route path="/settings/academic" component={() => <Onboarding editMode />} />
      <Route path="/settings" component={Settings} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppSessionGate() {
  const { user, loading, error, refresh } = useAuth();

  if (loading && !user) {
    return (
      <main
        dir="rtl"
        className="flex min-h-dvh items-center justify-center bg-[var(--sf-bg-canvas)] p-4 sm:p-8"
      >
        <div className="w-full max-w-5xl">
          <RouteSkeleton variant="page" cards={3} label="بنجهّز مساحتك الدراسية…" />
        </div>
      </main>
    );
  }

  if (!user) {
    return <AuthScreen authError={error} onRetryAuth={() => void refresh()} />;
  }

  return (
    <ShellProvider insidePersistentShell={true}>
      <PersistentDashboardShell>
        <PageRecoveryBoundary>
          <Suspense fallback={<RouteSkeleton />}>
            <Router />
          </Suspense>
        </PageRecoveryBoundary>
        <CanonicalTaskDetailSheet />
        <Suspense fallback={null}>
          <TeacherClassFollowup />
          <WorkspaceInteractionHub />
        </Suspense>
      </PersistentDashboardShell>
    </ShellProvider>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark" switchable>
        <TooltipProvider>
          <WouterRouter>
            <Toaster />
            <AppSessionGate />
          </WouterRouter>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
