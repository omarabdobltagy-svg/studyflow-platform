# `docs/screens.md` — Derived Screen Specification (Phase 3)

Every screen below derives from a concrete decision computed by `core/`. Any screen that surfaces no core decision or duplicates another route is excluded.

**Shared 7 Required States across all screens:** `empty` (first run), `normal`, `dayDone`, `loading` (content-shaped skeleton, zero shimmer), `unconfirmed` (explicit Arabic word status), `error` (single calm sentence + `جرّب تاني`), `offline` (renders cached `lastKnown` plan + update timestamp banner). Overdue items carry a Wine dot + `border-inline-start` marker + one clear action.

| # | Screen & Route | Core Decision Surfaced | Accent | States | Data Read (`CoreBootstrapSnapshot`) | References |
|---|---|---|---|---|---|---|
| 1 | **المحور (Workflow)** `/` | What single study step to do right now, from which source, and why. | `signal` | All 7 + `needs_explanation` + `backlog`/`week_away` return | `plan.days`, `changes`, `comparisons`, `pendingQuestion` | `r1`, `r2`, `r3`, `r7` |
| 2 | **تفاصيل الخطوة (Node Open Sheet)** `?node=<id>` | What is inside this node, which lessons it covers, when it finishes, and whether the student finished, stalled (`مش فاهم`), or deferred it. | `signal` | Normal, unconfirmed, loading, error | `plan.days[].nodes[]`, `comparisons[nodeId]` | `r1`, `r2` |
| 3 | **خطة الأسبوع (Week)** `/week` | Where daily load goes across 7 days vs cap, exam buffers, and today's focus column. | `none` | All 7 (today sole lifted card, buffer & exam markers) | `plan.days`, `exams` | `r3`, `r8` (spacing) |
| 4 | **خريطة السنة (Year Map)** `/year` | What this month is for, where the student sits vs probable expected range & teacher pacing (zero school grades). | `amber` | All 7 + uncertain expected band (`null`) + ahead line | `yearMap.monthRole`, `yearMap.examDateApprox`, `yearMap.subjects` | `r10`, `r5`, `r7` |
| 5 | **المدرسين والإعلانات (Teachers)** `/teachers` | What each teacher announced, its confidence state, whether it entered the plan, and one-tap confirmation. | `wine` | All 7 + segmented filter (`الكل` / `محتاج سؤال` / `دخل الخطة`) | `announcements`, `changes`, `pendingQuestion` | `r1` |
| 6 | **الامتحانات (Exams)** `/exams` | Confirmed vs probable/expected exams and exact syllabus scope without red countdown fear. | `violet` | All 7 + split confirmed vs expected groups | `exams` | `r10` |
| 7 | **ليه المصدر ده؟ (Why Comparison Sheet)** `?why=<id>` | Numerical score breakdown (100 pts across 6 criteria) showing why the chosen source won over alternatives. | `signal` | Normal, unconfirmed/partial, loading, error | `comparisons[nodeId]`, `progress.metrics` | `r3`, `r5` |
| 8 | **الإعداد السريع (Interview)** `/welcome` | Captures/updates student constraints, budget, mode, teachers, and produces the first plan in 6 skippable choices (no chat). | Editorial intro + `signal` sheet | Step 1–6, partial resume, offline/error fallback | `settings`, `POST /interview/answers` | `r9`, `r4`, `r10` |
| 9 | **سجل التغييرات (Changes)** `/changes` | Chronological log of what the core adjusted autonomously vs student edits, each with reason & 24h undo. | `none` | All 7 + empty `لسه مفيش تغييرات` + active undo window | `changes`, `POST /plan/undo` | `r1` |
| 10 | **التقدّم (Progress)** `/progress` | Single-source actual vs estimated minutes (14-day SVG bar chart), coverage, adherence, and subject breakdown. | `violet` | All 7 + metric reason tap (≤2 taps) | `progress.metrics`, `progress.daily14`, `progress.bySubject` | `r5`, `r7` |
| 11 | **الإعدادات والتحكم (Settings)** `/settings` | Lossless `بالوقت` / `بالمهمة` switch, cap, study window, Dark/Light theme, teachers, and inspectable decaying memory ledger. | `none` | All 7 + inline switch ChangeCard + delete confirmation | `settings`, `POST /settings`, `DELETE /memory/:id` | `r7` |
| 12 | **سؤال المحور (Core Question Sheet)** `?q=<id>` | One single ambiguous fact needing student clarification (date / explanation block / cap calibration), asked once with `مش متأكد`. | `signal` | Pending question, answered, dismissed (`مش مؤكد لسه`) | `pendingQuestion`, `POST /questions/:id/answer` | `r1` |

## Screens Explicitly Rejected (Must Not Exist)
Assistant / AI chat box, 4-KPI SaaS dashboard, notification bell center, books, routines, reminders, SQ3R, AI activity log, review search, goals, legacy monthly calendar, instant named-person demo login button.
