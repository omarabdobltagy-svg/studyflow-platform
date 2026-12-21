import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { AR } from "../../copy/ar";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { EmptyState, ErrorState, Segmented, Skeleton} from "../../primitives";
import { AppShell, useSheetParams } from "../../shell/AppShell";
import { MonthCalendar, type CalendarDay } from "./MonthCalendar";

import { AR_CARD, arCount, arDigits, formatArabicDateParts } from "../../copy/ar";
import { tasksAr } from "../../copy/format";
import { exactMinutesAr } from "../../copy/ar";
import { weekOf } from "./calendarGrid";
import { WeekAgenda } from "./WeekAgenda";
import { WeekBoard } from "./WeekBoard";
import { NodeSheet, type SheetNode } from "../canvas2/NodeSheet";
import { ProfileBadge } from "../profile/ProfileBadge";
import { CapturedLectures } from "../board/CapturedLectures";
import { WeekColumns } from "./WeekColumns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "./calendarGrid";
import styles from "./WeekScreen.module.css";
import { knownMinutesOf } from "../../core/estimate";

/**
 * الأسبوع as a calendar: a month grid that owns the screen, a week strip for
 * the week you are standing in, and the selected day's plan underneath it.
 * The selected date lives in the URL, so a reload returns to the same day.
 */
type CalendarView = "week" | "month";

/* The calendar is a calendar: two ways to read time, and the day itself lives
   on «المحور». A third tab that showed the same five cards as the plan screen
   made one screen appear twice. */
const VIEW_OPTIONS = [
  { value: "week" as const, label: "أسبوع" },
  { value: "month" as const, label: "شهر" },
];

