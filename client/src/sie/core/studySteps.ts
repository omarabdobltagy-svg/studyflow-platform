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

type Reply = { nodeId: string; code: string | null; steps: LessonStep[]; origin: "lesson" | "template" };

const cache = new Map<string, LessonStep[]>();

/** بيقرا الكاش بس — الفتح العادي للشاشة ما بيستهلكش neuron. */
export async function readCachedStudySteps(nodeId: string): Promise<LessonStep[] | null> {
  if (cache.has(nodeId)) return cache.get(nodeId)!;
  try {
    const params = new URLSearchParams({ nodeId, generate: "0" });
    if (isDemoMode()) params.set("demo", "1");
    const res = await fetch(`/api/core/study-steps?${params.toString()}`, { credentials: "same-origin" });
    if (!res.ok) return null;
    const body = (await res.json()) as Reply;
    if (body.origin !== "lesson" || body.steps.length === 0) return null;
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
    if (body.origin !== "lesson" || body.steps.length === 0) return null;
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
};

export function useStudySteps(nodeId: string | null, enabled: boolean): StudyStepsState {
  const [steps, setSteps] = useState<LessonStep[] | null>(nodeId ? cache.get(nodeId) ?? null : null);
  const [generating, setGenerating] = useState(false);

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
        return;
      }
      setGenerating(true);
      const generated = await generateStudySteps(nodeId);
      if (!alive) return;
      setGenerating(false);
      if (generated) setSteps(generated);
    })();
    return () => {
      alive = false;
    };
  }, [nodeId, enabled]);

  return { steps, generating };
}
