import { AppShell } from "../../shell/AppShell";
import { useBootstrap } from "../../core/hooks";
import { CapturedLectures } from "./CapturedLectures";
import styles from "./LecturesScreen.module.css";

/**
 * محاضراتي. Its own surface, and the one the canvas's slot was given: the
 * lectures he actually has from his three platforms, per subject, in the
 * platform's own names and order, apart from the book's lessons.
 */
export function LecturesScreen() {
  const { data: snapshot, isLoading, isError } = useBootstrap();
  const groups = snapshot?.capturedLectures ?? [];

  return (
    <AppShell title="محاضراتي" accent="none" activeRoute="/lectures" snapshot={snapshot}>
      <div className={styles.page}>
        {isLoading ? (
          <p className={styles.note}>بيتحمّل…</p>
        ) : isError ? (
          <p className={styles.note}>مش عارفين نجيب المحاضرات دلوقتي.</p>
        ) : groups.length === 0 ? (
          <p className={styles.note}>لسه مفيش محاضرات متسجّلة من منصاتك.</p>
        ) : (
          <CapturedLectures groups={groups} />
        )}
      </div>
    </AppShell>
  );
}

export default LecturesScreen;
