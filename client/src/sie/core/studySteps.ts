/**
 * خطوات الدرس في الشاشة.
 *
 * القالب موجود أصلاً في العقدة، فالشاشة بتفتح بيه فورًا — مفيش انتظار. بعدها
 * بنسأل السيرفر عن خطوات مولّدة من نص الدرس نفسه، ولو رجعت بنستبدلها. لو مفيش
 * (درس لسه ما اتعملهوش نص، أو التوليد فشل) القالب بيفضل زي ما هو، من غير أي
 * رسالة خطأ للطالب.
 */
import { useEffect, useState } from "react";
import { isDemoMode } from "./demo";

export type LessonStep = { id: string; order: number; label: string; hint: string; minutes: number };

export type StudyMethodInfo = {
  methodId: string;
  nameAr: string;
  nameEn: string;
  author: string;
  sourceShort: string;
  whenToUse: string;
  whyAr: string;
  steps: LessonStep[];
  quickSteps: LessonStep[];
  quickMinutes: number;
  libraryVersion: number;
};

type Reply = {
  nodeId: string;
  code: string | null;
  steps: LessonStep[];
  origin: "lesson" | "template";
  /* ليه القالب: السيرفر بقى يقول السبب، والشاشة كانت بتسيبه في السيرفر. */
  reason?: string | null;
  detailAr?: string | null;
  method?: StudyMethodInfo | null;
};

const cache = new Map<string, LessonStep[]>();
/** آخر سبب رجوع للقالب لكل درس، عشان الشاشة تقوله بدل ما تسكت. */
const reasons = new Map<string, string>();
/** الطريقة اللي المكتبة اختارتها لكل درس. */
const methods = new Map<string, StudyMethodInfo>();

export function studyStepsReason(nodeId: string): string | null {
  return reasons.get(nodeId) ?? null;
}

export function studyStepsMethod(nodeId: string): StudyMethodInfo | null {
  return methods.get(nodeId) ?? null;
}

/** نص السبب للطالب: اللي السيرفر قاله، أو سطر عام لما مفيش سبب. */
/** نص المطوّر مش نص الطالب: أي رسالة فيها HTTP أو «مفتاح» أو أكواد إنجليزي
 *  مبتوصلش للشاشة. الشاشة بتقول السبب بكلامها. */
function looksTechnical(text: string): boolean {
  return /HTTP\s*\d|invalid argument|model-error|bad-node|nodeId|node_|undefined|null/i.test(text);
}

function reasonText(body: Reply): string {
  /* الشاشة بتتكلم بكلامها الأول. نص السيرفر بيتعرض بس لو السبب مش معروف
     للعميل — عشان تفاصيل زي «قبلنا ٢ خطوة من ٥» مش جملة طالب. */
  const detail = (body.detailAr ?? "").trim();
  if (detail && !looksTechnical(detail) && body.reason !== "rejected" && body.reason !== "model-error" && body.reason !== "no-text" && body.reason !== "bad-node" && body.reason !== "cache-only") return detail;
  if (body.reason === "no-text") return "الدرس ده لسه مفيش له نص، فالخطوات دي مؤقتة";
  if (body.reason === "cache-only") return "الخطوات لسه بتتولد، دي نسخة مؤقتة";
  if (body.reason === "rejected") return "خطوات الدرس لسه بتتظبط، دي خطوات مؤقتة لحد ما تجهز";
  if (body.reason === "bad-node") return "لسه بنجمع خطوات الدرس ده — دي خطوات مؤقتة لحد ما تجهز";
  return "مش قادرين نولّد خطوات الدرس دلوقتي، دي خطوات مؤقتة";
}

/** بيقرا الكاش بس — الفتح العادي للشاشة ما بيستهلكش neuron. */
export async function readCachedStudySteps(nodeId: string): Promise<LessonStep[] | null> {
  if (cache.has(nodeId)) return cache.get(nodeId)!;
  try {
    const params = new URLSearchParams({ nodeId, generate: "0" });
    if (isDemoMode()) params.set("demo", "1");
    const res = await fetch(`/api/core/study-steps?${params.toString()}`, { credentials: "same-origin" });
    if (!res.ok) return null;
    const body = (await res.json()) as Reply;
    if (body.method) methods.set(nodeId, body.method);
    if (body.origin !== "lesson" || body.steps.length === 0) {
      reasons.set(nodeId, reasonText(body));
      return null;
    }
    reasons.delete(nodeId);
    cache.set(nodeId, body.steps);
    return body.steps;
  } catch {
    return null;
  }
}

/** توليد لو مش موجود — بيتنادى مرة واحدة لكل درس في العمر. */
export async function generateStudySteps(nodeId: string): Promise<LessonStep[] | null> {
  const cached = await readCachedStudySteps(nodeId);
  if (cached) return cached;
  try {
    const params = new URLSearchParams({ nodeId, generate: "1" });
    if (isDemoMode()) params.set("demo", "1");
    const res = await fetch(`/api/core/study-steps?${params.toString()}`, { credentials: "same-origin" });
    if (!res.ok) return null;
    const body = (await res.json()) as Reply;
    if (body.method) methods.set(nodeId, body.method);
    if (body.origin !== "lesson" || body.steps.length === 0) {
      reasons.set(nodeId, reasonText(body));
      return null;
    }
    reasons.delete(nodeId);
    cache.set(nodeId, body.steps);
    return body.steps;
  } catch {
    return null;
  }
}

export type StudyStepsState = {
  /** الخطوات المعروضة: المولّدة لو موجودة، وإلا `null` (الشاشة بتعرض القالب). */
  steps: LessonStep[] | null;
  /** بنولّد دلوقتي — الشاشة بتعرض skeleton خفيف. */
  generating: boolean;
  /** ليه الخطوات دي مؤقتة — `null` لما تكون مولّدة من الدرس فعلًا. */
  fallbackReason: string | null;
  /** الطريقة اللي المكتبة اختارتها للدرس. */
  method: StudyMethodInfo | null;
};

export function useStudySteps(nodeId: string | null, enabled: boolean): StudyStepsState {
  const [steps, setSteps] = useState<LessonStep[] | null>(nodeId ? cache.get(nodeId) ?? null : null);
  const [generating, setGenerating] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(nodeId ? studyStepsReason(nodeId) : null);
  const [method, setMethod] = useState<StudyMethodInfo | null>(nodeId ? studyStepsMethod(nodeId) : null);

  useEffect(() => {
    if (!nodeId || !enabled) return;
    let alive = true;
    setSteps(cache.get(nodeId) ?? null);
    /* الحالة تبان من أول frame: لو الشبكة اتأخرت في قراءة الكاش، الشاشة كانت
       بتفضل ساكتة من غير أي إشارة إن الخطوات جاية. */
    if (!cache.has(nodeId)) setGenerating(true);
    void (async () => {
      const cached = await readCachedStudySteps(nodeId);
      if (!alive) return;
      if (cached) {
        setSteps(cached);
        setFallbackReason(null);
        setMethod(studyStepsMethod(nodeId));
        return;
      }
      setGenerating(true);
      const generated = await generateStudySteps(nodeId);
      if (!alive) return;
      setGenerating(false);
      setFallbackReason(studyStepsReason(nodeId));
      setMethod(studyStepsMethod(nodeId));
      if (generated) setSteps(generated);
    })();
    return () => {
      alive = false;
    };
  }, [nodeId, enabled]);

  return { steps, generating, fallbackReason, method };
}
