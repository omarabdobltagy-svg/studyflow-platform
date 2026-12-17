import type { CoreBootstrapSnapshot } from "@core/types";

/**
 * The priority weights the student sets himself.
 *
 * The engine weights every lecture item by its own rule until he says
 * otherwise; an explicit weight wins, and its reason line says so. These are
 * the same items the progress screen renders, so the ids here are the ids the
 * lectures show.
 *
 * POST takes a level or null: null deletes the entry, so the item goes back to
 * the engine's own rule.
 */
export type WeightLevel = "low" | "medium" | "high";

export const WEIGHT_WORD: Record<WeightLevel, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "عالية",
};

export interface WeightItem {
  id: string;
  title: string;
  kind: string;
  lecture: string;
  lectureOrder: number;
  currentLevel: WeightLevel | "unknown";
  defaultLevel: WeightLevel | "unknown";
}

export interface PriorityWeightsPayload {
  weights: Record<string, WeightLevel>;
  items: WeightItem[];
}

export async function fetchPriorityWeights(): Promise<PriorityWeightsPayload> {
  const res = await fetch("/api/core/priority-weights", { credentials: "include" });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as PriorityWeightsPayload & { error?: string }) : null;
  if (!res.ok || !parsed) throw new Error(parsed?.error ?? "مش قادرين نجيب الأوزان دلوقتي");
  return parsed;
}

/** `level: null` deletes the entry and puts the item back on the plan's rule. */
export async function setPriorityWeight(
  itemId: string,
  level: WeightLevel | null,
): Promise<CoreBootstrapSnapshot> {
  const res = await fetch("/api/core/priority-weights", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ itemId, level }),
  });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as CoreBootstrapSnapshot & { error?: string }) : null;
  if (!res.ok || !parsed) throw new Error(parsed?.error ?? "الوزن ماتحفظش");
  return parsed;
}
