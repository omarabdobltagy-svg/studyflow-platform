/**
 * قايمة الانتظار.
 *
 * الطالب اللي نظامه مش تانية بكالوريا مابيتقفلوش الباب: بيسجّل حساب حقيقي،
 * وبيعرف هنا هو واقف فين. الشاشة بتقول الحقيقة — إحنا مش بنخدم نظامه لسه —
 * ومفيش وعد بتاريخ مش موجود.
 */
import { Clock3, ArrowRight } from "lucide-react";
import { Redirect, useLocation } from "wouter";
import { useBootstrap, useViewer } from "../../core/hooks";
import { isOpenSession } from "../../core/auth";
import styles from "./WaitlistScreen.module.css";

const TRACK_LABEL: Record<string, string> = {
  general_secondary: "الثانوية العامة",
  other_system: "نظام دراسي تاني",
};

export default function WaitlistScreen() {
  const [, setLocation] = useLocation();
  const { data: snapshot } = useBootstrap();
  /* الصفحة دي بتقول «سجّلنا حسابك ورقمك»، وده كلام مش صح لو اللي فاتحها مش
     مسجّل. الراوت مفتوح من غير جلسة عشان اللينك مايرجّعش شاشة الترحيب،
     وواحد مش مسجّل بيتبعت للحساب بدل ما نقولّه حاجة مش صحيحة. */
  const { data: viewer } = useViewer();
  if (viewer && !isOpenSession(viewer)) return <Redirect to="/account" />;
  const track = snapshot?.viewer?.waitlistTrack ?? null;
  const label = track ? TRACK_LABEL[track] ?? track : "نظامك";

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <span className={styles.badge}>
          <Clock3 size={16} aria-hidden />
          قايمة الانتظار
        </span>
        <h1 className={styles.title}>إنت في القايمة — {label}</h1>
        <p className={styles.body}>
          سجّلنا حسابك ورقمك. مِحور بيشتغل دلوقتي على تانية بكالوريا، و{label} هي الخطة اللي بعدها.
          أول ما يفتح، بنبلّغك على الرقم اللي سجّلت بيه — مش لازم تسجّل تاني.
        </p>
        <p className={styles.note}>حسابك شغال ومحفوظ، وتقدر تدخل في أي وقت تشوف حالة القايمة.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={() => setLocation("/profile")}>
            راجع بياناتك
          </button>
          <a className={styles.secondary} href="/terms" target="_blank" rel="noreferrer">
            الشروط
            <ArrowRight size={14} aria-hidden />
          </a>
        </div>
      </div>
    </div>
  );
}
