import React from "react";
import { WifiOff } from "lucide-react";
import { AR, formatArabicTimestamp } from "../copy/ar";
import { Button } from "./Button";
import styles from "./FeedbackStates.module.css";

export function EmptyState({
  title = AR.states.emptyTitle,
  body,
  actionLabel,
  onAction,
}: {
  title?: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className={styles.box}>
      <h2 className="t-h2">{title}</h2>
      <p className={`t-body ${styles.msg}`}>{body}</p>
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  message = AR.states.errorTitle,
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.box} role="alert">
      <h2 className="t-h3">{message}</h2>
      <Button variant="secondary" onClick={onRetry}>
        {AR.states.errorRetry}
      </Button>
    </div>
  );
}

export function OfflineBanner({ generatedAt }: { generatedAt: string }) {
  // The line answers two questions: is the app connected, and how old is the
  // plan being read. A stamp that does not parse is dropped rather than
  // replaced with an invented one, and the icon never carries meaning alone.
  const stamp = formatArabicTimestamp(generatedAt);

  return (
    <div className={styles.offlineBanner} role="status" aria-live="polite">
      <WifiOff size={16} strokeWidth={1.6} aria-hidden="true" />
      <span className={styles.offlineText}>
        <span className={styles.offlineTitle}>{AR.states.offlineTitle}</span>
        <span className={styles.offlineDetail}>
          {stamp ? AR.states.offlineDetail(stamp) : AR.states.offlineDetailNoStamp}
        </span>
      </span>
    </div>
  );
}