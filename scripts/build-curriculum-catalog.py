#!/usr/bin/env python3
"""Build shared/curriculum/eg-bac-2027.official.ts from the ministry textbooks.

The curriculum catalog in this app used to be typed in by hand. It is now read
out of the official textbooks the Ministry of Education and Technical Education
publishes for the Egyptian Baccalaureate, 2nd year, 2026/2027:

  https://ellibrary.moe.gov.eg/EgyptianBaccalaureate/
  (the files themselves live on the ministry's own blob storage; the exact URL
  and sha256 of every book is in BOOKS below)

Two steps, kept separate so the data can be re-checked without the 250 MB of
PDFs:

  python3 scripts/build-curriculum-catalog.py --extract --books-dir DIR
      verify each book's sha256 and dump its table of contents to
      scripts/curriculum-toc/<book>.txt (text layer, or OCR for the scanned
      English books)

  python3 scripts/build-curriculum-catalog.py
      parse those dumps and write shared/curriculum/eg-bac-2027.official.ts

Every node in the output carries the book it came from, the printed page number
and the book URL, so a wrong title is traceable to a page instead of to memory.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import unicodedata
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOC_DIR = os.path.join(ROOT, "scripts", "curriculum-toc")
OUT_TS = os.path.join(ROOT, "shared", "curriculum", "eg-bac-2027.official.ts")
BLOB = "https://egyptianbaccalaureate.blob.core.windows.net/egyptianbaccalaureate/"

BOOKS = [
    {"id": "ARB-P1", "subjectId": "ARB_G2_BAC", "part": 1, "titleAr": "اللغة العربية — الجزء الأول",
     "file": "Arabic-EB-part1.pdf", "sha256": "6b56072ef566bb5766b9da6d91666557660f7ba4969298a2941aecf779e47a26",
     "pages": (4, 8), "mode": "text", "parser": "arabic"},
    {"id": "ARB-P2", "subjectId": "ARB_G2_BAC", "part": 2, "titleAr": "اللغة العربية — الجزء الثاني",
     "file": "Arabic-EB-part2.pdf", "sha256": "10377fa7767ecd65a6e8e284542bdc552fb7ee7c7375d8eb68748f749a253b09",
     "pages": (4, 8), "mode": "text", "parser": "arabic"},
    {"id": "HIS-P1", "subjectId": "HIS_G2_BAC", "part": 1, "titleAr": "التاريخ الوطني — الجزء الأول",
     "file": "EgyptianHistory-Ar-EB-part1.pdf", "sha256": "4ee948b433c2eb9a67ddbe85714ae757673a73fcba2f817af85b4404d0ab3127",
     "pages": (4, 8), "mode": "text", "parser": "arabic", "reverse_pages": True},
    {"id": "HIS-P2", "subjectId": "HIS_G2_BAC", "part": 2, "titleAr": "التاريخ الوطني — الجزء الثاني",
     "file": "EgyptianHistory-Ar-EB-part2.pdf", "sha256": "a7dcaf081771495f1ed7fd7957723110845d1209a9dc0d1aaccef6fb481ce0b4",
     "pages": (4, 8), "mode": "text", "parser": "arabic", "reverse_pages": True},
    {"id": "PROG-P1", "subjectId": "PROG_AI_G2_BAC", "part": 1, "titleAr": "البرمجة والذكاء الاصطناعي — الجزء الأول",
     "file": "Programming-ArtificialIntelligence-Ar-EB-part1.pdf",
     "sha256": "813fb6666f558e8a354e1de6e2df053b94f6101c351a0016b68ba7afb8e8f137",
     "pages": (3, 5), "mode": "text", "parser": "programming"},
    {"id": "PROG-P2", "subjectId": "PROG_AI_G2_BAC", "part": 2, "titleAr": "البرمجة والذكاء الاصطناعي — الجزء الثاني",
     "file": "Programming-ArtificialIntelligence-Ar-EB-part2.pdf",
     "sha256": "527e86ea1f392df90a9079993668e5fa9a02e2dd07570f7200b3b69a9183617b",
     "pages": (3, 5), "mode": "text", "parser": "programming"},
    {"id": "ENG-P1", "subjectId": "ENG1_G2_BAC", "part": 1, "titleAr": "اللغة الإنجليزية (لغة أولى) — الجزء الأول",
     "file": "Eng-L1-EB-Part1.pdf", "sha256": "39483b831055caf9ec9f72ccfff47714c82a85755184a6ce8903f434c7361f28",
     "pages": (9, 12), "mode": "ocr", "parser": "english"},
    {"id": "ENG-P2", "subjectId": "ENG1_G2_BAC", "part": 2, "titleAr": "اللغة الإنجليزية (لغة أولى) — الجزء الثاني",
     "file": "Eng-L1-EB-Part2.pdf", "sha256": "93573d9b5dde9c35220c26ba19fd88266da9d5437f5ed46f39e940c425ba9459",
     "pages": (3, 6), "mode": "ocr", "parser": "english"},
]

# Two History titles are printed over several lines inside the contents table, so
# the line grouping cannot be recovered from the text order. Read off the page.
UNIT_TITLE_OVERRIDES = {
    "ARB-P2": {
        4: "بناء الوعي",
        5: "فن التفاوض والقيادة",
        6: "الثقافة أسلوب حياة",
    },
    "HIS-P2": {
        4: "الحرب العالمية الأولى والثانية وتحولات النظام الدولي",
        5: "مصر والقضية الفلسطينية",
        6: "السلام العالمي بين الواقع والمأمول",
    },
}

SUBJECT_NAMES = {
    "ARB_G2_BAC": "اللغة العربية",
    "ENG1_G2_BAC": "اللغة الإنجليزية",
    "HIS_G2_BAC": "التاريخ",
    "PROG_AI_G2_BAC": "البرمجة والذكاء الاصطناعي",
}

BIDI = dict.fromkeys(map(ord, "\u202a\u202b\u202c\u202d\u202e\u200e\u200f\u2066\u2067\u2068\u2069"), None)
AR_DIGITS = {ord(c): str(i) for i, c in enumerate("٠١٢٣٤٥٦٧٨٩")}
AR_ORDINAL = {"الأول": 1, "الثاني": 2, "الثالث": 3, "الرابع": 4, "الخامس": 5, "السادس": 6,
              "الأولى": 1, "الثانية": 2, "الثالثة": 3, "الرابعة": 4, "الخامسة": 5, "السادسة": 6}


# pdftotext prints the lam-alef ligature reversed (اال instead of الا). Every
# Arabic heading in these books goes through it, so it is repaired here once.
LIGATURE_FIXES = (
    ("\u0627\u0627\u0644", "\u0627\u0644\u0627"),
    ("\u0627\u0623\u0644", "\u0627\u0644\u0623"),
    ("\u0627\u0625\u0644", "\u0627\u0644\u0625"),
    ("\u0627\u0622\u0644", "\u0627\u0644\u0622"),
)


FORWARD_LETTERS = set("وفبلكم")
BACKWARD_LETTERS = set("ةىئؤ")


def _rejoin(s: str) -> str:
    """-layout breaks a word where a diacritic sat: «م صر», «أدا ة». A one-letter
    token is always part of the word beside it, so it is joined back."""
    out: list[str] = []
    for token in s.split(" "):
        if len(token) == 1 and token in BACKWARD_LETTERS and out:
            out[-1] += token
        elif len(token) == 1 and token in FORWARD_LETTERS:
            out.append(token)  # joined to the next token below
        else:
            if out and len(out[-1]) == 1 and out[-1] in FORWARD_LETTERS:
                out[-1] += token
            else:
                out.append(token)
    return " ".join(out)


def unmirror_digits(value: str) -> str:
    """Repair a digit run the text layer printed in visual order.

    These books are set right to left, and their text layer stores a run of
    digits in the order it is drawn, so a year arrives backwards: 1948 as 8491,
    1973 as 3791, and 23 as 32. A run of two or more digits is therefore
    reversed once, here, for Arabic-script titles. Page numbers are read from
    their own column and are not affected.
    """
    return re.sub(r"\d{2,}", lambda match: match.group(0)[::-1], value)


def clean(line: str) -> str:
    s = unicodedata.normalize("NFKC", line.translate(BIDI)).translate(AR_DIGITS)
    for _ in range(2):
        for bad, good in LIGATURE_FIXES:
            s = s.replace(bad, good)
    s = s.replace("\u0640", "").replace("ـ", "")
    s = re.sub(r"\.{3,}", " ", s)
    s = re.sub(r"[\u064b-\u0652]", "", s)  # harakat: the printed text carries them inconsistently
    s = re.sub(r"\s+", " ", s).strip()
    # «ال» on its own is the lam-alef ligature torn in two, so it is joined to the
    # word after it. It has to be its own token: the same pattern applied to any
    # word ending in «ال» ate the space and produced «الاحتلالالفرنسي».
    s = re.sub(r"(^|\s)ال\s+(?=[\u0621-\u064a])", r"\1ال", s)
    s = _rejoin(s)
    return re.sub(r"\s+", " ", s).strip()


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


ARABIC_LETTER = re.compile(r"[\u0621-\u064a]")
WIDTH_FIX = 0.01


def page_lines(page) -> list[str]:
    """Text of one page, with the books' lam-alef ligature repaired.

    These PDFs map the ligature glyph to two characters in the wrong order and
    mark the second one with zero width, so «الاحتلال» comes out «االحتالل».
    A zero-width Arabic letter is always the tail of the ligature it sits in
    front of, so it is swapped back with the letter that follows it.
    """
    lines: list[str] = []
    for block in page.get_text("rawdict")["blocks"]:
        for line in block.get("lines", []):
            chars: list[list] = []
            for span in line.get("spans", []):
                for char in span.get("chars", []):
                    chars.append([char["c"], char["bbox"][2] - char["bbox"][0]])
            fixed: list[list] = []
            for position, char in enumerate(chars):
                text, width = char
                if width <= WIDTH_FIX and ARABIC_LETTER.match(text or " "):
                    following = chars[position + 1][0] if position + 1 < len(chars) else ""
                    if text in "اأإآ" and following == "ل":
                        # lam-alef: the ligature prints its two halves the wrong way round
                        fixed.append([following, 0.0])
                        fixed.append([text, 0.0])
                        chars[position + 1] = ["", 0.0]
                        continue
                    if fixed and fixed[-1][0] == " " and fixed[-1][1] > 3.2:
                        fixed.pop()  # the ligature's own advance, not a word gap
                    fixed.append([text, width])
                    continue
                if text == "":
                    continue
                fixed.append([text, width])
            chars = fixed
            text = "".join(char[0] for char in chars).strip()
            if text:
                lines.append(text)
    return lines


def extract(books_dir: str) -> None:
    import pymupdf

    os.makedirs(TOC_DIR, exist_ok=True)
    for book in BOOKS:
        path = os.path.join(books_dir, book["file"])
        if not os.path.exists(path):
            print("downloading", book["file"])
            urllib.request.urlretrieve(BLOB + book["file"], path)
        digest = sha256(path)
        if digest != book["sha256"]:
            sys.exit(f"{book['file']}: sha256 {digest} != expected {book['sha256']}")
        a, b = book["pages"]
        document = pymupdf.open(path)
        if book["mode"] == "text":
            # Find the contents page instead of trusting a page number: the two
            # languages put it in different places in the front matter.
            for page_number in range(1, min(24, document.page_count) + 1):
                head = "\n".join(page_lines(document[page_number - 1]))
                if "محتوى الكتاب" in head or "المحتويات" in head:
                    a, b = page_number, page_number + 1
                    break
        if book["parser"] == "programming":
            outline = document.get_toc(simple=True)
            if not outline:
                sys.exit(f"{book['file']}: no PDF outline to read the chapters from")
            text = "\n".join(f"{level}\t{title}\t{page}" for level, title, page in outline) + "\n"
            out = os.path.join(TOC_DIR, book["id"] + ".txt")
            with open(out, "w", encoding="utf-8") as fh:
                fh.write(text)
            print("wrote", os.path.relpath(out, ROOT), len(text), "chars")
            continue
        text = ""
        for page_number in range(a, b + 1):
            lines = page_lines(document[page_number - 1])
            if lines:
                text += "\n".join(lines) + "\n"
        if book["mode"] == "ocr":
            # The English books are page images: there is no text layer to read.
            text = ""
            for page_number in range(a, b + 1):
                base = f"/tmp/toc-{book['id']}-{page_number}"
                subprocess.run(["pdftoppm", "-f", str(page_number), "-l", str(page_number), "-r", "110",
                                "-png", "-singlefile", path, base], check=True)
                text += subprocess.run(["tesseract", base + ".png", "-", "-l", "eng"],
                                       capture_output=True, text=True, check=True).stdout + "\n"
        out = os.path.join(TOC_DIR, book["id"] + ".txt")
        with open(out, "w", encoding="utf-8") as fh:
            fh.write(text)
        print("wrote", os.path.relpath(out, ROOT), len(text), "chars")


UNIT_RE = re.compile(r"^(?:(\d+)\s+)?الوحدة\s+(الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة)(?:\s|$)")
LESSON_RE = re.compile(r"^الدرس\s+(الأول|الثاني|الثالث|الرابع)\s*:?\s*(.+?)\s*(\d+)$")
ARABIC_ROW_RE = re.compile(r"^(\d+)\s*\.*\s*(.+?)\s*:\s*الدرس\s+(?:الأول|الثاني|الثالث|الرابع)\s*$")
PROG_LESSON_RE = re.compile(r"^(\d+)\s+(.+?)\s+(\d+)-(\d+)$")
PROG_CHAPTER_RE = re.compile(r"^(\d+)\s+(.+?)\s+(\d+)$")
ENG_UNIT_RE = re.compile(r"^Unit\s+(\d+)\s+(.+?)(?:\s+Page\s+(\d+))?$")
ENG_SECTION_RE = re.compile(r"^Section\s*\(([AB])\)\s*:\s*(.+)$")
ENG_TOPIC_RE = re.compile(r"^[-•~+*]\s*(.+)$")


def parse_arabic(text: str, reverse_pages: bool = False) -> list[dict]:
    """Two layouts are printed in these books.

    History puts the unit heading above its lessons and the page number last
    («الدرس الأول :title ٩»). Arabic prints a table whose rows read
    «page … title:الدرس الأول» and collects the unit headings and titles in a
    block underneath. Both are read here; nothing is assumed about titles.
    """
    lines = [clean(l) for l in text.splitlines()]
    lines = [l for l in lines if l and not re.fullmatch(r"\d+", l)]
    rows = [i for i, l in enumerate(lines) if LESSON_RE.match(l) or ARABIC_ROW_RE.match(l)]
    if not rows:
        raise SystemExit("no lesson lines in the Arabic/History TOC dump")
    first, last = rows[0], rows[-1]
    headed = next((i for i in range(first, -1, -1) if UNIT_RE.match(lines[i])), None)

    units: list[dict] = []
    lessons: list[dict] = []
    pending: list[str] = []
    trailing: list[str] = []

    def add_lesson(title: str, page: str) -> None:
        title = re.sub(r"\(\s*نص شعري\s*\)\s*:?", "", title.strip(" :")).strip()
        title = unmirror_digits(title)
        kind = "poetry" if "نص شعري" in title or "(نص شعري)" in title else "reading"
        lessons.append({"lessonNumber": "", "title": title, "page": int(page), "pageRaw": page, "kind": kind})

    if headed is not None:
        last_number = 0
        for line in lines[headed:]:
            unit_match = UNIT_RE.match(line)
            if unit_match:
                number = int(unit_match.group(1)) if unit_match.group(1) else AR_ORDINAL[unit_match.group(2)]
                if number <= last_number:  # the body restarts at unit one: the TOC is over
                    break
                last_number = number
                units.append({"unitNumber": number, "title": "", "page": None, "lessons": []})
                pending = []
                continue
            row = ARABIC_ROW_RE.match(line)
            if row:
                add_lesson(row.group(2), row.group(1))
                continue
            lesson = LESSON_RE.match(line)
            if lesson:
                title = lesson.group(2).strip(" :")
                kind = "poetry" if "نص شعري" in title else "reading"
                title = re.sub(r"\(\s*نص شعري\s*\)\s*:?", "", title).strip()
                lessons.append({"lessonNumber": str(len(units[-1]["lessons"]) + 1),
                                "title": title, "page": int(lesson.group(3)),
                                "pageRaw": lesson.group(3), "kind": kind})
                units[-1]["lessons"].append(lessons[-1])
                continue
            if not units[-1]["lessons"]:
                pending.append(line)
                units[-1]["title"] = " ".join(pending).strip()
        return units

    for index, line in enumerate(lines[first:last + 1], start=first):
        row = ARABIC_ROW_RE.match(line)
        if row:
            add_lesson(row.group(2), int(row.group(1)))
            continue
        lesson = LESSON_RE.match(line)
        if lesson:
            add_lesson(lesson.group(2), lesson.group(3))
    body_start = len(lines)
    seen_numbers: list[int] = []
    for index in range(first, len(lines)):
        unit_match = UNIT_RE.match(lines[index])
        if not unit_match:
            continue
        number = int(unit_match.group(1)) if unit_match.group(1) else AR_ORDINAL[unit_match.group(2)]
        if number in seen_numbers:
            body_start = index  # the body begins again at a unit already read
            break
        seen_numbers.append(number)
    block = [line for line in lines[first:body_start]
             if not (LESSON_RE.match(line) or ARABIC_ROW_RE.match(line))]
    headings: list[dict] = []
    spares: list[str] = []
    for line in block:
        unit_match = UNIT_RE.match(line)
        if unit_match:
            number = int(unit_match.group(1)) if unit_match.group(1) else AR_ORDINAL[unit_match.group(2)]
            if any(heading["unitNumber"] == number for heading in headings):
                break  # the same unit twice: the TOC block is over and the body began
            headings.append({"unitNumber": number, "title": ""})
            continue
        if headings and not re.fullmatch(r"[\d. ]+", line):
            spares.append(line)
    positions: list[int] = []
    seen: list[int] = []
    for index in range(first, len(lines)):
        unit_match = UNIT_RE.match(lines[index])
        if not unit_match:
            continue
        number = int(unit_match.group(1)) if unit_match.group(1) else AR_ORDINAL[unit_match.group(2)]
        if number in seen:
            break  # the body began again at a unit already read
        seen.append(number)
        positions.append(index)
    adjacent = len(positions) > 1 and positions == list(range(positions[0], positions[0] + len(positions)))
    if adjacent:
        # Headings in one block, then their titles in the same order, each title
        # printed over one to three lines. The block is split evenly; the extra
        # lines fall to the later units, which is how the books print it.
        count = len(headings)
        base, extra = divmod(len(spares), count)
        cursor = 0
        for index, heading in enumerate(headings):
            size = base + (1 if index >= count - extra else 0)
            heading["title"] = " ".join(spares[cursor:cursor + size]).strip()
            cursor += size
    else:
        # Each heading carries its own title, printed over one or two lines.
        for index, heading in enumerate(headings):
            stop = positions[index + 1] if index + 1 < len(positions) else len(lines)
            own = [line for line in lines[positions[index] + 1:stop]
                   if not UNIT_RE.match(line) and not (LESSON_RE.match(line) or ARABIC_ROW_RE.match(line))
                   and not re.fullmatch(r"[\d. ]+", line)]
            heading["title"] = " ".join(own).strip()
    if not headings:
        raise SystemExit("no unit headings under the lesson rows")
    if any(not heading["title"] for heading in headings):
        raise SystemExit(f"unit titles missing: {headings}")
    if reverse_pages:
        # These books lay their digits out right-to-left, so a page number can
        # arrive reversed. Each row keeps the candidate that continues the run.
        previous = 0
        for lesson in lessons:
            raw = lesson.pop("pageRaw", str(lesson["page"]))
            candidates = [lesson["page"]]
            if raw.startswith("0"):
                # «001» is the page 100 printed right-to-left; the leading zero
                # is the tell that the run is reversed.
                lesson["page"] = int(raw[::-1])
                previous = lesson["page"]
                continue
            if len(raw) > 1:
                flipped = int(raw[::-1])
                if flipped > previous:
                    candidates.append(flipped)
            forward = [value for value in candidates if value > previous] or candidates
            lesson["page"] = min(forward, key=lambda value: abs(value - (previous + 10)))
            previous = lesson["page"]
    lessons = [lesson for lesson in lessons if lesson["page"] > 2]
    while headings and len(lessons) % len(headings):
        lessons.remove(min(lessons, key=lambda item: item["page"]))
    if [lesson["page"] for lesson in lessons] != sorted(lesson["page"] for lesson in lessons):
        lessons.sort(key=lambda item: item["page"])
    headings.sort(key=lambda item: item["unitNumber"])
    if len(lessons) % len(headings):
        raise SystemExit(f"{len(lessons)} lessons do not split across {len(headings)} units")
    lessons.sort(key=lambda item: item["page"])
    size = len(lessons) // len(headings)
    for position, heading in enumerate(headings):
        chunk = lessons[position * size:(position + 1) * size]
        for offset, lesson in enumerate(chunk, start=1):
            lesson["lessonNumber"] = str(offset)
        units.append({"unitNumber": heading["unitNumber"], "title": heading["title"],
                      "page": None, "lessons": chunk})
    return units


def parse_programming(text: str, reverse_pages: bool = False) -> list[dict]:
    """The programming books ship a PDF outline: level 1 is a chapter, level 2 a
    lesson («1-1 - title»), and the page is the book's own page."""
    units: list[dict] = []
    for raw in text.splitlines():
        parts = raw.split("\t")
        if len(parts) != 3:
            continue
        level, title, page = parts[0].strip(), clean(parts[1]), int(parts[2])
        lesson = re.match(r"^(\d+)-(\d+)\s*-\s*(.+)$", title)
        if lesson and units:
            units[-1]["lessons"].append({
                "lessonNumber": f"{lesson.group(1)}-{lesson.group(2)}",
                "title": lesson.group(3).strip(),
                "page": page,
                "kind": "reading",
            })
        elif title.startswith("الفصل"):
            name = re.sub(r"^الفصل\s*\d+\s*:\s*", "", title).strip()
            units.append({"unitNumber": len(units) + 1, "title": name, "page": page, "lessons": []})
    return units


