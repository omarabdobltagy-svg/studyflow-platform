import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Info, ShieldCheck } from "lucide-react";
import { Link } from "wouter";
import { verifyEmailToken } from "../../core/auth";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import styles from "./recovery.module.css";

/**
 * The page the verification link opens.
 *
 * It does its one job on mount: the link in the email is a page, and a page
 * that waits for a button press is a page a student can close without ever
 * finishing the thing he opened it for.
 */
type State = { phase: "working" } | { phase: "done"; email: string | null } | { phase: "already" } | { phase: "dead"; message: string };

function readToken(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

export default function VerifyEmailScreen() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ phase: "working" });

  useScreenEntrance(rootRef, "account-verify");

  useEffect(() => {
    let cancelled = false;
    const token = readToken();
    if (!token) {
      setState({ phase: "dead", message: "الرابط ناقص — افتحه من الإيميل تاني." });
      return;
    }
    verifyEmailToken(token)
      .then((res) => {
        if (cancelled) return;
        if (res.already) setState({ phase: "already" });
        else setState({ phase: "done", email: res.email ?? null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string"
            ? (err as { message: string }).message
            : "الرابط ده مش شغال — اطلب واحد جديد من الإعدادات.";
        setState({ phase: "dead", message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const title =
    state.phase === "done" ? "بريدك اتأكد" : state.phase === "already" ? "بريدك متأكد أصلاً" : state.phase === "dead" ? "الرابط مش شغال" : "بنتأكد من الرابط";

  return (
    <ScreenFrame accent="none">
      <div className={styles.page}>
        <header className={styles.topBar}>
          <MehwarLockup size="md" showSubline />
          <Link href="/horizon" className={styles.back}>
            خطتي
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
              <span className={styles.headlineLine}>{title}</span>{" "}
              <span className={styles.headlineMuted}>
                {state.phase === "done" || state.phase === "already" ? "خلاص، كله تمام." : "ثانية واحدة."}
              </span>
            </h1>
          </section>

          <section className={styles.panel} data-entrance="true">
            {state.phase === "working" && <p className={styles.panelSub}>بنتأكد من الرابط…</p>}

            {(state.phase === "done" || state.phase === "already") && (
              <>
                <p className={`${styles.notice} ${styles.noticeOk}`} role="status">
                  <ShieldCheck size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {state.phase === "already"
                      ? "البريد ده متأكد من قبل كده — مفيش حاجة محتاجة تعملها."
                      : `البريد${state.email ? ` ${state.email}` : ""} اتأكد. لو نسيت كلمة السر بعد كده، الرابط هيوصلك عليه.`}
                  </span>
                </p>
                <Button
                  type="button"
                  variant="editorialCta"
                  fullWidth
                  className={styles.submit}
                  onClick={() => window.location.assign("/horizon")}
                >
                  روح على خطتك
                </Button>
              </>
            )}

            {state.phase === "dead" && (
              <>
                <p className={styles.notice} role="alert">
                  <Info size={17} strokeWidth={1.6} aria-hidden="true" />
                  <span>{state.message}</span>
                </p>
                <Button
                  type="button"
                  variant="quiet"
                  fullWidth
                  className={styles.submit}
                  onClick={() => window.location.assign("/settings")}
                >
                  روح للإعدادات واطلب رابط جديد
                </Button>
              </>
            )}
          </section>
        </main>

        <footer className={styles.footer}>
          <span className={styles.footerBrand}>تأكيد البريد بيمنع إن حد ياخد حسابك بعنوان غلط.</span>
        </footer>
      </div>
    </ScreenFrame>
  );
}
