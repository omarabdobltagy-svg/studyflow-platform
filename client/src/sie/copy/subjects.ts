/**
 * The four subjects, named once.
 *
 * Every screen used to work the subject's short name out for itself by
 * stripping the «ال» and taking the first word: «اللغة العربية» and «اللغة
 * الإنجليزية» both came out «لغة», with the same «ل» on the same chip. The
 * same derivation picked the tone by hashing the name, and two of the four
 * landed on one tone, so two subjects also shared a colour.
 *
 * So the four live here: the full name the progress screen prints, the short
 * name a chip carries, the letter on the mark, and the tone's place in the
 * palette. A name that is not one of the four still gets a chip, derived the
 * old way, so nothing breaks if a fifth subject ever arrives.
 */
export interface SubjectIdentity {
  /** The curriculum id the plan and the catalogue use. */
  id: string;
  /** The full name, as the progress screen prints it. */
  full: string;
  /** What a chip says when the full name does not fit. */
  short: string;
  /** The letter on the mark. */
  letter: string;
  /** Which tone in the palette this subject owns (see design/subjectTone). */
  tone: 0 | 1 | 2 | 3 | 4;
}

export const SUBJECTS: SubjectIdentity[] = [
  /* The four tones are the ones that read as four at chip size: bright, pale,
     muted, deep. Two neighbouring dark oranges would have been two subjects
     the eye sorts as one. */
  { id: "ARB_G2_BAC", full: "اللغة العربية", short: "عربي", letter: "ع", tone: 0 },
  { id: "ENG1_G2_BAC", full: "اللغة الإنجليزية", short: "إنجليزي", letter: "إ", tone: 2 },
  { id: "HIS_G2_BAC", full: "التاريخ", short: "تاريخ", letter: "ت", tone: 4 },
  { id: "PROG_AI_G2_BAC", full: "البرمجة والذكاء الاصطناعي", short: "برمجة", letter: "ب", tone: 1 },
];

/** The bare name, for comparing two spellings of the same subject. */
function bare(name: string): string {
  return (name || "").trim().replace(/^ال/, "").replace(/\s+/g, " ");
}

export function findSubject(nameOrId: string): SubjectIdentity | null {
  const key = bare(nameOrId);
  if (!key) return null;
  return (
    SUBJECTS.find((subject) => subject.id === nameOrId.trim()) ??
    SUBJECTS.find((subject) => bare(subject.full) === key) ??
    SUBJECTS.find((subject) => bare(subject.short) === key) ??
    /* «برمجة وذكاء اصطناعي» and «البرمجة والذكاء الاصطناعي» are one subject. */
    SUBJECTS.find((subject) => key.startsWith(bare(subject.short)) || bare(subject.full).startsWith(key)) ??
    null
  );
}

/** The short name a chip carries. */
export function subjectShortName(name: string): string {
  const known = findSubject(name);
  if (known) return known.short;
  const first = (name || "").trim().split(/\s+/)[0] ?? name;
  return first.replace(/^ال/, "");
}

/** The letter on the mark. */
export function subjectLetter(name: string): string {
  const known = findSubject(name);
  if (known) return known.letter;
  return Array.from(bare(name) || "?")[0] ?? "?";
}
