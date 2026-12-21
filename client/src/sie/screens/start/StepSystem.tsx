import React from "react";
import { GRADE_YEARS, SYSTEM_OPTIONS, catalogTracks, requiredElectiveGroups, type StartDraft } from "./flow";
import { g } from "../../copy/gender";
import styles from "./StartFlow.module.css";

export function StepSystem({ draft, patch }: { draft: StartDraft; patch: (next: Partial<StartDraft>) => void }) {
  const tracks = catalogTracks(draft.systemId);

  function chooseSystem(systemId: StartDraft["systemId"]) {
    if (draft.systemId === systemId) return;
    patch({ systemId, trackId: "", trackText: "", electiveChoice: {}, progress: {} });
  }

  return (
    <section className={styles.step} data-entrance="true">
      <p className={styles.kicker}>السؤال الأول</p>
      <h1 className={styles.title}>إنت في نظام إيه؟</h1>
      <p className={styles.sub}>من هنا نعرف المواد والسنة والشعبة اللي هتبني عليها خطتك.</p>

      <div className={styles.section}>
        <span className={styles.label}>النظام الدراسي</span>
        <div className={styles.optionGrid} role="radiogroup" aria-label="النظام الدراسي">
          {SYSTEM_OPTIONS.map((system) => {
            const active = draft.systemId === system.id;
            return (
              <button
                key={system.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={[styles.optionCard, active ? styles.optionCardActive : ""].filter(Boolean).join(" ")}
                onClick={() => chooseSystem(system.id)}
              >
                <span className={styles.optionTitle}>{system.label}</span>
                <span className={styles.optionNote}>{system.note}</span>
                {active && (
                  <span className={styles.optionCheck} aria-hidden="true">
                    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2.5 6.4 5 8.9 9.5 3.6" />
                    </svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.section}>
        <span className={styles.label}>السنة الدراسية</span>
        <div className={styles.chipRow} role="radiogroup" aria-label="السنة الدراسية">
          {GRADE_YEARS.map((year) => {
            const active = draft.gradeYear === year.id;
            return (
              <button
                key={year.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={[styles.chip, active ? styles.chipActive : ""].filter(Boolean).join(" ")}
                onClick={() => patch({ gradeYear: year.id })}
              >
                {active && (
                  <span className={styles.chipCheck} aria-hidden="true">
                    <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M2.5 6.4 5 8.9 9.5 3.6" />
                    </svg>
                  </span>
                )}
                {year.label}
              </button>
            );
          })}
        </div>
      </div>

      {draft.systemId === "OTHER" ? (
        <div className={styles.section}>
          <label className={styles.label} htmlFor="start-track-text">
            الشعبة أو المسار
          </label>
          <input
            id="start-track-text"
            className={styles.input}
            type="text"
            value={draft.trackText}
            placeholder="مثال: علمي علوم"
            onChange={(event) => patch({ trackText: event.target.value })}
          />
          <p className={styles.hint}>في الخطوة الجاية هتكتب موادك بنفسك.</p>
        </div>
      ) : draft.systemId ? (
        <div className={styles.section}>
          <span className={styles.label}>الشعبة</span>
          <div className={styles.optionGrid} role="radiogroup" aria-label="الشعبة">
            {tracks.map((track) => {
              const active = draft.trackId === track.trackId;
              return (
                <button
                  key={track.trackId}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={[styles.optionCard, active ? styles.optionCardActive : ""].filter(Boolean).join(" ")}
                  onClick={() => {
                    /* دوسة تانية على نفس الشعبة مش اختيار جديد: كانت بتمسح مادة
                       التخصص اللي الطالب اختارها من غير ما تقول، وهو بيدوس
                       عليها عشان يتأكد إنها متسجلة. */
                    if (draft.trackId !== track.trackId) {
                      patch({ trackId: track.trackId, electiveChoice: {}, progress: {} });
                    }
                    /* الشعبة اللي ليها مادة تخصص: السؤال بيتفتح تحتها على طول،
                       والطالب بيتودّى عليه — مش يعدّي عليه وهو مش شايفه. */
                    requestAnimationFrame(() => {
                      window.setTimeout(() => {
                        document.getElementById("elective-section")?.scrollIntoView({ block: "center", behavior: "smooth" });
                      }, 60);
                    });
                  }}
                >
                  <span className={styles.optionTitle}>{track.nameAr}</span>
                  {track.note && <span className={styles.optionNote}>{track.note}</span>}
                  {active && (
                    <span className={styles.optionCheck} aria-hidden="true">
                      <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 6.4 5 8.9 9.5 3.6" />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className={styles.hint}>{g("start.system.pick_first")}</p>
      )}

      {/* مادة التخصص بتتسأل هنا، تحت الشعبة اللي طلبتها، مش في خطوة تانية:
          سؤال واحد إجباري على نفس الشاشة، عشان المنهج ما يطلعش ناقص. */}
      {draft.trackId &&
        requiredElectiveGroups(draft).map((group, index) => {
          const chosenId = Object.values(draft.electiveChoice).find((id) => group.some((subject) => subject.id === id)) ?? "";
          return (
            <div className={styles.section} id="elective-section" key={`elective-${index}`}>
              <span className={styles.label}>مادة تخصصك</span>
              <div className={styles.chipRow} role="radiogroup" aria-label="مادة تخصصك">
                {group.map((subject) => {
                  const active = chosenId === subject.id;
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={[styles.chip, active ? styles.chipActive : ""].filter(Boolean).join(" ")}
                      onClick={() => patch({ electiveChoice: { ...draft.electiveChoice, [String(index)]: subject.id } })}
                    >
                      {active && (
                        <span className={styles.chipCheck} aria-hidden="true">
                          <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2.5 6.4 5 8.9 9.5 3.6" />
                          </svg>
                        </span>
                      )}
                      {subject.nameAr}
                    </button>
                  );
                })}
              </div>
              <p className={styles.hint}>الشعبة دي فيها مادة تخصص واحدة — اختارها عشان خطتك تبقى كاملة.</p>
            </div>
          );
        })}
    </section>
  );
}
