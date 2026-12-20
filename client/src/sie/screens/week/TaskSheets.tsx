import React, { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { formatArabicDateParts, arTitle } from "../../copy/ar";
import { num } from "../../copy/format";
import { Button, Segmented, Sheet } from "../../primitives";
import { SubjectMark } from "../../design/SubjectMark";
import styles from "./TaskSheets.module.css";

/** The four subjects a free task can belong to, in the words the plan uses. */
const FREE_SUBJECTS = [
  { id: "ARB_G2_BAC", label: "عربي" },
  { id: "ENG1_G2_BAC", label: "إنجليزي" },
  { id: "HIS_G2_BAC", label: "تاريخ" },
  { id: "PROG_AI_G2_BAC", label: "برمجة" },
] as const;

const MINUTES = [30, 45, 60, 90] as const;

export interface LessonPick {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  minutes: number;
}

/** A day the plan actually has: a task on a day the plan does not hold has nowhere to show. */
export interface DayOption {
  date: string;
  label: string;
  isToday: boolean;
}

function dayLabel(iso: string, todayIso: string): string {
  const parts = formatArabicDateParts(iso);
  return iso === todayIso ? `النهاردة · ${parts.full}` : parts.full;
}

export function AddTaskSheet({
  open,
  onOpenChange,
  lessons,
  days,
  todayIso,
  busy,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The lectures he has not covered yet, already grouped by subject on the way in. */
  lessons: LessonPick[];
  /** The plan's own days, today first. */
  days: DayOption[];
  todayIso: string;
  busy?: boolean;
  /** Every picked lecture in one call: one write after another, never two at once. */
  onAdd: (tasks: Array<{ title: string; subjectId: string; minutes: number; date: string; lessonId: string | null }>) => void;
}) {
  const [tab, setTab] = useState<"curriculum" | "free">("curriculum");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState<string>(FREE_SUBJECTS[0].id);
  const [minutes, setMinutes] = useState<number>(30);
  const [dayIndex, setDayIndex] = useState(0);

  const day = days[Math.min(dayIndex, Math.max(0, days.length - 1))];

  const groups = useMemo(() => {
    const q = query.trim();
    const filtered = q ? lessons.filter((lesson) => lesson.title.includes(q)) : lessons;
    const map = new Map<string, { subjectName: string; items: LessonPick[] }>();
    for (const lesson of filtered) {
      const bucket = map.get(lesson.subjectId) ?? { subjectName: lesson.subjectName, items: [] };
      bucket.items.push(lesson);
      map.set(lesson.subjectId, bucket);
    }
    return Array.from(map.entries()).slice(0, 6);
  }, [lessons, query]);

  const canAdd = tab === "curriculum" ? picked.length > 0 : title.trim().length > 0;

  const reset = () => {
    setQuery("");
    setPicked([]);
    setTitle("");
    setMinutes(30);
    setDayIndex(0);
  };

  const submit = () => {
    if (!day) return;
    if (tab === "curriculum") {
      const chosen = picked
        .map((id) => lessons.find((item) => item.id === id))
        .filter((lesson): lesson is LessonPick => Boolean(lesson));
      onAdd(
        chosen.map((lesson) => ({
          title: lesson.title,
          subjectId: lesson.subjectId,
          minutes: lesson.minutes,
          date: day.date,
          lessonId: lesson.id,
        })),
      );
    } else {
      onAdd([{ title: title.trim(), subjectId, minutes, date: day.date, lessonId: null }]);
    }
    reset();
    onOpenChange(false);
  };

  const moveDay = (delta: number) => {
    setDayIndex((current) => Math.min(Math.max(0, current + delta), Math.max(0, days.length - 1)));
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
      title="أضف مهمة"
      description="مهمة من المنهج أو مهمة كتبتها بنفسك، على اليوم اللي تختاره"
    >
      <div className={styles.tabs}>
        <Segmented<"curriculum" | "free">
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "curriculum", label: "من المنهج" },
            { value: "free", label: "مهمة حرة" },
          ]}
          ariaLabel="نوع المهمة"
        />
      </div>

      {tab === "curriculum" ? (
        <>
          <label className={styles.search}>
            <Search size={15} strokeWidth={1.8} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="دوّر على محاضرة"
              aria-label="دوّر على محاضرة"
            />
          </label>

          <div className={styles.list} role="list">
            {groups.length === 0 ? (
              <p className={styles.empty}>مفيش محاضرات مطابقة. جرّب كلمة تانية.</p>
            ) : (
              groups.map(([groupId, group]) => (
                <div key={groupId} className={styles.group}>
                  <p className={styles.groupHead}>
                    <SubjectMark name={group.subjectName} size={14} /> {group.subjectName}
                  </p>
                  {group.items.slice(0, 12).map((lesson) => {
                    const on = picked.includes(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        className={styles.lesson}
                        data-on={on ? "true" : undefined}
                        aria-pressed={on}
                        onClick={() =>
                          setPicked((current) =>
                            current.includes(lesson.id)
                              ? current.filter((id) => id !== lesson.id)
                              : [...current, lesson.id],
                          )
                        }
                      >
                        <span className={styles.lessonName}>{arTitle(lesson.title)}</span>
                        <span className={styles.lessonMeta}>{num(lesson.minutes)} دقيقة</span>
                        <span className={styles.tick} aria-hidden="true">
                          {on ? <Check size={13} strokeWidth={3} /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>اسم المهمة</span>
            <input
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="مثال: مراجعة الوحدة التانية"
              aria-label="اسم المهمة"
            />
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>المادة</span>
            <div className={styles.chips}>
              {FREE_SUBJECTS.map((subject) => (
                <button
                  key={subject.id}
                  type="button"
                  className={styles.chip}
                  data-on={subjectId === subject.id ? "true" : undefined}
                  aria-pressed={subjectId === subject.id}
                  onClick={() => setSubjectId(subject.id)}
                >
                  <SubjectMark name={subject.label} size={14} /> {subject.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>المدة</span>
            <div className={styles.chips}>
              {MINUTES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={styles.chip}
                  data-on={minutes === value ? "true" : undefined}
                  aria-pressed={minutes === value}
                  onClick={() => setMinutes(value)}
                >
                  <bdi dir="ltr">{num(value)}</bdi> دقيقة
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className={styles.dayRow}>
        <button type="button" className={styles.dayBtn} aria-label="اليوم اللي قبله" onClick={() => moveDay(-1)}>
          <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
        </button>
        <span className={styles.dayLabel}>{day ? dayLabel(day.date, todayIso) : "مفيش يوم متاح"}</span>
        <button type="button" className={styles.dayBtn} aria-label="اليوم اللي بعده" onClick={() => moveDay(1)}>
          <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      <Button
        variant="primary"
        fullWidth
        className={styles.cta}
        disabled={!canAdd || busy || !day}
        loading={busy}
        onClick={submit}
      >
        أضف
      </Button>
    </Sheet>
  );
}

/** The small menu a row he wrote opens: rename, move to tomorrow, delete. */
export function TaskMenuSheet({
  open,
  onOpenChange,
  taskTitle,
  busy,
  onRename,
  onMoveTomorrow,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskTitle: string;
  busy?: boolean;
  onRename: (title: string) => void;
  onMoveTomorrow: () => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? taskTitle;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setDraft(null);
        onOpenChange(next);
      }}
      title={taskTitle}
      description="المهمة اللي كتبتها بنفسك — عدّلها أو شيلها"
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>اسم المهمة</span>
        <input
          type="text"
          value={value}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="اسم المهمة"
        />
      </label>
      <div className={styles.menuActions}>
        <Button
          variant="primary"
          fullWidth
          className={styles.cta}
          disabled={busy || value.trim().length === 0 || value.trim() === taskTitle}
          onClick={() => {
            onRename(value.trim());
            setDraft(null);
          }}
        >
          احفظ الاسم
        </Button>
        <Button variant="secondary" fullWidth disabled={busy} onClick={onMoveTomorrow}>
          انقلها لبكرة
        </Button>
        <Button variant="quiet" fullWidth disabled={busy} onClick={onDelete}>
          احذف المهمة
        </Button>
      </div>
    </Sheet>
  );
}
