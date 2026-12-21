import React from "react";
import {
  clearVerificationFailed,
  resendVerificationEmail,
  verificationFailed,
} from "../core/auth";
import styles from "./VerifyEmailNotice.module.css";

/**
 * حساب اتعمل ورابط التأكيد ماتبعتش.
 *
 * التسجيل بينجح حتى لو الإيميل وقع، وده صح — بس الطالب كان بيعدّي من غير ما
 * يعرف إن بريده مش مؤكد، ويفتكر إنه خلص. السطر ده بيقول اللي حصل بالحرف
 * وبيحط الزرار اللي يعيد المحاولة، بدل ما يخبّي الفشل.
 */
export function VerifyEmailNotice() {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    setOpen(verificationFailed());
  }, []);

  if (!open) return null;

  async function retry() {
    setBusy(true);
    setNote(null);
    try {
      const res = await resendVerificationEmail();
      if (res.delivery === "sent" && res.ok) {
        clearVerificationFailed();
        setDone(true);
        setNote("بعتنا رابط التأكيد. بص في الـSpam كمان.");
        return;
      }
      setNote(res.messageAr ?? "مش قادرين نبعت دلوقتي — جرّب بعد شوية.");
    } catch {
      setNote("مش قادرين نبعت دلوقتي — جرّب بعد شوية.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.notice} role="status" data-verify-notice>
      <p className={styles.text}>
        {done
          ? note
          : "الحساب اتعمل، بس ماقدرناش نبعت رابط التأكيد. بريدك لسه مش مؤكد — دوس هنا نجرّب تاني."}
      </p>
      {!done ? (
        <button type="button" className={styles.action} onClick={retry} disabled={busy}>
          {busy ? "بنبعت…" : "ابعت الرابط تاني"}
        </button>
      ) : null}
      {note && !done ? <p className={styles.note}>{note}</p> : null}
    </div>
  );
}
