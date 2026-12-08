import { CalendarDays, ShieldCheck } from "lucide-react";
import { getCalendarDaysBetween, getDateKeyInTimeZone } from "@shared/date-time";
import MonthlyExamScopeManager from "@/components/MonthlyExamScopeManager";
import { ConfirmationBadge } from "@/components/design-system";

export type PlannerExam = {
  subjectId: string;
  date: string;
  dayName: string;
  subjectName: string;
  category: string;
  schoolConfirmed: boolean;
};

export type ExamMissionSceneProps = {
  exam?: PlannerExam;
  daysUntil?: number;
  upcomingExams?: PlannerExam[];
  exams?: PlannerExam[];
  selection?: Record<string, any> | null;
  onSelectExam?: (exam: PlannerExam) => void;
};

/**
 * Lightweight atmospheric exam countdown spotlight without infinite GSAP animations.
 * Preserves Planner.tsx props while also supporting selectable exam lists.
 */
export default function ExamMissionScene({
  exam,
  daysUntil,
  upcomingExams,
  exams,
  selection,
  onSelectExam,
}: ExamMissionSceneProps) {
  const resolvedUpcoming = upcomingExams ?? exams ?? (exam ? [exam] : []);
  const resolvedExam = exam ?? resolvedUpcoming[0];
  if (!resolvedExam) return null;

  const todayCairo = getDateKeyInTimeZone(new Date(), "Africa/Cairo");
  const resolvedDaysUntil = typeof daysUntil === "number"
    ? daysUntil
    : Math.max(0, getCalendarDaysBetween(todayCairo, resolvedExam.date));

  const dateLabel = new Intl.DateTimeFormat("ar-EG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Cairo",
  }).format(new Date(resolvedExam.date + "T12:00:00"));

  const urgencyLabel = resolvedDaysUntil === 0
    ? "امتحان اليوم"
    : resolvedDaysUntil === 1
      ? "امتحان غدًا"
      : "بعد " + resolvedDaysUntil.toLocaleString("ar-EG") + " يوم";

  return (
    <section
      className={
        "sf-exam-mission-scene"
        + (resolvedDaysUntil === 0 ? " is-today" : resolvedDaysUntil === 1 ? " is-tomorrow" : "")
      }
      data-testid="planner-exam-spotlight"
      data-exam-date={resolvedExam.date}
    >
      <div className="sf-exam-mission-visual" aria-hidden="true">
        <div className="sf-exam-mission-orbit" />
        <div className="sf-exam-mission-orbit is-inner" />
        <div className="sf-exam-mission-core">
          <span>{resolvedDaysUntil === 0 ? "TODAY" : resolvedDaysUntil === 1 ? "NEXT" : "UPCOMING"}</span>
          <strong className="num">{resolvedDaysUntil.toLocaleString("en-US")}</strong>
          <small>{resolvedDaysUntil === 0 ? "يوم الامتحان" : "يوم متبقٍ"}</small>
        </div>
      </div>

      <div className="sf-exam-mission-copy">
        <div className="sf-exam-mission-meta">
          <span className="sf-exam-mission-kicker">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            مركز متابعة الامتحانات
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <ConfirmationBadge
              status={resolvedExam.schoolConfirmed ? "confirmed" : "estimated"}
              size="sm"
            />
            <span className="sf-exam-mission-state">{urgencyLabel}</span>
          </div>
        </div>

        <h2>{resolvedExam.subjectName}</h2>
        <strong className="sf-exam-mission-date">{dateLabel}</strong>
        <p>
          {resolvedExam.schoolConfirmed
            ? "تم تأكيد هذا الموعد من المدرسة."
            : "الموعد الحالي من جدول مديرية القاهرة المقترح، وليس تأكيدًا من مدرستك. راجع إشعار المدرسة قبل الاعتماد النهائي."}
        </p>

        <div className="sf-exam-mission-timeline">
          {resolvedUpcoming.slice(0, 4).map(item => {
            const isActive = item.subjectId === resolvedExam.subjectId && item.date === resolvedExam.date;
            const itemDate = new Intl.DateTimeFormat("ar-EG", {
              day: "numeric",
              month: "short",
              timeZone: "Africa/Cairo",
            }).format(new Date(item.date + "T12:00:00"));

            if (onSelectExam) {
              return (
                <button
                  key={item.subjectId + item.date}
                  type="button"
                  onClick={() => onSelectExam(item)}
                  aria-pressed={isActive}
                  className={isActive ? "is-active" : ""}
                >
                  <span>{item.subjectName}</span>
                  <small>{itemDate}</small>
                </button>
              );
            }

            return (
              <div key={item.subjectId + item.date} className={isActive ? "is-active" : ""}>
                <span>{item.subjectName}</span>
                <small>{itemDate}</small>
              </div>
            );
          })}
        </div>

        {!resolvedExam.schoolConfirmed && (
          <small className="sf-exam-mission-provenance">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            الجدول مقترح من مديرية القاهرة؛ لم يُؤكد من المدرسة.
          </small>
        )}
      </div>

      <div className="sf-exam-mission-scope">
        <MonthlyExamScopeManager
          subjectId={resolvedExam.subjectId}
          examDate={resolvedExam.date}
          selection={selection ?? undefined}
        />
      </div>
    </section>
  );
}
