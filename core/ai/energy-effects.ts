/**
 * edge-worker/ai/energy-effects.ts
 *
 * الطاقة = نسخة الطريقة **و** طول اليوم.
 * من غير الجزء التاني، المواد اللي طريقتها قصيرة (فاينمان ١٧ دقيقة) مبتتغيّرش خالص
 * بين طاقة ٢ و٣، والزرار بيبان ميت.
 *
 * Drop-in: edge-worker/ai/energy-effects.ts — مفيش dependencies.
 */

export type Energy = 1 | 2 | 3;

/* -------------------------------------------------------------------------- */
/* ١. طول اليوم                                                               */
/* -------------------------------------------------------------------------- */

/**
 * نسبة اليوم من السقف المخطط:
 *   طاقة ١ → ٤٠٪ · ٢ → ٦٧٪ · ٣ → ١٠٠٪
 * على `capMin = 150` بتطلع ٦٠ / ١٠٠ / ١٥٠ بالظبط — ونفس النسب شغالة لأي سقف تاني
 * (طالب سقفه ٢٤٠ مش هياخد ٦٠ دقيقة وهو طاقته واطية، هياخد ٩٦).
 */
export const ENERGY_DAY_SHARE: Record<Energy, number> = {
  1: 0.4,
  2: 2 / 3,
  3: 1,
};

export function dayCapMinutes(input: { energy: Energy; capMin: number }): number {
  const share = ENERGY_DAY_SHARE[input.energy] ?? 1;
  const cap = Math.max(0, Math.round(input.capMin));
  // أقل حاجة ٣٠ دقيقة — يوم أقل من كده مش يوم مذاكرة
  return Math.max(30, Math.round(cap * share));
}

export interface DayNodeLike {
  id: string;
  estimateMin?: number | null;
  status?: string | null;
  [k: string]: unknown;
}

/**
 * بيقصّ يوم على سقف الدقايق: بيحتفظ بالكروت بالترتيب لحد ما السقف يخلص،
 * ويرجّع الباقي في `moved` (الـplanner بينقلهم لبكرة بسبب مسجّل).
 * الكارت اللي `status: "done"` بيتحسب في الإجمالي وبيتفضل دايمًا.
 */
export function trimDay<T extends DayNodeLike>(
  nodes: T[],
  capMin: number,
): { kept: T[]; moved: T[]; keptMinutes: number; movedMinutes: number } {
  const kept: T[] = [];
  const moved: T[] = [];
  let total = 0;
  for (const n of nodes) {
    const m = Math.max(0, Number(n.estimateMin) || 0);
    const isDone = n.status === "done";
    if (isDone) {
      kept.push(n);
      total += m;
      continue;
    }
    if (total + m <= capMin || kept.length === 0) {
      kept.push(n);
      total += m;
    } else {
      moved.push(n);
    }
  }
  const movedMinutes = moved.reduce((a, n) => a + (Math.max(0, Number(n.estimateMin) || 0)), 0);
  return { kept, moved, keptMinutes: total, movedMinutes };
}

/* -------------------------------------------------------------------------- */
/* ٢. decisionAr — سطر القرار                                                */
/* -------------------------------------------------------------------------- */

export function decisionArFor(input: {
  energy: Energy;
  availableMinutes: number;
  variant: "full" | "quick";
  fullMinutes: number;
  quickMinutes: number;
}): string {
  const { energy, availableMinutes, variant, fullMinutes, quickMinutes } = input;
  const ar = (n: number) => String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

  if (energy === 3) {
    return variant === "full"
      ? `طاقتك عالية وفاضل من يومك ${ar(availableMinutes)} دقيقة — النسخة الكاملة (${ar(fullMinutes)} دقيقة).`
      : `طاقتك عالية، بس الوقت ضيّق — النسخة المضغوطة (${ar(quickMinutes)} دقايق).`;
  }
  if (energy === 2) {
    return variant === "full"
      ? `طاقتك متوسطة والطريقة قصيرة أصلًا — النسخة الكاملة (${ar(fullMinutes)} دقيقة) مناسبة.`
      : `طاقتك متوسطة والطريقة طويلة — النسخة المضغوطة (${ar(quickMinutes)} دقايق) النهاردة، والكاملة تاني لما تكون فايق.`;
  }
  return `طاقتك واطية — النسخة المضغوطة (${ar(quickMinutes)} دقايق) وأخف طريقة للمادة.`;
}

/* -------------------------------------------------------------------------- */
/* ٣. effects — اللي اتغيّر فعلًا                                             */
/* -------------------------------------------------------------------------- */

export interface MethodSnapshot {
  nodeId: string;
  methodId: string | null;
  variant: "full" | "quick" | null;
  minutes: number | null;
}

