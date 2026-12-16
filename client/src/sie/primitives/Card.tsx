import React from "react";
import styles from "./Card.module.css";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  lifted?: boolean;
  node?: boolean;
  dashed?: boolean;
  overdue?: boolean;
  children: React.ReactNode;
}

export function Card({
  lifted = false,
  node = false,
  dashed = false,
  overdue = false,
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        styles.card,
        lifted ? styles.lifted : "",
        node ? styles.node : "",
        dashed ? styles.dashed : "",
        overdue ? styles.overdue : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface FolderCardProps extends CardProps {
  tabLabel?: React.ReactNode;
}

export function FolderCard({
  dashed = false,
  tabLabel,
  children,
  className = "",
  ...rest
}: FolderCardProps) {
  return (
    <div className={styles.folderWrap}>
      <div
        className={[styles.folderTab, dashed ? styles.folderTabDashed : ""].filter(Boolean).join(" ")}
        data-meta={tabLabel ? "true" : undefined}
        aria-hidden={tabLabel ? undefined : true}
      >
        {tabLabel}
      </div>
      <Card
        dashed={dashed}
        className={[styles.folderCardBody, className].filter(Boolean).join(" ")}
        {...rest}
      >
        {children}
      </Card>
    </div>
  );
}
