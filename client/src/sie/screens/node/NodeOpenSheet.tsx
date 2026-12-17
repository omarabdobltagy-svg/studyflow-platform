import React, { useState } from "react";
import type { CoreBootstrapSnapshot } from "@core/types";
import { AR, arDigits, formatArabicDateParts } from "../../copy/ar";
import { useSieMetric } from "../../design/metric";
import { showsClock } from "../week/planClock";
import { useCoreActions } from "../../core/hooks";
import {
  Button,
  Card,
  ConfidenceLabel,
  ErrorState,
  Pill,
  ReasonLine,
  Sheet,
} from "../../primitives";

export function NodeOpenSheet({
  nodeId,
  snapshot,
  onClose,
  onOpenWhy,
  onOpenQuestion,
}: {
  nodeId: string | null;
  snapshot: CoreBootstrapSnapshot | undefined;
  onClose: () => void;
  onOpenWhy: (id: string) => void;
  onOpenQuestion: (qId: string) => void;
}) {
  const { completeNode, markMissed } = useCoreActions();
  const { metric } = useSieMetric();
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const node = snapshot?.plan.days
    .flatMap((d) => d.nodes)
    .find((n) => n.id === nodeId);

  const handleDone = async () => {
    if (!node) return;
    setErrMsg(null);
    try {
      await completeNode.mutateAsync({ nodeId: node.id, actualMin: node.estimateMin });
      onClose();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : AR.states.errorTitle);
    }
  };

  const handleNotUnderstood = async () => {
    if (!node) return;
    setErrMsg(null);
    try {
      const res = await markMissed.mutateAsync({ nodeId: node.id, cause: "not_understood" });
      if (res.question) {
        onClose();
        onOpenQuestion(res.question.id);
      } else {
        onClose();
      }
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : AR.states.errorTitle);
    }
  };

  const handleLater = async () => {
    if (!node) return;
    setErrMsg(null);
    try {
      await markMissed.mutateAsync({ nodeId: node.id, cause: "no_time" });
      onClose();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : AR.states.errorTitle);
    }
  };

  return (
    <Sheet
      open={Boolean(nodeId)}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={node ? node.title : AR.nodeOpen.title}
      description={node ? `${node.subjectName} — ${node.estimateMin} ${AR.workflow.minutesFull}` : AR.nodeOpen.openLinkNote}
      accent="signal"
    >
      {!node ? (
        <ErrorState message={AR.states.errorTitle} onRetry={onClose} />
      ) : (
        <>
          {errMsg && <ErrorState message={errMsg} onRetry={() => setErrMsg(null)} />}

          {node.source?.thumbnailUrl && (
            <img
              src={node.source.thumbnailUrl}
              alt={node.source.label}
              loading="lazy"
              style={{ borderRadius: "var(--r-sm)", width: "100%", height: "auto" }}
            />
          )}

          <Card>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)", alignItems: "center", justifyContent: "space-between" }}>
              <Pill variant="strong">{node.subjectName}</Pill>
              <ConfidenceLabel confidence={node.reason.confidence} />
            </div>

            {node.source && (
              <div
                style={{
                  marginTop: "var(--s-3)",
                  paddingTop: "var(--s-3)",
                  borderTop: "1px solid var(--line)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--s-1)",
                }}
              >
                <p className="t-body" style={{ fontWeight: 600 }}>{node.source.label}</p>
                <p className="t-small" style={{ color: "var(--text-muted)" }}>
                  {AR.nodeOpen.teacherLabel}: {node.source.teacherName} · {AR.nodeOpen.platformLabels[node.source.platform]}
                </p>
                {/* What the platform actually said. An opened page is not a
                    watched lecture, so it says opened and shows the date; an
                    unknown state says unknown rather than looking fine. */}
                {node.source.watchState === "completed" && (
                  <p className="t-small" style={{ color: "var(--text-muted)" }}>
                    {AR.nodeOpen.watchLabels.completed}
                  </p>
                )}
                {node.source.watchState === "opened" && (
                  <p className="t-small" style={{ color: "var(--text-muted)" }}>
                    {AR.nodeOpen.watchLabels.opened}
                    {node.source.openedAt ? ` ${formatArabicDateParts(node.source.openedAt).dayMonth}` : ""}
                  </p>
                )}
                {node.source.watchState === "unknown" && (
                  <p className="t-small" style={{ color: "var(--text-muted)" }}>
                    {AR.nodeOpen.watchLabels.unknown}
                  </p>
                )}
                {node.source.minutesKnown === false ? null : (
                  <p className="t-small" style={{ color: "var(--text-muted)" }}>
                    {arDigits(node.source.minutes)} {AR.workflow.minutesFull}
                  </p>
                )}
              </div>
            )}

            <div style={{ marginTop: "var(--s-3)", paddingTop: "var(--s-3)", borderTop: "1px solid var(--line)" }}>
              <ReasonLine
                expanded
                reason={node.reason.text}
                clock={showsClock(metric)}
                onClick={() => onOpenWhy(node.id)}
              />
            </div>

            {node.lessonLabels.length > 0 && (
              <div
                style={{
                  marginTop: "var(--s-3)",
                  paddingTop: "var(--s-3)",
                  borderTop: "1px solid var(--line)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--s-2)",
                }}
              >
                <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                  {AR.nodeOpen.lessonsLabel}
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)" }}>
                  {node.lessonLabels.map((label) => (
                    <Pill key={label}>{label}</Pill>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
            <Button
              variant="primary"
              fullWidth
              loading={completeNode.isPending}
              disabled={node.status === "done"}
              onClick={handleDone}
            >
              {AR.nodeOpen.doneBtn}
            </Button>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--s-2)" }}>
              <Button
                variant="secondary"
                fullWidth
                loading={markMissed.isPending}
                onClick={handleNotUnderstood}
              >
                {AR.nodeOpen.notUnderstoodBtn}
              </Button>
              <Button
                variant="secondary"
                fullWidth
                loading={markMissed.isPending}
                onClick={handleLater}
              >
                {AR.nodeOpen.laterBtn}
              </Button>
            </div>
            <Button variant="quiet" fullWidth onClick={() => onOpenWhy(node.id)}>
              {AR.nodeOpen.whySourceBtn}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
