import json, re, sys
path = sys.argv[1]
d = json.load(open(path))
NODE = {"lecture": "lesson", "review": "review"}
out = ['''/**
 * مكتبة طرق المذاكرة — ٩ طرق حقيقية بأسمائها ومصادرها.
 *
 * مولّدة من mahwar-methods-library (version 3) بـ scripts/gen-methods.py:
 * الأسماء والخطوات والدقايق و«ليه الطريقة دي» كلها من الملف، مفيش نص مكتوب
 * هنا بإيد. كل طريقة لها نسختين: كاملة (٤ خطوات) ومضغوطة (٣ خطوات، ٥–١٠ دقايق).
 * مفيش خطوة بتسمّي ملزمة أو كتاب أو درس.
 */

/** الأنواع اللي بيستخدمها المحرك؛ النوع التفصيلي بيتحدد في select.ts. */
export type SubjectKind = string;

export type PlanNodeKind = "lesson" | "practice" | "review" | "exam" | "buffer";

/** نوع الدرس في المكتبة: محاضرة أو مراجعة. */
export type LessonType = "lecture" | "review";

export interface MethodStepDef {
  order: number;
  label: string;
  hint: string;
  minutes: number;
}

export interface MethodDef {
  id: string;
  nameAr: string;
  nameEn: string;
  author: string;
  evidence: string;
  subjectKinds: SubjectKind[];
  nodeKinds: PlanNodeKind[];
  energyCost: 1 | 2 | 3;
  baseMinutes: number;
  steps: MethodStepDef[];
  /** النسخة المضغوطة: ٣ خطوات، ٥–١٠ دقايق. */
  quickMinutes: number;
  quickSteps: MethodStepDef[];
  /** سبب كل تركيبة: طريقة × نوع درس × مادة. */
  whyMatrix: Record<string, Record<string, string>>;
  /** سطر واحد قصير عن مصدرها، بيتعرض آخر اللوحة. */
  sourceShort: string;
  /** إمتى تستخدمها، بالعربي وبس — ده اللي بيتعرض في القايمة. */
  whenToUse: string;
  /** مواد v5: أسماء أنواع مش «any». */
  v5SubjectKinds?: string[];
  /** إمتى تتجنبها — بيتبعت للـAPI ومش بيتعرض كسطر. */
  avoidWhenAr?: string;
  /** عدد الخطوات في النسختين، من الملف. */
  stepsCount?: { full: number; quick: number };
}

export const METHOD_LIBRARY_VERSION = 4;

export const METHODS: MethodDef[] = [''']
energy = {"sq3r":2,"pq4r":2,"cornell":2,"feynman":2,"active_recall":2,"spaced":2,"mind_map":2,"interleaving":2,"elaboration":2}
def source_short(m):
    """«Robinson 1946» / «Thomas & Robinson 1972» — من author وyear في الملف، بلا نص جديد."""
    author = (m.get("author") or "").split("—")[0].strip()
    paren = re.search(r"\((\d{4})\)", author)
    year = paren.group(1) if paren else (str(m.get("year")) if m.get("year") else "")
    author = re.sub(r"\(\d{4}\)", "", author).strip()
    segments = [seg.strip(" .،") for seg in re.split(r"[\u0600-\u06FF]+", author) if seg.strip(" .،")]
    names = []
    for seg in segments:
        if not re.search(r"[A-Za-z]", seg):
            continue
        if seg.rstrip(".").endswith("et al"):
            names.append(seg.strip())
            continue
        words = [w for w in seg.split() if re.search(r"[A-Za-z]", w)]
        if words:
            names.append(words[-1])
    if not names:
        arabic = re.sub(r"^(منسوبة إلى|تقييم)\s*", "", (m.get("author") or "").split("—")[0].strip())
        return f"{arabic} {year}".strip()
    return f"{' & '.join(names)} {year}".strip()

