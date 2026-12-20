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
import { EMAIL_RE, PHONE_RE, readDraft, resolveSubjects, saveDraft, type StartDraft } from "../start/flow";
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

  const draft = useMemo<StartDraft>(() => (typeof window === "undefined" ? ({} as StartDraft) : readDraft()), []);
  const subjects = useMemo(() => resolveSubjects(draft), [draft]);

  const [guardianPhone, setGuardianPhone] = useState("");
  const [email, setEmail] = useState("");
  const [teachers, setTeachers] = useState<Record<string, string>>({});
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
        if (stored.teachers) setTeachers(stored.teachers);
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
    const profile = {
      ...draft,
      studentName: draft.studentName || viewer?.displayName || "",
      guardianPhone: guardianPhone.trim(),
      email: email.trim(),
      teachers,
    };
    try {
      /* The guardian number, the email and the teacher of each subject are
         written to the account's own profile. This is the whole point of the
         step: a field that is collected and not stored is worse than a field
         that was never shown. */
      await coreApiClient.saveOnboardingDraft(profile as unknown as Record<string, unknown>);
      saveDraft(profile);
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

          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>مدرّسك في كل مادة</h2>
            <p className={styles.sectionSub}>
              المدرس هو مصدر إعلانات المحاضرات والمراجعات. لو مش عارف، سيبها «مش محدد».
            </p>
            {subjects.length === 0 ? (
              <p className={styles.hint}>مفيش مواد محفوظة لسه — تقدر ترجع للأسئلة السريعة في أي وقت.</p>
            ) : (
              <div className={styles.subjectList}>
                {subjects.map((subject) => {
                  const options =
                    subject.catalogId && draft.systemId && draft.systemId !== "OTHER"
                      ? getSIETeachersForSubject(subject.catalogId, draft.systemId as SIESystemId)
                      : [];
                  return (
                    <div key={subject.key} className={styles.subjectRow}>
                      <span className={styles.subjectName}>{subject.name}</span>
                      <select
                        className={styles.select}
                        aria-label={`مدرس ${subject.name}`}
                        value={teachers[subject.key] ?? ""}
                        onChange={(event) =>
                          setTeachers((current) => ({ ...current, [subject.key]: event.target.value }))
                        }
                      >
                        <option value="">مش محدد</option>
                        {options.map((teacher) => (
                          <option key={teacher.teacherId} value={teacher.teacherId}>
                            {teacher.nameAr}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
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
