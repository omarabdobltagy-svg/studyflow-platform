import BrandMark from "@/components/BrandMark";
import { SurfaceCard } from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { ChevronLeft, Eye, EyeOff, RefreshCw, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

export function normalizeAccountPhone(value: string): string {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return "+" + digits;
  if (digits.startsWith("0020")) return "+" + digits.slice(2);
  if (digits.startsWith("20")) return "+" + digits;
  if (digits.startsWith("0")) return "+20" + digits.slice(1);
  return "+" + digits;
}

export function isValidAccountPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /[A-Za-z@]/.test(trimmed)) return false;
  return /^\+[1-9]\d{7,14}$/.test(normalizeAccountPhone(trimmed));
}

function normalizeLoginIdentifier(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (isValidAccountPhone(trimmed)) {
    return normalizeAccountPhone(trimmed);
  }
  return trimmed;
}

export interface AuthScreenProps {
  authError?: { message?: string } | null;
  onRetryAuth?: () => void;
}

export default function AuthScreen({ authError, onRetryAuth }: AuthScreenProps) {
  const trpcUtils = trpc.useUtils();
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [registerName, setRegisterName] = useState("");
  const [registerPhone, setRegisterPhone] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authFormError, setAuthFormError] = useState("");
  const [dismissedSessionError, setDismissedSessionError] = useState(false);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: (authenticatedUser) => {
      trpcUtils.auth.me.setData(undefined, authenticatedUser);
      void trpcUtils.invalidate();
    },
  });

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: (authenticatedUser) => {
      trpcUtils.auth.me.setData(undefined, authenticatedUser);
      void trpcUtils.invalidate();
    },
  });

  if (authError && !dismissedSessionError) {
    return (
      <div className="sf-auth-screen" data-testid="auth-screen" dir="rtl">
        <SurfaceCard variant="gold" padding="lg" className="sf-auth-frame max-w-md text-center">
          <div className="sf-auth-logo mx-auto mb-4">
            <BrandMark className="size-6" />
          </div>
          <h1 className="text-lg font-bold text-[var(--sf-ink-primary)]">
            تعذّر التحقق من جلسة الدخول
          </h1>
          <p className="mt-2 text-sm leading-7 text-[var(--sf-ink-secondary)]">
            لم يتم تسجيل خروجك؛ تحقق من اتصالك وأعد المحاولة أو سجّل الدخول يدويًا.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {onRetryAuth ? (
              <Button
                type="button"
                onClick={onRetryAuth}
                className="sf-btn-gold min-h-11 gap-2 rounded-xl"
              >
                <RefreshCw className="size-4" />
                إعادة المحاولة
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => setDismissedSessionError(true)}
              className="min-h-11 rounded-xl border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-primary)]"
            >
              فتح نموذج الدخول
            </Button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const switchMode = (nextMode: "login" | "register") => {
    setAuthMode(nextMode);
    setAuthFormError("");
    loginMutation.reset();
    registerMutation.reset();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthFormError("");

    if (authMode === "register") {
      const cleanName = registerName.trim();
      if (cleanName.length < 2) {
        setAuthFormError("اكتب اسمك الكامل أولًا (حرفان على الأقل).");
        return;
      }
      if (!isValidAccountPhone(registerPhone)) {
        setAuthFormError("أدخل رقم هاتف صحيحًا مثل 01xxxxxxxxx أو بالصيغة الدولية +20xxxxxxxxxx.");
        return;
      }
      if (loginPassword.length < 10) {
        setAuthFormError("كلمة المرور يجب ألا تقل عن 10 أحرف.");
        return;
      }
      if (loginPassword !== confirmPassword) {
        setAuthFormError("كلمتا المرور غير متطابقتين.");
        return;
      }
      registerMutation.mutate({
        name: cleanName,
        phone: normalizeAccountPhone(registerPhone),
        password: loginPassword,
      });
      return;
    }

    const trimmedIdentifier = loginIdentifier.trim();
    if (trimmedIdentifier.length < 3) {
      setAuthFormError("اكتب رقم الهاتف أو اسم المستخدم أو البريد المسجل.");
      return;
    }
    if (!loginPassword) {
      setAuthFormError("اكتب كلمة المرور للمتابعة.");
      return;
    }

    loginMutation.mutate({
      identifier: normalizeLoginIdentifier(trimmedIdentifier),
      password: loginPassword,
    });
  };

  const isPending = loginMutation.isPending || registerMutation.isPending;
  const serverError = authMode === "register"
    ? registerMutation.error?.message
    : loginMutation.error?.message;
  const displayedError = authFormError || serverError || "";

  return (
    <div className="sf-login-screen" data-testid="auth-screen" dir="rtl">
      <div className="sf-login-frame sf-login-frame-v4">
        <section className="sf-login-form-side" aria-labelledby="sf-auth-heading">
          <div className="sf-login-form-card">
            <div className="sf-login-brand-v4">
              <span className="sf-login-brand-mark-v4" aria-hidden="true">
                <BrandMark className="size-5" />
              </span>
              <span>
                <b>StudyFlow</b>
                <small>مسار التعلّم الذكي</small>
              </span>
            </div>

            <div className="sf-login-form-heading">
              <p className="sf-auth-eyebrow">
                {authMode === "register" ? "إنشاء حساب جديد" : "الدخول إلى مساحة العمل"}
              </p>
              <h1 id="sf-auth-heading" className="text-2xl font-extrabold text-[var(--sf-ink-primary)] sm:text-[1.85rem]">
                {authMode === "register" ? "ابدأ مساحتك الدراسية" : "أهلًا بعودتك"}
              </h1>
              <p>
                {authMode === "register"
                  ? "أنشئ حسابًا مستقلًا لحفظ جدولك وتقدمك وخطتك الدراسية."
                  : "سجّل الدخول للوصول إلى مساحتك الدراسية وبياناتك المحفوظة."}
              </p>
            </div>

            <div className="sf-auth-mode-tabs" role="tablist" aria-label="وضع الحساب">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "login"}
                onClick={() => switchMode("login")}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "register"}
                onClick={() => switchMode("register")}
              >
                إنشاء حساب
              </button>
            </div>

            <form onSubmit={handleSubmit} className="sf-login-form" noValidate>
              {authMode === "register" ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="studyflow-register-name">الاسم الكامل</Label>
                    <Input
                      id="studyflow-register-name"
                      name="name"
                      type="text"
                      inputMode="text"
                      value={registerName}
                      onChange={(event) => setRegisterName(event.target.value)}
                      autoComplete="name"
                      autoCapitalize="words"
                      enterKeyHint="next"
                      placeholder="اكتب اسمك الكامل"
                      required
                      minLength={2}
                      maxLength={80}
                      className="sf-auth-input"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="studyflow-register-phone">رقم الهاتف</Label>
                    <Input
                      id="studyflow-register-phone"
                      name="tel"
                      type="tel"
                      inputMode="tel"
                      value={registerPhone}
                      onChange={(event) => setRegisterPhone(event.target.value)}
                      autoComplete="tel"
                      enterKeyHint="next"
                      placeholder="01xxxxxxxxx أو +20xxxxxxxxxx"
                      dir="ltr"
                      required
                      className="sf-auth-input text-left"
                    />
                    <p className="text-xs leading-6 text-[var(--sf-ink-muted)]">
                      سيُحفظ رقمك مع الحساب ويُربط تلقائيًا بملفك الدراسي.
                    </p>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="studyflow-login-identifier">رقم الهاتف أو اسم المستخدم</Label>
                  <Input
                    id="studyflow-login-identifier"
                    name="username"
                    type="text"
                    inputMode="text"
                    value={loginIdentifier}
                    onChange={(event) => setLoginIdentifier(event.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    placeholder="01xxxxxxxxx أو اسم المستخدم"
                    dir="ltr"
                    required
                    className="sf-auth-input text-left"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="studyflow-password">كلمة المرور</Label>
                <div className="relative">
                  <Input
                    id="studyflow-password"
                    name={authMode === "register" ? "new-password" : "password"}
                    type={showPassword ? "text" : "password"}
                    value={loginPassword}
                    onChange={(event) => setLoginPassword(event.target.value)}
                    autoComplete={authMode === "register" ? "new-password" : "current-password"}
                    enterKeyHint={authMode === "register" ? "next" : "go"}
                    placeholder={authMode === "register" ? "10 أحرف على الأقل" : "اكتب كلمة المرور"}
                    required
                    minLength={authMode === "register" ? 10 : 1}
                    className="sf-auth-input pl-11"
                  />
                  <button
                    type="button"
                    data-compact="true"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 left-1 inline-flex w-9 items-center justify-center rounded-lg text-[var(--sf-ink-secondary)] hover:text-[var(--sf-gold-bright)]"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {authMode === "register" ? (
                <div className="space-y-2">
                  <Label htmlFor="studyflow-confirm-password">تأكيد كلمة المرور</Label>
                  <div className="relative">
                    <Input
                      id="studyflow-confirm-password"
                      name="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      enterKeyHint="go"
                      placeholder="أعد كتابة كلمة المرور"
                      required
                      minLength={10}
                      className="sf-auth-input pl-11"
                    />
                    <button
                      type="button"
                      data-compact="true"
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      aria-label={showConfirmPassword ? "إخفاء تأكيد كلمة المرور" : "إظهار تأكيد كلمة المرور"}
                      aria-pressed={showConfirmPassword}
                      className="absolute inset-y-0 left-1 inline-flex w-9 items-center justify-center rounded-lg text-[var(--sf-ink-secondary)] hover:text-[var(--sf-gold-bright)]"
                    >
                      {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              ) : null}

              {displayedError ? (
                <p role="alert" className="sf-auth-error-message">
                  {displayedError}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={isPending}
                size="lg"
                className="sf-auth-submit pressable w-full rounded-2xl font-bold"
              >
                {registerMutation.isPending
                  ? "جارٍ إنشاء الحساب..."
                  : loginMutation.isPending
                    ? "جارٍ تسجيل الدخول..."
                    : authMode === "register"
                      ? "إنشاء حساب"
                      : "دخول"}
                <ChevronLeft className="size-4" />
              </Button>
            </form>

            <button
              type="button"
              className="sf-auth-mode-switch"
              onClick={() => switchMode(authMode === "login" ? "register" : "login")}
            >
              {authMode === "login"
                ? "ليس لديك حساب؟ أنشئ حسابًا جديدًا"
                : "لديك حساب بالفعل؟ سجّل الدخول"}
            </button>

            <div className="sf-login-security">
              <span className="sf-security-mark" aria-hidden="true">
                <ShieldCheck className="size-3.5 text-[var(--sf-gold)]" />
              </span>
              <p>بيانات حسابك وملفك الدراسي محفوظة بشكل مستقل وآمن.</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
