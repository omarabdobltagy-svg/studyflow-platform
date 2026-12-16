# Orchestrator execution state

## Waves

| Wave | Objective | Status | Commit | Gate result |
| --- | --- | --- | --- | --- |
| WAVE-0-BASELINE | Recon only: branch/remote/branch-list/build/test inventory, no changes | PASS | 497a274 | `npm run build` exit 0; `npm run check` exit 1 (3 pre-existing errors); `npx vitest run` 476 passed / 2 skipped |
| WAVE-1-BASELINE | Green typecheck gate plus this state file, zero behaviour change | PASS | a75fcd6 | `npm run check` exit 0; `npm run build` exit 0; `npx vitest run` 476 passed / 2 skipped |
| WAVE-2-SSOT-A | One exam countdown: `daysUntilExamDate` in shared, every call site delegates | PASS | 990a330 | `npm run check` exit 0; `npx vitest run` 480 passed / 2 skipped |
| WAVE-2-SSOT-B | Progress numbers from the curriculum catalog, no constant minutes, totals never guessed | PASS | b083dd7 | `npm run check` exit 0; `npx vitest run` 483 passed / 2 skipped |
| WAVE-2-SSOT-C | Provenance types: data origin, exam date status, block time source, each surfaced in the UI | PASS | 98744bb | `npm run check` exit 0; `npm run build` exit 0; `npx vitest run` 483 passed / 2 skipped |
| WAVE-3-A..E | Canonical four branches, required lesson source tag, subjects awaiting a source | PASS | n/a (this commit) | `npm run check` exit 0; `npm run build` exit 0; `npx vitest run` 489 passed / 2 skipped |
| WAVE-3-F | Week clears the floating dock at 360 | PASS | 8cca6a43 | bottom padding raised; measured clear at 360 |
| WAVE-3.1 | Subject cards print the canonical branch count | PASS | 92b2bac | `npm run check` exit 0; `npx vitest run` 492 passed / 2 skipped |
| WAVE-3.2 | Demo badge reads the served snapshot; the worker bundle is built from core | PASS | n/a (this commit) | `npm run check` exit 0; `npx vitest run` 495 passed / 2 skipped |
| WAVE-5-CANVAS | Workflow as a node canvas at 390/768/1440, design language pass, folder-open motion, year section, task mode clock | PASS (partial: progress screen language pending) | n/a (this commit) | `npm run check` exit 0; `npm run build` exit 0; `npx vitest run` 498 passed / 2 skipped |
| WAVE-6-CARD-AND-CANVAS | The card opens itself and answers what it is; the dock loses its unlabelled centre action; the canvas gets real spacing, port-to-port wires and labelled edges | PASS | n/a (this commit) | `npm run check` exit 0; `npm run build` exit 0; `npx vitest run` 562 passed / 2 skipped (71 files passed, 1 skipped); live DOM at 390/768/1440: 0 overlapping cards, min gap 52px vertical / 64px horizontal, 0 wire samples inside a card, edge label `خطوة 2` in the gap; `canvasLayout.test.ts` proves the same for 1,2,3,4,5,7,8 cards at 390/768/1440 (64 tests); dock = 5 destinations, no primary button |
| WAVE-4-DEPLOY | Live URL serves the branch HEAD | PASS | 90a53e7 | worker rebuilt from `edge-worker/sie-worker.ts` (byte-identical, no diff to commit); deployed version `f3b5a7fd-6155-4cca-9fb2-e5f9b256b296`; live `/api/core/bootstrap` → `isSeed true`, `dataOrigin demo`, `todayIso 2026-12-16`; live HTML serves `assets/index-Ckz1t2kR.js`, the same hash as the local build |

| WAVE-6-DEPLOY | Live URL serves WAVE 6 (card opens itself, dock without a centre action, spaced canvas with port-to-port labelled wires) | PASS | 9c2dbfb | worker `studyflow-nextgen`, version `31fedc7d-7833-4650-a4f6-195f9b05e794`; live HTML serves `assets/index-mZgAKnZh.js`; live `/api/core/bootstrap` → `isSeed true`, `dataOrigin demo`, `todayIso 2026-12-16`, `settings.mode time`, `capMin 45`, day 0 has 2 nodes; live DOM at 390/1440: dock renders 5 labelled destinations and no centre button, cards 52px apart at 390 and 64px at 1440, card opens its detail panel with 37px / 60px clear of the dock; short-lived deploy token created in the owning account and deleted afterwards (verified revoked: `Invalid API Token`) |

