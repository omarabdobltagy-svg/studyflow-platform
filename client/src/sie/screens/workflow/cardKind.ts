/** The card's own kind words. Kept apart from the catalog so the home chunk
 *  does not carry the whole curriculum for two labels. */
export type CardKind = "lecture" | "review" | "exam" | "other";

const KIND_LABEL: Record<CardKind, string> = {
  lecture: "محاضرة",
  review: "مراجعة",
  exam: "امتحان",
  other: "خطوة",
};

export function cardKindLabel(kind: CardKind): string {
  return KIND_LABEL[kind];
}

export function cardKindOf(kind: string | undefined): CardKind {
  if (kind === "review") return "review";
  if (kind === "exam") return "exam";
  if (kind === "lecture" || kind === "study" || kind === "practice") return "lecture";
  return "other";
}
