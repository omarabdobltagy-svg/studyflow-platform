import React, { useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft } from "lucide-react";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { Button } from "../../primitives";
import { coreApiClient } from "../../core/client";
import { readDraft, saveDraft, type StartDraft } from "../start/flow";
import { StepWhere } from "../start/StepWhere";
import styles from "./ProfileScreen.module.css";

/**
 * «أكمل ملفك» — الفجوات.
 *
 * The onboarding only asks where he stands. Deciding which of those lessons he
 * did not master is a job for later, inside the app, in stages: this screen is
 * that place, and it writes the same model the onboarding started —
 * { lastReachedNodeId, gaps } per branch.
 */
export default function ProfileGapsScreen() {
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState<StartDraft>(() =>
    typeof window === "undefined" ? ({} as StartDraft) : readDraft(),
  );
  const [saving, setSaving] = useState(false);
  const patch = (next: Partial<StartDraft>) => setDraft((current) => ({ ...current, ...next }));

  async function save() {
    setSaving(true);
    try {
      saveDraft(draft);
      await coreApiClient.saveOnboardingDraft(draft as unknown as Record<string, unknown>);
    } catch {
      /* the browser copy still holds it */
    } finally {
      setSaving(false);
      navigate("/horizon");
    }
  }

  return (
    <ScreenFrame accent="none">
      <div className={styles.shell}>
        <header className={styles.topBar}>
          <MehwarLockup size="sm" compactMobile />
          <span className={styles.stepCount}>أكمل ملفك · الفجوات</span>
        </header>
        <main className={styles.body}>
          <StepWhere draft={draft} patch={patch} gapsEnabled />
        </main>
        <footer className={styles.footer}>
          <button type="button" className={styles.skipLink} onClick={() => navigate("/horizon")}>
            بعدين
          </button>
          <Button type="button" variant="editorialCta" onClick={() => void save()} loading={saving} disabled={saving}>
            احفظ الفجوات
            <ArrowLeft size={18} strokeWidth={1.8} />
          </Button>
        </footer>
      </div>
    </ScreenFrame>
  );
}