export interface EnergyEffectItem {
  nodeId: string;
  from: { methodId: string | null; variant: "full" | "quick" | null; minutes: number | null };
  to: { methodId: string | null; variant: "full" | "quick" | null; minutes: number | null };
}

export interface EnergyEffects {
  level: Energy;
  previousLevel: Energy | null;
  changed: EnergyEffectItem[];
  cardsBefore: number;
  cardsAfter: number;
  totalMinutesBefore: number;
  totalMinutesAfter: number;
  dayCapBefore: number | null;
  dayCapAfter: number | null;
  /** السطر اللي الواجهة بتعرضه في التوست */
  summaryAr: string;
}

function ar(n: number): string {
  return String(n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

/** جمع عربي صح: ١ كارت · كارتين · ٣ كروت · ١١ كارت */
function cardsAr(n: number): string {
  if (n === 1) return "كارت واحد";
  if (n === 2) return "كارتين";
  if (n >= 3 && n <= 10) return `${ar(n)} كروت`;
  return `${ar(n)} كارت`;
}

/** الفعل بيتطابق مع العدد: ١ → مفرد · ٢ و٣–١٠ → جمع · ١١+ → مفرد */
function verbAr(n: number, one: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return many;
  if (n >= 3 && n <= 10) return many;
  return one;
}

/**
 * بيقارن حالة النهاردة قبل وبعد تغيير الطاقة.
 * `summaryAr` لازم تقول الحقيقة: لو مفيش تغيير، بتقول مفيش — مش توست كدّاب.
 */
export function computeEnergyEffects(input: {
  level: Energy;
  previousLevel: Energy | null;
  before: MethodSnapshot[];
  after: MethodSnapshot[];
  dayCapBefore?: number | null;
  dayCapAfter?: number | null;
}): EnergyEffects {
  const beforeById = new Map(input.before.map((b) => [b.nodeId, b]));
  const changed: EnergyEffectItem[] = [];

  for (const a of input.after) {
    const b = beforeById.get(a.nodeId);
    if (!b) continue;
    const same =
      b.methodId === a.methodId &&
      b.variant === a.variant &&
      (b.minutes || 0) === (a.minutes || 0);
    if (!same) {
      changed.push({
        nodeId: a.nodeId,
        from: { methodId: b.methodId, variant: b.variant, minutes: b.minutes },
        to: { methodId: a.methodId, variant: a.variant, minutes: a.minutes },
      });
    }
  }

  const totalMinutesBefore = input.before.reduce((x, b) => x + (b.minutes || 0), 0);
  const totalMinutesAfter = input.after.reduce((x, a) => x + (a.minutes || 0), 0);

  let summaryAr: string;
  if (changed.length === 0 && input.before.length === input.after.length) {
    summaryAr =
      "طاقتك اتسجلت — مفيش تغيير في كروت النهاردة لأن طريقتك قصيرة أصلًا.";
  } else {
    const parts: string[] = [];
    const methodSwaps = changed.filter((c) => c.from.methodId !== c.to.methodId).length;
    const variantSwaps = changed.filter(
      (c) => c.from.methodId === c.to.methodId && c.from.variant !== c.to.variant,
    ).length;
    if (methodSwaps) parts.push(`${cardsAr(methodSwaps)} ${verbAr(methodSwaps, "غيّر", "غيّروا")} الطريقة`);
    if (variantSwaps) parts.push(`${cardsAr(variantSwaps)} ${verbAr(variantSwaps, "غيّر", "غيّروا")} النسخة`);
    const cardDelta = input.after.length - input.before.length;
    if (cardDelta < 0) parts.push(`${cardsAr(Math.abs(cardDelta))} ${verbAr(Math.abs(cardDelta), "راح", "راحوا")} لبكرة`);
    if (cardDelta > 0) parts.push(`${cardsAr(cardDelta)} ${verbAr(cardDelta, "رجع", "رجعوا")} للنهاردة`);
    if (totalMinutesAfter !== totalMinutesBefore) {
      const dir = totalMinutesAfter > totalMinutesBefore ? "طلعت" : "نزلت";
      parts.push(`المدة ${dir} من ${ar(totalMinutesBefore)} لـ${ar(totalMinutesAfter)} دقيقة`);
    }
    summaryAr = parts.length ? parts.join("، ") + "." : "طاقتك اتسجلت.";
  }

  return {
    level: input.level,
    previousLevel: input.previousLevel,
    changed,
    cardsBefore: input.before.length,
    cardsAfter: input.after.length,
    totalMinutesBefore,
    totalMinutesAfter,
    dayCapBefore: input.dayCapBefore ?? null,
    dayCapAfter: input.dayCapAfter ?? null,
    summaryAr,
  };
}
