import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CapOption, CoreBootstrapSnapshot, PlanIntensity, PlanMode, StudyWindow } from "@core/types";
import { useLocation } from "wouter";
import { AR, arDigits } from "../../copy/ar";
import { useBootstrap, useCoreActions, useViewer } from "../../core/hooks";
import {
  disableNotifications,
  enableNotifications,
  fetchNotifyState,
  sendTestNotification,
  setNotifyHour,
  type NotifyState,
} from "../../core/notify";
import { AuthError, changeEmail, changePassword, resendVerificationEmail, signOut } from "../../core/auth";
import { useSieTheme, type SieTheme } from "../../design/theme";
import { useTheme } from "../../theme/ThemeProvider";
import { availableThemes } from "../../theme/registry";
import type { ThemeId } from "../../theme/types";
import { PALETTES, type SiePalette } from "../../design/palettes";
import { useSieMetric, type SieMetric } from "../../design/metric";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button, ChangeCard, EmptyState, ErrorState, Sheet, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./SettingsScreen.module.css";

type CapChoice = "30" | "45" | "60" | "variable" | "shifts" | "split" | "after_school" | "weekend";

const CAP_CHOICES: CapChoice[] = ["30", "45", "60", "variable", "shifts", "split", "after_school", "weekend"];
const INTENSITY_CHOICES = ["1", "2", "3", "4", "5", "6"] as const;

/**
 * The hours a student would actually want to be reminded at, said the way he
 * says them: 5 العصر, 7 المغرب, 1 بعد نص الليل. Latin digits, like the app.
 */
const REMINDER_HOURS = [16, 17, 18, 19, 20, 21, 22, 23, 0, 1];

const REMINDER_HOUR_LABELS: Record<number, string> = {
  0: "12 بالليل",
  1: "1 بعد نص الليل",
  16: "4 العصر",
  17: "5 العصر",
  18: "6 المغرب",
  19: "7 المغرب",
  20: "8 بالليل",
  21: "9 بالليل",
  22: "10 بالليل",
  23: "11 بالليل",
};

function reminderHourLabel(hour: number): string {
  return REMINDER_HOUR_LABELS[hour] ?? `${arDigits(hour)}`;
}

type Option = { value: string; label: string; note?: string };

/**
 * One quiet row: what it is on the right, the current answer on the left.
 * Tapping opens the choices in place, under the row, so the page never jumps
 * to a sheet for a two-option decision.
 */