for m in d["methods"]:
    steps = [{"order": s["order"], "label": s["label"], "hint": s["action"], "minutes": s["minutes"]} for s in m["full"]["steps"]]
    qsteps = [{"order": s["order"], "label": s["label"], "hint": s["action"], "minutes": s["minutes"]} for s in m["quick"]["steps"]]
    obj = {
        "id": m["id"], "nameAr": m["nameAr"], "nameEn": m["nameEn"], "author": m["author"],
        "evidence": m["evidence"], "subjectKinds": ["any"],
        "nodeKinds": [NODE[t] for t in m["lessonTypes"]], "energyCost": int(m.get("energyCost", 2)),
        "baseMinutes": m["full"]["minutes"], "steps": steps,
        "quickMinutes": m["quick"]["minutes"], "quickSteps": qsteps, "whyMatrix": m["whyMatrix"],
        "sourceShort": source_short(m), "whenToUse": m.get("whenToUse", ""),
        "v5SubjectKinds": m.get("subjectKinds", []),
        "avoidWhenAr": m.get("avoidWhenAr", ""), "stepsCount": m.get("stepsCount"),
    }
    out.append(json.dumps(obj, ensure_ascii=False, indent=2) + ",")
out.append("];\n")
sel = d["selector"]
out.append('''
export function getMethod(id: string): MethodDef | null {
  return METHODS.find((m) => m.id === id) ?? null;
}

export function methodsFor(nodeKind: PlanNodeKind, _subjectKind: SubjectKind): MethodDef[] {
  return METHODS.filter((m) => m.nodeKinds.includes(nodeKind));
}

/** جدول التفضيل من الملف: المادة + نوع الدرس. */
const BY_SUBJECT: Record<string, { lecture?: string; review?: string }> = ''')
defaults = sel.get("subjectDefaults") or {}
subj = {k: {"lecture": v.get("lecture"), "review": v.get("review")} for k, v in defaults.items()}
out.append(json.dumps(subj, ensure_ascii=False, indent=2) + ";\n")
out.append("\n/** جدول الاختيار من الملف (v5): subjectKind × نوع الدرس → أساسية وبدائل. */\nexport const CHOICE_TABLE = " + json.dumps(d["selector"]["choiceTable"], ensure_ascii=False, indent=2) + ";\n")
out.append("\nexport const KIND_DEFAULTS: Record<string, string> = " + json.dumps(d["selector"].get("kindResolution", {}).get("defaults", {}), ensure_ascii=False, indent=2) + ";\n")
out.append('''
/**
 * The method the platform picks when he has not chosen one.
 * Retrieval and spacing carry the strongest evidence, so a review defaults to
 * them even when the subject table names something weaker.
 */
export function pickMethodId(subjectName: string | null | undefined, nodeKind: PlanNodeKind): string {
  if (nodeKind === "practice") return "active_recall";
  const row = BY_SUBJECT[(subjectName ?? "").trim()];
  if (nodeKind === "review") return row?.review ?? "active_recall";
  return row?.lecture ?? "active_recall";
}

/** نوع الدرس في لغة المكتبة: الدرس محاضرة، والمراجعة والتدريب مراجعة. */
export function lessonTypeOf(nodeKind: string | null | undefined): LessonType {
  return nodeKind === "review" || nodeKind === "practice" ? "review" : "lecture";
}

/**
 * «ليه الطريقة دي» — من whyMatrix بتاعة الطريقة نفسها: النوع والمادة،
 * وأقرب مادة لو التركيبة مش موجودة، وأخيرًا default.
 */
export function methodWhyAr(
  def: MethodDef | null | undefined,
  lessonType: LessonType,
  subjectName: string | null | undefined,
): string {
  if (!def) return "";
  const matrix = def.whyMatrix ?? {};
  const row = matrix[lessonType] ?? matrix.lecture ?? matrix.review ?? {};
  const subject = (subjectName ?? "").trim();
  if (subject && row[subject]) return row[subject];
  if (subject) {
    const near = Object.keys(row).find((key) => subject.includes(key) || key.includes(subject));
    if (near) return row[near];
  }
  if (row.default) return row.default;
  const first = Object.values(row)[0];
  return first ?? "";
}
''')
open("core/ai/methods.ts", "w").write("\n".join(out))
print("generated from", path, "version", d["meta"].get("version"))
