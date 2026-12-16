import { SIE_CHECKPOINT_CHOICES, SIE_SUBJECTS, canonicalBranchTitle, type SIECheckpointChoice } from "@shared/sie-catalog";

export type CardKind = "lecture" | "review" | "exam" | "other";

export type CardFacts = {
  kind: CardKind;
  branch: string | null;
  provenance: string | null;
  lessonSource: string | null;
};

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

function subjectIdFor(nameAr: string): string | null {
  const hit = SIE_SUBJECTS.find((subject) => subject.nameAr === nameAr);
  return hit ? hit.subjectId : null;
}

function provenanceOf(lesson: SIECheckpointChoice): string {
  switch (lesson.sourceTag) {
    case "موثق من الكتاب":
      return "موثق من الكتاب";
    case "شرح مستند إلى الكتاب":
      return "شرح مستند إلى الكتاب";
    case "استنتاج محدود":
      return "استنتاج محدود";
    default:
      return "المصدر غير متاح";
  }
}

/** What the card is, which subject and branch, lecture or review, and where it came from. */
export function cardFactsFor(subjectName: string, titles: string[]): CardFacts {
  const subjectId = subjectIdFor(subjectName);
  const lessons = subjectId ? SIE_CHECKPOINT_CHOICES[subjectId] ?? [] : [];
  const wanted = titles.map((t) => t.trim()).filter(Boolean);
  const lesson =
    lessons.find((l) => wanted.includes(l.title.trim())) ??
    lessons.find((l) => wanted.some((w) => w.includes(l.title.trim()) || l.title.trim().includes(w)));
  if (!lesson || !subjectId) {
    return { kind: "other", branch: null, provenance: null, lessonSource: null };
  }
  return {
    kind: "lecture",
    branch: canonicalBranchTitle(subjectId, lesson) ?? lesson.branchTitle ?? lesson.unitTitle ?? null,
    provenance: provenanceOf(lesson),
    lessonSource: lesson.sourceLabel ?? null,
  };
}
