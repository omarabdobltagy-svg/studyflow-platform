/**
 * حالة حلقة الأونبوردنج: التاريخ + النمط + أيام المذاكرة.
 *
 * حالة واحدة للحلقة كلها، محفوظة في المتصفح وعلى الحساب: الشاشات بتقرا منها،
 * ومحدش بيمسك نسخة تانية.
 */
import React from "react";
import type { PlanModeKey } from "./planMath";
import type { Gender } from "../../copy/gender";

export type PlanDraft = {
  examIso: string | null;
  /** التاريخ تقريبي لحد ما الوزارة تعلن الرسمي. */
  examApproximate: boolean;
  mode: PlanModeKey;
  studyDays: string[];
  /** ذكر ولا أنثى — بيتسأل في أول شاشة، وبيتحكم في صيغة النصوص. */
  gender: Gender | null;
};

const KEY = "sie:plan-draft:v1";

/** السبت..الخميس دراسة، والجمعة راحة — نفس افتراضي الخطة. */
const DEFAULT_DAYS = ["sat", "sun", "mon", "tue", "wed", "thu"];

export const EMPTY_PLAN_DRAFT: PlanDraft = {
  examIso: null,
  examApproximate: true,
  mode: "both",
  studyDays: DEFAULT_DAYS,
  gender: null,
};

export function readPlanDraft(): PlanDraft {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_PLAN_DRAFT;
    const parsed = JSON.parse(raw) as Partial<PlanDraft>;
    return {
      ...EMPTY_PLAN_DRAFT,
      ...parsed,
      mode: parsed.mode === "tasks" || parsed.mode === "time" || parsed.mode === "both" ? parsed.mode : "both",
      studyDays: Array.isArray(parsed.studyDays) && parsed.studyDays.length > 0 ? parsed.studyDays : DEFAULT_DAYS,
      gender: parsed.gender === "m" || parsed.gender === "f" ? parsed.gender : null,
    };
  } catch {
    return EMPTY_PLAN_DRAFT;
  }
}

export function usePlanDraft() {
  const [draft, setDraft] = React.useState<PlanDraft>(() =>
    typeof window === "undefined" ? EMPTY_PLAN_DRAFT : readPlanDraft(),
  );
  React.useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(draft));
    } catch {
      /* التخزين مقفول: الحلقة لسه شغالة في الجلسة دي */
    }
  }, [draft]);
  const patch = React.useCallback((next: Partial<PlanDraft>) => setDraft((current) => ({ ...current, ...next })), []);
  return { draft, patch };
}

/** تاريخين تقريبيين + تقويم مفتوح — مفيش تاريخ رسمي في الكود. */
export function approximateExams(todayIso: string): { may: string; june: string } {
  const year = Number(todayIso.slice(0, 4));
  /* أسوأ حالة: أول يوم في المدى. لو الامتحان جه بدري والخطة على يونيو،
     الخطة كلها تبقى متأخرة شهر. */
  return { may: `${year + 1}-05-01`, june: `${year + 1}-06-15` };
}
