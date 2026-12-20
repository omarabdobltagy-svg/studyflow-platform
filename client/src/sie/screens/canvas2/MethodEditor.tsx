import React from "react";
import { useCoreActions } from "../../core/hooks";
import type { CustomMethodRow } from "../../core/client";
import type { CanvasNode } from "./CanvasBoard";
import styles from "./MethodPicker.module.css";

type DraftStep = { label: string; hint?: string; minutes?: number };

const MAX_STEPS = 4;
const AR = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const num = (value: string | number) => String(value).replace(/[0-9]/g, (d) => AR[Number(d)]);

/**
 * «طريقتك إنت» — تلات مسارات: يكتبها بنفسه، يحكيها بالعامية والمنصة ترتبها،
 * أو بضغطة واحدة من مادته ووقته. الطريقة بتتحفظ على السيرفر على حسابه.
 */
export function MethodEditor({
  node,
  initial,
  onCancel,
  onSaved,
}: {
  node: CanvasNode | null;
  initial?: CustomMethodRow | null;
  onCancel: () => void;
  onSaved: (methodId: string) => void;
}) {
  const { saveCustomMethod, draftMethod } = useCoreActions();
  const subject = node?.subjectName ?? "";
  const minutes = node?.estimateMin ?? 20;
  const [name, setName] = React.useState(initial?.nameAr ?? (subject ? `طريقتي في ${subject}` : "طريقتي"));
  const [steps, setSteps] = React.useState<DraftStep[]>(
    initial?.steps?.length
      ? initial.steps.map((s) => ({ label: s.label, hint: s.hint, minutes: s.minutes }))
      : [{ label: "", hint: "", minutes: 5 }],
  );
  const [description, setDescription] = React.useState("");
  const [note, setNote] = React.useState<string | null>(null);
  const [dragFrom, setDragFrom] = React.useState<number | null>(null);

  const patch = (index: number, next: Partial<DraftStep>) =>
    setSteps((rows) => rows.map((row, i) => (i === index ? { ...row, ...next } : row)));

  const move = (from: number, to: number) =>
    setSteps((rows) => {
      if (to < 0 || to >= rows.length || from === to) return rows;
      const copy = [...rows];
      const [row] = copy.splice(from, 1);
      copy.splice(to, 0, row);
      return copy;
    });

  const filled = steps.filter((step) => step.label.trim().length > 1);

  const save = () => {
    if (filled.length === 0) {
      setNote("اكتب خطوة واحدة على الأقل");
      return;
    }
    saveCustomMethod.mutate(
      {
        id: initial?.id,
        nameAr: name.trim() || "طريقتي",
        steps: filled.map((step) => ({ label: step.label.trim(), hint: step.hint ?? "", minutes: step.minutes ?? 5 })),
        subjectKinds: subject ? [subject] : ["any"],
        nodeKinds: [node?.kind === "review" ? "review" : "lesson"],
      },
      {
        onSuccess: (res) => onSaved(res.methodId),
        onError: () => setNote("محصلش حفظ — جرّب تاني"),
      },
    );
  };

  const useDraft = (kind: "describe" | "oneTap") => {
    if (kind === "describe" && description.trim().length < 3) {
      setNote("احكي إنت بتذاكر إزاي في سطرين");
      return;
    }
    setNote(null);
    draftMethod.mutate(
      {
        descriptionAr: kind === "describe" ? description.trim() : undefined,
        subjectName: subject || undefined,
        minutes,
        nodeKind: node?.kind === "review" ? "review" : "lesson",
      },
      {
        onSuccess: (draft) => {
          setName(draft.nameAr);
          setSteps(draft.steps.map((s) => ({ label: s.label, hint: s.hint ?? "", minutes: s.minutes ?? 5 })));
          setNote(draft.generatedBy === "ai" ? "جاهزة — عدّلها زي ما تحب" : "جهزتلك خطوات من كلامك — عدّلها زي ما تحب");
        },
        onError: () => setNote("محصلش — اكتبها إنت وأنا بحفظها"),
      },
    );
  };

  return (
    <div className={styles.editor} data-method-editor>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>اسم الطريقة</span>
        <input
          className={styles.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="مثلاً: طريقتي في التاريخ"
        />
      </label>

      <div className={styles.paths}>
        <button type="button" className={styles.pathBtn} onClick={() => useDraft("oneTap")} disabled={draftMethod.isPending} data-own-one-tap>
          اعمللي طريقة
        </button>
        <span className={styles.pathHint}>
          {subject ? `من ${subject} والوقت اللي معاك` : "من مادتك والوقت اللي معاك"}
        </span>
      </div>

      <label className={styles.field}>
        <span className={styles.fieldLabel}>أو احكيها بالعامية</span>
        <textarea
          className={styles.textarea}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          placeholder="مثلاً: بقرا الدرس مرة وبعدين بقفل الكتاب وأكتب اللي فاكره وبعدين أرجع أراجع الناقص"
          data-own-describe
        />
      </label>
      <button type="button" className={styles.secondary} onClick={() => useDraft("describe")} disabled={draftMethod.isPending}>
        {draftMethod.isPending ? "بنجهّز…" : "حوّلها لخطوات"}
      </button>

      <div className={styles.stepsHead}>
        <span className={styles.fieldLabel}>خطواتك</span>
        <span className={styles.meta}>{`${num(filled.length)} من ${num(MAX_STEPS)}`}</span>
      </div>
      <ol className={styles.steps} data-own-steps>
        {steps.map((step, index) => (
          <li
            key={index}
            className={styles.stepRow}
            draggable
            onDragStart={() => setDragFrom(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragFrom !== null) move(dragFrom, index);
              setDragFrom(null);
            }}
          >
            <span className={styles.grip} aria-hidden="true">⋮⋮</span>
            <span className={styles.stepNum}>{num(index + 1)}</span>
            <span className={styles.stepFields}>
              <input
                className={styles.input}
                value={step.label}
                onChange={(event) => patch(index, { label: event.target.value })}
                placeholder="الخطوة"
                aria-label={`الخطوة ${index + 1}`}
              />
              <input
                className={styles.inputSmall}
                value={step.hint ?? ""}
                onChange={(event) => patch(index, { hint: event.target.value })}
                placeholder="سطر توضيحي (اختياري)"
              />
            </span>
            <input
              className={styles.minutesInput}
              type="number"
              min={1}
              max={120}
              value={step.minutes ?? 5}
              onChange={(event) => patch(index, { minutes: Number(event.target.value) })}
              aria-label="دقايق"
            />
            <button
              type="button"
              className={styles.remove}
              aria-label="امسح الخطوة"
              onClick={() => setSteps((rows) => (rows.length === 1 ? rows : rows.filter((_, i) => i !== index)))}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      {steps.length < MAX_STEPS ? (
        <button type="button" className={styles.addStep} onClick={() => setSteps((rows) => [...rows, { label: "", hint: "", minutes: 5 }])}>
          + خطوة
        </button>
      ) : null}

      {note ? <p className={styles.note}>{note}</p> : null}

      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={save} disabled={saveCustomMethod.isPending} data-own-save>
          {saveCustomMethod.isPending ? "بنحفظ…" : "احفظ الطريقة"}
        </button>
        <button type="button" className={styles.ghost} onClick={onCancel}>
          رجوع
        </button>
      </div>
    </div>
  );
}

export default MethodEditor;
