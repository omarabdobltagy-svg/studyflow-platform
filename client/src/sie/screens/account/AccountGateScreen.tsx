import React, { useRef, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { useLocation } from "wouter";
import { ScreenFrame } from "../../design/accent";
import { useSieTheme } from "../../design/theme";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, IconButton } from "../../primitives";
import styles from "./AccountGateScreen.module.css";

type AccountMode = "login" | "register";

export default function AccountGateScreen() {
  const { theme, toggleTheme } = useSieTheme();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<AccountMode>("login");
  const [identifier, setIdentifier] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  useScreenEntrance(rootRef, "account-gate");

  const isRegister = mode === "register";

  return (
    <ScreenFrame accent="signal">
      <div className={styles.page}>
        <header className={styles.header}>
          <button
            type="button"
            className={styles.brand}
            onClick={() => setLocation("/welcome")}
            aria-label="العودة إلى الترحيب"
          >
            <span className={styles.brandMark}>SIE</span>
            <span className={styles.brandDivider} />
            <span className={styles.brandName}>Student Intelligence Ecosystem</span>
          </button>

          <IconButton
            aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? (
              <Sun size={19} strokeWidth={1.6} />
            ) : (
              <Moon size={19} strokeWidth={1.6} />
            )}
          </IconButton>
        </header>

        <main ref={rootRef} className={styles.main}>
          <section className={styles.intro} data-entrance="true">
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} />
              بوابة الحساب
            </p>

            <h1 className={styles.headline}>
              حسابك هو مساحتك
              <br />
              <span>الدراسية الخاصة.</span>
            </h1>

            <p className={styles.description}>
              سجّل دخولك للوصول إلى ملفك الدراسي، أو أنشئ حسابًا جديدًا
              للاحتفاظ ببياناتك ومتابعة رحلتك من أي جهاز.
            </p>

            <div className={styles.trustNote}>
              <ShieldCheck size={17} strokeWidth={1.7} />
              <span>ملفك الدراسي يظل منفصلًا عن بيانات تسجيل الدخول.</span>
            </div>
          </section>

          <section className={styles.accountPanel} data-entrance="true">
            <div className={styles.panelTop}>
              <div>
                <span className={styles.panelIndex}>ACCOUNT / 01</span>
                <h2>{isRegister ? "إنشاء حساب جديد" : "أهلًا بعودتك"}</h2>
                <p>
                  {isRegister
                    ? "ابدأ حسابك واحتفظ بملفك الدراسي."
                    : "سجّل دخولك للمتابعة إلى مساحتك الدراسية."}
                </p>
              </div>

              <div className={styles.lockIcon} aria-hidden="true">
                {isRegister ? (
                  <UserRound size={21} strokeWidth={1.5} />
                ) : (
                  <LockKeyhole size={21} strokeWidth={1.5} />
                )}
              </div>
            </div>

            <div className={styles.modeSwitch} role="tablist" aria-label="نوع الحساب">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={mode === "login" ? styles.activeMode : ""}
                onClick={() => setMode("login")}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={mode === "register" ? styles.activeMode : ""}
                onClick={() => setMode("register")}
              >
                إنشاء حساب
              </button>
            </div>

            <form
              className={styles.form}
              onSubmit={(event) => event.preventDefault()}
            >
              {isRegister && (
                <label className={styles.field}>
                  <span>الاسم</span>
                  <input
                    type="text"
                    name="displayName"
                    autoComplete="name"
                    placeholder="الاسم اللي تحب يظهر في حسابك"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                </label>
              )}

              <label className={styles.field}>
                <span>رقم الموبايل أو البريد الإلكتروني</span>
                <input
                  type="text"
                  name="identifier"
                  autoComplete="username"
                  inputMode="text"
                  dir="auto"
                  placeholder="01XXXXXXXXX أو name@example.com"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                />
              </label>

              <label className={styles.field}>
                <span>كلمة المرور</span>
                <div className={styles.passwordWrap}>
                  <input
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    placeholder={isRegister ? "8 أحرف أو أرقام على الأقل" : "اكتب كلمة المرور"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? (
                      <EyeOff size={18} strokeWidth={1.6} />
                    ) : (
                      <Eye size={18} strokeWidth={1.6} />
                    )}
                  </button>
                </div>
              </label>

              {!isRegister && (
                <div className={styles.formMeta}>
                  <span>تأكد من صحة بيانات الدخول قبل المتابعة.</span>
                </div>
              )}

              <Button
                type="button"
                variant="editorialCta"
                fullWidth
                disabled
              >
                {isRegister ? "إنشاء الحساب" : "تسجيل الدخول"}
                <ArrowRight size={17} />
              </Button>

              <p className={styles.disabledNote}>
                واجهة الحساب في مرحلة التصميم. التسجيل وتسجيل الدخول غير
                متصلين حاليًا بأي خدمة.
              </p>
            </form>

            <div className={styles.panelDivider}>
              <span />
              <small>أو</small>
              <span />
            </div>

            <button
              type="button"
              className={styles.guestButton}
              onClick={() => setLocation("/welcome")}
            >
              المتابعة كزائر
              <ArrowRight size={16} />
            </button>

            <p className={styles.guestHint}>
              تقدر تبدأ إعداد ملفك الدراسي دون إنشاء حساب في هذه المرحلة.
            </p>
          </section>
        </main>

        <footer className={styles.footer}>
          <span>STUDENT INTELLIGENCE ECOSYSTEM</span>
          <span className={styles.footerStatus}>
            <span />
            ACCOUNT GATE · DESIGN PREVIEW
          </span>
        </footer>
      </div>
    </ScreenFrame>
  );
}