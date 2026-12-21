import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { ScreenFrame } from "../../design/accent";
import { MehwarLockup } from "../../design/MehwarLockup";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import { StepPlan, type PlanPreview } from "./StepPlan";
import { StepSystem } from "./StepSystem";
import {
  clearDraft,
  emptyDraft,
  readDraft,
  resolveSubjects,
  missingElectiveGroup,
  requiredElectiveGroups,
  FLOW_LAST_STEP,
  saveDraft,
  stepIssues,
  type StartDraft,
} from "./flow";
import { coreApiClient, readDevQueryParam } from "../../core/client";
import { reportSilentFailure } from "../../core/reportFailure";
import { useQueryClient } from "@tanstack/react-query";
import { g, getGender, setGender, useGender } from "../../copy/gender";
import { readPlanDraft } from "../onboard/usePlanDraft";
import { journeyLabel } from "./steps";
import { useViewer } from "../../core/hooks";
import styles from "./StartFlow.module.css";
import { knownMinutesOf } from "../../core/estimate";

/* The three screens this flow owns. The journey's own counter (welcome,
   details, account, profile, settings) is a different, longer number. */
/* الخطوة ٢ = النظام والسنة والشعبة ومادة التخصص، وبعدها الحساب مباشرة.
   المدرسين و«واقف فين» والأيام انتقلوا لخطوة إكمال الملف. */
const FLOW_SCREENS = 2;
/* أول أسبوع من الخطة الحقيقية بيتعرض، والباقي بيتقال عدده. */
const PREVIEW_DAYS = 7;

