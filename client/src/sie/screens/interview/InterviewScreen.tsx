import React, { useRef, useState } from "react";
import { useLocation } from "wouter";
import { Moon, Sun, ArrowUpLeft, Check, LockKeyhole, UserRound } from "lucide-react";
import { AR } from "../../copy/ar";
import { ScreenFrame } from "../../design/accent";
import { useSieTheme } from "../../design/theme";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, IconButton } from "../../primitives";
import styles from "./InterviewScreen.module.css";

export function InterviewScreen() {
  const { theme, toggleTheme } = useSieTheme();
  const rootRef = useRef<HTMLDivElement>(null);
  const [guestReady, setGuestReady] = useState(false);
  const [, setLocation] = useLocation();

  useScreenEntrance(rootRef, "welcome");

  const lockupSrc =
    theme === "dark" ? "/brand/lockup-dark.webp" : "/brand/lockup-light.webp";

  return (
    <ScreenFrame accent="signal">
      <div className={styles.editorialShell} dir="rtl">
        <header className={styles.topBar}>
          <a
            href="/welcome"
            className={styles.logoWrap}
            aria-label={AR.brand.logoAlt}
          >
            <img
              src={lockupSrc}
              alt={AR.brand.logoAlt}
              className={styles.lockupImg}
            />
          </a>

          <div className={styles.headerActions}>
            <span className={styles.headerLabel}>تهيئة ملفك الدراسي</span>
            <IconButton
              aria-label={
                theme === "dark" ? AR.nav.themeToLight : AR.nav.themeToDark
              }
              onClick={toggleTheme}
            >
              {theme === "dark" ? (
                <Sun size={19} strokeWidth={1.7} />
              ) : (
                <Moon size={19} strokeWidth={1.7} />
              )}
            </IconButton>
          </div>
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.heroGrid}>
            <div className={styles.heroCol} data-entrance="true">
              <div className={styles.eyebrow}>
                <span className={styles.eyebrowMark} aria-hidden="true" />
                <span>مساحتك الدراسية تبدأ من هنا</span>
              </div>

              <h1 className={styles.headline}>
                خطتك الدراسية
                <span className={styles.headlineAccent}> تبدأ بفهم واقعك.</span>
              </h1>

              <p className={styles.description}>
                جهّز ملفك الدراسي مرة واحدة، وخلي StudyFlow يبني فهمًا واضحًا
                لنظامك وموادك ومدرّسيك ومكانك الحالي في المنهج.
              </p>

              <div className={styles.actionGroup}>
                <Button
                  variant="editorialCta"
                  onClick={() => { setGuestReady(true); setLocation("/onboarding"); }}
                  aria-expanded={guestReady}
                  aria-controls="guest-start-panel"
                >
                  ابدأ تهيئة ملفك
                  <ArrowUpLeft size={18} strokeWidth={1.8} />
                </Button>

                <div className={styles.authDeferred}>
                  <LockKeyhole size={15} strokeWidth={1.7} />
                  <span>تسجيل الدخول وإنشاء الحساب خطوة لاحقة</span>
                </div>
              </div>

              {guestReady && (
                <div
                  id="guest-start-panel"
                  className={styles.guestPanel}
                  role="status"
                  aria-live="polite"
                >
                  <div className={styles.guestPanelIcon}>
                    <UserRound size={19} strokeWidth={1.8} />
                  </div>

                  <div className={styles.guestPanelContent}>
                    <strong>تقدر تبدأ كزائر</strong>
                    <p>
                      مش محتاج تنشئ حساب دلوقتي. هتبدأ بإعداد ملفك الدراسي،
                      وتسجيل الدخول أو إنشاء حساب هيكون متاحًا في خطوة منفصلة
                      لاحقًا.
                    </p>
                    <span className={styles.guestStatus}>
                      <Check size={14} strokeWidth={2.2} />
                      <span>المتابعة كزائر متاحة</span>
                    </span>
                  </div>
                </div>
              )}

              <div className={styles.trustLine}>
                <span className={styles.trustDot} />
                <span>إعداد تدريجي، وبياناتك تظل مرتبطة بملفك الدراسي</span>
              </div>
            </div>

            <aside className={styles.sideCol} data-entrance="true">
              <div className={styles.overviewCard}>
                <div className={styles.overviewHeader}>
                  <span className={styles.overviewKicker}>ملفك الدراسي</span>
                  <span className={styles.overviewIndex}>SIE / 01</span>
                </div>

                <div className={styles.overviewTitle}>
                  <span className={styles.overviewTitleMark} />
                  <h2>صورة واضحة قبل بناء الخطة</h2>
                </div>

                <p className={styles.overviewDescription}>
                  بدل ما تبدأ بجدول عشوائي، نرتب المعلومات التي تحدد واقعك
                  الدراسي أولًا.
                </p>

                <div className={styles.featureList}>
                  <div className={styles.featureItem}>
                    <span className={styles.featureNumber}>01</span>
                    <div>
                      <strong>نظامك وسنتك الدراسية</strong>
                      <span>تحديد الإطار الدراسي والمسار الصحيح</span>
                    </div>
                  </div>

                  <div className={styles.featureItem}>
                    <span className={styles.featureNumber}>02</span>
                    <div>
                      <strong>موادك ومدرّسوك</strong>
                      <span>ربط كل مادة بمصدرها وطريقة دراستها</span>
                    </div>
                  </div>

                  <div className={styles.featureItem}>
                    <span className={styles.featureNumber}>03</span>
                    <div>
                      <strong>مكانك الحالي في المنهج</strong>
                      <span>تسجيل نقطة البداية دون افتراضات</span>
                    </div>
                  </div>
                </div>

                <div className={styles.overviewFooter}>
                  <span className={styles.footerSignal} />
                  <span>ملف واحد يجمع سياقك الدراسي</span>
                </div>
              </div>

              <div className={styles.sideNote}>
                <span className={styles.sideNoteMark}>i</span>
                <p>
                  مش مطلوب منك تجهّز كل التفاصيل مسبقًا. هتدخل المعلومات
                  خطوة بخطوة، وتقدر تراجعها وتعدّلها من الإعدادات بعدين.
                </p>
              </div>
            </aside>
          </section>

          <footer className={styles.pageFooter}>
            <span>STUDENT INTELLIGENCE ECOSYSTEM</span>
            <span className={styles.footerDivider} />
            <span>تهيئة ملفك الدراسي</span>
          </footer>
        </main>
      </div>
    </ScreenFrame>
  );
}

export default InterviewScreen;
CSS