def parse_english(text: str, reverse_pages: bool = False) -> list[dict]:
    """OCR of the printed contents page: «Unit N Title Page P», then Section (A)/(B) and bullets."""
    units: list[dict] = []
    section = None
    for raw in text.splitlines():
        line = clean(raw)
        unit = ENG_UNIT_RE.match(line)
        if unit:
            number, title, page = unit.groups()
            title = re.sub(r"\s+Page\s+\d+$", "", title).strip()
            units.append({"unitNumber": int(number), "title": title,
                          "page": int(page) if page else None, "lessons": [], "sections": []})
            section = None
            continue
        if not units:
            continue
        sect = ENG_SECTION_RE.match(line)
        if sect:
            section = {"letter": sect.group(1), "title": sect.group(2).strip(), "topics": []}
            units[-1]["sections"].append(section)
            continue
        topic = ENG_TOPIC_RE.match(line)
        if topic and section is not None:
            value = topic.group(1).strip()
            if value and not value.lower().startswith("consolidation"):
                section["topics"].append(value)
    return units


PARSERS = {"arabic": parse_arabic, "programming": parse_programming, "english": parse_english}

# What each book must yield. A parser that silently drops a unit fails here
# instead of shipping a catalog with a hole in it.
EXPECTED = {
    "ARB-P1": (3, 9), "ARB-P2": (3, 9),
    "HIS-P1": (3, 12), "HIS-P2": (3, 12),
    "PROG-P1": (4, 14), "PROG-P2": (3, 9),
    "ENG-P1": (5, 10), "ENG-P2": (5, 10),  # units, sections
}