export function WeekScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const sheets = useSheetParams();
  const actions = useCoreActions();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [sheetNode, setSheetNode] = useState<SheetNode | null>(null);
  /* اليوم المفتوح جوه الأسبوع. الضغط على يوم بيفتحه في مكانه — مش بينقل
     الطالب لصفحة تانية وهو لسه بيسأل «إيه عندي يوم الأربع؟». */
  const [openDay, setOpenDay] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-${snapshot?.plan.days.length ?? 0}`);

  const days = snapshot?.plan.days ?? [];
  /* أيام التجربة الباقية، محسوبة من تاريخ مكتوب على الحساب مش من عدّاد محلي:
     إعادة فتح التطبيق مش بتعيد التجربة. null يعني مفيش تجربة مسجّلة (حساب قديم)
     فمفيش بانر. */
  /* الجهاز خد تجاربه (٣ حسابات): الحساب ده شغال ومحفوظ، بس من غير فترة
     تجريبية. بنقولها بالاسم بدل ما نسيب شاشة من غير أي كلام عن الفلوس. */
  const deviceLimit = (snapshot?.viewer?.trialStatus ?? null) === "device_limit";
  const trialDaysLeft = (() => {
    const endsAt = snapshot?.viewer?.trialEndsAt ?? null;
    if (!endsAt) return null;
    const today = snapshot?.todayIso ?? "";
    if (!today) return null;
    const msLeft = Date.parse(endsAt) - Date.parse(`${today}T00:00:00Z`);
    if (Number.isNaN(msLeft)) return null;
    return Math.max(0, Math.ceil(msLeft / 86400000));
  })();
  const todayIso = days[0]?.date ?? "";
  const fromUrl = new URLSearchParams(search).get("date");
  const selectedIso = fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : todayIso;

  const rawView = new URLSearchParams(search).get("view");
  /* A bare /week opens the view he used last, the same way the dock's link
     does; an explicit param always wins. */
  const rememberedView = (() => {
    try {
      return localStorage.getItem("mehwar.calendar.view");
    } catch {
      return null;
    }
  })();
  const view: CalendarView =
    rawView === "month" || rawView === "week"
      ? rawView
      : rememberedView === "month"
        ? "month"
        : "week";
  /* An old link to a day in the calendar opens the plan instead of a second
     copy of it. */
  const wantsDay = rawView === "day";
  useEffect(() => {
    if (wantsDay) setLocation(`/horizon${selectedIso === todayIso ? "" : `?date=${selectedIso}`}`);
  }, [wantsDay, selectedIso, todayIso, setLocation]);
  const select = (iso: string) => setLocation(`/week?date=${iso}&view=${view}`);
  const setView = (next: CalendarView) => {
    try {
      localStorage.setItem("mehwar.calendar.view", next);
    } catch {
      /* private mode: the dock simply keeps its default */
    }
    setLocation(`/week?date=${selectedIso}&view=${next}`);
  };

  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  /* A subject with no capture behind it is said out loud instead of quietly
     missing from the plan: Arabic's platform is down, so nothing about it is
     known and the plan does not pretend otherwise. */
  const dayNodes = useMemo(
    () =>
      (byDate.get(selectedIso)?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        started: node.started,
        startedPercent: node.startedPercent,
      })),
    [byDate, selectedIso],
  );
  // The week strip is the seven days around the selected day, not the calendar
  // week it happens to sit in. On the last day of a calendar week the strip was
  // six finished days and the student saw an empty week.
  const weekDates = useMemo(() => {
    /* The window is the Saturday-to-Friday week the chosen date sits in, and
       nothing else: a link to Thursday used to open the following week. */
    return weekOf(selectedIso);
  }, [selectedIso]);
  /* The note is about the week on screen, not about the whole plan: a month
     that holds one Arabic lesson must not silence a week that has none, and a
     week that shows an Arabic card must not carry a note saying it has none. */
  const hasArabic = useMemo(
    () =>
      weekDates.some((iso) =>
        (byDate.get(iso)?.nodes ?? []).some((node) => node.subjectName.includes("العربية")),
      ),
    [weekDates, byDate],
  );
  const weekTotals = useMemo(() => {
    let count = 0;
    let minutes = 0;
    /* A total in hours is a claim about every task in it. One task without a
       real duration and the week reports its count only: no hours built from
       numbers the platform never gave. */
    let allKnown = true;
    for (const iso of weekDates) {
      const day = byDate.get(iso);
      if (!day) continue;
      count += day.nodes.length;
      for (const node of day.nodes) {
        if (node.estimateMin > 0) minutes += node.estimateMin;
        else allKnown = false;
      }
    }
    return { count, load: allKnown && count > 0 ? exactMinutesAr(minutes) : null, minutes };
  }, [weekDates, byDate]);

  const weekDays = useMemo(
    () =>
      weekDates.map((iso) => {
        const day = byDate.get(iso);
        return {
          date: iso,
          dayLabel: formatArabicDateParts(iso).full,
          examIds: byDate.get(iso)?.examIds ?? [],
          nodes: (day?.nodes ?? []).map((node) => ({
            id: node.id,
            title: node.title,
            subjectName: node.subjectName,
            estimateMin: node.estimateMin,
            status: node.status,
            started: node.started,
            startedPercent: node.startedPercent,
            movedFrom: (node as unknown as { movedFrom?: string }).movedFrom,
          })),
        };
      }),
    [byDate, weekDates],
  );

  /* بانر التجربة: الطالب لازم يعرف إنه في فترة مجانية وباقي كام يوم، وإن
     انتهاءها مش بيمسح حاجته. مفيش قفل ومفيش بوابة دفع هنا. */
  const trialNotice = deviceLimit || trialDaysLeft !== null ? (
    <div className={styles.trialBanner}>
      <span>
        {deviceLimit
          ? "الجهاز ده خد تجربته المجانية قبل كده. حسابك شغال وكل حاجة فيه محفوظة، ومفيش فترة تجريبية على الحساب ده."
          : trialDaysLeft !== null && trialDaysLeft > 0
            ? `فاضل ${trialDaysLeft} ${trialDaysLeft === 1 ? "يوم" : "أيام"} في تجربتك المجانية — وكل حاجة عندك بتفضل زي ما هي.`
            : "تجربتك المجانية خلصت — وكل حاجة عندك بتفضل زي ما هي."}
      </span>
      <a href="/terms" target="_blank" rel="noreferrer">الشروط</a>
    </div>
  ) : null;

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
    if (days.length === 0) {
      /* الحساب الجديد (ومنهم الرابع على الجهاز) مابيشوفش خطة، فأول شاشة
         بيدخلها هي الفاضية. بانر التجربة لازم يبقى فيها كمان، وإلا الحالة
         الوحيدة اللي محتاجة الكلام ده هي الوحيدة اللي مش بتقوله. */
      return (
        <div className={styles.weekWrap}>
          {trialNotice}
          <EmptyState
            body={AR.week.emptyBody}
            actionLabel={AR.states.emptyAction}
            onAction={() => setLocation("/welcome")}
          />
        </div>
      );
    }

    const calendarDays: CalendarDay[] = days.map((day) => ({
      date: day.date,
      dayLabel: day.dayLabel,
      capMin: day.capMin,
      loadMin: day.loadMin,
      isBuffer: day.isBuffer,
      examIds: day.examIds,
      nodes: day.nodes.map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        lessonLabels: node.lessonLabels,
        source: node.source
          ? { label: node.source.label, teacherName: node.source.teacherName, platform: node.source.platform }
          : null,
        reasonText: node.reason?.text,
      })),
    }));

    const shift = (delta: number) => {
      if (view === "month") {
        const [y, m] = selectedIso.split("-").map(Number);
        const nextMonth = m + delta;
        const year = nextMonth < 1 ? y - 1 : nextMonth > 12 ? y + 1 : y;
        const month = nextMonth < 1 ? 12 : nextMonth > 12 ? 1 : nextMonth;
        // Keep the same day of the month when it exists there, and take the
        // month's last day when it does not. Never drift backwards to the 28th.
        const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const wanted = Number(selectedIso.slice(8, 10)) || 1;
        select(`${year}-${String(month).padStart(2, "0")}-${String(Math.min(wanted, lastDayOfMonth)).padStart(2, "0")}`);
        return;
      }
      select(addDays(selectedIso, 7 * delta));
    };
    /* In the month view the pill names the month on screen, not the selected
       day: «19 ديسمبر» read as the month's own name. The selected day is the
       ringed cell inside the grid. */
    const monthName = formatArabicDateParts(selectedIso).dayMonth.replace(/^[٠-٩0-9]+\s+/, "");
    /* The week's span names the month once: «19 — 25 ديسمبر», not
       «19 ديسمبر — 25 ديسمبر». Two months in one week still name both, because
       there the second name is information, not repetition. */
    const weekSpan = (() => {
      const from = formatArabicDateParts(weekDays[0]?.date ?? selectedIso).dayMonth;
      const to = formatArabicDateParts(weekDays[6]?.date ?? selectedIso).dayMonth;
      const dayOf = (dayMonth: string) => dayMonth.replace(/\s.*$/, "");
      const monthOf = (dayMonth: string) => dayMonth.replace(/^\S+\s+/, "");
      return monthOf(from) === monthOf(to)
        ? `${dayOf(from)} — ${dayOf(to)} ${monthOf(to)}`
        : `${from} — ${to}`;
    })();

    const headText =
      view === "month"
        ? `${monthName} ${selectedIso.slice(0, 4)}`
        : view === "week"
          ? weekSpan
          : formatArabicDateParts(selectedIso).full;

    /* One label for both widths: the narrow pill drops size, never content.
       «ديسمبر» without its year read as this year's December or another one. */
    const shortHeadText = headText;

    return (
      <div className={styles.weekWrap} data-view={view} ref={rootRef}>
        {/* على التليفون الكارت بيدخل في التدفق هنا، في أول الصفحة، بدل ما يعوم
            فوق المحتوى. على الديسكتوب النسخة العايمة هي اللي بتظهر. */}
        <ProfileBadge variant="inline" />
        {/* The plan exists before the interview does: it is built from the
            subjects and the minutes he already has. Finishing the interview
            is an offer on the plan, not a wall in front of it. */}
        {trialNotice}
        {snapshot && !snapshot.settings.interviewCompleted ? (
          <div className={styles.setupBanner}>
            <span>الخطة دي مبنية على اللي عندك — كل ما تكمّل بياناتك، تبقى أدق.</span>
            <button type="button" onClick={() => setLocation("/welcome")}>
              كمّل الإعداد
            </button>
          </div>
        ) : null}
        <NodeSheet
          node={sheetNode}
          active={Boolean(
            sheetNode &&
              weekDays.some((day) =>
                day.nodes.some((n) => n.id === sheetNode.id && n.status !== "done"),
              ),
          )}
          open={Boolean(sheetNode)}
          onOpenChange={(open) => {
            if (!open) setSheetNode(null);
          }}
          completing={actions.completeNode.isPending}
          onComplete={(node) => {
            actions.completeNode.mutate({
              nodeId: node.id,
              actualMin: knownMinutesOf(node),
            });
            setSheetNode(null);
          }}
          onReopen={(node) => {
            actions.reopenNode.mutate({ nodeId: node.id });
            setSheetNode(null);
          }}
        />

        {/* One bar: the nav on the right, the week's total on the left. Two
            stacked rows put the first day halfway down a 800 screen. */}
        <div className={styles.calBar}>
        <header className={styles.calHead}>
          {/* Two arrows move the whole window; the day strip below still jumps
              by day. */}
          {/* In RTL the right arrow moves forward in time. */}
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shift(1)}
            aria-label={view === "month" ? "الشهر الجاي" : "الأسبوع الجاي"}
          >
            {/* In RTL "next" is to the left: the arrow points where the user is
                going, not where the label sits in the DOM. */}
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <label className={styles.datePill}>
            <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" />
            {/* On a 320 screen the pill shows the month without repeating the
                year, so the month itself is never the part that gets cut. */}
            <span className={styles.dateText}>{arDigits(headText)}</span>
            <span className={styles.dateTextShort}>{arDigits(shortHeadText)}</span>
            <input
              type="date"
              className={styles.dateInput}
              value={selectedIso}
              aria-label="اختار يوم"
              onChange={(event) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) select(event.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className={styles.navBtn}
            onClick={() => shift(-1)}
            aria-label={view === "month" ? "الشهر اللي فات" : "الأسبوع اللي فات"}
          >
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          {/* The switch belongs on the same line as the date: four stacked
              controls were pushing the first task below half the screen. */}
          <Segmented<CalendarView>
            value={view}
            onValueChange={setView}
            options={VIEW_OPTIONS}
            ariaLabel="عرض التقويم"
          />
        </header>

        {/* One clear way to the whole plan. The dock stays as it is: this is a
            link on the week, not a new tab. */}


        {/* A screen called «الأسبوع» has to say what the week costs, in the same
            words the day uses for its own total. */}
        {view === "week" ? (
          <p className={styles.weekTotal}>
            {weekTotals.count === 0 ? null : (
              <>
                <strong>{tasksAr(weekTotals.count)}</strong>
                {weekTotals.load ? <span>·</span> : null}
                {/* A count and a spelled-out duration in one line read as two
                    different kinds of number. Both are numerals here, each
                    with its own unit. */}
                {/* «١٥ ساعة» لوحدها مش بتقول مخططة ولا منجزة. الأسبوع بيحكي
                    عن الخطة، فالكلمة مع الرقم. */}
                {weekTotals.load ? <span>{`${weekTotals.load} مخططة`}</span> : null}
              </>
            )}
          </p>
        ) : null}
        </div>

        {/* ملاحظة عن الأسبوع كله: مكانها فوق الجدول تحت الهيدر مع باقي
            معلومات الأسبوع، مش متعلّقة في قاع الصفحة ورا الدوك. */}
        {days.length > 0 && !hasArabic ? (
          <div className={styles.waitingNote}>
            <b>اللغة العربية مش في خطة الأسبوع</b>
            <span>المنصة اللي بتنزّل محاضرات العربي مش بتنشر دلوقتي، فمفيش حصص عربي في الأسبوع ده.</span>
          </div>
        ) : null}

        {/* تبديل أسبوع/شهر بيدخل بحركة، مش بيقطع: المفتاح على الحاوية بيخلّي
            الأنيميشن تعيد نفسها مع كل تبديل. */}
        <div key={view} className={styles.viewSwap}>
        {view === "week" ? (
          <WeekBoard
            days={weekDays.map((day) => ({ date: day.date, nodes: day.nodes, examIds: day.examIds }))}
            todayIso={todayIso}
            openIso={openDay}
            onToggleDay={(iso) => setOpenDay((prev) => (prev === iso ? null : iso))}
            onSelect={(iso) => setLocation(`/horizon?date=${iso}`)}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
            onOpen={(node) => setSheetNode(node)}
          />
        ) : (
          <MonthCalendar
            days={calendarDays}
            todayIso={todayIso}
            selectedIso={selectedIso}
            /* A day pressed in the month opens that day itself: the grid is a
               map, and a map you cannot enter is a picture. */
            onSelect={(iso) => setLocation(`/horizon?date=${iso}`)}
            onComplete={(nodeId, actualMin) => actions.completeNode.mutate({ nodeId, actualMin })}
            view="month"
            hideHead
          />
        )}
        </div>

        {/* آخر البورد: محاضراته الحقيقية من منصاته. مش تاب في الدوك — ده
            مكانها اللي طلبه، تحت خطة الأسبوع وبعدها. */}
        <CapturedLectures
          groups={snapshot?.capturedLectures ?? []}
          days={snapshot?.plan.days ?? []}
          todayIso={snapshot?.todayIso ?? ""}
        />
      </div>
    );
  };

  return (
    <AppShell
      title={view === "week" ? "الأسبوع" : "الشهر"}
      accent="none"
      activeRoute="/week"
      snapshot={snapshot}
    >
      {renderBody()}
    </AppShell>
  );
}
export default WeekScreen;
