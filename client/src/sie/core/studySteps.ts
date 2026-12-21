/**
 * خطوات الدرس في الشاشة.
 *
 * القالب موجود أصلاً في العقدة، فالشاشة بتفتح بيه فورًا — مفيش انتظار. بعدها
 * بنسأل السيرفر عن خطوات مولّدة من نص الدرس نفسه، ولو رجعت بنستبدلها. لو مفيش
 * (درس لسه ما اتعملهوش نص، أو التوليد فشل) القالب بيفضل زي ما هو، من غير أي
 * رسالة خطأ للطالب.
 */
import { useEffect, useRef, useState } from "react";
import { isDemoMode } from "./demo";

export type LessonStep = { id: string; order: number; label: string; hint: string; minutes: number };

/**
 * اللي الـendpoint محتاجه من العقدة عشان يختار الطريقة والنسخة:
 * الوقت المتاح (لو معروف)، ونوع الدرس، والدروس اللي المراجعة بتغطيها.
 */
export type StudyStepNode = {
  id: string;
  kind?: string | null;
  linkedLessonIds?: string[] | null;
  estimateMin?: number | null;
  estimateStatus?: "known" | "derived" | "unknown" | null;
};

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

/**
 * استعلام الـendpoint: الوقت بيتبعت بس لما يكون معروف من المنصة.
 *
 * التقدير المشتق مش وقت — لو بعتّ minutes من رقم مقدّر، السيرفر هيختار نسخة
 * على وقت مش حقيقي. «مفيش وقت» تفضل «مفيش وقت».
 */
function queryFor(node: StudyStepNode, generate: boolean): URLSearchParams {
  const params = new URLSearchParams({ nodeId: node.id, generate: generate ? "1" : "0" });
  if (node.estimateStatus === "known" && typeof node.estimateMin === "number" && node.estimateMin > 0) {
    params.set("minutes", String(Math.round(node.estimateMin)));
  }
  if (node.kind === "review") {
    params.set("kind", "review");
    const ids = (node.linkedLessonIds ?? []).filter(Boolean);
    if (ids.length > 0) params.set("lessonIds", ids.join(","));
  }
  if (isDemoMode()) params.set("demo", "1");
  return params;
}
/** بيقرا الكاش بس — الفتح العادي للشاشة ما بيستهلكش neuron. */
export async function readCachedStudySteps(node: StudyStepNode): Promise<LessonStep[] | null> {
  const nodeId = node.id;
  if (cache.has(nodeId)) return cache.get(nodeId)!;
  try {
    const res = await fetch(`/api/core/study-steps?${queryFor(node, false).toString()}`, { credentials: "same-origin" });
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
export async function generateStudySteps(node: StudyStepNode): Promise<LessonStep[] | null> {
  const nodeId = node.id;
  const cached = await readCachedStudySteps(node);
  if (cached) return cached;
  try {
    const res = await fetch(`/api/core/study-steps?${queryFor(node, true).toString()}`, { credentials: "same-origin" });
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

/**
 * بصمة العقدة: الحاجات اللي بتغيّر الطلب بس.
 *
 * العقدة بتيجي من الخطة كأوبجكت جديد مع كل render، فلو الـeffect اتعلّق
 * بالأوبجكت نفسه كان هيرجع يطلب من الشبكة مع كل render — على endpoint
 * حصته محدودة. البصمة دي بتخلي الطلب يحصل لما الحاجة اللي بتتبعت تتغيّر.
 */
function nodeSignature(node: StudyStepNode | null): string | null {
  if (!node) return null;
  return [
    node.id,
    node.kind ?? "",
    node.estimateStatus ?? "",
    node.estimateMin ?? "",
    (node.linkedLessonIds ?? []).join(","),
  ].join("|");
}

export function useStudySteps(node: StudyStepNode | null, enabled: boolean): StudyStepsState {
  const nodeId = node?.id ?? null;
  const signature = nodeSignature(node);
  const nodeRef = useRef<StudyStepNode | null>(node);
  nodeRef.current = node;
  const [steps, setSteps] = useState<LessonStep[] | null>(nodeId ? cache.get(nodeId) ?? null : null);
  const [generating, setGenerating] = useState(false);
  const [fallbackReason, setFallbackReason] = useState<string | null>(nodeId ? studyStepsReason(nodeId) : null);
  const [method, setMethod] = useState<StudyMethodInfo | null>(nodeId ? studyStepsMethod(nodeId) : null);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node || !nodeId || !enabled) return;
    let alive = true;
    setSteps(cache.get(nodeId) ?? null);
    /* الحالة تبان من أول frame: لو الشبكة اتأخرت في قراءة الكاش، الشاشة كانت
       بتفضل ساكتة من غير أي إشارة إن الخطوات جاية. */
    if (!cache.has(nodeId)) setGenerating(true);
    void (async () => {
      const cached = await readCachedStudySteps(node);
      if (!alive) return;
      if (cached) {
        setSteps(cached);
        setFallbackReason(null);
        setMethod(studyStepsMethod(nodeId));
        return;
      }
      setGenerating(true);
      const generated = await generateStudySteps(node);
      if (!alive) return;
      setGenerating(false);
      setFallbackReason(studyStepsReason(nodeId));
      setMethod(studyStepsMethod(nodeId));
      if (generated) setSteps(generated);
    })();
    return () => {
      alive = false;
    };
  }, [signature, nodeId, enabled]);

  return { steps, generating, fallbackReason, method };
}
