/**
 * الموافقة على الشروط لحساب موجود.
 *
 * التسجيل بيسأل عن الموافقة من الأول (AccountGateScreen)، لكن فيه حسابين مش
 * مذكورين هناك: حساب اتعمل قبل ما الموافقة تبقى جزء من التسجيل، وحساب نصه
 * اتغير (نسخته على الحساب قديمة). دول بيسألوا هنا مرة واحدة، والموافقة بتتكتب
 * على الحساب بتاريخها وبنسختها. الحساب اللي على جهازه بس (مفيش سيرفر) ما
 * بيسألش: مفيش مكان تتسجل فيه، والسؤال كان هيبقى حبر على ورق.
 */
import React, { useId, useRef, useState } from "react";
import { AuthError, recordConsent } from "../../core/auth";
import { useViewer } from "../../core/hooks";
import { ScreenFrame } from "../../design/accent";
import { MehwarLockup } from "../../design/MehwarLockup";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import styles from "./ConsentGateScreen.module.css";

const PHONE_RE = /^(?:01[0125]\d{8}|201[0125]\d{8}|\+201[0125]\d{8}|00201[0125]\d{8}|\+[1-9]\d{7,14})$/;

export default function ConsentGateScreen() {
  const idBase = useId();
  const rootRef = useRef<HTMLElement>(null);
  const { data: viewer } = useViewer();
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [guardianPhone, setGuardianPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useScreenEntrance(rootRef, "consent-gate");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!termsAccepted || !guardianConsent) {
      setError("لازم توافق على الشروط وسياسة الخصوصية، وتأكد موافقة ولي أمرك.");
      return;
    }
    if (guardianPhone.trim() && !PHONE_RE.test(guardianPhone.trim())) {
      setError("رقم ولي الأمر مش مظبوط — اكتبه 11 رقم يبدأ بـ 01.");
      return;
    }
    setBusy(true);
    try {
      await recordConsent({
        termsAccepted,
        guardianConsent,
        guardianPhone: guardianPhone.trim() || null,
      });
      /* الموافقة اتكتبت على السيرفر. إعادة تحميل بتخلي الشاشة اللي بعدها تقرا
         الحساب من جديد بدل ما تفضل شايله في الذاكرة بنسخة قديمة. */
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "حصل خطأ — جرّب تاني");
      setBusy(false);
    }
  }

  return (
    <ScreenFrame accent="none">
      <div className={styles.page}>
        <header className={styles.topBar}>
          <MehwarLockup size="md" showSubline />
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.card} data-entrance="true" aria-labelledby={`${idBase}-title`}>
            <p className={styles.eyebrow}>مِحور · موافقة</p>
            <h1 id={`${idBase}-title`} className={styles.title}>
              قبل ما تكمّل
            </h1>
            <p className={styles.body}>
              حدّثنا شروط الاستخدام وسياسة الخصوصية. محتاجين موافقتك عليهم مرة واحدة،
              وبعدها حسابك بيكمّل زي ما هو.
            </p>
            {viewer?.displayName ? (
              <p className={styles.account}>
                الحساب: <bdi dir="auto">{viewer.displayName}</bdi>
              </p>
            ) : null}

            <form className={styles.form} noValidate onSubmit={handleSubmit}>
              <label className={styles.consentRow} htmlFor={`${idBase}-terms`}>
                <input
                  id={`${idBase}-terms`}
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(event) => setTermsAccepted(event.target.checked)}
                />
                <span>
                  أوافق على{" "}
                  <a href="/terms" target="_blank" rel="noreferrer">
                    شروط الاستخدام
                  </a>{" "}
                  و{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer">
                    سياسة الخصوصية
                  </a>
                  .
                </span>
              </label>

              <label className={styles.consentRow} htmlFor={`${idBase}-guardian-consent`}>
                <input
                  id={`${idBase}-guardian-consent`}
                  type="checkbox"
                  checked={guardianConsent}
                  onChange={(event) => setGuardianConsent(event.target.checked)}
                />
                <span>ولي أمري موافق على إنشاء الحساب واستخدامي للمنصة.</span>
              </label>

              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`${idBase}-guardian`}>
                  رقم ولي الأمر — لو سنك أقل من ١٨
                </label>
                <input
                  id={`${idBase}-guardian`}
                  className={styles.fieldInput}
                  type="tel"
                  inputMode="tel"
                  name="guardianPhone"
                  placeholder="01xxxxxxxxx"
                  value={guardianPhone}
                  onChange={(event) => setGuardianPhone(event.target.value)}
                />
              </div>

              {error ? (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              ) : null}

              <Button type="submit" loading={busy} fullWidth>
                موافق، كمّل
              </Button>
            </form>

            <p className={styles.note}>
              مش موافق؟{" "}
              <a href="/account" className={styles.link}>
                سجّل خروجك من الحساب
              </a>
              . مفيش حاجة بتتمسح لما تسجل خروجك.
            </p>
          </section>
        </main>
      </div>
    </ScreenFrame>
  );
}
