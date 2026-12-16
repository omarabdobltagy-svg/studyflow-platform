# `docs/core.md` — SIE Deterministic Decision Core Architecture

## 1. Role & Scope
`core/` is the single deterministic decision engine of **SIE**. Its sole job is transforming validated events into versioned, explainable study plan revisions and consistent UI state snapshots.
- **Not a chatbot, tutor, textbook QA engine, or content generator.**
- Models (`core-llm`) only parse messy announcement text or format approved decision summaries inside strict Zod schemas. **Models never invent numbers, dates, or plan mutations.**
- Every decision consults four domain models:
  1. **Curriculum (`BAC_ENG_CS`)**: subjects, units, lessons, prerequisites, official coverage manifests.
  2. **Platform**: the 12 derived screens, interactive sheets, and authority bounds.
  3. **Teachers**: verified instructors, channels (`youtube`, `telegram`, `center`, `book`), cadence, reliability.
  4. **Student**: real/claimed progress evidence, daily cap, mode (`time` | `task`), study window, constraints, behavioral history.

---

## 2. Entities & Provenance Invariant
Every domain record (`core/types.ts`) carries provenance metadata:
`{ source: string; confidence: number; created_at: string; version: number }`
- Missing `source` → excluded from all planning calculations.
- `confidence >= 80` → `confirmed` (enters plan as fact).
- `60 <= confidence < 80` → `probable` (enters plan, visually marked `غالبًا`).
- `0 <= confidence < 60` → `unconfirmed` (never enters plan calculations; surfaced as `مش مؤكد لسه` or one `CoreQuestion`).
- `confidence < 0` → `rejected` (logged internally only, never shown or counted).

13 Core Entities:
`Student` (with historical snapshot copies), `Subject`, `SubjectPacing`, `Lesson`, `Lecture`, `Review`, `Teacher`, `Announcement`, `Exam`, `PlanNode`, `Evidence`, `Constraint`, `Decision`.

---

## 3. Event Pipeline (Exact 9 Allowed Types)
Only these nine events pass the API boundary (anything else throws `400 CoreBoundaryError`):
1. `teacher.announcement` — text/post parsed into kind + effective date + lessons; ambiguous dates stay unconfirmed (`confidence < 60`) and emit a single `CoreQuestion`.
2. `content.lecture.published` — full lecture coverage metadata.
3. `content.review.published` — compressed review coverage metadata (most impactful plan trigger).
4. `exam.scheduled` — confirmed or announced monthly/final exam; re-ranks plan and protects final 24h.
5. `student.completed` — weak evidence until corroborated (`durationMin` / follow-up), updates exposure & progress.
6. `student.absent` — full day without evidence; zero guilt messaging, triggers calm redistribution when applicable.
7. `plan.missed` — explicitly classifies `no_time` vs `estimate_too_big` vs `not_understood` (different rule branches).
8. `student.rescheduled` — student moved a node manually; respected, learned from, zero guilt or replan toast.
9. `interview.answered` — updates constraints/preferences and generates provisional/complete plan under 60s.

Pipeline stages per request: `ingest (idempotencyKey)` → `normalize` → `resolve entities` → `score confidence` → `decide (rules)` → `atomic versioned commit` → `log Decision` → `compute single snapshot`.

---

## 4. Decision Rules (`core/rules.ts` & `core/planner.ts`)
- **Hard Filters (in order):**
  1. Curriculum version matches student's enrolled syllabus.
  2. Source finishes before target exam or deadline.
  3. Duration fits daily budget (or splits clearly in `time` mode; full session in `task` mode).
  4. Prerequisites of covered lessons are satisfied before scheduling a review.
  5. Paid/locked sources are never scheduled automatically.
- **100-Point Scorer:** `coverage 30 + priorExposure 20 + availableTime 15 + examProximity 15 + recency 10 + curriculumMatch 10`.
- **40m Review vs 60m Lecture (first match wins):**
  1. Unseen lesson (`exposure === 0`) → **Lecture** regardless of length.
  2. Seen once (`exposure === 1`) and `coverageRatio >= 0.8` → **Review** (saves 20m for downstream nodes; multi-lesson reviews merge into **one node**).
  3. `exposure >= 3` and exam `< 7` days → **Review only** (no new lectures).
  4. Tried & forgot / `not_understood` → **Alternative source** (never re-serves the rejected source; if none available, flags `needs_explanation` + raises `CoreQuestion`).
  5. `coverageRatio < 0.8` → split node / fill remaining lesson gap from secondary source.
  6. Unapproved teacher / version mismatch → suggestion only.
- **Pressure & Replanning Invariants:**
  - Max daily scheduled minutes `<= min(floor(cap * 1.25), cap + 15)`.
  - Max `3` new nodes/day.
  - Exam day `- 1`: inserts `يوم احتياطي` (`buffer`), zero new content inside final `24h`.
  - Under capacity squeeze: **thin out optional depth before stacking**, naming what was thinned in `ChangeCard`.
  - Max `1` autonomous replan per subject per day; **every** autonomous change has a 1-line Arabic reason and a **24h exact undo** (`POST /api/core/plan/undo`).
  - Banned guilt wording assertion runs on every produced message (`متأخر`، `فاتك`، `مش ملتزم`، `!`).

---

## 5. Memory, Authority, Pacing, & Services
- **Memory (`core/memory.ts`):** Permanent state (lesson exposures, session durations, adherence, decisions), scheduled expiry (`90d` raw announcement text, `30d` free text & `<50%` inferences, past exams, superseded preference entries), and 21-day behavior learning (after week 3, consistent real session durations propose a 1-tap cap update).
- **Authority Levels:** `Autonomous` (ordering, inserting lecture/review, exam buffer, delay rebalance, unconfirmed flagging), `Ask 1-tap` (mode switch from behavior, removing teacher/subject, clearing memory slice, heavy thinning), `Explicit approval` (data deletion, identity change, external posts).
- **Year Map (`core/pacing.ts`):** Combines verified Egyptian Baccalaureate teacher completion curves (~3 months before May/June exams) + month character (`أساسيات` / `صُلب المنهج` / `تقفيل المنهج` / `أول مراجعة` / `حل امتحانات` / `تثبيت نهائي`). Expected target is **always a confidence-weighted range**, widening whenever the exam date is approximate (`examDateApprox`), never a single guilt-inducing hard line, and never mixes school grades.
- **5 Architectural Boundaries (`core/`):**
  - `core-api`: `core/http.ts` mounted at `/api/core/*` in Express and Cloudflare Workers.
  - `core-worker`: `core/planner.ts`, `core/rules.ts`, `core/pacing.ts`, `core/memory.ts`.
  - `core-store`: `CoreStateStore` interface (MySQL `sie_core_states` / local fallback on Node; `PREVIEW_KV` on Cloudflare Workers).
  - `core-index`: `core/catalog.ts` entity & prerequisite resolution index.
  - `core-llm`: `core/llm.ts` Zod-validated parsing & template synthesis gateway (`$0` deterministic fallback active cleanly without API cost).
