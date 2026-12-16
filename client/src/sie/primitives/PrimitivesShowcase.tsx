import React, { useState } from "react";
import { ArrowLeft, Compass } from "lucide-react";
import { AR } from "../copy/ar";
import { ScreenFrame } from "../design/accent";
import {
  BottomBar,
  Button,
  Card,
  ChangeCard,
  ConfidenceLabel,
  Connector,
  DotGrid,
  EmptyState,
  ErrorState,
  FolderCard,
  IconButton,
  OfflineBanner,
  Pill,
  RangeBar,
  ReasonLine,
  Segmented,
  Sheet,
  Skeleton,
  TapNumber,
  Toggle,
  TopBar,
} from "./index";

export function PrimitivesShowcase() {
  const [seg, setSeg] = useState<"time" | "task">("time");
  const [tog, setTog] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <ScreenFrame accent="signal">
      <DotGrid>
        <TopBar title={AR.brand.seedTag} isSeed />
        <main className="container-sie" style={{ paddingBlock: "var(--s-6)", paddingBottom: "var(--s-24)", display: "flex", flexDirection: "column", gap: "var(--s-6)" }}>
          <Card>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-3)", alignItems: "center" }}>
              <Button variant="primary">{AR.workflow.startBtn}</Button>
              <Button variant="primary" loading>{AR.workflow.startBtn}</Button>
              <Button variant="primary" disabled>{AR.workflow.startBtn}</Button>
              <Button variant="secondary">{AR.nodeOpen.notUnderstoodBtn}</Button>
              <Button variant="quiet">{AR.nodeOpen.laterBtn}</Button>
              <IconButton aria-label={AR.workflow.nextNodeAria}>
                <ArrowLeft size={20} strokeWidth={1.5} />
              </IconButton>
              <Toggle checked={tog} onCheckedChange={setTog} ariaLabel={AR.settings.modeHeading} />
            </div>
          </Card>

          <Card lifted node className="glow">
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)", alignItems: "center" }}>
              <Pill variant="strong">{AR.workflow.taskModeHint}</Pill>
              <Pill marker="wine">{AR.workflow.statusOverdue}</Pill>
              <ConfidenceLabel confidence="confirmed" />
              <ConfidenceLabel confidence="probable" />
              <ConfidenceLabel confidence="unconfirmed" />
            </div>
            <ReasonLine reason={AR.interview.editorialCardBody} onClick={() => setSheetOpen(true)} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-4)", alignItems: "center" }}>
              <TapNumber value={75} unit={AR.workflow.minutesFull} size="display" accentColor ariaLabel={AR.workflow.desktopWhyBtn} onClick={() => setSheetOpen(true)} />
              <Segmented
                value={seg}
                onValueChange={setSeg}
                ariaLabel={AR.settings.modeHeading}
                options={[
                  { value: "time", label: AR.settings.modeTime },
                  { value: "task", label: AR.settings.modeTask },
                ]}
              />
            </div>
          </Card>

          <Connector label={`40 ${AR.workflow.minuteUnit}`} />

          <FolderCard>
            <RangeBar
              studentAt={5}
              expected={{ min: 4, max: 6, confidence: "probable" }}
              teachersAt={{ value: 7, sourceLabel: AR.year.sourcePrefix }}
              total={9}
              months={[AR.nav.week, AR.nav.year, AR.nav.more]}
            />
          </FolderCard>

          <ChangeCard
            change={{
              id: "chg_preview",
              at: new Date().toISOString(),
              summary: AR.interview.editorialCardTitle,
              reason: AR.interview.editorialCardBody,
              autonomous: true,
              undoUntil: new Date(Date.now() + 3600000).toISOString(),
            }}
            onAcknowledge={() => {}}
            onUndo={() => {}}
          />

          <OfflineBanner generatedAt={new Date().toISOString()} />
          <EmptyState body={AR.workflow.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setSheetOpen(true)} />
          <ErrorState onRetry={() => {}} />
          <Skeleton variant="workflow" />

          <Sheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title={AR.nodeOpen.title}
            description={AR.nodeOpen.openLinkNote}
            accent="signal"
          >
            <div style={{ display: "flex", alignItems: "center", gap: "var(--s-2)" }}>
              <Compass size={20} strokeWidth={1.5} />
              <span className="t-body">{AR.interview.editorialCardBody}</span>
            </div>
          </Sheet>
        </main>
        <BottomBar active="workflow" onMoreClick={() => setSheetOpen(true)} />
      </DotGrid>
    </ScreenFrame>
  );
}
