import React, { useMemo } from "react";
import { Link, useSearch } from "wouter";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { arDigits, formatArabicDateParts } from "../../copy/ar";
import type { CanvasNode } from "./CanvasBoard";
import type { BranchItem } from "./Station";
import { Spine } from "./Spine";
import styles from "./SpineScreen.module.css";

/**
 * المحور — the plan as one vertical line.
 *
 * One column, top to bottom: the finished stations above, the station he is on
 * in the middle of the screen, the next ones below it, and the hop's own text
 * between every two stations. The panels are closed on a phone: the line is the
 * screen, and the numbers on it come from the snapshot, not from the layout.
 */

/** «١٠:١٥ ص» — the hour the plan was last rebuilt, in Cairo time. */
function clockAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  const [hh, mm] = parts.split(":");
  const hour = Number(hh);
  const suffix = hour < 12 ? "ص" : "م";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${arDigits(twelve)}:${arDigits(mm)} ${suffix}`;
}

/** «س ح ن ث ر خ ج» — the first letter of the day, under its own column. */
const DAY_LETTER: Record<number, string> = { 6: "س", 0: "ح", 1: "ن", 2: "ث", 3: "ر", 4: "خ", 5: "ج" };

function dayLetter(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  return DAY_LETTER[date.getUTCDay()] ?? "";
}

export function SpineScreen({ onAdd }: { onAdd?: () => void }) {
  const { data: snapshot, isLoading, isError, error } = useBootstrap();
  const actions = useCoreActions();
  const search = useSearch();

  const days = snapshot?.plan.days ?? [];
  const wanted = new URLSearchParams(search).get("date");
  const dateIso = wanted || days[0]?.date || snapshot?.todayIso || "";
  const day = days.find((candidate) => candidate.date === dateIso) ?? null;

  const nodes = useMemo<CanvasNode[]>(
    () =>
      (day?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        started: node.started,
        lessonLabels: node.lessonLabels,
        source: node.source
          ? {
              label: node.source.label,
              teacherName: node.source.teacherName,
              platform: node.source.platform,
              openedAt: node.source.openedAt ?? null,
            }
          : null,
      })),
    [day],
  );

  /* The station he is on: the one the plan says is running, otherwise the first
     one that is not finished. A day where everything is done opens on the last
     station instead of on nothing. */
  const activeIndex = useMemo(() => {
    const running = nodes.findIndex((node) => node.status === "active");
    if (running >= 0) return running;
    const open = nodes.findIndex((node) => node.status !== "done");
    if (open >= 0) return open;
    return Math.max(0, nodes.length - 1);
  }, [nodes]);

  /* A station's own parts come from the lecture it names: the platform lists a
     lecture's quiz, homework, videos and files as its children, so a node that
     says «محاضرة ٦» can show what is inside lecture 6. No lecture, no branch. */
  const branches = useMemo(() => {
    const out = new Map<string, BranchItem[]>();
    const lectures = (snapshot?.progress.programLectures?.units ?? []).flatMap((unit) => unit.lectures ?? []);
    if (lectures.length === 0) return out;
    const byOrder = new Map<number, (typeof lectures)[number]>();
    for (const lecture of lectures) byOrder.set(lecture.order, lecture);
    for (const node of nodes) {
      const match = /محاضرة\s*([0-9٠-٩]+)/.exec(node.title);
      if (!match) continue;
      const order = Number(match[1].replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))));
      const lecture = byOrder.get(order);
      const children = lecture?.children ?? [];
      if (children.length === 0) continue;
      out.set(
        node.id,
        children.map((child) => ({ kind: child.kind, title: child.title, done: child.done })),
      );
    }
    return out;
  }, [nodes, snapshot]);

  const week = useMemo(() => {
    const recorded = snapshot?.progress.daily14 ?? [];
    return recorded.slice(-7).map((day) => ({ date: day.date, minutes: Math.max(0, day.actualMin ?? 0) }));
  }, [snapshot]);
  const weekMax = Math.max(1, ...week.map((day) => day.minutes));

  /* The nearest exam the plan itself holds: the first step of that kind from
     today on, with the day it falls on. Nothing is counted down from a guess. */
  const exam = useMemo(() => {
    const from = snapshot?.todayIso ?? "";
    for (const day of snapshot?.plan.days ?? []) {
      if (day.date < from) continue;
      for (const node of day.nodes) {
        if (node.kind === "exam") {
          const days = Math.round((new Date(`${day.date}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000);
          return { title: node.title.replace(/^امتحان[^:]*:\s*/, ""), date: day.date, days };
        }
      }
    }
    return null;
  }, [snapshot]);
  const subjects = snapshot?.progress.bySubject ?? [];
  const coveredLessons = subjects.reduce((sum, row) => sum + (row.coveredLessons ?? 0), 0);
  const totalLessons = subjects.reduce((sum, row) => sum + (row.totalLessons ?? 0), 0);
  const coveredPct = totalLessons > 0 ? Math.round((coveredLessons / totalLessons) * 100) : 0;

  const subjectCount = snapshot?.progress.bySubject?.length ?? 0;  const totalMin = nodes.reduce((sum, node) => sum + Math.max(15, node.estimateMin), 0);
  const doneCount = nodes.filter((node) => node.status === "done" || node.status === "تم").length;
  const donePct = nodes.length > 0 ? Math.round((doneCount / nodes.length) * 100) : 0;
  const meta = snapshot
    ? `${arDigits(subjectCount)} مواد · ${arDigits(nodes.length)} خطوات · ${arDigits(totalMin)} دقيقة · آخر تحديث ${clockAr(snapshot.plan.generatedAt)}`
    : "";

  if (isLoading) {
    return <div className={styles.screen} />;
  }

  if (isError || !snapshot) {
    return (
      <div className={styles.screen}>
        <header className={styles.header}>
          <h1 className={styles.title}>خطة النهاردة</h1>
        </header>
        <div className={styles.empty}>
          <p className={styles.emptyText}>
            {error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>خطة النهاردة</h1>
        <p className={styles.meta}>{meta}</p>
      </header>

      <div className={styles.body} data-body>
        <aside className={styles.leftPanel} data-left-panel>
          <section className={styles.panel} data-week-panel>
            <h2 className={styles.panelTitle}>نشاط الأسبوع</h2>
            <p className={styles.weekTotal}>{`${arDigits(week.reduce((sum, day) => sum + day.minutes, 0))} دقيقة`}</p>
            <span className={styles.bars} aria-hidden="true">
              {week.map((day) => (
                <React.Fragment key={day.date}>
                  <span
                    className={styles.bar}
                    data-today={day.date === snapshot.todayIso ? "true" : undefined}
                    style={{ height: `${Math.max(6, Math.round((day.minutes / weekMax) * 100))}%` }}
                  />
                  <span className={styles.barDay}>{dayLetter(day.date)}</span>
                </React.Fragment>
              ))}
            </span>
            <p className={styles.panelMeta}>آخر ٧ أيام</p>
          </section>
        </aside>

        <div className={styles.center} data-center>
      <div className={styles.scroll} data-scroll>
        <div className={styles.spineWrap} data-spine-wrap>
          {nodes.length > 0 ? (
            <Spine
              nodes={nodes}
              activeIndex={activeIndex}
              onComplete={(node) =>
                actions.completeNode.mutate({ nodeId: node.id, actualMin: Math.max(15, node.estimateMin) })
              }
              onMiss={(node) => actions.markMissed.mutate({ nodeId: node.id, cause: "not_understood" })}
              branches={branches}
            />
          ) : (
            <div className={styles.empty}>
              <p className={styles.emptyText}>مفيش خطة النهاردة</p>
              {onAdd ? (
                <button type="button" className={styles.emptyAction} onClick={onAdd}>
                  اعمل خطة
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

        </div>

        <aside className={styles.rightPanel} data-right-panel>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>المسار</h2>
            <ul className={styles.tree}>
              {subjects.map((row) => (
                <li key={row.subjectName} className={styles.treeRow} data-on={row.subjectName === nodes[activeIndex]?.subjectName ? "true" : undefined}>
                  <span className={styles.treeName}>{row.subjectName}</span>
                  <span className={styles.treeCount}>{`${arDigits(row.coveredLessons ?? 0)}/${arDigits(row.totalLessons ?? 0)}`}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>تغطية المنهج</h2>
            <p className={styles.coverageNum}>{`${arDigits(coveredPct)}%`}</p>
            <span className={styles.coverageTrack} aria-hidden="true">
              <span className={styles.coverageFill} style={{ width: `${coveredPct}%` }} />
            </span>
          </section>
          {exam ? (
            <section className={styles.panel} data-exam-panel>
              <h2 className={styles.panelTitle}>أقرب امتحان</h2>
              <p className={styles.examTitle}>{exam.title}</p>
              <p className={styles.panelMeta}>
                {exam.days <= 0
                  ? `${formatArabicDateParts(exam.date).dayMonth} · النهاردة`
                  : `${formatArabicDateParts(exam.date).dayMonth} · فاضل ${arDigits(exam.days)} يوم`}
              </p>
            </section>
          ) : null}
          <section className={styles.panel} data-today-panel>
            <h2 className={styles.panelTitle}>النهاردة</h2>
            <p className={styles.coverageNum}>{`${arDigits(doneCount)}/${arDigits(nodes.length)}`}</p>
            <span className={styles.coverageTrack} aria-hidden="true">
              <span className={styles.coverageFill} style={{ width: `${donePct}%` }} />
            </span>
            <p className={styles.panelMeta}>{`${arDigits(totalMin)} دقيقة مخططة`}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default SpineScreen;
