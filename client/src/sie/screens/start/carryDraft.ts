/**
 * نقل إجابات الإعداد من الجهاز إلى الحساب الجديد.
 *
 * المكان ده اتولد من عيب: الحساب الجديد كان بيفتح بخطة فاضية، والدفت على السيرفر
 * كان فيه الاسم بس. السبب إن العملية كلها كانت جوه `try` في شاشة الحساب
 * و`catch {}` فاضي: أي فشل (٤٠٠ من `/onboarding`، أو دفت اتقري فاضي) كان
 * بيتبلع، والطالب بيشوف خطة مش موجودة ومحدش بيعرف ليه.
 *
 * فالنقل بقى دالة لوحدها، بترجع نتيجة تقول إيه اللي حصل، وبتبعت أي فشل لسجل
 * الأخطاء بالسبب. الشاشة بتستدعيها، والاختبار بينادي عليها بمخزن وصاحب خدمة
 * وهميين، فبيقدر يقول بالظبط: النقل بيحصل ولا لأ.
 */
import { clearDraft, draftIsFromThisSession, readDraft, resolveSubjects, type StartDraft } from "./flow";
import { reportSilentFailure } from "../../core/reportFailure";

/** الجزء اللي النقل بيحتاجه من عميل الـAPI، عشان الاختبار يمرّر بديل. */
export interface CarryClient {
  saveOnboarding(profile: Record<string, unknown>, idempotencyKey: string): Promise<unknown>;
  saveOnboardingDraft(draft: Record<string, unknown>): Promise<unknown>;
}

export type CarryOutcome = "saved" | "not-this-session" | "empty" | "failed";

export interface CarryResult {
  outcome: CarryOutcome;
  /** عدد المواد اللي اتبعتت — صفر مع `empty` أو `not-this-session`. */
  subjects: number;
  /** السبب كما رجع من الخدمة، لما النتيجة `failed`. */
  error?: string;
}

/**
 * إجابات الطالب اللي في التاب ده، بتتاخد **قبل** التسجيل.
 *
 * التسجيل بينضّف بيانات الجهاز (`claimDeviceFor` → `forgetDeviceDrafts`) عشان
 * الحساب الجديد ميرثش دفت اللي قبله — وبينضّف معاها `sie:start:flow:v1`، يعني
 * كان بيمسح إجابات الطالب نفسه قبل ما توصل لحسابه. فالنقل كان بيلاقي دفت فاضي،
 * يرجع من غير ما يكلّم السيرفر، والحساب يفتح على خطة مش موجودة.
 * الحل: تتقري مرة واحدة قبل التسجيل، وتتبعت بعده.
 */
export function takeGuestAnswers(): StartDraft | null {
  if (!draftIsFromThisSession()) return null;
  return readDraft();
}

export async function carryDraftAnswers(params: {
  displayName: string;
  client: CarryClient;
  now?: number;
  /** الإجابات الملتقطة قبل التسجيل. مبعوتة = مش بنقرأ من الجهاز. */
  draft?: StartDraft | null;
}): Promise<CarryResult> {
  const { displayName, client } = params;
  /* A draft sitting in localStorage is not proof that these answers are this
     visitor's: a shared phone keeps the last student's draft until somebody
     clears it, and carrying it wrote his subjects and his exam date into a
     brand-new account. Only a draft filled in in this tab counts. Anything
     older is dropped here, so the next account on this device starts from the
     setup questions instead of inheriting a stranger's plan. */
  const draft =
    params.draft === undefined ? (draftIsFromThisSession() ? readDraft() : null) : params.draft;
  if (!draft) {
    clearDraft();
    return { outcome: "not-this-session", subjects: 0 };
  }
  const subjects = resolveSubjects(draft);
  if (subjects.length === 0 && !draft.systemId) return { outcome: "empty", subjects: 0 };

  const profile = {
    studentName: displayName || draft.studentName,
    phone: draft.phone,
    systemId: draft.systemId,
    gradeYear: draft.gradeYear,
    trackId: draft.trackId,
    subjectIds: subjects.map((subject) => subject.catalogId).filter((id): id is string => Boolean(id)),
    electiveSubjectIds: Object.values(draft.electiveChoice).filter(Boolean),
    customSubjects: draft.customSubjects,
    progress: draft.progress,
  };

  try {
    await client.saveOnboarding(profile, `carry_${params.now ?? Date.now()}`);
    await client.saveOnboardingDraft({ ...draft, ...profile } as unknown as Record<string, unknown>);
    /* The answers are the account's now; the device keeps no copy that the
       next visitor could inherit. */
    clearDraft();
    return { outcome: "saved", subjects: profile.subjectIds.length };
  } catch (error) {
    /* الحساب لسه بيفتح، بس الفشل بيتقال في السجل بدل ما يختفي. */
    reportSilentFailure("carry-answers", error, {
      systemId: draft.systemId,
      gradeYear: draft.gradeYear,
      trackId: draft.trackId,
      elective: profile.electiveSubjectIds.length,
      subjects: profile.subjectIds.length,
    });
    return {
      outcome: "failed",
      subjects: profile.subjectIds.length,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
