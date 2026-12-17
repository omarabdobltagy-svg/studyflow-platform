import React, { useRef } from "react";
import { useLocation } from "wouter";
import { AR, arCount, arDigits } from "../../copy/ar";
import { describeEntry } from "@core/agent";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { ChangeCard, EmptyState, ErrorState, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./ChangesScreen.module.css";

export function ChangesScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { undo } = useCoreActions();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);

  // Newest first by the real instant, never by the printed text.
  const changes = [...(snapshot?.changes ?? [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const agentLog = snapshot?.agentLog ?? [];
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${changes.length}`);

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }
    if (changes.length === 0) {
      return (
        <EmptyState
          title={AR.changes.emptyTitle}
          body={AR.changes.emptyBody}
          actionLabel={AR.nav.workflow}
          onAction={() => setLocation("/")}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        {agentLog.length > 0 && (
          <section className={styles.section} aria-label="سجل الـAgent">
            <p className={styles.sectionHead}>سجل الـAgent</p>
            <ul className={styles.agentList}>
              {agentLog
                .slice()
                .reverse()
                .slice(0, 10)
                .map((entry, index) => (
                  <li key={`${entry.at}_${index}`} className={styles.agentRow}>
                    <span className={styles.agentWhat}>{arDigits(describeEntry(entry))}</span>
                    <span className={styles.agentMove}>
                      {arCount(entry.after.length, { zero: "ولا خطوة", one: "خطوة واحدة", two: "خطوتين", few: "خطوات", many: "خطوة" })} في الخطة
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        )}
        <section className={styles.section}>
          <p className={styles.sectionHead}>{AR.changes.planSection}</p>
          <div className={styles.list}>
            {changes.map((c) => (
              <div key={c.id} className={styles.cardSlot} data-entrance="true">
                <ChangeCard
                  change={c}
                  undoLoading={undo.isPending}
                  onUndo={(id) => void undo.mutateAsync(id)}
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  };

  return (
    <AppShell title={AR.changes.screenTitle} accent="none" activeRoute="/changes" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default ChangesScreen;
