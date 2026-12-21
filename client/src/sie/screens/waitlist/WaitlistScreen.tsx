/**
 * قايمة الانتظار.
 *
 * الطالب اللي نظامه مش تانية بكالوريا مابيتقفلوش الباب: بيسجّل حساب حقيقي،
 * وبيعرف هنا هو واقف فين. الشاشة بتقول الحقيقة — إحنا مش بنخدم نظامه لسه —
 * ومفيش وعد بتاريخ مش موجود.
 */
import { Clock3, ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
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
  const { data: viewer } = useViewer();
  /* الصفحة مفتوحة للزائر: القايمة معناها إن حد لسه معندوش حساب. الزائر
     بيشوف النص المحايد، والمسجّل بيعرف مكانه في القايمة. الصفحة المسجّلة
     بتقول «سجّلنا حسابك ورقمك»، وده كلام مش صح على زائر — فالحالتين
     مختلفين، مش نص واحد بيحاول يرضي الاتنين. */
  const signedIn = isOpenSession(viewer);
  const track = snapshot?.viewer?.waitlistTrack ?? null;
  const label = track ? TRACK_LABEL[track] ?? track : "نظامك";

  if (!signedIn) {
    return (
      <div className={styles.page}>
        <div className={styles.card}>
          <span className={styles.badge}>
            <Clock3 size={16} aria-hidden />
            قايمة الانتظار
          </span>
          <h1 className={styles.title}>قايمة الانتظار</h1>
          <p className={styles.body}>
            المنصة بتفتح على دفعات. سجّل حسابك ونحطك في القايمة، وهنبلغك أول ما دورك يجي.
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => setLocation("/account")}>
              سجّل حسابك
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
