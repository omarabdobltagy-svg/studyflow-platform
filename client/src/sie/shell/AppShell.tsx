import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR } from "../copy/ar";
import { ScreenFrame, type ScreenAccent } from "../design/accent";
import { BottomBar, type BottomNavKey, DotGrid, OfflineBanner, TopBar } from "../primitives";
import { NodeOpenSheet } from "../screens/node/NodeOpenSheet";
import { CoreQuestionSheet } from "../screens/question/CoreQuestionSheet";
import { WhySheet } from "../screens/why/WhySheet";
import { MoreSheet } from "./MoreSheet";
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
  children,
}: {
  title: string;
  accent: ScreenAccent;
  activeRoute: "/" | "/week" | "/year" | "/exams" | "/progress" | "/changes" | "/settings";
  snapshot: CoreBootstrapSnapshot | undefined;
  useDotGrid?: boolean;
  children: React.ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [location] = useLocation();
  const sheets = useSheetParams();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeRoute]);

  const moreRoutes = ["/exams", "/changes", "/settings"];
  const moreIsActive = moreRoutes.includes(activeRoute);

  const bottomNavActive: BottomNavKey =
    activeRoute === "/"
      ? "workflow"
      : activeRoute === "/week"
        ? "week"
        : activeRoute === "/year"
          ? "year"
          : activeRoute === "/progress"
            ? "progress"
            : "more";

  const desktopTabs = [
    { href: "/", label: AR.nav.workflow, active: activeRoute === "/" },
    { href: "/week", label: AR.nav.week, active: activeRoute === "/week" },
    { href: "/year", label: AR.nav.year, active: activeRoute === "/year" },
    { href: "/progress", label: AR.nav.progress, active: activeRoute === "/progress" },
  ];

  const inner = (
    <div className={styles.shell}>
      <TopBar
        title={title}
        isSeed={Boolean(snapshot?.isSeed)}
        desktopTabs={desktopTabs}
        moreActive={moreIsActive}
        onMoreClick={() => setMoreOpen(true)}
      />
      <main className={styles.main} key={location.split("?")[0]}>
        {snapshot?.plan.lastKnown && <OfflineBanner generatedAt={snapshot.plan.generatedAt} />}
        {children}
      </main>
      <BottomBar active={bottomNavActive} onMoreClick={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} activeRoute={activeRoute} />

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

  return (
    <ScreenFrame accent={accent}>
      {useDotGrid ? <DotGrid>{inner}</DotGrid> : inner}
    </ScreenFrame>
  );
}