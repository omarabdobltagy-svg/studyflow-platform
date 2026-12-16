# PLAN.md — SIE Next-Generation Rebuild Plan

## 1. What SIE Is & Who Uses It
SIE is a focused daily decision instrument built for one Egyptian Baccalaureate student (second year, Engineering & Computer Science track — `BAC_ENG_CS`). It answers one concrete question every time the student opens it on a 360px phone or desktop: **what single study step to take right now, from which teacher source, and why**. All personal schedule bounds, subjects, teachers, exams, daily minute budgets, and mode preferences live inside the app (`/welcome` and `/settings`) and stay under the student's direct control.

## 2. What the Core Owns vs. Explicitly Excludes
- **Core owns:** Turning nine validated event types (`teacher.announcement`, `content.lecture.published`, `content.review.published`, `exam.scheduled`, `student.completed`, `student.absent`, `plan.missed`, `student.rescheduled`, `interview.answered`) into deterministic, versioned, idempotent plan revisions backed by explicit rules, confidence thresholds (`<60%` never enters the plan as fact), pressure caps (`<= 1.25x` daily cap, `<= cap + 15m`), 24-hour undo history, and single-source-of-truth progress/year-map snapshots.
- **Core excludes:** Open chat, AI tutoring, textbook retrieval/explanations, exercise/content generation, essay grading, writing to external teacher channels, payments, and unexplainable or silent plan changes. Models (`core-llm`) parse messy announcement text or phrase fixed templates under strict Zod validation, and **never** pick nodes or invent numbers.

## 3. The Four Models Consulted on Every Decision
1. **Curriculum (`BAC_ENG_CS`):** Real units, lessons, prerequisites, and compression boundaries for اللغة العربية، اللغة الإنجليزية، التاريخ، البرمجة والذكاء الاصطناعي from `shared/sie-catalog.ts` and Part-1 textbook manifests — zero fabricated items or codes visible to students.
2. **Platform:** Every interface route derives strictly from a decision made by the core; every metric taps to its rule/source in two taps or less; zero duplicated dashboard KPIs or chat surfaces.
3. **Teachers:** Verified Egyptian teachers per subject (`أ. محمد صلاح`, `أ. محمد طارق`, `أ. أحمد صبحي`, `د. أنس أحمد`, `م. خالد أشرف`, etc.), platform type (`youtube`, `telegram`, `center`), publishing cadence, and announcement parsing with confirmation gates.
4. **Student:** Confirmed vs claimed lesson exposure, mode (`time` vs `task`), realistic daily budget (`30/45/60/variable`), preferred study window, physical constraints, actual completion behavior, and editable preferences.

## 4. The Daily Decision & Where It Surfaces
Every morning or return from absence opens directly on **Workflow (`المحور`)** at `/`: one active card at full contrast carrying `المادة · النوع`, teacher/source & duration, `الحالة`, an inset `ليه؟` reason box linking directly to the 6-criteria source comparison sheet, covered Arabic lesson tags, and the single primary Signal CTA (`ابدأ` / `خلصت`). Previous steps fold cleanly above (35% opacity); upcoming steps sit dimmed below (60% opacity + `1px` blur); no absent-guilt summary ever blocks today's action.

## 5. Build Sequence (Phases 2 → 6)
- **Phase 2 (`docs/core.md` + `core/`):** Runtime-agnostic TypeScript deterministic engine running identically in Express (`MySQL`/local fallback), Vitest, and Cloudflare Workers (`PREVIEW_KV` without forced 7-day data wipe), covering all 13 entities, 9 events, hard filters, 40m-review vs 60m-lecture decision tree, lossless mode switching, memory decay, year-map pacing ranges, and unit tests for all 11 Phase 6 scenarios.
- **Phase 3 (`docs/screens.md`):** Derive the 12 purpose-built views (`/`, Node sheet, `/week`, `/year`, `/teachers`, `/exams`, Why sheet, `/welcome`, `/changes`, `/progress`, `/settings`, Core question sheet) plus all 7 explicit states per screen.
- **Phase 4 (`design/`, `motion/`, `primitives/`):** Exact 15-variable dark-first Obsidian/Pearl + warm Sand/Ink light palette with WCAG-checked `--accent-fg` pairings, self-hosted IBM Plex Arabic/Sans + Noto Naskh, pure GSAP `3.15.1` (`CustomEase` + `ScrollTrigger` + `reduced-motion`), and 20 multi-state primitives verified at `/__primitives`.
- **Phase 5 (`screens/` + `shell/`):** Rebuild all 12 screens 360px-first in Egyptian Arabic (`0–9` `tabular-nums`), delete the 14 legacy CSS files and removed bloat routes (`Assistant`, `Books`, `Routines`, `Reminders`, `SQ3R`, `Goals`, `three.js` scenes).
- **Phase 6 (`REVIEW.md` + `TEST-REPORT.md`):** Automated static + Playwright/WCAG audit, independent visual review loop targeting `>=95/100` against `design-references/`, live Phase 6 test report, local daemon preview (`PORT=3000`), and live Cloudflare deployment (`studyflow-nextgen.studyflow-omar.workers.dev`).
