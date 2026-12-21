import { arDigits } from "../../copy/ar";
import { g } from "../../copy/gender";
import React, { useEffect, useRef, useState } from "react";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import s from "./DataSurface.module.css";
import type { OnboardingDraft } from "./OnboardingWizard";

type Props = {
  draft: OnboardingDraft;
  patch: (next: Partial<OnboardingDraft>) => void;
  age: number | null;
  years: number[];
  monthOptions: Array<{ value: string; label: string }>;
  dayOptions: Array<{ value: string; label: string }>;
};

/**
 * The بياناتك step as one surface.
 * Everything sits on a single raised tonal layer: no boxes, no borders, no
 * lines between rows. Rows separate by space; focus lifts a row by tone.
 * The date of birth is one element - one band, three columns, one shared
 * read line - not three fields side by side.
 */
export function DataSurface({ draft, patch, age, years, monthOptions, dayOptions }: Props) {
  const [focus, setFocus] = useState<string | null>(null);
  const ageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ageRef.current;
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(el, { y: 6, opacity: 0.5 }, { y: 0, opacity: 1, duration: 0.32, ease: "power2.out" });
  }, [age]);

  const rowClass = (key: string) => [s.row, focus === key ? s.rowFocus : ""].filter(Boolean).join(" ");

  return (
    <div className={s.panel}>
      <label className={rowClass("name")}>
        <span className={s.label}>اسم الطالب</span>
        <input
          className={s.input}
          value={draft.studentName}
          onChange={(event) => patch({ studentName: event.target.value })}
          onFocus={() => setFocus("name")}
          onBlur={() => setFocus(null)}
          placeholder={g("wizard.name_placeholder")}
          autoComplete="name"
        />
      </label>

      <label className={rowClass("phone")}>
        <span className={s.label}>موبايل الطالب</span>
        <input
          className={`${s.input} ${s.inputNum}`}
          value={draft.phone}
          onChange={(event) => patch({ phone: event.target.value.replace(/[^\d]/g, "").slice(0, 11) })}
          onFocus={() => setFocus("phone")}
          onBlur={() => setFocus(null)}
          placeholder="01xxxxxxxxx"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
        />
      </label>

      <label className={rowClass("guardian")}>
        <span className={s.label}>موبايل ولي الأمر</span>
        <input
          className={`${s.input} ${s.inputNum}`}
          value={draft.guardianPhone}
          onChange={(event) => patch({ guardianPhone: event.target.value.replace(/[^\d]/g, "").slice(0, 11) })}
          onFocus={() => setFocus("guardian")}
          onBlur={() => setFocus(null)}
          placeholder="01xxxxxxxxx"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
        />
        <span className={s.hint}>رقم مختلف عن رقمك، بنكلّم ولي الأمر عليه.</span>
      </label>

      <div className={`${s.dob} ${focus === "dob" ? s.dobFocus : ""}`}>
        <div className={s.dobHead}>
          <span className={s.label}>تاريخ الميلاد</span>
          <span className={s.dobValue} dir="rtl" style={{ unicodeBidi: "isolate" }}>
            {draft.birthDay && draft.birthMonth && draft.birthYear
              ? `${draft.birthDay} ${monthOptions.find((m) => m.value === draft.birthMonth)?.label ?? ""} ${draft.birthYear}`
              : "—"}
          </span>
        </div>

        <div
          className={s.band}
          data-empty={draft.birthDay && draft.birthMonth && draft.birthYear ? "false" : "true"}
          onPointerDown={() => setFocus("dob")}
        >
          <span className={s.readLine} aria-hidden="true" />
          <Drum
            label="سنة"
            values={years.map((year) => ({ value: String(year), label: String(year) }))}
            selected={draft.birthYear}
            onSelect={(value) => patch({ birthYear: value })}
          />
          <Drum
            label="شهر"
            values={monthOptions}
            selected={draft.birthMonth}
            onSelect={(value) => patch({ birthMonth: value })}
          />
          <Drum
            label="يوم"
            values={dayOptions}
            selected={draft.birthDay}
            onSelect={(value) => patch({ birthDay: value })}
          />
        </div>

        <p className={s.age} ref={ageRef} aria-live="polite">
          {age === null ? g("wizard.age_hint") : `السن: ${arDigits(age)} سنة`}
        </p>
      </div>
    </div>
  );
}

function Drum({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: Array<{ value: string; label: string }>;
  selected: string;
  onSelect: (value: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const settle = useRef<number | null>(null);
  const programmatic = useRef(false);

  function centerOn(value: string, smooth: boolean) {
    const list = listRef.current;
    if (!list || !value) return;
    const item = list.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (!item) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const delta = itemRect.top + itemRect.height / 2 - (listRect.top + listRect.height / 2);
    const target = list.scrollTop + delta;
    programmatic.current = true;
    if (!smooth || prefersReducedMotion()) {
      list.scrollTop = target;
      programmatic.current = false;
      return;
    }
    gsap.to(list, {
      scrollTop: target,
      duration: 0.34,
      ease: "power3.out",
      onComplete: () => {
        programmatic.current = false;
      },
    });
    window.setTimeout(() => {
      programmatic.current = false;
    }, 520);
  }

  useEffect(() => {
    centerOn(selected, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    centerOn(selected, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  function onScroll() {
    if (programmatic.current) return;
    const list = listRef.current;
    if (!list) return;
    if (settle.current) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      if (programmatic.current) return;
      const items = Array.from(list.querySelectorAll<HTMLElement>("[data-value]"));
      if (!items.length) return;
      const rect = list.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      let best = items[0];
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        const distance = Math.abs(r.top + r.height / 2 - center);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = item;
        }
      }
      const value = best.dataset.value ?? "";
      if (value && value !== selected) onSelect(value);
      else centerOn(selected, true);
    }, 140);
  }

  return (
    <div className={s.drum}>
      <span className={s.drumLabel}>{label}</span>
      {/* Until this column is touched the read position holds a dash, not the
          first item of the list: a real date sitting in the middle of an
          untouched control reads as a value the student already chose. */}
      {!selected && (
        <span className={s.drumDash} aria-hidden="true">
          —
        </span>
      )}
      <div className={s.drumList} ref={listRef} onScroll={onScroll} role="group" aria-label={label}>
        {values.map((entry) => (
          <button
            key={entry.value}
            type="button"
            data-value={entry.value}
            className={[s.drumItem, entry.value === selected ? s.drumItemOn : ""].filter(Boolean).join(" ")}
            onClick={() => onSelect(entry.value)}
            aria-pressed={entry.value === selected}
          >
            {arDigits(entry.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

export default DataSurface;
