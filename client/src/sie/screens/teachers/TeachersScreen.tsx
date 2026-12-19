import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { AppShell } from "../../shell/AppShell";
import { ErrorState, Skeleton } from "../../primitives";
import { useBootstrap } from "../../core/hooks";
import { isDemoMode } from "../../core/demo";
import { STUDY_PLATFORMS } from "@shared/platforms";
import { num } from "../../copy/format";
import { formatArabicDateParts } from "../../copy/ar";
import styles from "./TeachersScreen.module.css";

/** How each platform's subject is named in the plan's own rows. */
const SUBJECT_WORD: Record<(typeof STUDY_PLATFORMS)[number]["key"], string> = {
  englishawy: "الإنجليزية",
  bassthalk: "العربية",
  qaisar: "التاريخ",
  barmagthalk: "البرمجة",
};

/**
 * المدرسون: one card per platform he actually studies on, read from the
 * snapshot he already has.
 *
 * The card says how many lectures the platform has and how many he has opened,
 * which one he saw last, and what is still locked and why. The button marks the
 * next lecture as seen: it writes through the core API and the card changes from
 * the snapshot the server returns, so nothing on this screen is a local guess.
 */
export default function TeachersScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [saving, setSaving] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /* The lecture the control is pointed at, per platform. Only the target is
     remembered; whether it is marked still comes from the snapshot, so a press
     twice in a row is a real undo and the label never claims a state the
     write does not have. */
  const [picked, setPicked] = useState<Record<string, string>>({});

  /* A lesson the plan already covered with a finished step. The snapshot
     carries no per-lesson source, so the match is the lesson's own title
     against the labels of the steps he finished. */
  const doneStepLabels = useMemo(() => {
    const norm = (value: string) => value.replace(/\s+/g, " ").trim();
    const labels = new Set<string>();
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes ?? []) {
        if (node.status !== "done") continue;
        labels.add(norm(node.title));
        for (const label of node.lessonLabels ?? []) labels.add(norm(label));
      }
    }
    return labels;
  }, [snapshot]);



  const cards = useMemo(() => {
    const facts = snapshot?.platformFacts;
    return STUDY_PLATFORMS.map((platform) => {
      const group = (snapshot?.capturedLectures ?? []).find((g) => g.subjectId === platform.subjectId);
      const lectures = group?.lectures ?? [];
      const opened = lectures
        .filter((lecture) => lecture.openedAt)
        .sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)));
      const last = opened[0] ?? null;
      const done = lectures.filter((lecture) => lecture.watchState === "completed").length;

      /* The platform's own count when the capture does not carry one. */
      let count: { done: number; total: number; unit: string } | null = null;
      if (lectures.length > 0) count = { done, total: lectures.length, unit: "محاضرة" };
      else if (platform.key === "barmagthalk" && facts)
        count = { done: facts.programming.videosDone, total: facts.programming.videosTotal, unit: "فيديو" };
      else if (platform.key === "englishawy" && facts)
        count = { done: facts.english.pagesOpened, total: facts.english.pagesTotal, unit: "صفحة" };

      /* Only the platform that really is unreachable says «بانتظار المنصة»;
         one we simply have no count for says exactly that. */
      const waiting = platform.key === "bassthalk" && !!facts?.arabic.waiting;

      /* The programme's ladder belongs to the programming platform: a locked
         lecture is never printed on another teacher's card. */
      const lockedLecture =
        platform.key === "barmagthalk"
          ? (snapshot?.progress.programLectures?.units ?? [])
              .flatMap((unit) => unit.lectures)
              .find((lecture) => lecture.state === "locked") ?? null
          : null;

      /* The next lecture to mark is the one after what he has covered in this
         subject, and it has to carry the book lesson it proves: that lesson id
         is what the core writes against, and it is what moves the count on this
         card. */
      const markable = lectures.filter((lecture) => lecture.lessonId);
      const coveredNow = (snapshot?.progress.bySubject ?? []).find((row) =>
        row.subjectName.includes(SUBJECT_WORD[platform.key]),
      );
      /* The lecture the card is about: the first one whose lesson is not
         marked yet, and its mark comes from the snapshot, not from a click. */
      const marked = new Set(snapshot?.markedLessonIds ?? []);
      const nextLecture =
        markable.find((lecture) => !marked.has(lecture.lessonId ?? "")) ?? null;
      const lastMarked =
        [...markable].reverse().find((lecture) => marked.has(lecture.lessonId ?? "")) ?? null;

      /* One lecture per card, and the same one after the press: the control's
         state is that lecture's mark, so pressing it again undoes the press
         instead of marking the one before it. */
      const pickedLecture = markable.find((lecture) => lecture.lessonId === picked[platform.key]) ?? null;
      const target = pickedLecture ?? lastMarked ?? nextLecture;
      const targetMarked = Boolean(target && marked.has(target.lessonId ?? ""));
      /* The count comes from two places: a mark made here, and a step he
         finished on the plan. This control only owns the first one, so when the
         lesson is covered by a step it says where the mark came from instead of
         offering a toggle that cannot undo it. */
      /* The lectures of this teacher the plan already covered with a finished
         step. They are a second mark on the card, not this button: the count
         comes from two places and the student should see both. */
      const norm = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();
      /* The lecture's own name is what ties it to a step. The snapshot's plan
         nodes carry no lesson ids at all (measured: no `linkedLessonIds` in the
         payload), and most catalog lectures have a null `lessonId`, so the id
         cannot be the match. A title that is not in this teacher's catalog
         matches nothing, and the card stays silent instead of guessing. */
      const stepMarked = lectures.filter(
        (lecture) =>
          (lecture.lessonTitle && doneStepLabels.has(norm(lecture.lessonTitle))) ||
          (lecture.label && doneStepLabels.has(norm(lecture.label))),
      );

      /* What the plan says he covered in this subject. This is the number the
         button moves, because the core writes a lesson, not a platform row. */
      const covered = coveredNow;

      return { platform, count, waiting, last, lockedLecture, nextLecture, covered, lastMarked, marked, target, targetMarked, stepMarked };
    });
  }, [snapshot, picked, doneStepLabels]);

  const markSeen = async (platformKey: string, lectureId: string, completed = true) => {
    setSaving(platformKey);
    setFailure(null);
    try {
      const response = await fetch(`/api/core/lessons/${encodeURIComponent(lectureId)}/toggle`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed }),
      });
      if (!response.ok) throw new Error("مقدرناش نحفظ دلوقتي — جرّب تاني بعد شوي");
      await refetch();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "مقدرناش نحفظ");
    } finally {
      setSaving(null);
    }
  };

  return (
    <AppShell title="المدرسين" accent="none" activeRoute="/teachers" snapshot={snapshot}>
      {isLoading ? (
        <Skeleton variant="list" />
      ) : isError || !snapshot ? (
        <ErrorState
          message={error instanceof Error ? error.message : "ما قدرناش نقرا المدرسين دلوقتي"}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className={styles.t2wrap}>
          {failure ? <p className={styles.t2error}>{failure}</p> : null}
          <ul className={styles.t2list}>
            {cards.map(({ platform, count, waiting, last, lockedLecture, nextLecture, covered, lastMarked, target, targetMarked, stepMarked }) => (
              <li key={platform.key} className={styles.t2card}>
                <div className={styles.t2head}>
                  <span className={styles.t2teacher}>{platform.teacherAr}</span>
                  <span className={styles.t2platform}>{platform.nameAr}</span>
                </div>
                <span className={styles.t2subject}>{platform.subjectAr}</span>

                {waiting ? (
                  <span className={styles.t2waiting}>بانتظار المنصة</span>
                ) : null}

                {!waiting && covered && covered.totalLessons > 0 ? (
                  <>
                    <span className={styles.t2count}>
                      <bdi dir="ltr">{num(covered.coveredLessons)}</bdi> من{" "}
                      <bdi dir="ltr">{num(covered.totalLessons)}</bdi> محاضرة في المنهج
                    </span>
                    <span className={styles.t2bar} aria-hidden="true">
                      <span
                        className={styles.t2fill}
                        style={{
                          width:
                            covered.coveredLessons === 0
                              ? "0%"
                              : `${Math.max(2, Math.round((covered.coveredLessons / Math.max(1, covered.totalLessons)) * 100))}%`,
                        }}
                      />
                    </span>
                  </>
                ) : null}

                {/* The platform's own count is a line, not a second bar: two
                    bars for one subject is two answers to one question. */}
                <span className={styles.t2platformCount}>
                  {count
                    ? `المنصة فيها ${num(count.total)} محاضرة، فتحت ${num(
                        covered?.coveredLessons ?? count.done,
                      )} منها`
                    : "المنصة مش بتنشر عدد المحاضرات"}
                </span>

                {/* «فتحت 1» above and «لسه مفتحتش محاضرة» here were two
                    answers to one question. With one opened lecture the second
                    line has nothing to add, so it goes. */}
                {last ? (
                  <span className={styles.t2last}>
                    {`آخر محاضرة شفتها: ${last.label}${last.openedAt ? ` · ${formatArabicDateParts(String(last.openedAt).slice(0, 10)).dayMonth}` : ""}`}
                  </span>
                ) : (covered?.coveredLessons ?? 0) > 0 ? null : (
                  <span className={styles.t2last}>لسه مفتحتش محاضرة</span>
                )}

                {lockedLecture ? (
                  <span className={styles.t2locked}>
                    مقفول: المحاضرة {num(lockedLecture.order)}
                    {lockedLecture.after !== null ? ` · بيتفتح بعد المحاضرة ${num(lockedLecture.after)}` : ""}
                  </span>
                ) : null}

                <div className={styles.t2actions}>
                  {/* One control that shows its own state: a filled box when the
                      latest lecture is marked, an empty one when it is not. The
                      label never describes the action, so pressing it twice is
                      a visible undo instead of a surprise. */}
                  {isDemoMode() ? (
                    <span className={styles.t2nolink}>
                      الإجراءات مقفولة في الحساب التجريبي
                    </span>
                  ) : target ? (
                    /* The ring lives on the wrapper: a pseudo-element on the
                       button was clipped, so the 5px around it went to the
                       card instead of to the control. */
                    <span className={styles.markWrap}>
                    <button
                      type="button"
                      className={styles.t2mark}
                      data-marked={targetMarked ? "true" : "false"}
                      aria-pressed={targetMarked}
                      disabled={saving === platform.key}
                      onClick={() => {
                        const lectureId = target.lessonId ?? target.id;
                        setPicked((current) => ({ ...current, [platform.key]: lectureId }));
                        void markSeen(platform.key, lectureId, !targetMarked);
                      }}
                    >
                      <span className={styles.markBox} aria-hidden="true">
                        {targetMarked ? "✓" : ""}
                      </span>
                      {saving === platform.key ? "بيتحفظ…" : "خلصته"}
                    </button>
                    </span>
                  ) : null}
                  {/* A button that cannot open anything is worse than no
                      button: without a link the card says so in words. */}
                  {platform.siteUrl ? (
                    <span className={styles.markWrap}>
                    <a
                      className={styles.t2open}
                      href={platform.siteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="افتح المنصة — يفتح في تاب جديد"
                      title="يفتح في تاب جديد"
                    >
                      افتح المنصة
                      <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
                    </a>
                    </span>
                  ) : (
                    <span className={styles.t2nolink}>مفيش لينك للمنصة دي</span>
                  )}
                </div>
                {stepMarked.map((lecture) => (
                  <span key={lecture.id} className={styles.t2fromStep}>
                    {`متعلّم من خطوة متمة — ${lecture.lessonTitle ?? lecture.label}`}
                  </span>
                ))}
                {stepMarked.length > 0 ? (
                  <span className={styles.t2fromStepNote}>
                    العلامة دي جاية من خطوة متمة في المحور — تتشال من الخطوة نفسها.
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </AppShell>
  );
}
