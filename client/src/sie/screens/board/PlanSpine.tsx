import type { CoreBootstrapSnapshot } from "@core/types";
import { arDigits } from "../../copy/ar";
import styles from "./PlanSpine.module.css";

/**
 * The spine of الخطة.
 *
 * The calendar is how the work is scheduled, but it is not the plan: one card a
 * day reads as ten items and says nothing about where he is in the book. So the
 * spine is the sequence — per subject, the steps in order, each with its own
 * address (unit and lesson), the date hanging off the step, and the exam pinned
 * as the point the run arrives at rather than another card among cards.
 */
const ORDINAL = [
  "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس",
  "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر",
];
const ORDINAL_F = [
  "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة",
  "السابعة", "الثامنة", "التاسعة", "العاشرة", "الحادية عشرة", "الثانية عشرة",
];
const MONTHS = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];
const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function dateLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]} ${arDigits(d)} ${MONTHS[m - 1]}`;
}

function daysBetween(fromIso: string, toIso: string): number | null {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

/** A lesson id carries its own address: node_ARB_U2_L2 is Arabic, unit 2, lesson 2. */
function addressOf(nodeId: string): string | null {
  const m = /^node_[A-Z0-9]+_U(\d+)_(?:L(\d+)|S[A-Z]+_T(\d+))$/.exec(nodeId);
  if (!m) return null;
  const unit = Number(m[1]);
  const lesson = Number(m[2] ?? m[3]);
  const unitWord = ORDINAL_F[unit - 1] ?? String(unit);
  const lessonWord = ORDINAL[lesson - 1] ?? String(lesson);
  return `الوحدة ${unitWord} · الدرس ${lessonWord}`;
}

type Step = {
  id: string;
  title: string;
  date: string;
  status: string;
  address: string | null;
  subjectName: string;
};

export function PlanSpine({ snapshot }: { snapshot: CoreBootstrapSnapshot }) {
  const days = snapshot.plan.days;
  const todayIso = snapshot.todayIso;
  const steps: Step[] = [];
  let exam: Step | null = null;
  let buffer: Step | null = null;

  for (const day of days) {
    for (const node of day.nodes) {
      const step: Step = {
        id: node.id,
        title: node.title,
        date: day.date,
        status: node.status,
        address: addressOf(node.id),
        subjectName: node.subjectName ?? "",
      };
      if (node.kind === "exam") exam = step;
      else if (node.kind === "buffer") buffer = step;
      if (node.kind === "lesson") steps.push(step);
    }
  }

  const bySubject = new Map<string, { name: string; steps: Step[] }>();
  for (const step of steps) {
    const subjectId = /^node_([A-Z0-9]+)_/.exec(step.id)?.[1] ?? "OTHER";
    const name = step.subjectName || subjectId;
    const group = bySubject.get(subjectId) ?? { name, steps: [] };
    group.steps.push(step);
    bySubject.set(subjectId, group);
  }

  const totals = new Map(snapshot.roadmap.subjects.map((s) => [s.subjectName, s]));
  const examIn = exam ? daysBetween(todayIso, exam.date) : null;

  return (
    <section className={styles.spine} data-spine="true">
      {exam ? (
        <div className={styles.destination} data-exam="true">
          <div className={styles.destTop}>
            <span className={styles.destLabel}>الامتحان الجاي</span>
            {examIn !== null ? (
              <span className={styles.destCount}>
                {examIn === 0 ? "النهاردة" : `فاضل ${arDigits(examIn)} ${examIn === 1 ? "يوم" : "أيام"}`}
              </span>
            ) : null}
          </div>
          <p className={styles.destTitle}>{arDigits(exam.title)}</p>
          <p className={styles.destMeta}>
            {dateLabel(exam.date)}
            {buffer ? ` · آخر خطوة قبله: ${arDigits(buffer.title)}` : ""}
          </p>
        </div>
      ) : null}

      {[...bySubject.entries()].map(([subjectId, group]) => {
        const stat = totals.get(group.name);
        return (
          <div key={subjectId} className={styles.group} data-subject={subjectId}>
            <div className={styles.groupHead}>
              <span className={styles.subject}>{arDigits(group.name)}</span>
              {stat ? (
                <span className={styles.position}>
                  {arDigits(stat.completedCount)} من {arDigits(stat.totalCount)} درس
                </span>
              ) : null}
            </div>
            <ol className={styles.steps}>
              {group.steps.map((step, index) => (
                <li key={step.id} className={styles.step} data-first={index === 0 ? "true" : "false"}>
                  <span className={styles.dot} aria-hidden="true" data-first={index === 0 ? "true" : "false"} />
                  <div className={styles.stepBody}>
                    <p className={styles.stepTitle}>{arDigits(step.title)}</p>
                    <p className={styles.stepMeta}>
                      {step.address ? `${step.address} · ` : ""}
                      {step.date === todayIso ? "النهاردة" : dateLabel(step.date)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </section>
  );
}

export default PlanSpine;