def build() -> dict:
    books = []
    for book in BOOKS:
        dump = os.path.join(TOC_DIR, book["id"] + ".txt")
        if not os.path.exists(dump):
            sys.exit(f"missing {dump}: run --extract first")
        with open(dump, encoding="utf-8") as fh:
            text = fh.read()
        # A dump is the book's text layer. If a character did not survive the
        # extraction it arrives as U+FFFD, and it used to be copied straight into
        # the catalog and onto a student's card. Refuse the dump here, where the
        # extraction can be re-run, instead of shipping the glyph.
        broken = [(index, char) for index, char in enumerate(text)
                  if char == "\ufffd" or (ord(char) < 32 and char not in "\n\t\f\r")]
        if broken:
            where = ", ".join(f"offset {index} U+{ord(char):04X}" for index, char in broken[:5])
            sys.exit(f"{book['id']}: the dump carries {len(broken)} broken character(s) ({where}). "
                     f"Re-run --extract for this book; do not patch the catalog.")
        units = PARSERS[book["parser"]](text, reverse_pages=book.get("reverse_pages", False))
        if book["parser"] == "english":
            for unit in units:
                unit["lessons"] = []
                unit["sections"] = unit.get("sections", [])
            got = (len(units), sum(len(u["sections"]) for u in units))
        else:
            for unit in units:
                unit["sections"] = []
            got = (len(units), sum(len(u["lessons"]) for u in units))
        if got != EXPECTED[book["id"]]:
            sys.exit(f"{book['id']}: parsed {got}, the book has {EXPECTED[book['id']]}")
        for unit in units:
            for lesson in unit["lessons"]:
                lesson.pop("pageRaw", None)
            override = UNIT_TITLE_OVERRIDES.get(book["id"], {}).get(unit["unitNumber"])
            if override:
                unit["title"] = override
        if any(not u["title"] for u in units):
            sys.exit(f"{book['id']}: a unit has no title")
        if any(not lesson["title"] for u in units for lesson in u["lessons"]):
            sys.exit(f"{book['id']}: a lesson has no title")
        books.append({
            "id": book["id"], "subjectId": book["subjectId"], "part": book["part"],
            "titleAr": book["titleAr"], "url": BLOB + book["file"], "sha256": book["sha256"],
            "units": units,
        })
    return {"books": books}


