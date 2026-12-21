import React from "react";
import { useLocation } from "wouter";
import { MehwarLockup } from "../../design/MehwarLockup";
import { arDigits } from "../../copy/ar";
import { g, setGender, useGender } from "../../copy/gender";
import { useBootstrap } from "../../core/hooks";
import { approximateExams, usePlanDraft } from "./usePlanDraft";
import { reportSilentFailure } from "../../core/reportFailure";
import { MODE_LABELS, formatMinutes, formatTaskCount, planNumbers, planNumbersState, type PlanModeKey } from "./planMath";
import styles from "./Choice.module.css";

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${AR_MONTHS[(m ?? 1) - 1]} ${arDigits(y)}`;
}

/** تقويم مبني بالإيد: ممنوع أي widget من المتصفح. */
function Calendar({ value, onPick }: { value: string | null; onPick: (iso: string) => void }) {
  const initial = value ? new Date(`${value}T00:00:00Z`) : new Date();
  const [cursor, setCursor] = React.useState({ year: initial.getUTCFullYear(), month: initial.getUTCMonth() });
  const first = new Date(Date.UTC(cursor.year, cursor.month, 1));
  const startWeekday = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: startWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const shift = (delta: number) => {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };
  return (
    <div className={styles.calendar} data-calendar>
      <div className={styles.calHead}>
        <span className={styles.calMonth}>{`${AR_MONTHS[cursor.month]} ${arDigits(cursor.year)}`}</span>
        <div className={styles.calNav}>
          <button type="button" aria-label="الشهر اللي فات" onClick={() => shift(-1)}>›</button>
          <button type="button" aria-label="الشهر اللي جاي" onClick={() => shift(1)}>‹</button>
        </div>
      </div>
      <div className={styles.calGrid}>
        {AR_DAYS.map((day) => (
          <span key={day} className={styles.calDow}>{day.slice(0, 3)}</span>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <span key={`e${index}`} />;
          const iso = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const selected = value === iso;
          return (
            <button
              key={iso}
              type="button"
              className={[styles.calDay, selected ? styles.calDayOn : ""].filter(Boolean).join(" ")}
              aria-pressed={selected}
              onClick={() => onPick(iso)}
            >
              {arDigits(day)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ChoiceScreen() {
  const [, navigate] = useLocation();
  const { data: snapshot } = useBootstrap();
  const { draft, patch } = usePlanDraft();
  useGender();
  /* الجنس المختار هو اللي النصوص بتتقرا بيه، وأول ما يتغير الشاشة بتعيد الرسم. */
  React.useEffect(() => {
    setGender(draft.gender);
  }, [draft.gender]);
  const todayIso = snapshot?.todayIso ?? new Date().toISOString().slice(0, 10);
  const exams = approximateExams(todayIso);
  const [openCal, setOpenCal] = React.useState(false);
  const [picked, setPicked] = React.useState<string | null>(draft.examIso);

  /* مفيش تاريخ مختار: بنحسب على أول يوم في المدى، والسطر تحت بيقول إنه تقديري. */
  const examIso = picked ?? exams.may;
  const numbers = planNumbers(snapshot, examIso, draft.studyDays.length);
  const numbersState = planNumbersState(snapshot);

  /* الحساب اللي خلّص أونبوردنج وبرضه مالوش عدّ = عيب، مش حالة مستخدم.
     بيتسجل مرة واحدة في سجل الأخطاء بدل ما يتخبى تحت «—». */
  React.useEffect(() => {
    if (numbersState !== "broken") return;
    reportSilentFailure("welcome.missingCount", new Error("curriculumTaskCount missing after onboarding"), {
      subjects: snapshot?.roadmap?.subjects.length ?? 0,
      hasRoadmapCount: typeof snapshot?.roadmap?.curriculumTaskCount === "number",
    });
  }, [numbersState, snapshot]);

  const chooseExam = (iso: string, approximate: boolean) => {
    setPicked(iso);
    patch({ examIso: iso, examApproximate: approximate });
  };

  const modeResult = (mode: PlanModeKey): string => {
    /* مفيش أرقام: السطر تحت الشاشة بيقول ليه، فمفيش شرطات جوه الكروت. */
    if (numbersState !== "ready") return "";
    const items = numbers.itemsPerDay;
    const minutes = numbers.minutesPerDay;
    if (mode === "tasks") return items ? `${formatTaskCount(items)} في اليوم` : "—";
    if (mode === "time") return formatMinutes(minutes);
    return `${items ? formatTaskCount(items) : "—"} · ${formatMinutes(minutes)}`;
  };

  return (
    <div className={styles.page} dir="rtl">
      <header className={styles.top}>
        <MehwarLockup size="sm" compactMobile />
      </header>

      <main className={styles.body}>
        <h1 className={styles.title}>امتحانك إمتى؟</h1>
        <p className={styles.sub}>الموعد الرسمي لسه ما اتعلنش. حدد تاريخك من التقويم، وكل الأرقام بتتحسب منه.</p>

        {/* السؤال الأول في المنتج، ومكانه قبل أي حساب: من غير جوابه النصوص
            بتفضل بصيغة واحدة، والطبقة كلها بتشتغل على الافتراضي. */}
        <div className={styles.genderRow} role="radiogroup" aria-label="بتذاكر كذكر ولا أنثى؟">
          <span className={styles.genderLabel}>بتذاكر كـ</span>
          {(["m", "f"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={draft.gender === value}
              className={[styles.genderChip, draft.gender === value ? styles.genderChipOn : ""]
                .filter(Boolean)
                .join(" ")}
              onClick={() => patch({ gender: value })}
            >
              {value === "m" ? "ذكر" : "أنثى"}
            </button>
          ))}
        </div>

        <div className={styles.rangeCard} data-exam-range>
          <span className={styles.rangeText}>
            {`الامتحان بين ${monthLabel(exams.may)} و${monthLabel(exams.june)} — الميعاد الرسمي لسه ما اتعلنش`}
          </span>
        </div>

        <div className={styles.opts}>
          <button
            type="button"
            className={[styles.opt, picked === null ? styles.optOn : ""].filter(Boolean).join(" ")}
            aria-pressed={picked === null}
            onClick={() => {
              setPicked(null);
              patch({ examIso: exams.may, examApproximate: true });
            }}
          >
            <span className={styles.optText}>
              <span className={styles.optMain}>الميعاد التقريبي — مايو {arDigits(exams.may.slice(0, 4))}</span>
              <span className={styles.optSub}>{g("onboard.approx_sub", draft.gender)}</span>
            </span>
            <span className={styles.tagEst}>تقريبي</span>
            {picked === null ? <span className={styles.check}>✓</span> : null}
          </button>

          <button
            type="button"
            className={[styles.opt, styles.optDashed, picked ? styles.optOn : ""].filter(Boolean).join(" ")}
            onClick={() => setOpenCal((current) => !current)}
            aria-expanded={openCal}
          >
            <span className={styles.optText}>
              <span className={styles.optMain}>{g("onboard.pick_date", draft.gender)}</span>
              <span className={styles.optSub}>{picked ? monthLabel(picked) : "من التقويم — مايو أو يونيو"}</span>
            </span>
            {picked ? <span className={styles.check}>✓</span> : <span className={styles.chev}>‹</span>}
          </button>
        </div>

        <p className={styles.warn}>
          <span className={styles.warnDot} aria-hidden="true" />
          الموعد الرسمي لسه ما اتعلنش — ده تقدير، وبتغيّره في أي وقت.
        </p>

        {openCal ? (
          <div className={styles.calWrap}>
            <Calendar
              value={picked}
              onPick={(iso) => {
                chooseExam(iso, false);
                setOpenCal(false);
              }}
            />
          </div>
        ) : null}

        <p className={styles.seclabel}>وخطتك تكون إزاي؟</p>
        <div className={styles.modes}>
          {(["tasks", "time", "both"] as PlanModeKey[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={[styles.mode, draft.mode === mode ? styles.modeOn : ""].filter(Boolean).join(" ")}
              aria-pressed={draft.mode === mode}
              onClick={() => patch({ mode })}
            >
              <span className={styles.modeTop}>
                <span className={styles.modeName}>{MODE_LABELS[mode]}</span>
                {mode === "both" ? <span className={styles.def}>الافتراضي</span> : null}
                <span className={styles.modeValue}>{modeResult(mode)}</span>
              </span>
              <span className={styles.modeWhy}>
                {mode === "tasks"
                  ? g("onboard.mode.tasks", draft.gender)
                  : mode === "time"
                    ? "كل يوم عدد ساعات، والساعة تخلص."
                    : "الوقت كحد أقصى، والمهام هدف — اللي يخلص الأول يوقف اليوم."}
              </span>
            </button>
          ))}
        </div>

        {numbersState === "ready" ? (
          <div className={styles.eq}>
            <div className={styles.eqRow}>
              <span>مهام المنهج</span>
              <span className={styles.n}>{numbers.items ? arDigits(numbers.items) : "—"}</span>
            </div>
            <div className={styles.eqRow}>
              <span>{`÷ أيام المذاكرة (من ${numbers.days ? arDigits(numbers.days) : "—"} يوم فاضل)`}</span>
              <span className={styles.n}>{numbers.studyDays ? arDigits(numbers.studyDays) : "—"}</span>
            </div>
            <div className={[styles.eqRow, styles.eqRes].join(" ")}>
              <span>= كل يوم</span>
              <span className={styles.eqValue}>{modeResult(draft.mode)}</span>
            </div>
          </div>
        ) : numbersState === "incomplete" ? (
          <p className={styles.eqNote}>كمّل بياناتك ونحسبلك خطتك</p>
        ) : numbersState === "broken" ? (
          <p className={styles.eqNote}>
            تعذّر حساب أرقام خطتك دلوقتي.{" "}
            <button type="button" className={styles.eqRetry} onClick={() => window.location.reload()}>
              حدّث الصفحة
            </button>
          </p>
        ) : null}
        <p className={styles.logic}>لو خلّصت المهام بدري، يومك خلص. ولو الوقت خلص، الباقي يروح لبكرة.</p>
      </main>

      <footer className={styles.footer}>
        <button type="button" className={styles.cta} onClick={() => navigate("/start")}>
          يلا نبنيها
        </button>
      </footer>
    </div>
  );
}