function PrefRow({
  label,
  hint,
  display,
  selected,
  open,
  onToggle,
  options,
  onSelect,
}: {
  label: string;
  hint?: string;
  display: string;
  selected?: string;
  open: boolean;
  onToggle: () => void;
  options?: Option[];
  onSelect?: (value: string) => void;
}) {
  const interactive = Boolean(options && options.length > 0);
  return (
    <div className={styles.rowWrap}>
      <button
        type="button"
        className={styles.row}
        onClick={interactive ? onToggle : undefined}
        aria-expanded={interactive ? open : undefined}
        data-static={interactive ? "false" : "true"}
      >
        <span className={styles.rowText}>
          <span className={styles.rowLabel}>{label}</span>
          {hint ? <span className={styles.rowHint}>{hint}</span> : null}
        </span>
        <span className={styles.rowValue}>
          {display}
          {interactive ? (
            <span className={styles.caret} data-open={open ? "true" : "false"} aria-hidden="true">
              ›
            </span>
          ) : null}
        </span>
      </button>
      {interactive && open ? (
        <div className={styles.options}>
          {options!.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={styles.option}
              data-on={opt.value === selected ? "true" : "false"}
              aria-pressed={opt.value === selected}
              onClick={() => {
                onSelect?.(opt.value);
                onToggle();
              }}
            >
              <span className={styles.optionMark} aria-hidden="true">
                {opt.value === selected ? "✓" : ""}
              </span>
              <span className={styles.optionText}>
                <span>{opt.label}</span>
                {opt.note ? <span className={styles.optionNote}>{opt.note}</span> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function intensityLabel(level: PlanIntensity): string {
  return AR.settings.intensityOptions[`${level}` as keyof typeof AR.settings.intensityOptions];
}

type BuildInfo = { commit: string; branch: string; builtAt: string };

/* Which build am I on? Answerable on the screen, without devtools. */
function useBuildInfo(): BuildInfo | null {
  const [build, setBuild] = useState<BuildInfo | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/build.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data && typeof data.commit === "string") setBuild(data as BuildInfo);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return build;
}

export function SettingsScreen() {
  const build = useBuildInfo();
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const { updateSettings, undo, clearMemoryItem } = useCoreActions();
  const { theme, setTheme, palette, setPalette } = useSieTheme();
  const { themeId, setThemeId } = useTheme();
  const { metric, setMetric } = useSieMetric();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { data: viewer } = useViewer();

  const signOutMutation = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      setLocation("/account");
    },
  });

  /* رابط تأكيد البريد بيتبعت من هنا، ولو الإرسال مش متفعّل على النسخة دي
     الرسالة بتقول كده بهدوء بدل ما الطالب يستنى إيميل مش هيجي. */
  async function resendVerification() {
    setVerifyBusy(true);
    setVerifyNote(null);
    try {
      const res = await resendVerificationEmail();
      setVerifyNote(
        res.messageAr ??
          (res.ok ? "بعتنا رابط التأكيد. بص في الـSpam لو مش لاقيه." : "مش قادرين نبعت دلوقتي — جرّب بعد شوية."),
      );
    } catch {
      setVerifyNote("مش قادرين نبعت دلوقتي — جرّب بعد شوية.");
    } finally {
      setVerifyBusy(false);
    }
  }

  /* حساب على موبايل مالوش بريد = مفيش رابط استرجاع يوصله. البريد بيتضاف من
     هنا، والعنوان بيتحول بس بعد ما يتأكد من الرابط. */
  async function saveEmail() {
    const address = mailAddress.trim();
    if (!address.includes("@")) {
      setMailError("اكتب بريد إلكتروني مظبوط.");
      return;
    }
    setMailBusy(true);
    setMailError(null);
    try {
      const res = await changeEmail(mailPassword, address);
      setMailOpen(false);
      setMailPassword("");
      setMailAddress("");
      setMailNote(res.messageAr ?? "بعتنا رابط تأكيد على البريد. افتحه عشان يتحفظ.");
    } catch (err) {
      setMailError(err instanceof AuthError ? err.message : "حصل خطأ — جرّب تاني");
    } finally {
      setMailBusy(false);
    }
  }

  /* تغيير كلمة السر من جوه الحساب: الباسورد الحالي مطلوب، وباقي الأجهزة
     بتخرج بعد التغيير، والجهاز ده بيفضل داخل. */
  async function savePassword() {
    if (pwNext.length < 8) {
      setPwError("كلمة المرور الجديدة لازم تكون 8 حروف أو أرقام على الأقل.");
      return;
    }
    if (pwNext !== pwRepeat) {
      setPwError("الكلمتين مش زي بعض — اكتبهم تاني.");
      return;
    }
    setPwBusy(true);
    setPwError(null);
    try {
      await changePassword(pwCurrent, pwNext);
      setPwOpen(false);
      setPwCurrent("");
      setPwNext("");
      setPwRepeat("");
      setPwNote("اتغيرت كلمة السر، وباقي الأجهزة خرجت من حسابك.");
    } catch (err) {
      setPwError(err instanceof AuthError ? err.message : "حصل خطأ — جرّب تاني");
    } finally {
      setPwBusy(false);
    }
  }

  const sessionLabel = (() => {
    if (!viewer) return "جاري التحقق";
    if (viewer.mode === "server" || viewer.mode === "offline") {
      return viewer.identifierMasked ? `متصل · ${viewer.identifierMasked}` : "متصل بحسابك";
    }
    if (viewer.mode === "device") return "حساب على الجهاز ده";
    return "زائر — من غير حساب";
  })();

  const [lastChange, setLastChange] = useState<CoreBootstrapSnapshot["changes"][number] | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [notify, setNotify] = useState<NotifyState | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifyTested, setNotifyTested] = useState(false);
  const [readToken, setReadToken] = useState<{ active: number; expiresAt: string | null } | null>(null);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNext, setPwNext] = useState("");
  const [pwRepeat, setPwRepeat] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwNote, setPwNote] = useState<string | null>(null);
  const [mailOpen, setMailOpen] = useState(false);
  const [mailPassword, setMailPassword] = useState("");
  const [mailAddress, setMailAddress] = useState("");
  const [mailBusy, setMailBusy] = useState(false);
  const [mailError, setMailError] = useState<string | null>(null);
  const [mailNote, setMailNote] = useState<string | null>(null);

  // The read-only token is a fact on the server, not a local flag: the row shows
  // what the server says, and the token itself is shown once and then forgotten.
  useEffect(() => {
    if (!viewer?.authenticated) {
      setReadToken(null);
      return;
    }
    let alive = true;
    fetch("/api/core/read-token", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data) setReadToken({ active: Number(data.active) || 0, expiresAt: data.expiresAt ?? null });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [viewer?.authenticated]);

  const createReadToken = async () => {
    setTokenBusy(true);
    try {
      const res = await fetch("/api/core/read-token", { method: "POST", credentials: "include" });
      const data = await res.json();
      if (res.ok && data.token) {
        setFreshToken(String(data.token));
        setReadToken({ active: 1, expiresAt: data.expiresAt ?? null });
      }
    } finally {
      setTokenBusy(false);
    }
  };

  /* حالة البوت: الربط بالرقم مش بكود، فالشاشة بتقرا الحقيقة من السيرفر
     بدل ما تقول «مش متربط» على طول. */
  const [botState, setBotState] = useState<{
    studentChats: number;
    guardians: number;
    phones: string[];
    alertsEnabled: boolean;
  } | null>(null);
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianNote, setGuardianNote] = useState<string | null>(null);

  const applyBotState = (data: unknown) => {
    const value = data as {
      studentChats?: number;
      guardians?: number;
      phones?: string[];
      alertsEnabled?: boolean;
    } | null;
    if (!value) return;
    setBotState({
      studentChats: Number(value.studentChats ?? 0),
      guardians: Number(value.guardians ?? 0),
      phones: Array.isArray(value.phones) ? value.phones : [],
      alertsEnabled: value.alertsEnabled !== false,
    });
  };

  useEffect(() => {
    if (!viewer?.authenticated) return;
    let alive = true;
    fetch("/api/core/bot", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive) applyBotState(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [viewer?.authenticated]);

  const saveGuardianPhone = async () => {
    setTokenBusy(true);
    try {
      const res = await fetch("/api/core/bot/guardian", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: guardianPhone }),
      });
      const data = await res.json();
      if (res.ok) {
        applyBotState(data);
        setGuardianPhone("");
        setGuardianNote("اتحفظ. أول ما يفتح البوت ويشارك رقمه هيتوصل بحسابك.");
      } else {
        setGuardianNote(String(data?.errorAr ?? "الرقم مش مظبوط"));
      }
    } finally {
      setTokenBusy(false);
    }
  };

  const removeGuardian = async (phone: string) => {
    setTokenBusy(true);
    try {
      const res = await fetch("/api/core/bot/guardian/remove", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      if (res.ok) applyBotState(await res.json());
    } finally {
      setTokenBusy(false);
    }
  };

  const toggleAlerts = async (enabled: boolean) => {
    setTokenBusy(true);
    try {
      const res = await fetch("/api/core/bot/alerts", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) applyBotState(await res.json());
    } finally {
      setTokenBusy(false);
    }
  };

  const revokeReadToken = async () => {
    setTokenBusy(true);
    try {
      const res = await fetch("/api/core/read-token/revoke", { method: "POST", credentials: "include" });
      if (res.ok) {
        setFreshToken(null);
        setReadToken({ active: 0, expiresAt: null });
      }
    } finally {
      setTokenBusy(false);
    }
  };

  // The reminder belongs to the account, so the switch reads its state from the
  // server rather than from this browser: the same answer on every device.
  useEffect(() => {
    let alive = true;
    fetchNotifyState().then((state) => {
      if (alive) setNotify(state);
    });
    return () => {
      alive = false;
    };
  }, []);

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-settings`);

  const toggle = (key: string) => setOpenKey((current) => (current === key ? null : key));

  /**
   * One switch, two halves. The student's choice sets how progress is measured
   * on every screen, and it is sent to the plan so the plan is built in the
   * same unit: one step a day for task, a minute budget for time.
   */
  const handleMetricChange = async (next: SieMetric) => {
    setMetric(next);
    if (snapshot?.plan.mode === next) return;
    const res = await updateSettings.mutateAsync({ mode: next });
    if (res.change) setLastChange(res.change);
  };

  const handleCapChange = async (raw: CapChoice) => {
    const capMin: CapOption =
      raw === "30" ? 30 : raw === "45" ? 45 : raw === "60" ? 60 : (raw as CapOption);
    const res = await updateSettings.mutateAsync({ capMin });
    if (res.change) setLastChange(res.change);
  };

  const handleIntensityChange = async (intensity: PlanIntensity) => {
    const res = await updateSettings.mutateAsync({ intensity });
    if (res.change) setLastChange(res.change);
  };

  const handleWindowChange = async (studyWindow: StudyWindow) => {
    const res = await updateSettings.mutateAsync({ studyWindow });
    if (res.change) setLastChange(res.change);
  };

  const runNotify = async (action: () => Promise<void>) => {
    setNotifyBusy(true);
    setNotifyError(null);
    try {
      await action();
    } catch (error) {
      setNotifyError(error instanceof Error ? error.message : "حصل خطأ — جرّب تاني");
    } finally {
      setNotifyBusy(false);
    }
  };

  const handleNotifyToggle = async (value: string) => {
    if (value === "on") {
      await runNotify(async () => {
        const next = await enableNotifications(notify?.hour ?? 17);
        setNotify(next);
      });
    } else {
      await runNotify(async () => {
        await disableNotifications();
        setNotify((current) => (current ? { ...current, enabled: false } : current));
      });
    }
  };

  const handleNotifyHour = async (hour: number) => {
    await runNotify(async () => {
      await setNotifyHour(hour);
      setNotify((current) => (current ? { ...current, hour } : current));
    });
  };

  const handleNotifyTest = async () => {
    await runNotify(async () => {
      const result = await sendTestNotification();
      setNotifyTested(result.sent > 0);
    });
  };

  const handleTeacherChange = async (subjectId: string, teacherName: string) => {
    const res = await updateSettings.mutateAsync({ teacherChoice: { subjectId, teacherName } });
    if (res.change) setLastChange(res.change);
  };

  const confirmDelete = async () => {
    if (!confirmDeleteId) return;
    await clearMemoryItem.mutateAsync(confirmDeleteId);
    setConfirmDeleteId(null);
  };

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

    const s = snapshot.settings;
    const capVal: CapChoice = s.capMin === "variable" ? "variable" : (`${s.capMin}` as CapChoice);
    /* The plan's cap is a number of minutes (150), and the list only knew 30,
       45 and 60: the row printed nothing at all and the sheet could not show
       the choice that is actually in force. The current value is read into the
       list, so the row always has something true to say. */
    const capLabelFor = (value: string) =>
      (AR.settings.capOptions as Record<string, string | undefined>)[value] ?? `${arDigits(Number(value))} دقيقة`;
    const capChoices: CapChoice[] = CAP_CHOICES.includes(capVal) ? CAP_CHOICES : [capVal, ...CAP_CHOICES];
    /* «وقت التركيز المفضل» in the saved memory restated the window row above it,
       in different words. One setting, said once. */
    const memoryRows = s.memory.filter((mem) => {
      if (mem.label.includes("وقت التركيز") && mem.valueSummary.includes(AR.settings.windowOptions[s.studyWindow])) return false;
      /* The saved daily budget restated the cap row with the same number. */
      if (mem.label.includes("الميزانية") && String(s.capMin) !== "variable" && mem.valueSummary.includes(String(s.capMin))) return false;
      return true;
    });
    const themeDisplay =
      theme === "dark"
        ? AR.settings.themeDark
        : theme === "light"
          ? AR.settings.themeLight
          : AR.settings.themeContrast;

    return (
      <div ref={rootRef} className={styles.stack}>
        {lastChange && (
          <div data-entrance="true">
            <ChangeCard
              change={lastChange}
              clock={metric === "time"}
              undoLoading={undo.isPending}
              onAcknowledge={() => setLastChange(null)}
              onUndo={async (id) => {
                await undo.mutateAsync(id);
                setLastChange(null);
              }}
            />
          </div>
        )}

        {/* المظهر أول بند في الإعدادات: السيم بيغيّر الإطار، والوضع بيغيّر
            الإضاءة. الاتنين مابيلمسوش أي وظيفة ولا بيعملوا reload. */}
        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>المظهر</p>
          <div className={styles.rows}>
            <PrefRow
              label="السيم"
              hint="بيغيّر شكل التنقل وإطار الشاشات، مش الوظايف"
              display={themeId === "liquid-zen" ? "Liquid Zen" : "مِحور الكلاسيكي"}
              selected={themeId}
              open={openKey === "theme"}
              onToggle={() => setOpenKey(openKey === "theme" ? null : "theme")}
              options={availableThemes().map((entry) => ({ value: entry.id, label: entry.labelAr }))}
              onSelect={(value) => setThemeId(value as ThemeId)}
            />
            <PrefRow
              label="الوضع"
              hint="داكن أو فاتح أو زي إعداد الموبايل"
              display={theme === "light" ? "فاتح" : theme === "contrast" ? "تباين عالي" : "داكن"}
              selected={theme}
              open={openKey === "mode"}
              onToggle={() => setOpenKey(openKey === "mode" ? null : "mode")}
              options={[
                { value: "dark", label: "داكن" },
                { value: "light", label: "فاتح" },
                { value: "auto", label: "تلقائي", note: "زي إعداد الموبايل" },
              ]}
              onSelect={(value) => {
                if (value === "auto") {
                  let light = false;
                  try {
                    light = window.matchMedia("(prefers-color-scheme: light)").matches;
                  } catch {
                    light = false;
                  }
                  setTheme(light ? "light" : "dark");
                  return;
                }
                setTheme(value as SieTheme);
              }}
            />
          </div>
        </section>

        {/* The account first: whose account this is, and how it reaches him.
            Everything else on this screen is about the plan. */}
        <section className={styles.section} data-entrance="true" data-first="true">
          <p className={styles.sectionHead}>الحساب</p>
          <div className={styles.rows}>
            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>الاسم</span>
              </span>
              <span className={styles.rowValue}>{viewer?.displayName ?? "مش متسجل"}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>الإيميل</span>
              </span>
              <span className={styles.rowValue} dir="ltr">{viewer?.identifierMasked ?? "—"}</span>
            </div>
            {/* بريد مش متأكد = رابط استرجاع كلمة السر مش مضمون يوصله. الصف
                بيقعد لحد ما يتأكد، ومش بيقفل حاجة في التطبيق. */}
            {viewer?.authenticated && viewer.emailVerified === false ? (
              <div className={styles.row}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>البريد مش متأكد</span>
                  <span className={styles.rowHint}>
                    {verifyNote ?? "افتح الرابط اللي بعتناه على بريدك — لو نسيت كلمة السر، ده اللي هيوصّلك"}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.telegramBtn}
                  onClick={() => void resendVerification()}
                  disabled={verifyBusy}
                >
                  {verifyBusy ? "..." : "ابعت الرابط تاني"}
                </button>
              </div>
            ) : null}
            {viewer?.authenticated ? (
              <button type="button" className={styles.row} onClick={() => setMailOpen(true)}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>
                    {viewer.identifierKind === "phone" ? "بريد للاسترجاع" : "تغيير البريد"}
                  </span>
                  <span className={styles.rowHint}>
                    {mailNote ??
                      (viewer.pendingEmailMasked
                        ? `قيد التأكيد: ${viewer.pendingEmailMasked}`
                        : viewer.recoveryEmailMasked
                          ? `بريد الاسترجاع: ${viewer.recoveryEmailMasked}`
                          : viewer.identifierKind === "phone"
                            ? "حسابك على رقم موبايل — ضيف بريد عشان تقدر ترجّع كلمة السر لو نسيتها"
                            : "بيتغيّر بعد ما تدوس على رابط التأكيد اللي هيوصلك")}
                  </span>
                </span>
                <span className={styles.rowValue}>
                  <span className={styles.caret} aria-hidden="true">
                    ›
                  </span>
                </span>
              </button>
            ) : null}
            {viewer?.authenticated ? (
              <button type="button" className={styles.row} onClick={() => setPwOpen(true)}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>كلمة المرور</span>
                  <span className={styles.rowHint}>
                    {pwNote ?? "غيّرها لو حد شافها، وباقي الأجهزة هتخرج"}
                  </span>
                </span>
                <span className={styles.rowValue}>
                  <span className={styles.caret} aria-hidden="true">
                    ›
                  </span>
                </span>
              </button>
            ) : null}
            {/* البوت بيتوصل بالرقم، مش بكود. الشاشة بتقول الحقيقة: متربط ولا لأ. */}
            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>بوت تليجرام</span>
                <span className={styles.rowHint}>
                  {botState?.studentChats
                    ? "متربط. تقدر تسأله عن خطتك من تليجرام"
                    : "افتح البوت ودوس «شارك رقمي» — بيتوصل بحسابك على طول"}
                </span>
              </span>
              <span className={styles.rowValue}>{botState?.studentChats ? "متربط" : "مش متربط"}</span>
            </div>
            <div className={styles.telegramBox}>
              <a className={styles.telegramBtn} href="https://t.me/Bakalurya_bot" target="_blank" rel="noreferrer">
                افتح البوت
              </a>
            </div>

            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>ولي الأمر</span>
                <span className={styles.rowHint}>
                  {botState?.guardians
                    ? "متوصل. لو مفيش نشاط على المنصة يومين، هيوصله تنبيه هنا"
                    : "اكتب رقمه. أول ما يفتح البوت ويشارك رقمه هيتوصل بحسابك — من غير كود"}
                </span>
              </span>
              <span className={styles.rowValue}>{botState?.guardians ? "متوصل" : "مش متوصل"}</span>
            </div>
            <div className={styles.telegramBox}>
              <input
                className={styles.telegramCode}
                dir="ltr"
                inputMode="tel"
                placeholder="01xxxxxxxxx"
                value={guardianPhone}
                onChange={(event) => setGuardianPhone(event.target.value)}
              />
              <button
                type="button"
                className={styles.telegramBtn}
                onClick={() => void saveGuardianPhone()}
                disabled={tokenBusy || guardianPhone.trim().length < 8}
              >
                اربط الرقم
              </button>
            </div>
            {(botState?.phones ?? []).map((phone) => (
              <div className={styles.row} key={phone}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel} dir="ltr">
                    {phone}
                  </span>
                  <span className={styles.rowHint}>رقم ولي أمرك</span>
                </span>
                <button type="button" className={styles.telegramBtn} onClick={() => void removeGuardian(phone)}>
                  شيله
                </button>
              </div>
            ))}
            {guardianNote ? <p className={styles.rowHint}>{guardianNote}</p> : null}
            <div className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>تنبيه ولي الأمر</span>
                <span className={styles.rowHint}>
                  {botState?.alertsEnabled === false
                    ? "متوقف. مفيش تنبيه بيوصله مهما حصل"
                    : "شغال. بيتبعت لو مفيش نشاط على المنصة يومين"}
                </span>
              </span>
              <button
                type="button"
                className={styles.telegramBtn}
                onClick={() => void toggleAlerts(botState?.alertsEnabled === false)}
                disabled={tokenBusy}
              >
                {botState?.alertsEnabled === false ? "شغّله" : "وقفه"}
              </button>
            </div>
          </div>
        </section>

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>{AR.settings.planSection}</p>
          <div className={styles.rows}>
            <PrefRow
              label={AR.settings.metricHeading}
              hint={AR.settings.metricHint}
              display={metric === "task" ? AR.settings.metricTask : AR.settings.metricTime}
              selected={metric}
              open={openKey === "metric"}
              onToggle={() => toggle("metric")}
              options={[
                { value: "task", label: AR.settings.metricTask, note: AR.settings.metricTaskNote },
                { value: "time", label: AR.settings.metricTime, note: AR.settings.metricTimeNote },
              ]}
              onSelect={(v) => void handleMetricChange(v as SieMetric)}
            />
            <PrefRow
              label={AR.settings.capHeading}
              display={capLabelFor(capVal)}
              selected={capVal}
              open={openKey === "cap"}
              onToggle={() => toggle("cap")}
              options={capChoices.map((value) => ({
                value,
                label: capLabelFor(value),
                note: (AR.settings.capNotes as Record<string, string | undefined>)[value],
              }))}
              onSelect={(v) => void handleCapChange(v as CapChoice)}
            />
            <PrefRow
              label={AR.settings.intensityHeading}
              hint={AR.settings.intensityNote}
              display={intensityLabel(s.intensity)}
              selected={`${s.intensity}`}
              open={openKey === "intensity"}
              onToggle={() => toggle("intensity")}
              options={INTENSITY_CHOICES.map((value) => ({
                value,
                label: AR.settings.intensityOptions[value],
                note: `${arDigits(Number(value))} من ${arDigits(6)}`,
              }))}
              onSelect={(v) => void handleIntensityChange(Number(v) as PlanIntensity)}
            />
            <PrefRow
              label={AR.settings.windowHeading}
              display={AR.settings.windowOptions[s.studyWindow]}
              selected={s.studyWindow}
              open={openKey === "window"}
              onToggle={() => toggle("window")}
              options={(["morning", "afternoon", "night"] as StudyWindow[]).map((value) => ({
                value,
                label: AR.settings.windowOptions[value],
              }))}
              onSelect={(v) => void handleWindowChange(v as StudyWindow)}
            />
          </div>
        </section>

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>{AR.settings.lookSection}</p>
          <div className={styles.palettes} data-testid="palette-picker" role="radiogroup" aria-label={AR.settings.paletteHeading}>
            {PALETTES.map((entry) => {
              const copy = AR.settings.palettes[entry.id as keyof typeof AR.settings.palettes];
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={palette === entry.id}
                  className={styles.paletteCard}
                  data-selected={palette === entry.id ? "true" : "false"}
                  /* The swatch paints itself from the palette it is offering,
                     in the brightness the app is in right now. */
                  data-palette={entry.id}
                  data-mode={theme === "contrast" ? "dark" : theme}
                  onClick={() => setPalette(entry.id as SiePalette)}
                >
                  <span className={styles.paletteSwatch} aria-hidden="true">
                    {/* A real card in the palette it is offering: its own
                        background, its own surface, its own type and its own
                        fill. Three grey bars said nothing about any of them. */}
                    <span className={styles.swatchCard}>
                      <span className={styles.swatchTitle}>مسار النهاردة</span>
                      <span className={styles.swatchNum}>
                        {arDigits(5)} مهام
                      </span>
                      <span className={styles.swatchFill} />
                    </span>
                  </span>
                  <span className={styles.paletteName}>{copy.label}</span>
                  <span className={styles.paletteNote}>{copy.note}</span>
                </button>
              );
            })}
          </div>
          <p className={styles.paletteHint}>{AR.settings.paletteHint}</p>
          <div className={styles.rows}>
            {/* الثيم واحد وغامق: مفيش خيار هنا، والشاشات كلها بتقرا من نفس
                المصدر (design/theme.tsx). الخيار بيرجع في المرحلة الجاية لما
                يبقى فيه ثيم فاتح حقيقي مبني على التوكنز. */}
          </div>
        </section>

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>{AR.settings.teachersHeading}</p>
          <div className={styles.rows}>
            {s.teachers.map((t) => (
              <PrefRow
                key={t.subjectId}
                label={t.subjectName}
                display={t.teacherName}
                selected={t.teacherName}
                open={openKey === `teacher:${t.subjectId}`}
                onToggle={() => toggle(`teacher:${t.subjectId}`)}
                options={
                  t.availableTeachers.length > 1
                    ? t.availableTeachers.map((teacher) => ({
                        value: teacher.name,
                        label: teacher.name,
                        note: teacher.brand ?? undefined,
                      }))
                    : undefined
                }
                onSelect={(name) => void handleTeacherChange(t.subjectId, name)}
              />
            ))}
          </div>
        </section>

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>{AR.settings.memoryHeading}</p>
          {memoryRows.length === 0 ? (
            <p className={styles.emptyNote}>{AR.settings.memoryEmpty}</p>
          ) : (
            <div className={styles.rows}>
              {memoryRows.map((mem) => (
                <div key={mem.id} className={styles.memoryRow}>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>
                      {mem.label}: {arDigits(mem.valueSummary)}
                    </span>
                    {mem.expiresIn ? (
                      <span className={styles.rowHint}>{arDigits(mem.expiresIn)}</span>
                    ) : null}
                  </span>
                  {mem.deletable ? (
                    <button
                      type="button"
                      className={styles.quietAction}
                      onClick={() => setConfirmDeleteId(mem.id)}
                    >
                      {AR.settings.memoryDelete}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>التنبيهات</p>
          <div className={styles.rows}>
            <PrefRow
              label="تذكير خطة اليوم"
              hint={
                notify?.supported === false
                  ? "الإشعارات مش متاحة على المتصفح ده"
                  : "إشعار واحد في اليوم بخطة النهاردة"
              }
              display={notifyBusy ? "..." : notify?.enabled ? "مفعّل" : "مقفول"}
              selected={notify?.enabled ? "on" : "off"}
              open={openKey === "notify"}
              onToggle={() => toggle("notify")}
              options={[
                { value: "on", label: "مفعّل", note: "إشعار على الساعة اللي تختارها" },
                { value: "off", label: "مقفول" },
              ]}
              onSelect={(value) => void handleNotifyToggle(value)}
            />
            {notify?.enabled ? (
              <PrefRow
                label="وقت التذكير"
                display={reminderHourLabel(notify.hour)}
                selected={`${notify.hour}`}
                open={openKey === "notifyHour"}
                onToggle={() => toggle("notifyHour")}
                options={REMINDER_HOURS.map((hour) => ({ value: `${hour}`, label: reminderHourLabel(hour) }))}
                onSelect={(value) => void handleNotifyHour(Number(value))}
              />
            ) : null}
            {notify?.enabled ? (
              <button type="button" className={styles.row} onClick={() => void handleNotifyTest()} disabled={notifyBusy}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>جرّب التنبيه</span>
                  <span className={styles.rowHint}>هيوصلك إشعار دلوقتي بنفس شكل التذكير</span>
                </span>
                <span className={styles.rowValue}>{notifyTested ? "اتبعت" : ""}</span>
              </button>
            ) : null}
          </div>
          {notifyError ? (
            <p className={styles.rowHint} role="alert">
              {notifyError}
            </p>
          ) : null}
        </section>

        {viewer?.authenticated ? (
          <section className={styles.section} data-entrance="true">
            <p className={styles.sectionHead}>قراءة من برّه</p>
            <div className={styles.rows}>
              <button type="button" className={styles.row} onClick={() => void createReadToken()} disabled={tokenBusy}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>توكن قراءة لـChatGPT</span>
                  <span className={styles.rowHint}>قراءة بس — خطتك وتقدمك، ومفيش أي تعديل من برّه</span>
                </span>
                <span className={styles.rowValue}>{readToken?.active ? "مفعّل" : "مش موجود"}</span>
              </button>
              {readToken?.active ? (
                <button type="button" className={styles.row} onClick={() => void revokeReadToken()} disabled={tokenBusy}>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>إلغاء التوكن</span>
                    <span className={styles.rowHint}>أي حد معاه التوكن هيبطّل يقرأ فورًا</span>
                  </span>
                  <span className={styles.rowValue} />
                </button>
              ) : null}
            </div>
            {freshToken ? (
              <div className={styles.rows}>
                <div className={styles.row}>
                  <span className={styles.rowText}>
                    <span className={styles.rowLabel}>التوكن — هيظهر مرة واحدة بس</span>
                    <span className={styles.rowHint} dir="ltr" style={{ wordBreak: "break-all" }}>
                      {freshToken}
                    </span>
                  </span>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <section className={styles.section} data-entrance="true">
          <p className={styles.sectionHead}>الجلسة</p>
          <div className={styles.rows}>
            <PrefRow label="حالتك" display={sessionLabel} open={false} onToggle={() => undefined} />
            <button type="button" className={styles.row} onClick={() => setLocation("/platforms")}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>منصاتك</span>
                <span className={styles.rowHint}>بيانات دخول واحدة لمنصات المدرسين</span>
              </span>
              <span className={styles.rowValue}>
                <span className={styles.caret} aria-hidden="true">
                  ›
                </span>
              </span>
            </button>
            {viewer?.authenticated ? (
              <button
                type="button"
                className={styles.row}
                onClick={() => signOutMutation.mutate()}
                disabled={signOutMutation.isPending}
              >
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>تسجيل الخروج</span>
                  <span className={styles.rowHint}>
                    {viewer.mode === "device"
                      ? "هيتشال الحساب من الجهاز ده"
                      : "هتخرج من حسابك على الجهاز ده"}
                  </span>
                </span>
                <span className={styles.rowValue}>{signOutMutation.isPending ? "..." : ""}</span>
              </button>
            ) : (
              <button type="button" className={styles.row} onClick={() => setLocation("/account")}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>تسجيل الدخول</span>
                  <span className={styles.rowHint}>عشان ملفك يبقى معاك على أي جهاز</span>
                </span>
                <span className={styles.rowValue}>
                  <span className={styles.caret} aria-hidden="true">
                    ›
                  </span>
                </span>
              </button>
            )}
            {/* الحذف آخر صف في القسم، وشاشته هي اللي بتشرح وبتاخد التأكيد. */}
            {viewer?.authenticated ? (
              <button type="button" className={styles.row} onClick={() => setLocation("/account/delete")}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>امسح حسابي</span>
                  <span className={styles.rowHint}>بيتشال نهائي: الخطة والمنصات والحساب</span>
                </span>
                <span className={styles.rowValue}>
                  <span className={styles.caret} aria-hidden="true">
                    ›
                  </span>
                </span>
              </button>
            ) : null}
          </div>
        </section>

        <section className={styles.section} data-entrance="true">
          <div className={styles.rows}>
            <button type="button" className={styles.row} onClick={() => setLocation("/welcome")}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>{AR.settings.restartInterviewBtn}</span>
                <span className={styles.rowHint}>{AR.settings.restartHint}</span>
              </span>
              <span className={styles.rowValue}>
                <span className={styles.caret} aria-hidden="true">
                  ›
                </span>
              </span>
            </button>
          </div>
        </section>

        <Sheet
          open={mailOpen}
          onOpenChange={(o) => {
            setMailOpen(o);
            if (!o) {
              setMailError(null);
              setMailPassword("");
              setMailAddress("");
            }
          }}
          title={viewer?.identifierKind === "phone" ? "بريد للاسترجاع" : "تغيير البريد"}
          description="هنبعت رابط تأكيد على العنوان الجديد. الحساب بيتحول عليه بعد ما تدوس على الرابط، مش قبله."
          accent="none"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              className={styles.pwInput}
              type="email"
              dir="ltr"
              autoComplete="email"
              inputMode="email"
              placeholder="name@example.com"
              value={mailAddress}
              onChange={(event) => {
                setMailAddress(event.target.value);
                setMailError(null);
              }}
            />
            <input
              className={styles.pwInput}
              type="password"
              autoComplete="current-password"
              placeholder="كلمة المرور بتاعتك"
              value={mailPassword}
              onChange={(event) => {
                setMailPassword(event.target.value);
                setMailError(null);
              }}
            />
            {mailError && (
              <p className="t-body" role="alert" style={{ color: "var(--wine)", margin: 0 }}>
                {mailError}
              </p>
            )}
            <Button
              type="button"
              variant="editorialCta"
              fullWidth
              loading={mailBusy}
              disabled={mailBusy || !mailPassword || !mailAddress}
              onClick={() => void saveEmail()}
            >
              ابعت رابط التأكيد
            </Button>
          </div>
        </Sheet>

        <Sheet
          open={pwOpen}
          onOpenChange={(o) => {
            setPwOpen(o);
            if (!o) {
              setPwError(null);
              setPwCurrent("");
              setPwNext("");
              setPwRepeat("");
            }
          }}
          title="كلمة المرور"
          description="اكتب الحالية، وبعدها الجديدة مرتين. باقي الأجهزة هتخرج، والجهاز ده هيفضل داخل."
          accent="none"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              className={styles.pwInput}
              type="password"
              autoComplete="current-password"
              placeholder="كلمة المرور الحالية"
              value={pwCurrent}
              onChange={(event) => {
                setPwCurrent(event.target.value);
                setPwError(null);
              }}
            />
            <input
              className={styles.pwInput}
              type="password"
              autoComplete="new-password"
              placeholder="كلمة المرور الجديدة (8 حروف على الأقل)"
              value={pwNext}
              onChange={(event) => {
                setPwNext(event.target.value);
                setPwError(null);
              }}
            />
            <input
              className={styles.pwInput}
              type="password"
              autoComplete="new-password"
              placeholder="الجديدة تاني"
              value={pwRepeat}
              onChange={(event) => {
                setPwRepeat(event.target.value);
                setPwError(null);
              }}
            />
            {pwError && (
              <p className="t-body" role="alert" style={{ color: "var(--wine)", margin: 0 }}>
                {pwError}
              </p>
            )}
            <Button
              type="button"
              variant="editorialCta"
              fullWidth
              loading={pwBusy}
              disabled={pwBusy || !pwCurrent || !pwNext}
              onClick={() => void savePassword()}
            >
              احفظ كلمة السر الجديدة
            </Button>
          </div>
        </Sheet>

        <Sheet
          open={Boolean(confirmDeleteId)}
          onOpenChange={(o) => {
            if (!o) setConfirmDeleteId(null);
          }}
          title={AR.settings.memoryConfirmTitle}
          description={AR.settings.memoryConfirmDesc}
          accent="none"
        >
          <p className="t-body" style={{ color: "var(--text-muted)" }}>
            {AR.settings.memoryConfirmDesc}
          </p>
          <div className={styles.confirmActions}>
            <Button variant="primary" loading={clearMemoryItem.isPending} onClick={() => void confirmDelete()}>
              {AR.settings.memoryConfirmBtn}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDeleteId(null)}>
              {AR.settings.memoryCancelBtn}
            </Button>
          </div>
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title={AR.settings.screenTitle} accent="none" activeRoute="/settings" snapshot={snapshot}>
      {renderBody()}
      {/* A branch name and a commit hash are for whoever builds the app, not
          for the student reading his settings: the build identity lives at
          /build.json, where a check can read it. */}
    </AppShell>
  );
}
export default SettingsScreen;
