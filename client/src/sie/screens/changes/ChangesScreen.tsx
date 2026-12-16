import React, { useRef } from "react";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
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

  const changes = snapshot?.changes ?? [];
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
          body={AR.changes.emptyBody}
          actionLabel={AR.nav.workflow}
          onAction={() => setLocation("/")}
        />
      );
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <div className={styles.list}>
          {changes.map((c) => (
            <div key={c.id} className={styles.timelineItem} data-entrance="true">
              <span className={styles.timelineDot} aria-hidden="true" />
              <div className={styles.cardSlot}>
                <ChangeCard
                  change={c}
                  undoLoading={undo.isPending}
                  onUndo={(id) => void undo.mutateAsync(id)}
                />
              </div>
            </div>
          ))}
        </div>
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
