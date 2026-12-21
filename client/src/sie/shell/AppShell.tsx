import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR } from "../copy/ar";
import { ScreenFrame, type ScreenAccent } from "../design/accent";
import { useTheme } from "../theme/ThemeProvider";
import { SpatialGlassShell } from "../theme/shells/SpatialGlassShell";
import { type DockNavKey, DotGrid, OfflineBanner } from "../primitives";
import { gsap } from "../motion/motion";
import { prefersReducedMotion } from "../motion/reducedMotion";
import { MehwarLockup } from "../design/MehwarLockup";
import { useSieMetric } from "../design/metric";
import { NodeOpenSheet } from "../screens/node/NodeOpenSheet";
import { CoreQuestionSheet } from "../screens/question/CoreQuestionSheet";
import { WhySheet } from "../screens/why/WhySheet";
import { MessageCircleQuestion, MoreHorizontal } from "lucide-react";
import { isDemoMode } from "../core/demo";
import { MoreSheet, type MoreAction } from "./MoreSheet";
import { VerifyEmailNotice } from "./VerifyEmailNotice";
import styles from "./AppShell.module.css";

export function useSheetParams() {
  const [location, setLocation] = useLocation();
  const searchStr = useSearch();

  const params = useMemo(() => new URLSearchParams(searchStr), [searchStr]);
  const nodeId = params.get("node");
  const whyId = params.get("why");
  const qId = params.get("q");

  const updateParam = (key: "node" | "why" | "q", value: string | null) => {
    const next = new URLSearchParams(window.location.search);
    next.delete("node");
    next.delete("why");
    next.delete("q");
    if (value) next.set(key, value);
    const qs = next.toString();
    const base = location.split("?")[0] || "/";
    setLocation(qs ? `${base}?${qs}` : base);
  };

  return {
    nodeId,
    whyId,
    qId,
    openNode: (id: string) => updateParam("node", id),
    openWhy: (id: string) => updateParam("why", id),
    openQuestion: (id: string) => updateParam("q", id),
    closeAllSheets: () => updateParam("node", null),
  };
}

