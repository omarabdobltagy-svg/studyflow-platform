import React from "react";
import type { StartDraft } from "./flow";
import styles from "./StartFlow.module.css";

export function StepIdentity({ draft, patch }: { draft: StartDraft; patch: (next: Partial<StartDraft>) => void }) {
  const duplicateGuardian =
    draft.guardianPhone.trim().length > 0 && draft.guardianPhone.trim() === draft.phone.trim();

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>الخطوة التالتة</p>
      <h1 className={styles.title}>عرّفنا بنفسك</h1>
      <p className={styles.sub}>
        الاسم ورقمك ورقم ولي الأمر بيخلّوا ملفك يبقى ملفك إنت. الإيميل اختياري.
      </p>

      <div className={styles.section}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="start-name">
            الاسم
          </label>
          <input
            id="start-name"
            className={styles.input}
            type="text"
            autoComplete="name"
            value={draft.studentName}
            placeholder="اسمك زي ما تحب يظهر"
            onChange={(event) => patch({ studentName: event.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="start-phone">
            رقم الموبايل
          </label>
          <input
            id="start-phone"
            className={styles.input}
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="tel"
            value={draft.phone}
            placeholder="01XXXXXXXXX"
            onChange={(event) => patch({ phone: event.target.value })}
          />
          <p className={styles.hint}>11 رقم يبدأ بـ 01.</p>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="start-guardian">
            موبايل ولي الأمر
          </label>
          <input
            id="start-guardian"
            className={styles.input}
            type="tel"
            inputMode="tel"
            dir="ltr"
            value={draft.guardianPhone}
            placeholder="01XXXXXXXXX"
            aria-invalid={duplicateGuardian ? true : undefined}
            aria-describedby={duplicateGuardian ? "start-guardian-error" : undefined}
            onChange={(event) => patch({ guardianPhone: event.target.value })}
          />
          {duplicateGuardian ? (
            <p className={styles.fieldError} id="start-guardian-error" role="alert">
              رقم ولي الأمر لازم يكون مختلف عن رقمك.
            </p>
          ) : (
            <p className={styles.hint}>11 رقم يبدأ بـ 01، ومختلف عن رقمك.</p>
          )}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="start-email">
            الإيميل <span className={styles.optional}>اختياري</span>
          </label>
          <input
            id="start-email"
            className={styles.input}
            type="email"
            dir="ltr"
            autoComplete="email"
            value={draft.email}
            placeholder="name@example.com"
            onChange={(event) => patch({ email: event.target.value })}
          />
        </div>
      </div>
    </section>
  );
}
