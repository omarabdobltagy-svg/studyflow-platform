import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Check, Info } from "lucide-react";
import { getSIETeachersForSubject, type SIESystemId } from "@shared/sie-catalog";
import { MehwarLockup } from "../../design/MehwarLockup";
import { ScreenFrame } from "../../design/accent";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { Button } from "../../primitives";
import { useViewer } from "../../core/hooks";
import { coreApiClient } from "../../core/client";
import { markProfileDone, markProfileSkipped } from "../../core/profileProgress";
import { journeyLabel } from "../start/steps";
import { arDigits } from "../../copy/ar";
import { EMAIL_RE, PHONE_RE, readDraft, saveDraft, type StartDraft } from "../start/flow";
import { StepWhere } from "../start/StepWhere";
import styles from "./ProfileScreen.module.css";

type TeacherChoice = { teacherId: string };

/**
 * Completing the profile, after the account.
 *
 * This is the step that makes the platform useful: the guardian number the
 * parent link needs, an email that can carry the plan, and the teacher each
 * subject is actually studied with — the source of announcements and reviews.
 * Everything it collects is written to the account's own profile; nothing here
 * is typed and thrown away. A name and a phone number are not asked again: the
 * account form owns those.
 */
export default function ProfileScreen() {
  const [, navigate] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const { data: viewer } = useViewer();

  const [draft, setDraft] = useState<StartDraft>(() =>
    typeof window === "undefined" ? ({} as StartDraft) : readDraft(),
  );
  const patch = (next: Partial<StartDraft>) => setDraft((current) => ({ ...current, ...next }));

  const [guardianPhone, setGuardianPhone] = useState("");
  const [email, setEmail] = useState("");
  const [issues, setIssues] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useScreenEntrance(rootRef, "profile-complete");

  /* The account remembers what was answered before the account existed, so the
     screen opens with the numbers already in it instead of asking twice. */
  useEffect(() => {
    let alive = true;
    void coreApiClient
      .readOnboardingDraft()
      .then((res) => {
        if (!alive || !res?.draft) return;
        const stored = res.draft as unknown as StartDraft & {
          guardianPhone?: string;
          email?: string;
          teachers?: Record<string, string>;
        };
        if (stored.guardianPhone) setGuardianPhone(stored.guardianPhone);
        if (stored.email) setEmail(stored.email);
        if (stored.teachers) patch({ teacherBySubject: stored.teachers });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  function validate(): string[] {
    const found: string[] = [];
    if (!guardianPhone.trim()) found.push("اكتب رقم ولي الأمر — عليه بيتبني رابط المتابعة.");
    else if (!PHONE_RE.test(guardianPhone.trim())) found.push(`رقم ولي الأمر لازم يكون ${arDigits(11)} رقم ويبدأ بـ ${arDigits("01")}.`);
    else if (guardianPhone.trim() === draft.phone.trim()) found.push("رقم ولي الأمر لازم يكون مختلف عن رقمك.");
    if (email.trim() && !EMAIL_RE.test(email.trim())) found.push("الإيميل شكله مش مكتمل، أو سيبه فاضي.");
    return found;
  }

  async function save(andLeave: boolean) {
    const found = validate();
    setIssues(found);
    if (found.length > 0 && !andLeave) return;
    setSaving(true);
    /* الحفظ في الخطوة دي كان بيبعت الدفت المحلي لوحده. والدفت المحلي بيتمسح
       لما الحساب يتعمل (الإجابات بقت على الحساب)، فالحفظ ده كان بيكتب دفت
       فاضي فوق دفت السيرفر — النظام والصف والمسار ومادة التخصص بيضيعوا،
       والخطة بتطلع فاضية. بنقرا دفت السيرفر الأول، والقيم المحلية الفاضية
       مابتمسحش حاجة. */
    const stored = await coreApiClient.readOnboardingDraft().catch(() => null);
    const fromServer = ((stored?.draft ?? {}) as Partial<StartDraft>) ?? {};
    const localFilled = Object.fromEntries(
      Object.entries(draft).filter(([, value]) => value !== "" && value !== null && value !== undefined),
    ) as Partial<StartDraft>;
    const profile = {
      ...fromServer,
      ...localFilled,
      studentName: draft.studentName || viewer?.displayName || fromServer.studentName || "",
      guardianPhone: guardianPhone.trim() || fromServer.guardianPhone || "",
      email: email.trim() || fromServer.email || "",
      teachers: draft.teacherBySubject ?? fromServer.teacherBySubject,
    };
    try {
      /* The guardian number, the email and the teacher of each subject are
         written to the account's own profile. This is the whole point of the
         step: a field that is collected and not stored is worse than a field
         that was never shown. */
      await coreApiClient.saveOnboardingDraft(profile as unknown as Record<string, unknown>);
      saveDraft(profile as StartDraft);
      if (found.length === 0) markProfileDone();
      else markProfileSkipped();
      setNote("تم الحفظ على حسابك.");
      navigate("/horizon");
    } catch {
      setIssues(["مش قادرين نحفظ دلوقتي — جرّب تاني."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScreenFrame accent="none">
      <div className={styles.shell}>
        <header className={styles.topBar}>
          <MehwarLockup size="sm" compactMobile />
          <span className={styles.stepCount}>{journeyLabel("profile")}</span>
        </header>

        <main ref={rootRef} className={styles.body}>
          {/* الرقم في الهيدر فوق، من عدّاد الرحلة الواحد — مفيش رقم تاني هنا. */}
          <h1 className={styles.title}>خلّي محور يفيدك أكتر</h1>
          <p className={styles.sub}>
            دي آخر خطوة، وفيها كل حاجة تخلّي محور يفيدك أكتر: المتابعة، المدرسين، والإعدادات
            التفصيلية. كلها بتتحفظ في ملفك، وتقدر ترجع تعدّلها في أي وقت.
          </p>


          {/* المدرسين و«واقف فين» والأيام: خطوة إكمال الملف نفسها. */}
          <StepWhere draft={draft} patch={patch} kicker="أكمل ملفك" />

          {/* بيانات المتابعة خطوة تانية خالص: مكانها بعد الخطوة الحالية، مش
              قبل عنوانها. */}
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>بيانات المتابعة</h2>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="profile-guardian">
                موبايل ولي الأمر
              </label>
              <input
                id="profile-guardian"
                className={styles.input}
                type="tel"
                inputMode="tel"
                dir="ltr"
                value={guardianPhone}
                placeholder="01XXXXXXXXX"
                onChange={(event) => setGuardianPhone(event.target.value)}
              />
              <p className={styles.hint}>{`${arDigits(11)} رقم يبدأ بـ ${arDigits("01")}، ومختلف عن رقمك.`}</p>
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="profile-email">
                الإيميل <span className={styles.optional}>اختياري</span>
              </label>
              <input
                id="profile-email"
                className={styles.input}
                type="email"
                dir="ltr"
                value={email}
                placeholder="name@example.com"
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </section>

          {issues.length > 0 && (
            <p className={styles.issueLine} role="alert">
              <Info size={16} strokeWidth={1.7} aria-hidden="true" />
              {issues[0]}
            </p>
          )}

          {note && (
            <p className={styles.noteLine} role="status">
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              {note}
            </p>
          )}

          <div className={styles.deeperLinks}>
            <button type="button" className={styles.linkButton} onClick={() => navigate("/onboarding")}>
              تفاصيل أعمق: ميعاد محاضرة كل مادة
            </button>
            <button type="button" className={styles.linkButton} onClick={() => navigate("/settings")}>
              التفاصيل التفصيلية في الإعدادات
            </button>
          </div>
        </main>

        <footer className={styles.footer}>
          <button type="button" className={styles.skipLink} onClick={() => void save(true)}>
            بعدين
          </button>
          <Button
            type="button"
            variant="editorialCta"
            /* The primary button saves and leaves. With `false` a missing optional
               field kept the student on the step with no way forward — a dead
               button at the end of onboarding. */
            onClick={() => void save(true)}
            loading={saving}
            disabled={saving}
          >
            خلّص وشوف خطتي
            <ArrowLeft size={18} strokeWidth={1.8} />
          </Button>
        </footer>
      </div>
    </ScreenFrame>
  );
}