export default function StartFlow() {
  const [, navigate] = useLocation();
  const { data: viewer } = useViewer();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<StartDraft>(() => (typeof window === "undefined" ? emptyDraft : readDraft()));
  useGender();
  /* الجنس اتسأل في شاشة الترحيب قبل الشاشة دي، والحفظ بيقراه من المخزن. */
  useEffect(() => {
    setGender(readPlanDraft().gender);
  }, []);
  const [resumed, setResumed] = useState(() => draft.step > 1);
  const [showIssues, setShowIssues] = useState(false);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useScreenEntrance(bodyRef, `start-${draft.step}`);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  /* The answers belong to the account, not to this browser: each step is sent
     as it is answered, so a refresh or a closed tab picks up where it stopped
     instead of starting over on step 1. */
  useEffect(() => {
    const timer = setTimeout(() => {
      void coreApiClient
        .saveOnboardingDraft(draft as unknown as Record<string, unknown>)
        /* الدفت ده هو اللي الحساب بيتعمل من إجاباته. لو الحفظ فشل بصمت، الطالب
           بيكمّل وهو فاكر إن شغله محفوظ. */
        .catch((error) =>
          reportSilentFailure("start-save-draft", error, {
            step: draft.step,
            systemId: draft.systemId,
            trackId: draft.trackId,
          }),
        );
    }, 400);
    return () => clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    if (draft.step > 1 || draft.studentName || draft.systemId) return;
    let alive = true;
    void coreApiClient
      .readOnboardingDraft()
      .then((res) => {
        if (!alive || !res?.draft) return;
        const stored = res.draft as unknown as StartDraft;
        if (!stored || !stored.step) return;
        setDraft(stored);
        saveDraft(stored);
        setResumed(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setShowIssues(false);
  }, [draft.step]);

  /* The questions are an offer. Step two is the only one that asks about every
     subject, and a student who does not want to answer now moves on to the plan
     with what he has instead of being held at the door. */
  const [skipProgress, setSkipProgress] = useState(false);
  const issues = skipProgress ? [] : stepIssues(draft, draft.step);
  /* The plan is the last thing this flow shows: it is the value the visitor
     came for, and it comes before the account, never after it. */
  const isLast = draft.step === FLOW_LAST_STEP;

  function patch(next: Partial<StartDraft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function goNext() {
    if (issues.length > 0) {
      /* A focusable button that looks disabled and silently refuses is a dead
         button. The refusal says what is missing and brings it into view. */
      setShowIssues(true);
      requestAnimationFrame(() => {
        const alert = document.querySelector('[role="alert"]');
        alert?.scrollIntoView({ block: "center", behavior: "smooth" });
        (alert as HTMLElement | null)?.focus({ preventScroll: true });
      });
      return;
    }
    if (isLast) {
      /* The plan the flow just showed is the one the account keeps: it is saved
         before the account screen, and the sign-up carries it over instead of
         leaving the student on the demo plan. */
      const profile = buildProfile(draft);
      setSaving(true);
      void coreApiClient
        .saveOnboarding(profile, `onb_${Date.now()}`)
        .then((res) => {
          /* الخطة اللي الحساب حفظها هي اللي الشاشة الجاية المفروض تعرضها.
             من غير كده الشاشة بتفتح على الكاش القديم (الخطة الفاضية) وتقول
             «٠ مهمة» لحد ما الطالب يعمل reload — أول دقيقة في عمر المنتج. */
          qc.setQueryData(
            ["sie", "bootstrap", readDevQueryParam("scenario") ?? "default", readDevQueryParam("state") ?? "live"],
            res.snapshot,
          );
        })
        /* الحفظ قبل شاشة الحساب كان بيفشل في صمت كمان: البلاغ بيقول السبب
           بدل ما الطالب يوصل لخطة فاضية. */
        .catch((error) =>
          reportSilentFailure("start-save-plan", error, {
            step: draft.step,
            systemId: draft.systemId,
            trackId: draft.trackId,
            subjects: profile.subjectIds.length,
          }),
        )
        .finally(() => {
          setSaving(false);
          /* Someone already signed in does not need the account screen again:
             the answers are on the account, so the flow ends on the plan.
             A visitor is sent to the account screen once, to keep the plan. */
          navigate(viewer?.authenticated ? "/horizon" : "/account?from=flow");
        });
      return;
    }
    patch({ step: draft.step + 1 });
    setSkipProgress(false);
    bodyRef.current?.scrollTo({ top: 0 });
  }

  /* المعاينة بتيجي من نفس المحرك اللي بيبني الخطة الحقيقية: بنحفظ الإجابات
     هنا (على حالة الزائر) وبنقرا أرقام الخطة اللي رجعت. الحساب بعد كده
     بياخد نفس الحالة، فالمعاينة والخطة رقم واحد مش رقمين. */
  const [preview, setPreview] = React.useState<PlanPreview | null>(null);
  const previewFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (draft.step !== 3) return;
    const profile = buildProfile(draft);
    const fingerprint = JSON.stringify(profile);
    if (previewFor.current === fingerprint) return;
    previewFor.current = fingerprint;
    let alive = true;
    void coreApiClient
      .saveOnboarding(profile, `prev_${Date.now()}`)
      .then((res) => {
        if (!alive) return;
        const days = res.snapshot?.plan?.days ?? [];
        const nodes = days.flatMap((day) => day.nodes);
        const first = days.slice(0, PREVIEW_DAYS).map((day) => ({
          date: day.date,
          dayLabel: day.dayLabel,
          nodes: (day.nodes ?? []).map((node) => ({
            id: node.id,
            title: node.title,
            subjectName: node.subjectName,
            estimateMin: knownMinutesOf(node),
            kind: String(node.kind),
          })),
        }));
        setPreview({
          days: days.length,
          steps: nodes.length,
          minutes: nodes.reduce((sum, node) => sum + (knownMinutesOf(node)), 0),
          realDays: first,
          restDays: Math.max(days.length - first.length, 0),
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [draft]);

  function goBack() {
    if (draft.step === 1) {
      navigate("/welcome");
      return;
    }
    patch({ step: draft.step - 1 });
    bodyRef.current?.scrollTo({ top: 0 });
  }

  function leaveForToday() {
    /* Nothing to answer to get in: the draft is saved step by step, so this
       only decides where the student lands now. A visitor keeps looking around
       as a guest instead of being pushed into the account form. */
    if (viewer?.authenticated || viewer?.mode === "guest") navigate("/horizon");
    else navigate("/welcome");
  }

  function startOver() {
    /* Re-answering the questions throws away the answers and the plan they
       built, so it asks first. */
    const confirmed = typeof window === "undefined" ? false : window.confirm("نبدأ الأسئلة من الأول؟ الخطة اللي اتبنت من إجاباتك هتتشال، ودروسك اللي خلصتها هتفضل.");
    if (!confirmed) return;
    clearDraft();
    setDraft({ ...emptyDraft });
    setResumed(false);
    void coreApiClient
      .resetOnboarding()
      .catch((error) => reportSilentFailure("start-reset", error, { step: draft.step }));
  }

  return (
    <ScreenFrame accent="none">
      <div className={styles.shell}>
        <header className={styles.topBar}>
          <MehwarLockup size="sm" compactMobile />
          <div className={styles.stepMeta}>
            <span className={styles.stepCount}>{journeyLabel("details")}</span>
            {resumed && (
              <button type="button" className={styles.resetLink} onClick={startOver}>
                {g("start.restart")}
              </button>
            )}
          </div>
        </header>

        <div
          className={styles.progress}
          dir="rtl"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={FLOW_SCREENS}
          aria-valuenow={draft.step}
          aria-label="تقدم إعداد الملف"
        >
          {Array.from({ length: FLOW_SCREENS }, (_, index) => (
            <span
              key={index}
              className={[styles.progressSeg, index < draft.step ? styles.progressDone : ""].join(" ")}
              aria-hidden="true"
            />
          ))}
        </div>

        <main ref={bodyRef} className={styles.body}>
          <div className={styles.stepBody}>
            {draft.step === 1 && <StepSystem draft={draft} patch={patch} />}
            {draft.step === 2 && <StepPlan draft={draft} preview={preview} onEdit={() => patch({ step: 1 })} />}
          </div>
        </main>

        <footer className={styles.footer}>
          <div className={styles.footerInner}>
            <button type="button" className={styles.backButton} onClick={goBack}>
              <ArrowRight size={16} strokeWidth={1.8} />
              رجوع
            </button>

            {/* The questions are an offer, not a gate: a student who came to
                study today leaves them here and finds them in الإعدادات. The
                answers given so far are already saved, so nothing is lost. */}
            {draft.step === 1 ? (
              /* «عدّي للخطة» مش موجود للشعبة اللي ليها مادة تخصص: السكيب كان
                 بيسيب الطالب بمنهج ناقص. باقي الشعب بتعدّي عادي. */
              missingElectiveGroup(draft) || requiredElectiveGroups(draft).length > 0 ? null : (
                <button
                  type="button"
                  className={styles.skipLink}
                  onClick={() => {
                    setSkipProgress(true);
                    /* التدفق خطوتين (`FLOW_SCREENS = 2`). `step: 3` كان بيعدّي
                       آخر خطوة فالجسم بيرندر صفر حاجة — الطالب بيدوس «عدّي
                       للخطة» فيطلع على شاشة فاضية. الخطة عندها في خطوة ٢. */
                    patch({ step: 2 });
                    bodyRef.current?.scrollTo({ top: 0 });
                  }}
                >
                  عدّي للخطة
                </button>
              )
            ) : (
              <button type="button" className={styles.skipLink} onClick={leaveForToday}>
                {g("start.later")}
              </button>
            )}

            <div className={styles.nextWrap}>
              {showIssues && issues.length > 0 && (
                <p className={styles.issueLine} role="alert" tabIndex={-1}>
                  <span className={styles.issueDot} aria-hidden="true" />
                  {issues[0]}
                </p>
              )}
              <Button
                type="button"
                variant="editorialCta"
                onClick={goNext}
                className={[styles.nextButton, issues.length > 0 ? styles.nextIncomplete : ""]
                  .filter(Boolean)
                  .join(" ")}
              >
                {isLast ? (viewer?.authenticated ? g("start.save_plan") : g("start.save_plan_account")) : "التالي"}
                {isLast ? <Check size={18} strokeWidth={2} /> : <ArrowLeft size={18} strokeWidth={1.8} />}
              </Button>
            </div>
          </div>
        </footer>
      </div>
    </ScreenFrame>
  );
}

/** إجابات الطالب بالشكل اللي المحرك بيقراه — مكان واحد للمعاينة وللحفظ. */
function buildProfile(draft: StartDraft) {
  const subjects = resolveSubjects(draft);
  return {
    studentName: draft.studentName,
    phone: draft.phone,
    /* ذكر ولا أنثى كما اختاره في الترحيب. null يعني ما سألناش بعد، والسيرفر
       بيحفظها كده بدل ما يخمّن. */
    gender: getGender(),
    systemId: draft.systemId,
    gradeYear: draft.gradeYear,
    trackId: draft.trackId,
    subjectIds: subjects.map((subject) => subject.catalogId).filter((id): id is string => Boolean(id)),
    electiveSubjectIds: Object.values(draft.electiveChoice).filter(Boolean),
    customSubjects: draft.customSubjects,
    progress: draft.progress,
    /* أين يقف في كل فرع: { lastReachedNodeId, gaps } — ده اللي المحرك بيقراه
       بدل أي «وضع». المدرسين وأيام الأسبوع ووقت اليوم بيسافروا معاه. */
    branchStand: draft.branchStand,
    teacherBySubject: draft.teacherBySubject,
    studyDays: draft.studyDays,
    dayMinutes: draft.dayMinutes,
  };
}