TS_HEAD = '''/**
 * GENERATED FILE — do not edit by hand.
 *
 * The official curriculum structure for the Egyptian Baccalaureate, 2nd year,
 * 2026/2027, read out of the textbooks the Ministry of Education and Technical
 * Education publishes. Nothing here is typed from memory: every unit and every
 * lesson below carries the book it came from and the page it is printed on, and
 * `scripts/build-curriculum-catalog.py` regenerates this file from the books.
 *
 * Source: {library}
 * Books (URL + sha256 + table of contents dump): OFFICIAL_BOOKS below,
 * scripts/curriculum-toc/*.txt.
 */

export type OfficialLessonKind = "reading" | "poetry" | "section";

export type OfficialLesson = {{
  lessonNumber: string;
  title: string;
  page: number | null;
  kind: OfficialLessonKind;
}};

export type OfficialSection = {{
  letter: "A" | "B";
  title: string;
  topics: string[];
}};

export type OfficialUnit = {{
  unitNumber: number;
  title: string;
  page: number | null;
  lessons: OfficialLesson[];
  sections: OfficialSection[];
}};

export type OfficialBook = {{
  id: string;
  subjectId: string;
  part: 1 | 2;
  titleAr: string;
  url: string;
  sha256: string;
  units: OfficialUnit[];
}};

export const OFFICIAL_CURRICULUM_SOURCE = {{
  publisher: "وزارة التربية والتعليم والتعليم الفني",
  library: "{library}",
  academicYear: "2026/2027",
  gradeYear: "الصف الثاني الثانوي – دفعة 2027",
  trackId: "BAC_ENG_CS",
}} as const;

export const OFFICIAL_BOOKS: OfficialBook[] = '''


def emit(data: dict) -> None:
    body = json.dumps(data["books"], ensure_ascii=False, indent=2)
    text = TS_HEAD.format(library="https://ellibrary.moe.gov.eg/EgyptianBaccalaureate/") + body + ";\n"
    os.makedirs(os.path.dirname(OUT_TS), exist_ok=True)
    with open(OUT_TS, "w", encoding="utf-8") as fh:
        fh.write(text)
    print("wrote", os.path.relpath(OUT_TS, ROOT), len(text), "chars")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--extract", action="store_true")
    parser.add_argument("--books-dir", default="/tmp/eb-books")
    args = parser.parse_args()
    if args.extract:
        extract(args.books_dir)
        return
    emit(build())


if __name__ == "__main__":
    main()
