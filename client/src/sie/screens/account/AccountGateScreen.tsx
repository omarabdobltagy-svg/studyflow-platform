import React, { useId, useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Info, LockKeyhole, Moon, ShieldCheck, Sun, UserRound } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthError, createLocalAccount, enterGuestMode, forgetDeviceDrafts, signIn, signUp } from "../../core/auth";
import { enterDemoMode } from "../../core/demo";
import { isProfileDone } from "../../core/profileProgress";
import { journeyLabel } from "../start/steps";
import { clearDraft, draftIsFromThisSession, readDraft, resolveSubjects } from "../start/flow";
import { coreApiClient } from "../../core/client";
import { ScreenFrame } from "../../design/accent";
import { MehwarLockup } from "../../design/MehwarLockup";
import { useSieTheme } from "../../design/theme";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, IconButton } from "../../primitives";
import { num } from "../../copy/format";
import { TRIAL_DAYS } from "@shared/trial";
import styles from "./AccountGateScreen.module.css";

type AccountMode = "login" | "register";
type FieldKey = "displayName" | "identifier" | "password";
type FieldErrors = Partial<Record<FieldKey, string>>;

/* The forms the server accepts for a phone (normalizeAuthIdentifier): the local
   11 digits, the same with the country code, or the number as the account stores
   it. The form used to accept the local shape only, so the number printed on the
   student's own account (+2011...) was rejected here before it ever reached the
   server that would have accepted it. */
const PHONE_RE = /^(?:01[0125]\d{8}|201[0125]\d{8}|\+201[0125]\d{8}|00201[0125]\d{8}|\+[1-9]\d{7,14})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Account gate.
 *
 * Signing in means the server said yes: this screen calls /api/core/auth and
 * shows the worker's own sentence when it refuses (wrong password, unknown
 * account, duplicate signup, locked after repeated failures). It used to create
 * a local account and navigate, which let any phone number with any password
 * through; that path now exists only for a build whose server has no account
 * store at all (503), and the screen says so out loud when it happens.
 */
/**
 * The visitor's own answers, written to the account he just made.
 *
 * Everything here came from the flow's draft; a sign-in never touches it, so a
 * returning student's plan is never overwritten by an empty draft.
 */
async function carryGuestAnswersToAccount(displayName: string): Promise<void> {
  /* A draft sitting in localStorage is not proof that these answers are this
     visitor's: a shared phone keeps the last student's draft until somebody
     clears it, and carrying it wrote his subjects and his exam date into a
     brand-new account. Only a draft filled in in this tab counts. Anything
     older is dropped here, so the next account on this device starts from the
     setup questions instead of inheriting a stranger's plan. */
  if (!draftIsFromThisSession()) {
    clearDraft();
    return;
  }
  const draft = readDraft();
  const subjects = resolveSubjects(draft);
  if (subjects.length === 0 && !draft.systemId) return;
  const profile = {
    studentName: displayName || draft.studentName,
    phone: draft.phone,
    systemId: draft.systemId,
    gradeYear: draft.gradeYear,
    trackId: draft.trackId,
    subjectIds: subjects.map((subject) => subject.catalogId).filter((id): id is string => Boolean(id)),
    electiveSubjectIds: Object.values(draft.electiveChoice).filter(Boolean),
    customSubjects: draft.customSubjects,
    progress: draft.progress,
  };
  try {
    await coreApiClient.saveOnboarding(profile, `carry_${Date.now()}`);
    await coreApiClient.saveOnboardingDraft({ ...draft, ...profile } as unknown as Record<string, unknown>);
    /* The answers are the account's now; the device keeps no copy that the
       next visitor could inherit. */
    clearDraft();
  } catch {
    /* The account still opens; the profile step writes the same answers again
       with the guardian number, so nothing is lost by a failed carry. */
  }
}

