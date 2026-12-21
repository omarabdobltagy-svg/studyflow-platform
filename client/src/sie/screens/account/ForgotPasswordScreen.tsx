import React, { useId, useRef, useState } from "react";
import { ArrowRight, Info } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthError, getRecoveryCapability, requestPasswordReset } from "../../core/auth";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import styles from "./recovery.module.css";

/**
 * «نسيت كلمة السر» — the request half.
 *
 * The screen never says whether an address has an account: it says what will
 * happen next, and it says the same thing whether or not the email was sent.
 * The only honest exception is the deployment itself: with no sender configured
 * there is nothing to wait for, so the screen says so instead of leaving the
 * student refreshing his inbox.
 */
export default function ForgotPasswordScreen() {
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const idBase = useId();

  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ messageAr: string; delivery: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* undefined = لسه مش عارفين. والشاشة مابتوعدش بحاجة قبل ما تعرف. */
  const [capability, setCapability] = useState<"sent" | "unavailable" | undefined>(undefined);

  React.useEffect(() => {
    let alive = true;
    void getRecoveryCapability().then((value) => {
      if (alive) setCapability(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  /* الشاشة بتحكي بنفس الاسم اللي بقية الصفحة بتستخدمه. */
  const resetOff = capability === "unavailable";

  useScreenEntrance(rootRef, "account-forgot");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = identifier.trim();
    if (!value) {
      setError("اكتب البريد الإلكتروني اللي سجلت بيه.");
      inputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await requestPasswordReset(value);
      setSent({ messageAr: result.messageAr, delivery: result.delivery });
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "حصل خطأ غير متوقع — جرّب تاني");
    } finally {
      setSubmitting(false);
    }
  }

  const errorId = `${idBase}-error`;

  return (
    <ScreenFrame accent="none">
      <div className={styles.page}>
        <header className={styles.topBar}>
          <MehwarLockup size="md" showSubline />
          <Link href="/account" className={styles.back}>
            رجوع
            <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.intro} data-entrance="true">
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              مِحور · الحساب
            </p>
            <h1 className={styles.headline}>
              <span className={styles.headlineLine}>نسيت كلمة السر؟</span>{" "}
              <span className={styles.headlineMuted}>
                {capability === "sent" ? "هنبعتلك رابط." : "الاسترجاع لسه مش متفعّل."}
              </span>
            </h1>
            <p className={styles.description}>
              {capability === "sent"
                ? "اكتب البريد اللي سجلت بيه، والرابط بيوصلك في دقايق. الرابط صالح لمدة ساعة، وبيشتغل مرة واحدة."
                : "استرجاع كلمة السر مش متفعّل على النسخة دي."}
            </p>
          </section>

          <section className={styles.panel} data-entrance="true" aria-labelledby={`${idBase}-title`}>
            <div className={styles.panelHead}>
              <span className={styles.panelIndex}>MEHWAR / ACCOUNT</span>
              <h2 id={`${idBase}-title`} className={styles.panelTitle}>
                {sent ? "بص على بريدك" : "استرجاع كلمة السر"}
              </h2>
              {!sent && !resetOff && (
                <p className={styles.panelSub}>
                  {capability === "sent"
                    ? "الاسترجاع بالإيميل. ولو حسابك على رقم موبايل من غير بريد متسجل، مفيش رابط يوصلك."
                    : "استرجاع كلمة السر مش متفعّل على النسخة دي."}
                </p>
              )}
            </div>

            {resetOff ? (
              <>
                <p className={styles.notice} role="status">
                  <Info size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>استرجاع كلمة السر مش متفعّل على النسخة دي.</span>
                </p>
                <Button
                  type="button"
                  variant="quiet"
                  fullWidth
                  className={styles.submit}
                  onClick={() => setLocation("/account")}
                >
                  رجوع لتسجيل الدخول
                </Button>
              </>
            ) : sent ? (
              <>
                <p className={styles.notice} role="status">
                  <Info size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>{sent.messageAr}</span>
                </p>
                <Button
                  type="button"
                  variant="quiet"
                  fullWidth
                  className={styles.submit}
                  onClick={() => setLocation("/account")}
                >
                  رجعت أفتكرها — تسجيل الدخول
                </Button>
                {sent.delivery !== "unavailable" && (
                  <button type="button" className={styles.linkButton} onClick={() => setSent(null)}>
                    مش وصل؟ جرّب عنوان تاني
                  </button>
                )}
              </>
            ) : (
              <form className={styles.form} noValidate onSubmit={handleSubmit}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`${idBase}-identifier`}>
                    البريد الإلكتروني
                  </label>
                  <input
                    ref={inputRef}
                    id={`${idBase}-identifier`}
                    className={styles.fieldInput}
                    type="email"
                    name="identifier"
                    autoComplete="email"
                    inputMode="email"
                    dir="ltr"
                    placeholder="name@example.com"
                    value={identifier}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      setError(null);
                    }}
                  />
                </div>

                {error && (
                  <p className={styles.fieldError} id={errorId} role="alert">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="editorialCta"
                  fullWidth
                  className={styles.submit}
                  loading={submitting}
                  disabled={submitting}
                >
                  ابعتلي رابط
                </Button>
              </form>
            )}
          </section>
        </main>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>الرابط بيوصل على البريد اللي في حسابك بس.</span>
        </footer>
      </div>
    </ScreenFrame>
  );
}
