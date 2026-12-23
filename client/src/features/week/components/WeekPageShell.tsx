import React, { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { MessageCircleQuestion } from "lucide-react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { ScreenFrame } from "@/sie/design/accent";
import { useTheme } from "@/sie/theme/ThemeProvider";
import { SpatialGlassShell } from "@/sie/theme/shells/SpatialGlassShell";
import { OfflineBanner } from "@/sie/primitives";
import { isDemoMode } from "@/sie/core/demo";
import { useSieMetric } from "@/sie/design/metric";
import { useSheetParams } from "@/sie/shell/AppShell";
import { MoreSheet, type MoreAction } from "@/sie/shell/MoreSheet";
import { VerifyEmailNotice } from "@/sie/shell/VerifyEmailNotice";
import { NodeOpenSheet } from "@/sie/screens/node/NodeOpenSheet";
import { WhySheet } from "@/sie/screens/why/WhySheet";
import { CoreQuestionSheet } from "@/sie/screens/question/CoreQuestionSheet";
import "../styles/weekTokens.css";
import "../styles/weekMotion.css";
import styles from "./WeekPageShell.module.css";

/**
 * Dedicated shell for `/week`:
 * - Paints the active warm theme tokens (`weekTokens.css`) full-bleed
 * - Reserves measured bottom safe clearance above `CommandDock` (>= 24px visible gap)
 * - Uses 1 column on < 1024px and a disciplined 62% / 38% sticky 2-column grid on >= 1024px
 */
export function WeekPageShell({
  snapshot,
  moreOpen,
  onMoreOpenChange,
  topBar,
  statusBanner,
  nudge,
  mobileHero,
  primaryContent,
  desktopAside,
}: {
  snapshot: CoreBootstrapSnapshot | undefined;
  moreOpen: boolean;
  onMoreOpenChange: (open: boolean) => void;
  topBar: React.ReactNode;
  statusBanner?: React.ReactNode;
  nudge?: React.ReactNode;
  mobileHero?: React.ReactNode;
  primaryContent: React.ReactNode;
  desktopAside?: React.ReactNode;
}) {
  const { themeId } = useTheme();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const { chosen: metricChosen, adopt: adoptMetric } = useSieMetric();
  const shellRef = useRef<HTMLDivElement | null>(null);

  const planMode = snapshot?.plan.mode;
  useEffect(() => {
    if (metricChosen) return;
    if (planMode === "task" || planMode === "time") adoptMetric(planMode);
  }, [metricChosen, planMode, adoptMetric]);

  // Keep root background & dock fade mask synced with the active --week-bg token
  useEffect(() => {
    const root = document.documentElement;
    const prevCanvasGround = root.style.getPropertyValue("--canvas-ground");
    const prevBg = root.style.getPropertyValue("--bg");
    const applyGround = () => {
      const targetEl = shellRef.current ?? root;
      const ground = getComputedStyle(targetEl).getPropertyValue("--week-bg").trim();
      if (ground) {
        root.style.setProperty("--canvas-ground", ground);
        root.style.setProperty("--bg", ground);
      }
    };
    applyGround();

    const observer = new MutationObserver(applyGround);
    observer.observe(root, { attributes: true, attributeFilter: ["data-mode", "data-palette"] });
    return () => {
      observer.disconnect();
      if (prevCanvasGround) root.style.setProperty("--canvas-ground", prevCanvasGround);
      else root.style.removeProperty("--canvas-ground");
      if (prevBg) root.style.setProperty("--bg", prevBg);
      else root.style.removeProperty("--bg");
    };
  }, []);

  // Measure the live CommandDock occupied height from viewport bottom so safe clearance is exact
  useEffect(() => {
    if (typeof document === "undefined" || typeof ResizeObserver === "undefined") return;
    let ro: ResizeObserver | null = null;
    let observed: HTMLElement | null = null;

    const measure = () => {
      const dock = document.querySelector<HTMLElement>('[class*="_dock_"]');
      if (!dock) return false;
      const rect = dock.getBoundingClientRect();
      const occupied = Math.max(Math.round(rect.height), Math.round(window.innerHeight - rect.top));
      if (occupied > 0) {
        document.documentElement.style.setProperty("--dock-clear", `${occupied}px`);
      }
      if (dock !== observed) {
        observed = dock;
        ro?.disconnect();
        ro = new ResizeObserver(measure);
        ro.observe(dock);
      }
      return true;
    };

    const raf = window.requestAnimationFrame(measure);
    let tries = 0;
    const hunt = window.setInterval(() => {
      tries += 1;
      if (measure() || tries > 20) window.clearInterval(hunt);
    }, 350);

    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(hunt);
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, []);

  const pendingQ = snapshot?.pendingQuestion;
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

  const shellContent = (
    <div ref={shellRef} className={styles.shell} data-week-shell="true">
      <main className={styles.main} data-week-main="true">
        {topBar}
        {statusBanner ? statusBanner : snapshot?.plan.lastKnown ? <OfflineBanner generatedAt={snapshot.plan.generatedAt} /> : null}
        {!isDemoMode() ? <VerifyEmailNotice /> : null}
        {mobileHero}
        {nudge}
        <div
          className={styles.layout}
          data-has-aside={desktopAside ? "true" : "false"}
          data-week-layout="true"
        >
          <div className={styles.primaryCol} data-week-col="primary">
            {primaryContent}
          </div>
          {desktopAside ? (
            <aside
              className={styles.asideCol}
              aria-label="ملخص الأسبوع والامتحانات وتفاصيل المهمة"
              data-week-col="aside"
            >
              {desktopAside}
            </aside>
          ) : null}
        </div>
      </main>

      <MoreSheet
        open={moreOpen}
        onOpenChange={onMoreOpenChange}
        activeRoute="/week"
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

  if (themeId === "liquid-zen") {
    return (
      <ScreenFrame accent="signal">
        <SpatialGlassShell
          activeRoute="/week"
          onNavigate={(route) => setLocation(route)}
          onOpenAssistant={() => setLocation("/ai")}
        >
          {shellContent}
        </SpatialGlassShell>
      </ScreenFrame>
    );
  }

  return <ScreenFrame accent="signal">{shellContent}</ScreenFrame>;
}
