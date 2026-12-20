import React, { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Eye, EyeOff, Info } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthError, checkResetToken, resetPassword } from "../../core/auth";
import { isProfileDone } from "../../core/profileProgress";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, Skeleton } from "../../primitives";
import styles from "./recovery.module.css";

/**
 * The page the email link opens: a new password, twice.
 *
 * The link is checked before the fields are drawn. Typing a new password into a
 * dead link and being refused afterwards is the kind of small betrayal that
 * makes a student give up on the account, so the screen says «الرابط انتهى»
 * first and offers the way to get a fresh one.
 */
type LinkState = { phase: "checking" } | { phase: "dead" } | { phase: "ready"; masked: string | null };

function readToken(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

export default function ResetPasswordScreen() {
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const idBase = useId();

  const [link, setLink] = useState<LinkState>({ phase: "checking" });
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useScreenEntrance(rootRef, "account-reset");

  useEffect(() => {
    let cancelled = false;
    const token = readToken();
    if (!token) {
      setLink({ phase: "dead" });
      return;
    }
    checkResetToken(token)
      .then((res) => {
        if (cancelled) return;
        setLink(res.valid ? { phase: "ready", masked: res.masked ?? null } : { phase: "dead" });
      })
      .catch(() => {
        if (!cancelled) setLink({ phase: "dead" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setError("كلمة المرور لازم تكون 8 حروف أو أرقام على الأقل.");
      passwordRef.current?.focus();
      return;
    }
    if (password !== repeat) {
      setError("الكلمتين مش زي بعض — اكتبهم تاني.");
      passwordRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await resetPassword(readToken(), password);
      /* The server signed this device in with the new password: the student
         lands on his own plan, not on the gate. */
      window.location.assign(isProfileDone() ? "/horizon" : "/profile");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "حصل خطأ غير متوقع — جرّب تاني");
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
            شاشة الدخول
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
              <span className={styles.headlineLine}>كلمة سر جديدة</span>{" "}
              <span className={styles.headlineMuted}>وملفك زي ما هو.</span>
            </h1>
            {link.phase === "ready" && (
              <p className={styles.description}>
                {link.masked
                  ? `بتحط كلمة سر لحساب ${link.masked}.`
                  : "بتحط كلمة سر لحسابك."}{" "}
                كل الأجهزة التانية هتخرج، والجهاز ده هيفضل داخل.
              </p>
            )}
          </section>

          <section className={styles.panel} data-entrance="true" aria-labelledby={`${idBase}-title`}>
            <div className={styles.panelHead}>
              <span className={styles.panelIndex}>MEHWAR / ACCOUNT</span>
              <h2 id={`${idBase}-title`} className={styles.panelTitle}>
                {link.phase === "dead" ? "الرابط مش شغال" : "اختار كلمة السر"}
              </h2>
            </div>

            {link.phase === "checking" && <Skeleton variant="workflow" />}

            {link.phase === "dead" && (
              <>
                <p className={styles.notice} role="alert">
                  <Info size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>الرابط ده انتهت صلاحيته أو اتستخدم قبل كده. اطلب رابط جديد وهنبعتهولك على طول.</span>
                </p>
                <Button
                  type="button"
                  variant="editorialCta"
                  fullWidth
                  className={styles.submit}
                  onClick={() => setLocation("/account/forgot")}
                >
                  ابعتلي رابط جديد
                </Button>
              </>
            )}

            {link.phase === "ready" && (
              <form className={styles.form} noValidate onSubmit={handleSubmit}>
                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`${idBase}-password`}>
                    كلمة السر الجديدة
                  </label>
                  <div className={styles.passwordWrap}>
                    <input
                      ref={passwordRef}
                      id={`${idBase}-password`}
                      className={styles.fieldInput}
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="new-password"
                      placeholder="8 حروف على الأقل"
                      value={password}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError(null);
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
                </div>

                <div className={styles.field}>
                  <label className={styles.fieldLabel} htmlFor={`${idBase}-repeat`}>
                    اكتبها تاني
                  </label>
                  <input
                    id={`${idBase}-repeat`}
                    className={styles.fieldInput}
                    type={showPassword ? "text" : "password"}
                    name="password-repeat"
                    autoComplete="new-password"
                    placeholder="نفس الكلمة"
                    value={repeat}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setRepeat(event.target.value);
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
                  احفظ كلمة السر
                </Button>
              </form>
            )}
          </section>
        </main>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>الرابط بيشتغل مرة واحدة، ولمدة ساعة من طلبه.</span>
        </footer>
      </div>
    </ScreenFrame>
  );
}