export default function AccountGateScreen() {
  const { theme, toggleTheme } = useSieTheme();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const idBase = useId();

  /* Arriving from the plan means the visitor already built something worth
     keeping, so the form opens on «إنشاء حساب». A returning student who came
     for the gate itself opens on sign-in. */
  const cameFromPlan =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "flow";
  const [mode, setMode] = useState<AccountMode>(cameFromPlan ? "register" : "login");
  const [identifier, setIdentifier] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deviceNote, setDeviceNote] = useState<string | null>(null);

  const displayNameRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  /* Consent and the guardian's number are part of registering, not a banner
     afterwards: the account records the version he accepted and when. */
  const [termsAccepted, setTermsAccepted] = useState(false);
  /* موافقة ولي الأمر إقرار لوحده: اللي أقل من ١٨ مش هو اللي بيوافق عن نفسه. */
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [guardianPhone, setGuardianPhone] = useState("");
  /* نظام مش مخدوم لسه = قايمة انتظار، مش رفض. */
  const [waitlistTrack, setWaitlistTrack] = useState<"" | "general_secondary" | "other_system">("");
  const fieldRefs = {
    displayName: displayNameRef,
    identifier: identifierRef,
    password: passwordRef,
  } as const;

  useScreenEntrance(rootRef, "account-gate");

  const isRegister = mode === "register";

  function switchMode(next: AccountMode) {
    if (next === mode) return;
    setMode(next);
    setErrors({});
    setFormError(null);
    setDeviceNote(null);
  }

  function clearError(key: FieldKey) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setFormError(null);
  }

  function validate(): FieldErrors {
    const next: FieldErrors = {};

    if (isRegister && displayName.trim().length < 2) {
      next.displayName = "اكتب الاسم اللي هيظهر في حسابك.";
    }

    const id = identifier.trim();
    if (!id) {
      next.identifier = "اكتب رقم الموبايل أو البريد الإلكتروني.";
    } else if (id.includes("@")) {
      if (!EMAIL_RE.test(id)) next.identifier = "البريد الإلكتروني شكله مش مكتمل.";
    } else if (!PHONE_RE.test(id)) {
      next.identifier = "رقم الموبايل لازم يكون 11 رقم يبدأ بـ 01، أو بصيغة دولية زي +2011...";
    }

    if (isRegister && !termsAccepted) {
      next.identifier = next.identifier ?? "لازم توافق على شروط الاستخدام وسياسة الخصوصية.";
    }
    if (isRegister && !guardianConsent) {
      next.identifier = next.identifier ?? "لازم تأكيد موافقة ولي أمرك على فتح الحساب.";
    }
    if (isRegister && guardianPhone.trim() && !PHONE_RE.test(guardianPhone.trim())) {
      next.identifier = next.identifier ?? "رقم ولي الأمر مش مظبوط — اكتبه 11 رقم يبدأ بـ 01.";
    }

    if (!password) {
      next.password = "اكتب كلمة المرور.";
    } else if (isRegister && password.length < 8) {
      next.password = "كلمة المرور لازم تكون 8 أحرف على الأقل.";
    }

    return next;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = validate();
    setErrors(next);
    setFormError(null);
    const firstKey = (Object.keys(next) as FieldKey[])[0];
    if (firstKey) {
      fieldRefs[firstKey].current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        await signUp(identifier.trim(), password, displayName.trim(), {
          termsAccepted,
          guardianConsent,
          guardianPhone: guardianPhone.trim() || null,
          waitlistTrack: waitlistTrack || null,
        });
        /* The questions were answered before this account existed, so the
           answers were stored under the visitor's session. They are sent again
           now that the session is the account's own: the work done as a guest
           becomes the plan of the account, not an empty one. Nothing is asked
           a second time — this reads the draft the flow already saved. */
        await carryGuestAnswersToAccount(displayName.trim());
        /* Whatever the previous visitor left on this device — his setup draft,
           his plan choices, his cached week — ends here. The account just made
           is the only one whose answers count from now on. */
        forgetDeviceDrafts();
      } else {
        await signIn(identifier.trim(), password);
      }
      /* Only the server can say a sign-in succeeded. Getting here means it did.
         A student who has not completed his profile lands on that step once;
         everyone else goes straight to the plan. The gate is passed once, not
         twice in the same journey. */
      /* اللي على القايمة بيروح يشوف حالته، مش على خطة مش موجودة. */
      window.location.assign(waitlistTrack ? "/waitlist" : isProfileDone() ? "/horizon" : "/profile");
    } catch (error) {
      if (error instanceof AuthError && error.status === 503) {
        // A build with no account store behind it: there is nothing to sign in
        // to. Keep the app usable with an account on this device, and say so
        // instead of pretending the account lives on a server.
        createLocalAccount(displayName.trim() || identifier.trim(), identifier.trim());
        setDeviceNote(
          "النسخة دي مش مربوطة بقاعدة بيانات، فالحساب بيتحفظ على الجهاز ده لوحده. أول ما الحساب يتوصل بالسيرفر هتسجل من جديد.",
        );
        window.setTimeout(() => window.location.assign("/profile"), 1600);
        return;
      }
      if (error instanceof AuthError) {
        setFormError(error.message);
        if (error.status === 401) passwordRef.current?.focus();
        return;
      }
      setFormError("حصل خطأ غير متوقع — جرّب تاني");
    } finally {
      setSubmitting(false);
    }
  }

  const identifierErrorId = `${idBase}-identifier-error`;
  const passwordErrorId = `${idBase}-password-error`;
  const nameErrorId = `${idBase}-name-error`;
  const noticeId = `${idBase}-notice`;

  return (
    <ScreenFrame accent="none">
      <div className={styles.page}>
        <header className={styles.topBar}>
          <MehwarLockup size="md" showSubline />
          <IconButton
            aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={19} strokeWidth={1.6} /> : <Moon size={19} strokeWidth={1.6} />}
          </IconButton>
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.intro} data-entrance="true">
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              مِحور · {journeyLabel("account")}
            </p>

            <h1 className={styles.headline}>
              <span className={styles.headlineLine}>خطتك جاهزة —</span>{" "}
              <span className={styles.headlineMuted}>محتاجة حساب يحفظها.</span>
            </h1>

            <p className={styles.description}>
              الخطوة اللي فاتت بنت خطتك فعلاً — الحساب بيحفظها على كل جهاز.
            </p>

          </section>

          <section className={styles.panel} data-entrance="true" aria-labelledby={`${idBase}-title`}>
            <div className={styles.panelHead}>
              <span className={styles.panelIndex}>MEHWAR / ACCOUNT</span>
              <h2 id={`${idBase}-title`} className={styles.panelTitle}>
                {isRegister ? "إنشاء حساب" : "تسجيل الدخول"}
              </h2>
              <p className={styles.panelSub}>
                {isRegister
                  ? "خطوة واحدة، وملفك الدراسي يبقى معاك على أي جهاز."
                  : "ادخل على ملفك الدراسي من أي جهاز."}
              </p>
            </div>

            <div className={styles.modeSwitch} role="tablist" aria-label="نوع الحساب">
              <button
                type="button"
                role="tab"
                id={`${idBase}-tab-login`}
                aria-selected={!isRegister}
                aria-controls={`${idBase}-panel`}
                tabIndex={isRegister ? -1 : 0}
                className={[styles.modeButton, !isRegister ? styles.modeActive : ""].filter(Boolean).join(" ")}
                onClick={() => switchMode("login")}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    switchMode(isRegister ? "login" : "register");
                  }
                }}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                role="tab"
                id={`${idBase}-tab-register`}
                aria-selected={isRegister}
                aria-controls={`${idBase}-panel`}
                tabIndex={isRegister ? 0 : -1}
                className={[styles.modeButton, isRegister ? styles.modeActive : ""].filter(Boolean).join(" ")}
                onClick={() => switchMode("register")}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    switchMode(isRegister ? "login" : "register");
                  }
                }}
              >
                إنشاء حساب
              </button>
            </div>

            <form
              id={`${idBase}-panel`}
              className={styles.form}
              role="tabpanel"
              aria-labelledby={`${idBase}-tab-${isRegister ? "register" : "login"}`}
              noValidate
              onSubmit={handleSubmit}
            >
              {isRegister && (
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`${idBase}-name`}>
                    الاسم
                  </label>
                  <input
                    ref={displayNameRef}
                    id={`${idBase}-name`}
                    className={styles.fieldInput}
                    type="text"
                    name="displayName"
                    autoComplete="name"
                    placeholder="الاسم اللي يظهر في حسابك"
                    value={displayName}
                    aria-invalid={errors.displayName ? true : undefined}
                    aria-describedby={errors.displayName ? nameErrorId : undefined}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      clearError("displayName");
                    }}
                  />
                  {errors.displayName && (
                    <p className={styles.fieldError} id={nameErrorId} role="alert">
                      {errors.displayName}
                    </p>
                  )}
                </div>
              )}

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`${idBase}-identifier`}>
                  رقم الموبايل أو البريد الإلكتروني
                </label>
                <input
                  ref={identifierRef}
                  id={`${idBase}-identifier`}
                  className={styles.fieldInput}
                  type="text"
                  name="identifier"
                  autoComplete="username"
                  inputMode="text"
                  dir="auto"
                  placeholder="01XXXXXXXXX أو name@example.com"
                  value={identifier}
                  aria-invalid={errors.identifier ? true : undefined}
                  aria-describedby={errors.identifier ? identifierErrorId : undefined}
                  onChange={(event) => {
                    setIdentifier(event.target.value);
                    clearError("identifier");
                  }}
                />
                {errors.identifier && (
                  <p className={styles.fieldError} id={identifierErrorId} role="alert">
                    {errors.identifier}
                  </p>
                )}
              </div>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`${idBase}-password`}>
                  كلمة المرور
                </label>
                <div className={styles.passwordWrap}>
                  <input
                    ref={passwordRef}
                    id={`${idBase}-password`}
                    className={styles.fieldInput}
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    placeholder={isRegister ? "8 أحرف على الأقل" : "كلمة المرور"}
                    value={password}
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? passwordErrorId : undefined}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      clearError("password");
                    }}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff size={18} strokeWidth={1.6} /> : <Eye size={18} strokeWidth={1.6} />}
                  </button>
                </div>
                {errors.password && (
                  <p className={styles.fieldError} id={passwordErrorId} role="alert">
                    {errors.password}
                  </p>
                )}
                {/* الدخول هو اللي محتاج الرابط، فاللينك بيقعد تحته على طول. */}
                {!isRegister && (
                  <button
                    type="button"
                    className={styles.forgotLink}
                    onClick={() => setLocation("/account/forgot")}
                  >
                    نسيت كلمة السر؟
                  </button>
                )}
              </div>

              {/* الموافقة جزء من التسجيل: النسخة اللي اتقبلت بتتسجل على الحساب
                  بتاريخها، وولي الأمر بيدخل رقمه هنا مش في شاشة تانية. */}
              {isRegister && (
                <>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor={`${idBase}-guardian`}>
                      رقم ولي الأمر (لو سنك أقل من ١٨)
                    </label>
                    <input
                      id={`${idBase}-guardian`}
                      className={styles.fieldInput}
                      type="tel"
                      name="guardianPhone"
                      inputMode="tel"
                      placeholder="01xxxxxxxxx"
                      value={guardianPhone}
                      onChange={(event) => setGuardianPhone(event.target.value)}
                    />
                  </div>
                  <div className={styles.field}>
                    <label className={styles.fieldLabel} htmlFor={`${idBase}-system`}>
                      نظامك الدراسي
                    </label>
                    <select
                      id={`${idBase}-system`}
                      className={styles.fieldInput}
                      value={waitlistTrack}
                      onChange={(event) =>
                        setWaitlistTrack(event.target.value as "" | "general_secondary" | "other_system")
                      }
                    >
                      <option value="">تانية بكالوريا</option>
                      <option value="general_secondary">الثانوية العامة</option>
                      <option value="other_system">نظام تاني</option>
                    </select>
                    {waitlistTrack ? (
                      <p className={styles.waitlistNote}>
                        النظام ده لسه مش مفتوح — بنسجّلك في قايمة الانتظار، وبنبلّغك أول ما يفتح.
                      </p>
                    ) : null}
                  </div>
                  <label className={styles.consentRow} htmlFor={`${idBase}-terms`}>
                    <input
                      id={`${idBase}-terms`}
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(event) => setTermsAccepted(event.target.checked)}
                    />
                    <span>
                      أوافق على{" "}
                      <a href="/terms" target="_blank" rel="noreferrer">شروط الاستخدام</a>
                      {" "}و{" "}
                      <a href="/privacy" target="_blank" rel="noreferrer">سياسة الخصوصية</a>.
                    </span>
                  </label>
                  {/* موافقة ولي الأمر إقرار تاني، مش جزء من سطر الشروط: الطالب
                      اللي أقل من ١٨ مش هو اللي بيوافق عن نفسه. */}
                  <label className={styles.consentRow} htmlFor={`${idBase}-guardian-consent`}>
                    <input
                      id={`${idBase}-guardian-consent`}
                      type="checkbox"
                      checked={guardianConsent}
                      onChange={(event) => setGuardianConsent(event.target.checked)}
                    />
                    <span>ولي أمري موافق على فتح الحساب واستخدام المنصة.</span>
                  </label>
                  {/* التجربة بتتقال هنا كمان، مش في بانر جوه التطبيق بس: اللي
                      بيسجل لازم يعرف إن دي تجربة وإن بعدها بفلوس. */}
                  <p className={styles.trialNote}>
                    أول {num(TRIAL_DAYS)} يوم مجانًا. تجربة، وبعدها الاستمرار بفلوس.
                  </p>
                </>
              )}

              {formError && (
                <p className={styles.fieldError} role="alert">
                  {formError}
                </p>
              )}

              {deviceNote && (
                <p className={styles.notice} id={noticeId} role="status">
                  <Info size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>{deviceNote}</span>
                </p>
              )}

              {/* The demo door sits on one line directly above the submit, so
                  the first thing a visitor sees is a way in without an
                  account. It shows the whole platform with a full plan
                  behind it: nothing saved, and no way to touch a real one. */}
              <div className={styles.demoRow}>
                <span className={styles.demoHint}>خطة كاملة للعرض</span>
                <button
                  type="button"
                  className={styles.demoButton}
                  onClick={() => {
                    /* The demo used to set the flag and ask the router to move,
                       and the gate sent the visitor straight back to this page:
                       pressing the button did nothing visible. A real
                       navigation carries ?demo=1, which the app reads before it
                       renders, so the door opens on the first try. */
                    enterDemoMode();
                    window.location.assign("/?demo=1");
                  }}
                >
                  دخول تجريبي
                  <ArrowLeft size={15} strokeWidth={1.9} />
                </button>
              </div>

              <Button
                type="submit"
                variant="editorialCta"
                fullWidth
                className={styles.submit}
                loading={submitting}
                disabled={submitting}
              >
                {isRegister ? "إنشاء الحساب" : "تسجيل الدخول"}
              </Button>
            </form>

            <div className={styles.divider}>
              <span />
              <small>أو</small>
              <span />
            </div>

            <Button
              type="button"
              variant="quiet"
              fullWidth
              className={styles.guestButton}
              onClick={() => {
                /* A guest is not sent back to the welcome screen he just came
                   from: he goes to the plan, and the account stays an offer. */
                enterGuestMode();
                setLocation("/horizon");
              }}
            >
              كمّل كزائر
              <ArrowLeft size={17} strokeWidth={1.8} />
            </Button>
            <p className={styles.guestHint}>الخطة بتتفتح كزائر — الحساب بيحفظها ويوصّل التذكير.</p>
          </section>
        </main>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>
            <LockKeyhole size={13} strokeWidth={1.6} aria-hidden="true" />
            {/* The old label claimed the plan lives on an account. On this
                screen a guest has no account and the session model is
                device-first, so it says what is actually true: the sign-in is
                kept on this device. */}
            دخولك محفوظ على الجهاز ده
          </span>
          <Link href="/welcome" className={styles.footerLink}>
            الرجوع للترحيب
          </Link>
        </footer>
      </div>
    </ScreenFrame>
  );
}
