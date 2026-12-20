import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, FolderOpen } from "lucide-react";
import { useLocation } from "wouter";
import { SIE_CHECKPOINT_CHOICES, SIE_SUBJECTS, canonicalBranchTitle, subjectBranchCount, type SIECheckpointChoice } from "@shared/sie-catalog";
import { AR, arDigits, arTitle } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { gsap } from "../../motion/motion";
import { prefersReducedMotion } from "../../motion/reducedMotion";
import { Card, EmptyState, ErrorState, Pill, Sheet, Skeleton } from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { rectFrom, type ScreenRect } from "../../motion/folderMorph";
import styles from "./CurriculumScreen.module.css";

type Lesson = SIECheckpointChoice;

function arPlural(count: number, one: string, two: string, many: string) {
  if (count === 1) return one;
  if (count === 2) return two;
  return `${count} ${many}`;
}

type SourceState = "book" | "explained" | "limited" | "missing";

const SOURCE_STATE_LABEL: Record<SourceState, string> = {
  book: "موثق من الكتاب",
  explained: "شرح مستند إلى الكتاب",
  limited: "استنتاج محدود",
  missing: "المصدر غير متاح",
};

const SOURCE_STATE_ORDER: SourceState[] = ["book", "explained", "limited", "missing"];

/**
 * Where the lesson's placement comes from, read from the curriculum data only.
 * A book citation anchors the lesson to a page or a unit of the student book;
 * a platform explanation index grounds it in the book without a page anchor;
 * a bare lesson index is an inferred placement; no source field at all means
 * the data does not say, so the label says exactly that.
 */
function sourceState(lesson: Lesson): SourceState {
  switch (lesson.sourceTag) {
    case "موثق من الكتاب": return "book";
    case "شرح مستند إلى الكتاب": return "explained";
    case "استنتاج محدود": return "limited";
    default: return "missing";
  }
}

function subjectIdFor(nameAr: string): string | null {
  const hit = SIE_SUBJECTS.find((subject) => subject.nameAr === nameAr);
  return hit ? hit.subjectId : null;
}

function branchGroups(lessons: Lesson[], subjectId?: string | null) {
  const map = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    const canonical = subjectId ? canonicalBranchTitle(subjectId, lesson) : null;
    const key = canonical || lesson.branchTitle || lesson.unitTitle || "دروس";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(lesson);
  }
  return Array.from(map.entries()).map(([title, items]) => ({ title, items }));
}