export function AppShell({
  title,
  accent,
  activeRoute,
  snapshot,
  useDotGrid = false,
  wide = false,
  align,
  children,
}: {
  title: string;
  accent: ScreenAccent;
  activeRoute: "/" | "/week" | "/year" | "/exams" | "/progress" | "/ai" | "/changes" | "/settings" | "/teachers" | "/platforms";
  snapshot: CoreBootstrapSnapshot | undefined;
  useDotGrid?: boolean;
  /** A dashboard screen asks for the full width on big screens. */
  wide?: boolean;
  /** Where a short screen sits in the window: top keeps the header in place. */
  align?: "top" | "center";
  children: React.ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [condensed, setCondensed] = useState(false);
  const { chosen: metricChosen, adopt: adoptMetric } = useSieMetric();
  const [location, setLocation] = useLocation();
  const { themeId } = useTheme();
  const sheets = useSheetParams();
  const headRef = useRef<HTMLElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeRoute]);

  /* كل شاشة ليها شريطها السفلي، و`CommandDock` بيفضل هو اللي بينشر `--dock-h`.
     `/canvas` بترسم شريط تاني (`_dock_`) مش بينشره، فشريط «أكمل ملفك» كان
     بيقيس المسافة من شريط مش موجود ويتقاطع مع اللي قدامه (١٨px عند ٩٠٠) ويغطي
     نص في كارت «نشاط الأسبوع». القياس هنا بيحصل على الشريط الظاهر فعلاً، أياً
     كان تنفيذه، وبيتنشر على `<html>` — متغيّر واحد لكل الشاشات. */
  useEffect(() => {
    if (typeof document === "undefined" || typeof ResizeObserver === "undefined") return;
    let ro: ResizeObserver | null = null;
    let current: HTMLElement | null = null;
    const attach = () => {
      const dock = document.querySelector<HTMLElement>('[class*="_dock_"]');
      if (!dock || dock === current) return;
      current = dock;
      /* المسافة من آخر الشاشة لحد أول الشريط، مش ارتفاع الشريط: عند ٩٠٠ الشريط
         مش ملزوق في الحد (bottom ١١٤٦ من ١١٨٠)، فالحساب بارتفاعه وحده خلّى
         «أكمل ملفك» يتقاطع معاه ١٨px. */
      const publish = () => {
        const rect = dock.getBoundingClientRect();
        const occupied = Math.max(rect.height, Math.round(window.innerHeight - rect.top));
        document.documentElement.style.setProperty("--dock-clear", `${occupied}px`);
      };
      publish();
      ro?.disconnect();
      ro = new ResizeObserver(publish);
      ro.observe(dock);
    };
    /* الشريط مش بيتحرك في الحجم بس — بيثبت في مكانه بعد ما الخطوط والبادج
       يستقروا (اتنين قياس في نفس الصفحة: ٧٦ ارتفاع و١١٠ مسافة). ResizeObserver
       مابيشتغلش على تغيّر الموضع، فبنعيد القياس كام مرة بعد التحميل وعند أي
       تغيير في حجم الشاشة. */
    const settle = () => {
      attach();
      const dock = document.querySelector<HTMLElement>('[class*="_dock_"]');
      if (dock) {
        const rect = dock.getBoundingClientRect();
        const occupied = Math.max(rect.height, Math.round(window.innerHeight - rect.top));
        document.documentElement.style.setProperty("--dock-clear", `${occupied}px`);
      }
    };
    const raf = window.requestAnimationFrame(settle);
    /* الشريط بيترسم بعد ما بيانات الشاشة توصل (٥-٨ ثواني على الشبكة البطيئة)،
       فمحاولة واحدة عند التحميل مش كفاية. بنحاول كل نص ثانية لحد ما نلاقيه،
       وبعد كده بنبطّل — مش بولينج دايم. */
    let tries = 0;
    const hunt = window.setInterval(() => {
      tries += 1;
      settle();
      if (document.querySelector('[class*="_dock_"]') || tries > 24) window.clearInterval(hunt);
    }, 500);
    window.addEventListener("resize", settle);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(hunt);
      window.removeEventListener("resize", settle);
      ro?.disconnect();
    };
  }, [activeRoute, location]);

  // The switch and the plan are one thing. A device that never chose takes the
  // mode of the plan it is reading, so it can never claim to measure progress
  // in a unit the plan was not built in.
  const planMode = snapshot?.plan.mode;
  useEffect(() => {
    if (metricChosen) return;
    if (planMode === "task" || planMode === "time") adoptMetric(planMode);
  }, [metricChosen, planMode, adoptMetric]);

  // The top bar floats: it stays put, and it condenses once the page moves under it.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setCondensed(window.scrollY > 12);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // The title arrives from behind a mask instead of appearing.
  useEffect(() => {
    const head = headRef.current;
    if (!head || prefersReducedMotion()) return;
    const titleEl = head.querySelector<HTMLElement>("[data-page-title]");
    const lockup = head.querySelector<HTMLElement>("[data-page-lockup]");
    const tl = gsap.timeline();
    if (titleEl) {
      tl.fromTo(
        titleEl,
        { y: 22, opacity: 0, clipPath: "inset(0 0 100% 0)" },
        { y: 0, opacity: 1, clipPath: "inset(0 0 0% 0)", duration: 0.55, ease: "power3.out", clearProps: "clipPath,transform" },
      );
    }
    if (lockup) {
      tl.fromTo(lockup, { scale: 0.92, opacity: 0.6 }, { scale: 1, opacity: 1, duration: 0.45, ease: "power2.out" }, 0);
    }
    return () => {
      tl.kill();
    };
  }, [title, activeRoute]);

  // The card carries one action; the rest of the plan lives one tap deeper.
  const pendingQ = snapshot?.pendingQuestion;
  /* A question the product asked and never showed is a dead end: the plan waits
     for an answer nobody can give. On the canvas the sheet opens by itself as
     soon as there is one. */
  const pendingQId = pendingQ?.id ?? null;
  const onCanvas = activeRoute === "/";
  useEffect(() => {
    if (!pendingQId || !onCanvas) return;
    if (new URLSearchParams(window.location.search).get("q") === pendingQId) return;
    sheets.openQuestion(pendingQId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQId, onCanvas]);
  const moreActions: MoreAction[] = pendingQ
    ? [
        {
          key: "ai_question",
          title: "سؤال محتاج إجابة",
          desc: pendingQ.text,
          icon: <MessageCircleQuestion size={21} strokeWidth={1.7} />,
          onSelect: () => sheets.openQuestion(pendingQ.id),
        },
      ]
    : [];

  const moreRoutes = ["/exams", "/changes", "/settings", "/teachers"];
  const moreIsActive = moreRoutes.includes(activeRoute);

  const dockActive: DockNavKey =
    activeRoute === "/"
      ? "canvas"
      : activeRoute === "/week"
        ? "week"
        : activeRoute === "/progress"
          ? "progress"
          : activeRoute === "/teachers"
            ? "teachers"
            : activeRoute === "/settings"
              ? "settings"
              : "more";

  const inner = (
    <div className={styles.shell}>
      <main className={styles.main} data-wide={wide ? "true" : undefined} data-align={align} key={location.split("?")[0]}>
        <header className={styles.pageHead} data-titled={title ? "true" : "false"} data-condensed={condensed ? "true" : "false"} ref={headRef}>
          <div className={styles.bar}>
            <div className={styles.pageHeadTop} data-page-lockup>
              {/* The lockup is the way home. It used to float on the header with
                  nothing to do, which read as a stray icon. */}
              <Link to="/horizon" className={styles.homeBrand} aria-label="مِحور — الصفحة الرئيسية">
                <span className={styles.homeBrandAr}>مِحور</span>
                <span className={styles.homeBrandSign}>MEHWAR</span>
              </Link>
            </div>
          </div>
          {title ? <h1 className="t-h1" data-page-title>{title}</h1> : null}
          {/* A guest is looking at someone else's plan: the screen says so once,
              under the title, on every route. It rides the page instead of
              floating over it, so it never covers a card. */}
          {isDemoMode() ? (
            <p className={styles.demoBadge} role="note">
              حساب تجريبي — البيانات دي مش بتاعتك
            </p>
          ) : null}
        </header>
        {snapshot?.plan.lastKnown && <OfflineBanner generatedAt={snapshot.plan.generatedAt} />}
        {!isDemoMode() ? <VerifyEmailNotice /> : null}
        {children}
      </main>
      <button
        type="button"
        className={styles.moreCorner}
        data-scrolled={condensed ? "true" : "false"}
        onClick={() => setMoreOpen(true)}
        aria-label="المزيد"
      >
        <MoreHorizontal size={18} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        activeRoute={activeRoute}
        actions={moreActions}
      />

      <NodeOpenSheet
        nodeId={sheets.nodeId}
        snapshot={snapshot}
        onClose={sheets.closeAllSheets}
        onOpenWhy={sheets.openWhy}
        onOpenQuestion={sheets.openQuestion}
      />
      <WhySheet whyId={sheets.whyId} snapshot={snapshot} onClose={sheets.closeAllSheets} />
      <CoreQuestionSheet questionId={sheets.qId} snapshot={snapshot} onClose={sheets.closeAllSheets} />
    </div>
  );

  /* في liquid-zen الإطار هو الشيل العائم: نفس الشاشة جوه، إطار تاني بره.
     classic مابيدخلش الشرط ده خالص، فشكله زي ما هو. */
  if (themeId === "liquid-zen") {
    return (
      <ScreenFrame accent={accent}>
        <SpatialGlassShell
          activeRoute={activeRoute}
          onNavigate={(route) => setLocation(route)}
          onOpenAssistant={() => setLocation("/ai")}
        >
          {inner}
        </SpatialGlassShell>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame accent={accent}>
      {useDotGrid ? <DotGrid>{inner}</DotGrid> : inner}
    </ScreenFrame>
  );
}