| WAVE-7-REBUILD | Tablet defect fixes, الأسبوع as a month-grid calendar, a motion system, and surfaces rebuilt against the three Dec-16 references | IN PROGRESS | n/a | scope agreed with main; nothing built yet |

### WAVE 7 plan of record (agreed with main, Dec 16)

Binding visual target: the three images Omar sent at 12:05 («هو ده اللي أنا عايزه») — the full Workflow Design screen, the Building Review card at close range, and the wire/node close-up.

Tablet defects to fix inside this rebuild (measured on live 31fedc7d at 700/768/834/1024, portrait and landscape):
1. Landscape 1024x768: page bottom padding drops to `var(--s-12)` at >=1024 so content ends under the dock (week «5 ص»/«4 ص» 79px inside the dock band, year two labels, workflow «ليه المصدر ده؟»). Locally fixed at 150px + safe area, not deployed.
2. 768/834 workflow: the canvas board keeps a fixed 382px height for one row of cards, leaving half the board empty.
3. 768-900 workflow: the desktop rail is dropped below the canvas as two 340px columns; the active card's «ليه؟» block is squeezed and its footer is cut by the dock.
4. 768-900 workflow: the coverage chart under «تقييم ملاءمة المصدر 98 من 100» draws ten identical full-height bars.
5. 700x1000: same stacked rail with only a 20px gap to the canvas.

Decisions:
- Accent split: a new `--accent-live` green for wires, edges, status and calendar event bars; Signal #E65518 stays the single brand mark per screen. Do not collapse the tokens, do not remove orange (main, Dec 16).
- Calendar: the month grid is the hero, not a strip above an agenda; the selected day's agenda is secondary; subject bars inside the cells carry the week at a glance; Hijri numbers are dropped at 390 if they do not fit.
- Card: opens in place on the canvas (built, `9d0117f`), no portal, no scrim, no close X; four blocks in the owner's order plus the «استنتاج محدود» tag; collapse on tap again or Escape.

## Current baseline

- Working branch: `feature/studyflow-exam-first-planner-rebuild-2026-11-28`, created from `dev` at `497a274640c2a28aabc933b47a59d68057e75ce0`.
- Build: `npm run build` → exit 0.
- Typecheck before Wave 1: `npm run check` → exit 1, three errors, verbatim:
  - `core/auth.ts(174,7): error TS2322: Type 'Uint8Array<ArrayBufferLike>' is not assignable to type 'BufferSource'.`
  - `core/engine.ts(1057,61): error TS2339: Property 'isOverdue' does not exist on type 'PlanNode'.`
  - `core/engine.ts(1311,5): error TS2741: Property 'navPosition' is missing in type '{ mode: PlanMode; capMin: CapOption; studyWindow: StudyWindow; interviewCompleted: boolean; interviewStep: number; teachers: { subjectId: string; subjectName: string; teacherName: string; availableTeachers: string[]; }[]; memory: { ... }[]; }' but required in type '{ mode: PlanMode; capMin: CapOption; studyWindow: StudyWindow; navPosition: NavDockPosition; interviewCompleted: boolean; interviewStep: number; teachers: { ... }[]; memory: { ... }[]; }'.`
- Tests: `npx vitest run` → 495 passed / 2 skipped (69 files passed, 1 skipped).
- Live: https://studyflow-nextgen.studyflow-omar.workers.dev, worker `studyflow-nextgen`, deployed version `31fedc7d-7833-4650-a4f6-195f9b05e794` from commit `9c2dbfb` (WAVE-6-DEPLOY, owner-approved Dec 16, 2026: «انشريها على نفس اللينك القديم بس بعد ما تخلصي»). Previous version was `f3b5a7fd-6155-4cca-9fb2-e5f9b256b296` from `90a53e7`.
- Origin branches at baseline: `dev`, `main`, `feature/guest-onboarding-profile-wizard`.

## Do not touch

- `main` and production.
- `wrangler deploy` to anything other than `studyflow-nextgen` (the owner approved publishing to `studyflow-nextgen` only, Dec 16, 2026; the approval does not extend to `main` or production).
- Any paid service.
- Any secret.