export function CurriculumScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const sheets = useSheetParams();
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const [openBranch, setOpenBranch] = useState<string | null>(null);
  const [originRect, setOriginRect] = useState<ScreenRect | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const subjects = snapshot?.yearMap.subjects ?? [];

  /* The plan screen, the year screen and this one all describe one curriculum:
     the numbers come from the snapshot's own coverage, not from counting the
     titles of today's plan against a client-side catalog. */
  const coverageBySubject = useMemo(() => {
    const map = new Map<string, { covered: number; total: number; pct: number }>();
    for (const entry of snapshot?.progress.bySubject ?? []) {
      map.set(entry.subjectName, {
        covered: entry.coveredLessons,
        total: entry.totalLessons,
        pct: entry.totalLessons > 0 ? Math.round((entry.coveredLessons / entry.totalLessons) * 100) : 0,
      });
    }
    return map;
  }, [snapshot]);

  const doneTitles = useMemo(() => {
    const set = new Set<string>();
    for (const day of snapshot?.plan.days ?? []) {
      for (const node of day.nodes) {
        if (node.status === "done") set.add(node.title.trim());
      }
    }
    return set;
  }, [snapshot]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const cards = root.querySelectorAll<HTMLElement>("[data-folder]");
    if (!cards.length) return;
    const tl = gsap.timeline();
    tl.fromTo(cards, { y: 14, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: "power3.out" });
    return () => {
      tl.kill();
    };
  }, [subjects.length]);

  const activeLessons = useMemo(() => {
    if (!openSubject) return [];
    const id = subjectIdFor(openSubject);
    if (!id) return [];
    return SIE_CHECKPOINT_CHOICES[id] ?? [];
  }, [openSubject]);

  const sheetSummary = (subjectName: string) => {
    const id = subjectIdFor(subjectName);
    const lessons = id ? SIE_CHECKPOINT_CHOICES[id] ?? [] : [];
    if (lessons.length === 0) return "فهرس المادة مش محمّل في البيانات";
    const groups = branchGroups(lessons, id).length;
    return `${arDigits(lessons.length)} درس على ${arPlural(groups, "فرع واحد", "فرعين", "فروع")}`;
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
    if (subjects.length === 0) {
      return (
        <EmptyState body={AR.year.emptyBody} actionLabel={AR.states.emptyAction} onAction={() => setLocation("/welcome")} />
      );
    }

    return (
      <div className={styles.stack} ref={rootRef}>
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className="t-h2">المنهج</h2>
            <span className={styles.sectionMeta}>{subjects.length} مواد</span>
          </div>

          <div className={styles.folders}>
            {subjects.map((subject) => {
              const id = subjectIdFor(subject.subjectName);
              const lessons = id ? SIE_CHECKPOINT_CHOICES[id] ?? [] : [];
              const branches = branchGroups(lessons, id);
              const canonicalBranchCount = id ? subjectBranchCount(id) : 0;
              const covered = branches.reduce(
                (sum, branch) => sum + branch.items.filter((lesson) => doneTitles.has(lesson.title.trim())).length,
                0,
              );
              const coverage = coverageBySubject.get(subject.subjectName);
              const indexed = Boolean(coverage) || lessons.length > 0;
              const total = coverage?.total ?? lessons.length;
              const coveredCount = coverage?.covered ?? covered;
              const pct = coverage?.pct ?? (total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0);
              return (
                <button
                  key={subject.subjectName}
                  type="button"
                  data-folder
                  className={styles.folder}
                  onClick={(event) => {
                    setOriginRect(rectFrom(event.currentTarget));
                    setOpenBranch(null);
                    setOpenSubject(subject.subjectName);
                  }}
                >
                  <span className={styles.folderTop}>
                    <FolderOpen size={17} strokeWidth={1.7} aria-hidden="true" />
                    <span className={styles.folderName}>{subject.subjectName}</span>
                  </span>
                  {indexed ? (
                    <>
                      <span className={styles.folderMeta}>
                        {arPlural(canonicalBranchCount, "فرع واحد", "فرعان", "فروع")}
                        <span className={styles.dot} aria-hidden="true" />
                        <span className="num">{total}</span> درس
                      </span>
                      <span className={styles.bar}>
                        <span className={styles.barFill} style={{ width: `${pct}%` }} />
                      </span>
                      <span className={styles.folderFoot}>
                        <span className="num">{covered}/{total}</span>
                        <span className={styles.folderPct}>{pct}%</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className={styles.folderMeta}>
                        بنية بدون مصدر
                        <span className={styles.dot} aria-hidden="true" />
                        عدد الدروس مش معروف
                      </span>
                      <span className={styles.folderFoot}>
                        <span className={styles.folderPct}>المادة جاهزة، فهرس دروسها لسه مش متاح</span>
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className="t-h2">الامتحانات</h2>
            <button type="button" className={styles.linkBtn} onClick={() => setLocation("/exams")}>
              كل الامتحانات
              <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
          {snapshot.exams.length === 0 ? (
            <Card>
              <p className="t-small" style={{ color: "var(--text-muted)", margin: 0 }}>
                مفيش امتحانات مسجّلة دلوقتي.
              </p>
            </Card>
          ) : (
            <div className={styles.examList}>
              {snapshot.exams.slice(0, 4).map((exam) => (
                <Card key={exam.id} className={styles.examCard}>
                  <div className={styles.examTop}>
                    <span className="t-small">{exam.subjectName}</span>
                    <Pill>{exam.dateLabel}</Pill>
                  </div>
                  <span className={styles.examMeta}>
                    {exam.dateStatus === "unconfirmed" ? "ميعاد مش مؤكد · " : ""}
                    {exam.dateSourceLabel}
                  </span>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  return (
    <AppShell title="المنهج والامتحانات" accent="none" activeRoute="/year" snapshot={snapshot}>
      {renderBody()}

      <Sheet
        open={Boolean(openSubject)}
        originRect={originRect}
        onOpenChange={(open) => {
          if (!open) {
            setOpenSubject(null);
            setOpenBranch(null);
          }
        }}
        title={openSubject ?? "المنهج"}
        description={
          openSubject ? sheetSummary(openSubject) : "دروس المادة مرتّبة على فروعها"
        }
        accent="none"
      >
        <div className={styles.checklist}>
          {activeLessons.length === 0 && (
            <p className="t-small" style={{ color: "var(--text-muted)" }}>
              فهرس المادة مش محمّل في البيانات.
            </p>
          )}

          {activeLessons.length > 0 && openBranch === null && (
            <div className={styles.levelEnter} key="branches">
              <div className={styles.srcLegend} aria-label="حالة مصادر الدروس">
                {SOURCE_STATE_ORDER.map((state) => {
                  const count = activeLessons.filter((lesson) => sourceState(lesson) === state).length;
                  if (count === 0) return null;
                  return (
                    <span key={state} className={[styles.src, styles[`src_${state}`]].join(" ")}>
                      <span className={styles.srcDot} aria-hidden="true" />
                      {SOURCE_STATE_LABEL[state]}
                      <span className={styles.srcCount}>{count}</span>
                    </span>
                  );
                })}
              </div>
              {branchGroups(activeLessons, subjectIdFor(openSubject ?? "")).map((branch) => {
                const doneCount = branch.items.filter((lesson) => doneTitles.has(lesson.title.trim())).length;
                const states = SOURCE_STATE_ORDER.map((state) => ({
                  state,
                  count: branch.items.filter((lesson) => sourceState(lesson) === state).length,
                })).filter((x) => x.count > 0);
                return (
                  <button
                    key={arTitle(branch.title)}
                    type="button"
                    className={styles.branchCard}
                    onClick={() => setOpenBranch(branch.title)}
                  >
                    <span className={styles.branchCardTop}>
                      <span className={styles.branchCardName}>{arTitle(branch.title)}</span>
                      <span className={styles.branchCardArrow} aria-hidden="true">
                        <ChevronLeft size={16} strokeWidth={2} />
                      </span>
                    </span>
                    <span className={styles.branchCardFigure}>
                      <span className="num">{branch.items.length}</span>
                      <span className={styles.branchCardUnit}>درس</span>
                      <span className={styles.branchCardDone}>
                        <span className="num">{doneCount}/{branch.items.length}</span> خلصت
                      </span>
                    </span>
                    <span className={styles.branchCardTags}>
                      {states.map(({ state, count }) => (
                        <span key={state} className={[styles.src, styles[`src_${state}`]].join(" ")}>
                          <span className={styles.srcDot} aria-hidden="true" />
                          {SOURCE_STATE_LABEL[state]}
                          <span className={styles.srcCount}>{count}</span>
                        </span>
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {openBranch !== null && (
            <div className={styles.levelEnter} key={`branch_${openBranch}`}>
              <button type="button" className={styles.backRow} onClick={() => setOpenBranch(null)}>
                <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
                كل الفروع
              </button>
              {branchGroups(activeLessons, subjectIdFor(openSubject ?? ""))
                .filter((branch) => branch.title === openBranch)
                .map((branch) => (
                  <div key={arTitle(branch.title)} className={styles.branchBlock}>
                    <span className={styles.branchTitle}>{arTitle(branch.title)}</span>
                    {branch.items.map((lesson) => {
                      const done = doneTitles.has(lesson.title.trim());
                      return (
                        <div key={lesson.nodeId} className={styles.lessonRow}>
                          <span className={[styles.check, done ? styles.checkOn : ""].filter(Boolean).join(" ")} aria-hidden="true">
                            {done && <Check size={12} strokeWidth={3} />}
                          </span>
                          <span className={styles.lessonText}>
                            <span className={styles.lessonTitle}>{arTitle(lesson.title)}</span>
                            <span className={styles.lessonMeta}>
                              {lesson.unitTitle}
                              {lesson.sourceLabel ? ` · ${lesson.sourceLabel}` : ""}
                            </span>
                            <span className={[styles.src, styles[`src_${sourceState(lesson)}`]].join(" ")}>
                              <span className={styles.srcDot} aria-hidden="true" />
                              {SOURCE_STATE_LABEL[sourceState(lesson)]}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
            </div>
          )}
        </div>
      </Sheet>
    </AppShell>
  );
}

export default CurriculumScreen;
