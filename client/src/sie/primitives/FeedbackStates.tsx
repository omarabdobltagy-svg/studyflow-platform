import React from "react";
import { WifiOff } from "lucide-react";
import { AR } from "../copy/ar";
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
  const timeText = (() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Cairo",
      }).format(new Date(generatedAt));
    } catch {
      return "14:00";
    }
  })();

  return (
    <div className={styles.offlineBanner} role="status">
      <span className="t-meta" data-meta="true">
        {AR.states.offlinePrefix} <span className="num">{timeText}</span>
      </span>
      <WifiOff size={16} strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}
