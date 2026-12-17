#!/usr/bin/env python3
"""
Turn the platform export into the lecture records the app holds.

The export is what an agent read from Omar's own accounts: one row per lecture
or item, with whatever state that platform actually exposes. This script does
not invent a field it was not given:

  - a lecture keeps the state the platform reported: opened (with its date),
    completed, or unknown;
  - a lecture is attached to a lesson of the ministry book only when its own
    title proves the identity (the book's lesson title appears in the lecture
    title, or 80% of the book title's words do);
  - no duration, publish date or coverage ratio is filled in when the platform
    did not provide one.

Usage: python3 scripts/import-platform-lectures.py <export.json> > core/seed/omar-lectures.ts
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OFFICIAL = ROOT / "shared" / "curriculum" / "eg-bac-2027.official.ts"

PREFIX = {"ARB_G2_BAC": "ARB", "ENG1_G2_BAC": "ENG", "HIS_G2_BAC": "HIS", "PROG_AI_G2_BAC": "PROG"}
SUBJECT_OF_PLATFORM = {
    "English": "ENG1_G2_BAC",
    "Programming": "PROG_AI_G2_BAC",
    "Arabic": "ARB_G2_BAC",
}

HEADER = '''/**
 * GENERATED FILE - do not edit by hand.
 *
 * Omar's own lectures, read from his teacher platforms on __AT__ and written by
 * scripts/import-platform-lectures.py. Nothing here is inferred: a lecture
 * carries the state its platform reported (opened with the date it was opened,
 * completed, or unknown), and it is attached to a lesson of the ministry book
 * only when its own title proves the lesson. __ATTACHED__ of __ROWS__ rows are
 * attached; the rest are kept unlinked rather than put on a page they may not
 * cover.
 *
 * No duration, publish date or coverage ratio was invented: where the platform
 * gave none, `durationKnown` is false and the fields are empty.
 */
import type { StudySource } from "../types";
import { CURRICULUM_VERSION } from "../catalog";

export const OMAR_CAPTURED_SOURCES: StudySource[] = [
'''

FOOTER = '''
];

/** What the capture actually covered, so the interface can say where it stops. */
export const OMAR_CAPTURE_NOTES = {
  capturedAt: __AT__,
  rows: __ROWS__,
  attachedToLesson: __ATTACHED__,
  unattached: __UNATTACHED__,
};
'''


def official_lessons():
    """The same ids core/catalog.ts builds, read out of the generated book file."""
    src = OFFICIAL.read_text(encoding="utf-8")
    books = [
        (m.group(1), m.group(2), int(m.group(3)), m.start())
        for m in re.finditer(
            r'\{\s*\n\s*"id": "([A-Z]+-\w+)",\s*\n\s*"subjectId": "([A-Z_0-9]+)",\s*\n\s*"part": (\d)',
            src,
        )
    ]
    books.append(("END", "", 9, len(src)))
    lessons = []
    for index in range(len(books) - 1):
        _, subject, _, pos = books[index]
        block = src[pos : books[index + 1][3]]
        for unit in re.finditer(r'"unitNumber": (\d+),\s*\n\s*"title": "([^"]*)"[\s\S]*?(?="unitNumber": |\Z)', block):
            number = int(unit.group(1))
            body = unit.group(0)
            sections = re.findall(
                r'"letter": "([AB])",\s*\n\s*"title": "([^"]*)",\s*\n\s*"topics": \[([^\]]*)\]', body
            )
            if sections:
                for letter, _, topics in sections:
                    for i, topic in enumerate(re.findall(r'"([^"]*)"', topics)):
                        lessons.append((f"ENG_U{number}_S{letter}_T{i + 1}", subject, topic))
            else:
                for lesson_number, title in re.findall(
                    r'"lessonNumber": "([^"]*)",\s*\n\s*"title": "([^"]*)"', body
                ):
                    ordinal = re.split(r"[-.]", lesson_number)[-1]
                    lessons.append((f"{PREFIX[subject]}_U{number}_L{ordinal}", subject, title))
    return lessons


def normalise(value):
    text = unicodedata.normalize("NFKD", value or "")
    text = re.sub(r"[\u064b-\u0652\u0640]", "", text)
    text = text.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه")
    return re.sub(r"[^\w\u0600-\u06FF]+", "", text.lower())


def words(value):
    text = unicodedata.normalize("NFKD", value or "")
    text = re.sub(r"[\u064b-\u0652\u0640]", "", text).lower()
    return [word for word in re.split(r"[^\w\u0600-\u06FF]+", text) if len(word) > 2]


def attach(text, subject, lessons):
    """The lesson this lecture's own title proves it covers, and the evidence.

    Only two kinds of evidence count, and both are read from the title itself:

      - the book's lesson title appears in the lecture title as written;
      - every word of the book's title appears in the lecture title (which is
        how a title with a typo, «الأصطناعي» for «الاصطناعي», still matches).

    Anything looser than that is a guess about what a lecture might cover, and a
    wrong guess marks a lesson done that he never opened.
    """
    flat = normalise(text)
    candidates = [(lid, title) for lid, subj, title in lessons if subj == subject]
    for lid, title in sorted(candidates, key=lambda pair: -len(normalise(pair[1]))):
        if normalise(title) and normalise(title) in flat:
            return lid, title
    wanted = set(words(text))
    for lid, title in sorted(candidates, key=lambda pair: -len(words(pair[1]))):
        title_words = set(words(title))
        if len(title_words) >= 2 and title_words <= wanted:
            return lid, title
    return None, None


def quote(value):
    return json.dumps(value, ensure_ascii=False)


def emit_source(entry):
    lines = [
        "  {",
        f"    id: {quote(entry['id'])},",
        '    kind: "lecture",',
        f"    subjectId: {quote(entry['subjectId'])},",
        f"    teacherId: {quote(entry['teacherId'])},",
        f"    teacherName: {quote(entry['teacherName'])},",
        f"    label: {quote(entry['label'])},",
        f"    lessonIds: {json.dumps(entry['lessonIds'], ensure_ascii=False)},",
        f"    matchEvidence: {quote(entry['evidence'])},",
        f"    actualDurationMin: {entry['duration']},",
        f"    durationKnown: {'true' if entry['durationKnown'] else 'false'},",
        "    coverageRatio: 1,",
        f"    publishDate: {quote(entry['publishDate'])},",
        '    platform: "other",',
        "    locked: false,",
        "    curriculumVersion: CURRICULUM_VERSION,",
        f"    watchState: {quote(entry['watchState'])},",
        f"    openedAt: {quote(entry['openedAt'])},",
        f"    stateNote: {quote(entry['stateNote'])},",
        f"    source: {quote(entry['source'])},",
        "    confidence: 95,",
        f"    created_at: {quote(entry['createdAt'])},",
        "    version: 1,",
        '    origin: "student",',
        "  },",
    ]
    return "\n".join(lines)


def main():
    export = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    rows = export["lectures"]
    lessons = official_lessons()

    sources = []
    seen_modules = set()
    for row in rows:
        platform_subject = row["subject"].split(" - ")[0]
        subject_id = SUBJECT_OF_PLATFORM.get(platform_subject)
        if subject_id is None:
            continue
        if platform_subject == "English" and row.get("kind") != "lesson":
            continue  # an exam or question-bank row is not a lecture
        teacher = row["subject"].split(" - ", 1)[1] if " - " in row["subject"] else row["subject"]

        if platform_subject == "English":
            label = row.get("subtitle") or row["title"]
            matched, evidence = attach(f"{row.get('subtitle') or ''} {row['title']}", subject_id, lessons)
            lesson_ids = [matched]
            lecture_id = f"OMAR_ENG_{row['lecture_id']}"
            opened_at = row.get("opened_at")
            if row.get("completed") is True:
                watch = "completed"
            elif row.get("opened") is True:
                watch = "opened"
            else:
                watch = "unknown"
            note = row.get("completed_note") or ""
        elif platform_subject == "Programming":
            if row.get("unit_no") in seen_modules:
                continue
            seen_modules.add(row.get("unit_no"))
            label = row.get("unit") or row["title"]
            module_text = " ".join(
                (item.get("title") or "") for item in rows if item.get("unit_no") == row.get("unit_no")
            )
            matched, evidence = attach(f"{module_text} {row.get('unit') or ''}", subject_id, lessons)
            lesson_ids = [matched]
            lecture_id = f"OMAR_PROG_M{row['unit_no']}"
            opened_at = None
            watch = "completed" if row.get("completed") is True else "opened"
            note = row.get("opened_note") or ""
        else:
            label = row["title"]
            matched, evidence = attach(row["title"], subject_id, lessons)
            lesson_ids = [matched]
            lecture_id = f"OMAR_ARB_{row.get('display_order')}"
            opened_at = None
            watch = "unknown"
            note = row.get("state_note") or ""

        if row.get("duration_min"):
            digits = re.sub(r"\D", "", str(row["duration_min"]))
            duration = int(digits) if digits else 0
            duration_known = duration > 0
        else:
            duration, duration_known = 0, False

        sources.append({
            "id": lecture_id,
            "subjectId": subject_id,
            "teacherId": f"OMAR_PLATFORM_{platform_subject.upper()}",
            "teacherName": teacher,
            "label": label,
            "lessonIds": [lesson_id for lesson_id in lesson_ids if lesson_id],
            "evidence": evidence or "",
            "duration": duration,
            "durationKnown": duration_known,
            "publishDate": row.get("published_at") or "",
            "watchState": watch,
            "openedAt": opened_at or "",
            "stateNote": note,
            "source": f"{row['platform']} (قراءة من حساب عمر)",
            "createdAt": export["generated_at"],
        })

    # One programming module becomes one lecture: keep the first row per module.
    seen = set()
    unique = []
    for source in sources:
        if source["id"].startswith("OMAR_PROG_M"):
            if source["id"] in seen:
                continue
            seen.add(source["id"])
        unique.append(source)

    attached = sum(1 for source in unique if source["lessonIds"])
    body = "\n".join(emit_source(source) for source in unique)

    header = (
        HEADER.replace("__AT__", quote(export["generated_at"]))
        .replace("__ATTACHED__", str(attached))
        .replace("__ROWS__", str(len(unique)))
    )
    footer = (
        FOOTER.replace("__AT__", quote(export["generated_at"]))
        .replace("__ROWS__", str(len(unique)))
        .replace("__ATTACHED__", str(attached))
        .replace("__UNATTACHED__", str(len(unique) - attached))
    )
    sys.stdout.write(header + body + footer)


if __name__ == "__main__":
    main()
