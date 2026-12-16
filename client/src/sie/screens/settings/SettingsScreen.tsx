import React, { useRef, useState } from "react";
import type { CapOption, CoreBootstrapSnapshot, PlanMode, StudyWindow } from "@core/types";
import { useLocation } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useSieTheme, type SieTheme } from "../../design/theme";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import {
  Button,
  Card,
  ChangeCard,
  EmptyState,
  ErrorState,
  Pill,
  Segmented,
  Sheet,
  Skeleton,
} from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./SettingsScreen.module.css";

type CapChoice = "30" | "45" | "60" | "variable";

export function SettingsScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { updateSettings, undo, clearMemoryItem } = useCoreActions();
  const { theme, setTheme } = useSieTheme();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);

  const [lastChange, setLastChange] = useState<CoreBootstrapSnapshot["changes"][number] | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-settings`);

  const handleModeChange = async (mode: PlanMode) => {
    const res = await updateSettings.mutateAsync({ mode });
    if (res.change) setLastChange(res.change);
  };

  const handleCapChange = async (raw: CapChoice) => {
    const capMin: CapOption = raw === "variable" ? "variable" : (Number(raw) as 30 | 45 | 60);
    const res = await updateSettings.mutateAsync({ capMin });
    if (res.change) setLastChange(res.change);
  };

  const handleWindowChange = async (studyWindow: StudyWindow) => {
    const res = await updateSettings.mutateAsync({ studyWindow });
    if (res.change) setLastChange(res.change);
  };

  const handleTeacherChange = async (subjectId: string, teacherName: string) => {
    const res = await updateSettings.mutateAsync({ teacherChoice: { subjectId, teacherName } });
    if (res.change) setLastChange(res.change);
  };

  const confirmDelete = async () => {
    if (!confirmDeleteId) return;
    await clearMemoryItem.mutateAsync(confirmDeleteId);
    setConfirmDeleteId(null);
  };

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

    const s = snapshot.settings;
    const capVal: CapChoice = s.capMin === "variable" ? "variable" : (`${s.capMin}` as CapChoice);

    return (
      <div ref={rootRef} className={styles.stack}>
        {lastChange && (
          <div data-entrance="true">
            <ChangeCard
              change={lastChange}
              clock={s.mode !== "task"}
              undoLoading={undo.isPending}
              onAcknowledge={() => setLastChange(null)}
              onUndo={async (id) => {
                await undo.mutateAsync(id);
                setLastChange(null);
              }}
            />
          </div>
        )}

        <div className={styles.prefsGrid}>
          <div data-entrance="true">
            <Card className={styles.sectionCard}>
              <div className={styles.prefControlRow}>
                <h2 className="t-h3">{AR.settings.modeHeading}</h2>
                <Segmented<PlanMode>
                  value={s.mode}
                  onValueChange={(v) => void handleModeChange(v)}
                  ariaLabel={AR.settings.modeHeading}
                  options={[
                    { value: "time", label: AR.settings.modeTime },
                    { value: "task", label: AR.settings.modeTask },
                  ]}
                />
              </div>
              <p className="t-small" style={{ color: "var(--text-muted)" }}>
                {s.mode === "time" ? AR.settings.modeTimeDesc : AR.settings.modeTaskDesc}
              </p>
            </Card>
          </div>

          <div data-entrance="true">
            <Card className={styles.sectionCard}>
              <div className={styles.prefControlRow}>
                <h2 className="t-h3">{AR.settings.capHeading}</h2>
                <Segmented<CapChoice>
                  value={capVal}
                  onValueChange={(v) => void handleCapChange(v)}
                  ariaLabel={AR.settings.capHeading}
                  options={[
                    { value: "30", label: AR.settings.capOptions["30"] },
                    { value: "45", label: AR.settings.capOptions["45"] },
                    { value: "60", label: AR.settings.capOptions["60"] },
                    { value: "variable", label: AR.settings.capOptions.variable },
                  ]}
                />
              </div>
            </Card>
          </div>

          <div data-entrance="true">
            <Card className={styles.sectionCard}>
              <div className={styles.prefControlRow}>
                <h2 className="t-h3">{AR.settings.windowHeading}</h2>
                <Segmented<StudyWindow>
                  value={s.studyWindow}
                  onValueChange={(v) => void handleWindowChange(v)}
                  ariaLabel={AR.settings.windowHeading}
                  options={[
                    { value: "morning", label: AR.settings.windowOptions.morning },
                    { value: "afternoon", label: AR.settings.windowOptions.afternoon },
                    { value: "night", label: AR.settings.windowOptions.night },
                  ]}
                />
              </div>
            </Card>
          </div>

          <div data-entrance="true">
            <Card className={styles.sectionCard}>
              <div className={styles.prefControlRow}>
                <h2 className="t-h3">{AR.settings.themeHeading}</h2>
                <Segmented<SieTheme>
                  value={theme}
                  onValueChange={setTheme}
                  ariaLabel={AR.settings.themeHeading}
                  options={[
                    { value: "dark", label: AR.settings.themeDark },
                    { value: "light", label: AR.settings.themeLight },
                  ]}
                />
              </div>
            </Card>
          </div>
        </div>

        <div data-entrance="true">
          <Card className={styles.sectionCard}>
            <h2 className="t-h3">{AR.settings.teachersHeading}</h2>
            <div>
              {s.teachers.map((t) => (
                <div key={t.subjectId} className={styles.teacherRow}>
                  <span className="t-body" style={{ fontWeight: 500 }}>
                    {t.subjectName}
                  </span>
                  {t.availableTeachers.length > 1 ? (
                    <Segmented<string>
                      value={t.teacherName}
                      onValueChange={(name) => void handleTeacherChange(t.subjectId, name)}
                      ariaLabel={`${AR.settings.teachersHeading}: ${t.subjectName}`}
                      options={t.availableTeachers.map((name) => ({ value: name, label: name }))}
                    />
                  ) : (
                    <Pill variant="strong">{t.teacherName}</Pill>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div data-entrance="true">
          <Card className={styles.sectionCard}>
            <h2 className="t-h3">{AR.settings.memoryHeading}</h2>
            {s.memory.length === 0 ? (
              <EmptyState body={AR.settings.memoryEmpty} />
            ) : (
              <div className={styles.memoryList}>
                {s.memory.map((mem) => (
                  <div key={mem.id} className={styles.memoryRow}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-1)" }}>
                      <span className="t-body" style={{ fontWeight: 500 }}>
                        {mem.label}: {mem.valueSummary}
                      </span>
                      {mem.expiresIn && (
                        <span className="t-meta" data-meta="true" style={{ color: "var(--text-muted)" }}>
                          {mem.expiresIn}
                        </span>
                      )}
                    </div>
                    {mem.deletable && (
                      <Button variant="secondary" onClick={() => setConfirmDeleteId(mem.id)}>
                        {AR.settings.memoryDelete}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div data-entrance="true">
          <Button variant="secondary" fullWidth onClick={() => setLocation("/welcome")}>
            {AR.settings.restartInterviewBtn}
          </Button>
        </div>

        <Sheet
          open={Boolean(confirmDeleteId)}
          onOpenChange={(o) => {
            if (!o) setConfirmDeleteId(null);
          }}
          title={AR.settings.memoryConfirmTitle}
          description={AR.settings.memoryConfirmDesc}
          accent="none"
        >
          <p className="t-body" style={{ color: "var(--text-muted)" }}>
            {AR.settings.memoryConfirmDesc}
          </p>
          <div className={styles.confirmActions}>
            <Button variant="primary" loading={clearMemoryItem.isPending} onClick={() => void confirmDelete()}>
              {AR.settings.memoryConfirmBtn}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDeleteId(null)}>
              {AR.settings.memoryCancelBtn}
            </Button>
          </div>
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title={AR.settings.screenTitle} accent="none" activeRoute="/settings" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}
export default SettingsScreen;
