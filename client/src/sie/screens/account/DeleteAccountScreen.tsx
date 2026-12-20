import React, { useId, useRef, useState } from "react";
import { ArrowRight, Eye, EyeOff, ShieldAlert } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthError, deleteAccount } from "../../core/auth";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import styles from "./DeleteAccountScreen.module.css";

/**
 * Deleting the account.
 *
 * It lives on its own screen, not on a row inside settings, because it is the
 * one action in the app that cannot be undone: the plan, the platforms, the
 * reminders and the account row all go, and the student lands back on the gate
 * with nothing. Two things stand between a stray tap and that: the password,
 * and the word DELETE typed by hand. Both are checked by the server too — a
 * screen is not a guard, it is only the place the guard is explained.
 */
const CONFIRM_WORD = "DELETE";

export default function DeleteAccountScreen() {
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const idBase = useId();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useScreenEntrance(rootRef, "account-delete");

  const ready = password.length > 0 && confirm.trim().toUpperCase() === CONFIRM_WORD;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!password) {
      setError("اكتب كلمة المرور الأول.");
      passwordRef.current?.focus();
      return;
    }
    if (confirm.trim().toUpperCase() !== CONFIRM_WORD) {
      setError(`اكتب كلمة ${CONFIRM_WORD} في الخانة التانية عشان نتأكد إنك قاصد.`);
      confirmRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await deleteAccount(password);
      /* The account is gone: the gate is the only screen left that means
         anything. A moment on «اتمسح» first, so the screen does not look like
         it failed and threw the student out. */
      setDone(true);
      window.setTimeout(() => window.location.assign("/account"), 1400);
    } catch (err) {
      if (err instanceof AuthError) {
        setError(err.message);
        if (err.status === 401) passwordRef.current?.focus();
      } else {
        setError("حصل خطأ غير متوقع — جرّب تاني");
      }
      setSubmitting(false);
    }
  }

  const errorId = `${idBase}-error`;

  return (
    <ScreenFrame accent="none">
      <div className={styles.page}>
        <header className={styles.topBar}>
          <MehwarLockup size="md" showSubline />
          <Link href="/settings" className={styles.back}>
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
              <span className={styles.headlineLine}>امسح حسابك</span>{" "}
              <span className={styles.headlineMuted}>ومش هينفع نرجّعه.</span>
            </h1>
            <p className={styles.description}>
              اللي جاي ده بيتشال نهائي من عندنا. لو لسه بتفكر، اقفل الشاشة دي ورجّع خطتك الأول.
            </p>
          </section>

          <section className={styles.panel} data-entrance="true" aria-labelledby={`${idBase}-title`}>
            <div className={styles.panelHead}>
              <span className={styles.panelIndex}>MEHWAR / ACCOUNT</span>
              <h2 id={`${idBase}-title`} className={styles.panelTitle}>
                اللي هيتمسح
              </h2>
            </div>

            <ul className={styles.list}>
              <li>خطتك وكل اللي خلصته أو سجّلته</li>
              <li>حسابك نفسه — الاسم والموبايل أو الإيميل وكلمة المرور</li>
              <li>منصات المدرسين المربوطة والتوكن اللي قريت بيه</li>
              <li>تذكيرات الموبايل وربط تليجرام</li>
            </ul>

            {done ? (
              <p className={styles.notice} role="status">
                <ShieldAlert size={17} strokeWidth={1.6} aria-hidden="true" />
                <span>اتمسح الحساب. بنوديك على شاشة الدخول.</span>
              </p>
            ) : (
              <form className={styles.form} noValidate onSubmit={handleSubmit}>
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
                      autoComplete="current-password"
                      placeholder="كلمة مرور حسابك"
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
                  <label className={styles.fieldLabel} htmlFor={`${idBase}-confirm`}>
                    اكتب كلمة {CONFIRM_WORD} عشان نتأكد إنك قاصد
                  </label>
                  <input
                    ref={confirmRef}
                    id={`${idBase}-confirm`}
                    className={styles.fieldInput}
                    type="text"
                    name="confirm"
                    dir="ltr"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder={CONFIRM_WORD}
                    value={confirm}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setConfirm(event.target.value);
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
                  variant="primary"
                  fullWidth
                  className={styles.submit}
                  loading={submitting}
                  disabled={!ready || submitting}
                >
                  امسح الحساب نهائي
                </Button>
              </form>
            )}

            <Button
              type="button"
              variant="quiet"
              fullWidth
              className={styles.cancel}
              onClick={() => setLocation("/settings")}
            >
              سيبني، مش عايز أمسح
            </Button>
          </section>
        </main>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>مسح الحساب مش بيتراجع — خد بالك.</span>
        </footer>
      </div>
    </ScreenFrame>
  );
}
