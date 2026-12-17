# Plan — the plan built on his real gaps, not on counts

Date: 2026-12-17. Status: written, not started. Nothing here deploys without a frame the user has seen, except where the task says otherwise.

## Why

The board currently says العربية 0/18, الإنجليزية 0/40, التاريخ 5/24, البرمجة 0/23. Three of those four are wrong in the direction that insults him: he has a graded 81% average across 16 Unit 1 English exams, and Programming chapter one is genuinely finished including the comprehensive exam. A count of zero over real work is the same defect as a badge over seed data.

The real input, captured 17 December from his own accounts:

- English (انجلشاوي): no completion flag exists, only «قام بفتح المحاضرة» — 33 of 35 pages opened. Graded evidence only for Unit 1: 16 attempts, 81% average, last 10 October. Units 2, 3, 4 opened, unstudied. So 30 topics of real work, starting at Unit 2.
- Programming (برمجتهالك): chapter one (تكنولوجيا المعلومات 1.1–1.4) done including the 100-mark comprehensive exam. Chapter two (أمن الشبكات) untouched: lecture 6 at 0/15, واجب النظري (45 marks) never entered. Chapter three PDFs only. Of 14 reachable lessons about 4 are done, 10 ahead. Five outstanding graded items totalling 355 marks, none with a due date.
- History: his five, then 19.
- Arabic: no data — بسطتهالك is erroring for the public and no SMS code will be requested while it is down. Provisional.

## Task 1 — Provenance kinds for progress

Files: `core/types.ts`, `core/engine.ts`, `core/seed/omar-progress.ts`.

A completion carries how it is known: `captured` (platform says opened/completed), `graded` (a marked exam), `stated` (his own words), `provisional` (planned without data). The board's label follows the kind, so a graded unit never prints the same mark as a stated one.

Steps:
1. Add the kind to `LessonProgressState` and to the roadmap lesson item.
2. Seed English Unit 1's four topics as `graded`, Programming chapter one's lessons as `graded`, History's five as `stated`, Arabic as `provisional`.
3. Extend the provenance pass so a kind cannot be asserted without its evidence field (graded needs an exam row, stated needs a statement entry, captured needs a captured source).

Verification:
- A script prints every completed lesson with its kind and the evidence field behind it; the counts must read English 4 (of 30 planned), Programming 4 (of 14 reachable), History 5, Arabic 0 provisional.
- `npx tsc --noEmit` exit 0 and the full test suite output read, not summarised.
- Live readback of `/api/core/bootstrap` showing the same four counts.

## Task 2 — Today is already in progress

Files: `core/planner.ts`, `core/types.ts`, `core/seed/omar-progress.ts`.

Today's first item must be what he is actually on: History, unit two, continuing with Mr Ahmed Adel's review named as the source. Right now the planner treats every day as unspent and starts at ARB_U1_L1.

Steps:
1. Add a `todayInProgress` input: lesson id, the source he is using, and a flag that the day is partly spent.
2. Have the planner place that node first on today and schedule the rest of the day around it.
3. Name the source on the node, from the captured review row, never from a guess.

Verification:
- Readback of `/api/core/bootstrap`: `plan.days[0].nodes[0].id` is the History lesson, and its source label contains the review title.
- The Arabic run starts on day 2, not day 1 — asserted in a test, not by eye.

## Task 3 — The gaps drive the order

Files: `core/planner.ts`, `core/catalog.ts`.

English begins at Unit 2 (Unit 1 is graded done), Programming begins at chapter two, History begins at lesson six.

Verification:
- A test asserting the first schedulable lesson per subject equals those starts, written to fail first (red), then green.
- A script that prints the first three scheduled lessons per subject for review.

## Task 4 — Every lesson can be opened

Files: `scripts/build-curriculum-catalog.py`, `shared/curriculum/eg-bac-2027.official.ts`.

Programming part 2 renumbers its units from one, so nine of its lessons share part 1's ids: 23 rows, 14 unique. A lesson that cannot be opened is worse than a wrong count.

Steps:
1. Put the part in the generated id (`PROG_P2_U1_L1`), regenerate the file.
2. Add a generator guard that refuses a duplicate id.
3. Add a test that every catalog id is unique and resolves through the plan builder.

Verification:
- Generator run prints 0 duplicates; a count of unique ids equals the row count per subject.
- The new test fails against the old file and passes against the new one — the red/green cycle actually observed.

## Task 5 — The spine shows the gaps

Files: `client/src/sie/screens/board/PlanSpine.tsx` (held back on branch, commit 50eaa86), `client/src/sie/copy/ar.ts`.

Each subject head reads where he is, not a bare fraction: «الإنجليزية — من الوحدة التانية», «البرمجة — الفصل التاني من الأول», «التاريخ — من الدرس السادس», «العربية — مؤقت، من غير بيانات».

Verification:
- Frames at 360 and 820, opened and read as pixels, sent before any deploy.
- The user's word before it goes live.

## Task 6 — The un-entered homework goes where starting is easiest

Files: `core/planner.ts`, `core/seed/omar-progress.ts`.

Programming has five outstanding graded items with no due dates, 355 marks, one never entered (واجب النظري lecture 6, 45 marks). He calls homework a psychological barrier, so the never-entered one lands on the first or second day, not last, with its marks shown.

Verification:
- Readback: the item appears in day 1 or day 2 nodes with its marks in the label.
- A test that an un-entered graded item outranks entered ones when no due dates exist.
