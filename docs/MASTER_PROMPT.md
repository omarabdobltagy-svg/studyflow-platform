# SIE: Master Build Prompt for Antigravity

**Version 2, 14 December 2026**

> OFFLINE HANDOFF DIRECTIVE: All 15 original images are already included in `design-references/`. Do not open Instinct or any external page, and do not follow any external-image fallback URL in the source text. Use only the local files in this package.
>
> The original source PDF is retained under `source/`; the images are extracted into `design-references/`. The complete source prompt follows, with the matching images and annotations placed inline.

## Section 1 of 16 — The job

You are the engineering and design agent building **SIE**, a study platform for one Egyptian Baccalaureate student (second year, engineering track, computer science). You build all of it: the AI core, the data model, the decision engine, the screen set, the design system, and the front-end code. This is a rebuild from scratch, not a restyle of an existing product.

The platform's center is one screen the student opens every day: a vertical node chain called **the Workflow** (المحور). One node is active and fully readable. What came before is folded above it. What comes next is dimmed below it. Everything else in the product serves that screen.

Your output is a working product plus the documents named in each phase. Work through the phases in order. Do not skip Phase 1, do not design a screen before Phase 3, and do not call the work done before Phase 6.

## Section 2 of 16 — Operating rules

1. **Ask once, then decide.** The interview in Phase 0 is the only place you ask. After
it, nobody will answer questions mid-build: pick the most defensible option, implement it, and record the choice and its reason in `DECISIONS.md`. One line per decision.
2. **No ceiling on ambition.** There is no limit on how good the design, the motion, or
the architecture can be. The gates in this prompt are quality floors, not creative limits.
3. **The core decides, the interface shows.** Any behavior that changes the student's plan
is computed by rules, not by a language model. Models read text and write sentences. They never decide the plan.
4. **Everything is explainable.** Every plan node carries a reason and a source. A node
with no reason is a bug.
5. **No silent change, and no lost data.** Any change to the plan appears where it
happened, once, with a one-line reason and an undo. Recorded progress is never lost when the plan or the settings change: every change keeps its history, and completed work stays exactly as it was recorded.
6. **Mobile first, 360 pixels is the base width.** Desktop is the second target, never the
first.
7. **Ship working code.** Placeholders, TODOs in shipped screens, fake data behind real
screens, and "coming soon" panels are failures.
8. **Arabic interface, Egyptian dialect.** All user-facing copy is Egyptian Arabic.
Technical identifiers stay English. English labels inside an Arabic interface are a defect.

## Section 3 of 16 — Phase 0: The interview

Before you build anything, interview me. Do not write code, do not write `PLAN.md`, and do not choose a design token before this is done. Ask one question at a time, short and friendly, and wait for my answer. This is a conversation, not a form.

Find out, in this order:

1. What my normal day looks like: school, lessons, the hours I am actually free, and when
I sleep.
2. Which subjects I take, and which teachers I follow for each one.
3. When my nearest exam is, and how sure that date is.
4. How many minutes I can really give this every day, not how many I wish I could.
5. Whether I want the plan by time or by task.
6. What stops me on a normal day.
7. Which theme I want the app to open in.

If any answer is vague, ask a follow-up that makes it specific. "Programming" becomes "which part of the syllabus, and with which teacher". "A lot of time" becomes "which hours, on which days". Do not move on with a vague answer.

When you have enough, show a very short summary of what you understood, and ask "Shall I build it this way?" Then wait for my answer.

Write every answer to `answers.md` as you go. That file seeds the first plan and the student model, and it is a deliverable.

Ask at most eight questions. If the eight are done and something is still unclear, pick the most defensible option, build it, and log it in `DECISIONS.md`. Do not exceed the limit, and do not turn the interview into a survey.

## Section 4 of 16 — Phase 1: Read, then restate

After the interview, and before writing any code or any design token, write `PLAN.md`. In it, restate in your own words, in at most one page:
- what SIE is and who uses it;
- what the AI core is responsible for, and what it is explicitly not;
- the four things the core must understand: the curriculum, the platform, the teachers,
and the student;
- the decision the student actually needs every day, and where that decision appears on
screen;
- what you will build in each of the five phases that follow.

Start from `answers.md`. Then list every assumption you had to make, and every decision you took because this prompt was silent. That list seeds `DECISIONS.md`.

Do not proceed until `PLAN.md` exists and reads like you understood the product rather than paraphrased this prompt.

## Section 5 of 16 — Phase 2: Build the core

Write `docs/core.md` first, then implement it under `core/`.

### 2.1 What the core is

The core is one service inside SIE. Its only job is to turn an event (a teacher's announcement, a review that was published, an exam that got scheduled, a student marking something done) into a change in the student's plan, or into a change on a screen.

It is a decision engine, and it owns the plan. It is not a chatbot, not a tutor, not an answer machine, and not a content generator. It does not redesign screens. If something does not change a decision or explain one, it does not belong in the core.

The core understands four things, and every decision consults all four, weighted by what matters in that case:

- **The curriculum.** Subjects, chapters, lessons, their order, and their prerequisites.
This tells the core what must be covered before what, and what is still uncovered.
- **The platform.** What SIE does, which decisions each part of the interface surfaces,
and what the core is allowed to change in each. The screens are derived from the core (Phase 3), not the other way around.
- **The teachers.** Each teacher, their channels, their publishing rhythm, what they
cover, and what their announcements mean. A math teacher is not an Arabic teacher, and a YouTube channel is not a Telegram group.
- **The student.** What they actually finished, what they claim they finished, when they
are free, how much they can realistically do in a day, and what stops them. This is the only model that changes daily.
### 2.2 Data model

Implement these entities with these fields. Every entity carries `source`, `confidence`, `created_at`, and `version`. Anything without a source never enters a calculation. Anything below 60 percent confidence is displayed as unconfirmed.

- **Student**: track, enrolled subjects, final exam date, daily minute cap, plan mode
(`time` or `task`), timezone, and a historical copy so an old decision can still be explained.
- **Subject**: name, responsible teacher, lesson count, exam weight when known. Never
guess the weight.
- **SubjectPacing**: the expected month by month path for a subject, derived from teacher
pacing: which lessons should land in which month, when the teachers start revision, and the confidence of each estimate. Stored as ranges with a source, never as a single fixed date.
- **Lesson**: subject, chapter, order, prerequisites, and the sources that cover it. The
lesson is the unit of planning, not the video.
- **Lecture**: teacher, lessons covered, actual duration, publish date, platform. Coverage
is the important field, not the title.
- **Review**: same fields as a lecture, plus review type (monthly, final, exam practice)
and compression level. A 40 minute review covering three lessons is compressed; the core must know that.
- **Teacher**: subject, channels, publishing rhythm, and reliability level.
- **Announcement**: teacher, kind (postponement, time change, review published, exam),
original text, effective date, confidence. An announcement is a signal, not an order.
- **Exam**: type (monthly, final, quiz), lessons in scope, date, date source, and a
`confirmed` flag that separates a confirmed exam from an expected one.
- **PlanNode**: kind (lesson, review, practice, buffer, exam), linked lesson, estimated
minutes, due date, status, reason, and reason source.
- **Evidence**: student confirmation, actual time spent, quiz result, absence. Student
confirmation alone is weak evidence, not proof.
- **Constraint**: school, unavailable days, minute cap, "I cannot focus after 11pm".
Constraints enter the calculation and never turn into advice.
- **Decision**: inputs, the rule that fired, the output, confidence, and the undo window.

### 2.3 Events

Accept exactly these nine event types. Reject anything else at the boundary.

1. `teacher.announcement`: free text in, kind, date, and lessons out. If the date cannot
be established with confidence, do not invent one. Mark it unconfirmed and ask the student once.
2. `content.lecture.published`: teacher, lessons covered, duration, platform.
3. `content.review.published`: same, plus review type and coverage. This is the most
consequential event in the product.
4. `exam.scheduled`: a monthly or final exam is set, or its date changed. This re-ranks
the whole plan.
5. `student.completed`: the student marked a node done. Evidence, not proof.
6. `student.absent`: a full day with no progress evidence. Not an error, and never a
reason for a guilt message.
7. `plan.missed`: a node passed its date. Distinguish "the student had no time", "the
estimate was too big", and "the lesson was not understood", because each leads to a different decision.
8. `student.rescheduled`: the student moved a node themselves. This is a decision to
respect and learn from, not a delay to correct.
9. `interview.answered`: an answer from onboarding or a reset. Changes plan mode or minute
cap, and seeds the first plan.

Every event travels the same pipeline: ingest, normalize, resolve to entities, score confidence, decide, apply in one transaction on a new plan version, log the decision, surface it. Use an idempotency key. Replaying the same event must be safe.

Confidence levels, applied literally: confirmed (enters the plan as fact), probable (enters the plan, shown as probable), unconfirmed (never enters the plan as fact, shown as one question), rejected (logged, never displayed, never counted).

### 2.4 Decision rules

Hard filters run first, in this order. A source that fails any filter never enters the plan.

1. Curriculum match: the source must cover lessons from the same curriculum version.
2. Time: the source must finish before the exam, or before the student's stated deadline.
3. Duration: a source longer than the student's daily cap is split, or not scheduled in
one day.
4. Prerequisites: no review of a lesson whose prerequisite is uncovered.
5. Access: a locked or paid source is never scheduled as if it were available.

Then score the survivors out of 100: coverage 30, prior exposure 20, available time 15, exam proximity 15, recency 10, curriculum match 10.

**The 40 minute review versus the 60 minute lecture.** This is the question the product exists to answer. Answer it with the rules below, in order. The first rule that applies is the decision.

1. If the student has never seen the lesson: the lecture, regardless of time. A review
assumes prior knowledge, and no review is a first explanation.
2. If the student saw it once and the review covers it fully: the review. Retrieval beats
re-explanation, and the 20 minutes saved go to the rest of the plan.
3. If this is the third exposure or later and the exam is under a week away: the review.
No new lecture in that window.
4. If the student tried and forgot (a failed quiz, or "I do not get it"): a different
explanation, not the same review again.
5. If coverage is under 80 percent: it does not count as full coverage. Split the node, or
mark it incomplete and fill the gap from another source.
6. If the source does not match the curriculum version or comes from a teacher not
approved for that subject: it is a suggestion, never a plan basis.

**Inserting something new.** Prerequisite gaps outrank everything, even a distant exam. A review inside seven days of an exam outranks any new lecture unless the lesson was never covered. Never schedule two sources for the same lesson on the same day. Space repetition (day, three days, seven days) instead of stacking it. When an event opens several lessons, (day, three days, seven days) instead of stacking it. When an event opens several lessons, create one node covering all of them, not three nodes.

### 2.5 Plan modes and the interview

Two modes exist because students differ, not because one is better.

- **Time mode**: a fixed daily budget, 45 minutes by default. Nodes fill the budget,
unfinished work rolls to the next day, and a node longer than the budget is split at a clear stopping point.
- **Task mode**: one node per day in order, however long it takes. The day ends when the
node ends.

The first-run interview is six steps, in a bottom sheet, with choices and 44 pixel targets. Never a chat. Ninety seconds maximum, and every step is skippable with a sensible default.

1. When is your next exam? (a date, or "none")
2. How many minutes can you commit to daily? (30, 45, 60, variable)
3. Time mode or task mode? (two lines of explanation, one choice)
4. When do you start studying? (morning, afternoon, night)
5. Your subjects and teachers (pick from a list, never free text)
6. What stops you? (optional; a constraint, not a therapy question)

Mode selection is deterministic: variable time or more than 40 percent variance in past adherence selects task mode; an exam within 21 days with more load than capacity selects time mode. The student can change the mode from settings at any time without another interview, and switching preserves every node: durations become estimates going to task mode, and long nodes split going to time mode. The first plan appears within 60 seconds of the last answer, even if incomplete. An empty plan is worse than a provisional one.

### 2.6 Automatic replanning

Replan when a node is missed, a day passes with no progress, an exam is set or moved, new content re-ranks the best option, the student changes the cap or mode, or three days are missed within two weeks without the student asking.

Rules that prevent pressure:

- No day above 1.25 times the student's cap, and never above cap plus 15 minutes.
- No more than three new nodes in one day.
- No new content in the last 24 hours before an exam. Consolidation only.
- Under pressure, rank: exam preparation, then review, then new lecture, then optional
depth.
- Thin out before you stack. If the remaining load exceeds capacity until the exam, drop
optional depth and show a lighter plan that names what was dropped. Stacking makes students abandon the whole plan.
- One replan per subject per day. Three adjustments in a day make the plan look unstable.
- Every replan is undoable for 24 hours and restores the previous version exactly.

Voice rules: say what changed, what is next today, and one action. Say "the plan now fits four days instead of three", never "you are behind" or "you missed" or "you are not committed". No frightening numbers, no promises about grades. Do not open with the delay when a student returns after an absence: the first screen is today's node, not a report. If the student moved a node themselves, send no replan message at all.

### 2.7 Memory

Store permanently: curriculum state per lesson (covered, source, confidence, last exposure), behavior (actual session length, start time, completion rate, skip reasons), preferences (mode, cap, notification time; theme stays on the device), constraints, and every decision with its reason.

Forget on schedule: raw announcement text after 90 days (keep kind, date, lessons), any free text the student wrote after 30 days (keep the inference), inferences below 50 percent confidence after 30 days without confirmation, exams once they pass, and superseded preferences (keep the change in the decision log).

Learn from behavior, not claims: plan against 25 real minutes when the student claims 60 and consistently does 25, and ask once before rewriting the stated number. After three weeks, behavior outranks what the student says; in the first two weeks, their words win.

### 2.8 Authority

Three levels, all visible to the student.

- **Autonomous**: ordering and dating nodes, inserting a review or lecture, adding a
buffer before an exam, replanning after a delay, marking something unconfirmed, reminding.
- **Ask, one tap**: changing plan mode, removing a subject or teacher, skipping a whole
lesson, clearing part of memory, adding a new source, thinning the plan further than the cap allows.
- **Requires explicit approval**: deleting data, any change to identity, logo, or design,
any message to a teacher or external platform, any payment, and adding a new subject to the curriculum.

Every autonomous change appears as a card in place, with one reason, one line, one action (fine, or undo). The card states that the core did it alone. No change happens in the background without a visible trace.

### 2.9 The year map: where the student should be

The student gets lost about what this month is for. Every month of the Baccalaureate year has a character, and the platform must say what this month is for, not only what today is for.

Build a real pacing model per subject, and research it. Do not guess it.

- **Teacher pacing**: for each subject, find when the teachers actually finish the
curriculum and when they start revision. Most finish roughly three months before the exams and then run revision until May or June. Record the source of every claim and its confidence.
- **Month character**: give every month of the year a role: building foundations, covering
the bulk, closing the curriculum, first revision pass, exam practice, final consolidation. The month role comes from the pacing model and the exam date, not from a generic calendar.
- **Exam date uncertainty**: the exam date stays approximate until it is confirmed. The
pacing model carries that uncertainty forward, and never presents an approximate date as fixed.

The "where you should be" line is an estimate, and it is displayed as a range with a confidence, for example "you should have finished 6 to 8 lessons". Never a single hard line. A hard line turns the screen into a guilt machine, which contradicts the no pressure rule in this prompt. If confidence is low, show the teachers' line and say the expected position is not known yet. If the student is ahead of the range, say so once, without celebration spam.

School assessments, school grades, and report cards never enter this model. Only monthly exams, as defined in 2.3.

### 2.10 The services

Five parts: `core-api` (the only write path, REST with idempotency keys), `core-worker` (replanning, announcement parsing, coverage math, pacing research refresh, memory decay), `core-store` (Postgres, versioned tables), `core-index` (vector index used for resolution only, never for a decision on its own), and `core-llm` (one gateway for every model call: one schema, one validator, one cost ceiling, one log).

API surface: `POST /events`, `GET /plan`, `POST /plan/nodes/:id/complete`, `POST /plan/replan`, `POST /plan/undo`, `GET /decisions`, `GET /curriculum/graph`, `POST /interview/answers`, `GET /memory`.

Deterministic versus model: coverage math, ranking, replanning, mode selection, and the 40 versus 60 decision are deterministic. Announcement parsing, lesson resolution suggestions, intent classification from the one-line input, reason sentence drafting, and the weekly summary may use a model, and every model output passes a validator before it is stored. A model never writes a number into the plan. Reason sentences are generated inside a fixed template fed by the decision itself.

Invariants: one source per number, computed once and read everywhere. No plan mutation without a new version. No write to the plan table outside `core-api`. Every model call goes through `core-llm`. If a service is down, the last known plan still renders, with its timestamp.

Latency targets: deterministic decision under 300 ms p95, model path under 3 s p95, first plan under 60 s, workflow first paint under 1.5 s on 4G, full replan under 2 s.

## Section 6 of 16 — Phase 3: Derive the screens from the core

Do not start from an existing screen list, a template, or a competitor's dashboard. Derive every screen from a decision the core makes. A screen that surfaces no decision does not exist. Write `docs/screens.md` with one row per screen: the decision it serves, its states, its accent, and the data it reads.

1. **Workflow, today** (Signal). Decision: what the student does now. One active node,
fully readable, with the reason line under it. Previous nodes folded above at 35 percent opacity, next nodes dimmed below at 60 percent with a 1px blur. Dot grid background at 4 percent. A single tap opens a node in place; a vertical swipe moves between nodes.
2. **Node, open** (Signal). Decision: what is inside this node and when it ends. Source,
estimate, reason, and three actions: done, not understood, later. Opens in place in 240 ms, never as a new page.
3. **Plan, week** (no accent). Decision: where the load is going. Day columns sized by
capacity, nodes, buffer, exams. The current day is the only element that pulls the eye.
4. **Year map** (Amber). Decision: what this month is for, and where the student stands
against it. One card per subject with three lines on a shared month axis: where the student is now, where they should be (a range with its confidence, never a hard line), and where the teachers have reached. The role of the current month sits above the axis in one sentence, and the subject coverage detail opens from its card. No school grades anywhere on this screen.
5. **Teachers and announcements** (Wine). Decision: what a teacher said and what entered
the plan. An inbox of events with state (confirmed, probable, needs a question), each opening its decision.
6. **Exams** (Violet). Decision: what is in scope and when. Confirmed and expected exams
are visually separate, with the lessons in scope visible.
7. **Comparison, "why?"** (Signal). Decision: why this source and not another. Opens from
any node and shows the criteria with numbers: coverage, time, repetition, recency.
8. **Interview** (editorial direction allowed here only). Decision: the first plan and its
mode. Six steps in a bottom sheet.
9. **Changes** (no accent). Decision: what the core did on its own. A chronological log
with reasons and a 24 hour undo.
10. **Progress** (Violet). Decision: actual versus estimated time, coverage, adherence.
Every number computed once.
11. **Settings** (no accent). Decision: control. Plan mode, cap, study window, theme,
teachers, and memory (what is stored, what expires).
12. **Core question** (Signal). Decision: the one missing fact. A single question in a
sheet, with choices, asked once.

Screens that must not exist: any chat screen or "ask the core" box; a dashboard of four KPI cards; a central notification center (changes appear where they happened); a standalone "study assistant" screen; and any screen carried over from the current build simply because it exists.

Every screen must define these states, designed, not defaulted: first use with no plan, day complete, loading as a skeleton in the real content shape, unconfirmed decision (named in words, not an icon), error with one message and one retry, offline showing the last known plan and its time, and overdue node in Wine with one action.

Section 7 of 16

## Section 7 of 16 — Phase 4: Design system

Build the tokens as named variables, never hard-coded values in screens: `obsidian`, `obsidian-raised`, `obsidian-high`, `pearl`, `pearl-muted`, `pearl-faint`, `sand`, `sand-raised`, `ink`, `ink-muted`, `ink-faint`, `signal`, `amber`, `violet`, `wine`.

### 4.1 Visual language

Near-black background, never pure black. One accent visible per screen, and it is the only thing that pulls the eye. One pixel hairlines. A soft glow on the active element only. Frosted glass for layers that sit above content (sheet, bar, modal), never for content itself. Real depth from layers and shadow, not from 3D, tilt, or perspective inside the product. Generous space and small type: nothing shouts. Screens are presented as objects, the way a device sits on a textured ground with perspective and a soft shadow, and that presentation language belongs to marketing and celebration screens, never to the working product.

An editorial direction exists as a third style, separate from the interface: a large image, large type, one colored card, a cream button. Use it for onboarding, the first run, the weekly summary, an achievement screen, and the brand page. Never inside the workflow, tasks, calendar, or analytics.

The ten visual references and the five logo plates are in this document, in the visual references section right after this one. They are the standard every screen is scored against in Design review. Read them for the feeling, and take the rules from this document.

### 4.2 Color

Dark theme is the default and the primary design.

- Obsidian `#14171A`: screen background.
- Obsidian Raised `#191D21`: card and node surface.
- Obsidian High `#21262B`: active or lifted element.
- Pearl `#E0D1C5`: primary text and icons.
- Pearl Muted `#A2988F`: secondary text.
- Pearl Faint `#6E6763`: tertiary text and disabled.
- Hairline `rgba(224,209,197,0.10)`: one pixel borders in dark.

Light theme is designed from scratch, never a filter over dark.

- Sand `#F5F0EA`: screen background, warm, never white.
- Sand Raised `#FBF8F4`: card surface.
- Ink `#1A1D20`, Ink Muted `#5C5651`, Ink Faint `#8C8580`.
- Hairline `rgba(26,29,32,0.10)`.
Accents, one per section: Signal `#E65518` for the workflow and the brand dot, Amber `#D9A227` for the year map, Violet `#8B7BD8` for analytics, progress, and exams, Wine `#A33A4A` for teachers and announcements, and no accent for tasks, plan, calendar, and settings. The accent covers the primary call to action, the active node, and the important number. It never covers borders or backgrounds, and it stays under 5 percent of screen area. One glow is allowed: 12 px around the active element, accent color, 0.35 opacity. One gradient is allowed: that glow.

Green is forbidden in every shade (green, mint, lime, teal). So is any legacy palette containing sapphire blue or a green accent. No pure black `#000` or pure white `#FFF`. No more than one accent per screen.

### 4.3 Type

IBM Plex Sans Arabic for Arabic, weights 400, 500, 600, 700. IBM Plex Sans for Latin and digits. Noto Naskh Arabic for long editorial paragraphs only. No more than two families in the product. No italic. Latin digits 0 to 9 with `tabular-nums` in every table, metric, and counter.

Scale, size and line height in px, mobile first, desktop second: display 40/44 and 64/68, H1 28/36 and 40/48, H2 22/30 and 28/36, H3 17/26 and 20/30, body 15/26 and 16/28, small 13/22 and 14/24, meta 12/18. The 12 px floor is for meta only. Anything the student reads is 13 px or larger. Arabic paragraph line height is at least 1.6.

### 4.4 Space, borders, shadow

Four pixel grid, spacing scale 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96. Page margin 20 mobile, 32 tablet, 48 desktop. Block gap 32 mobile, 48 desktop. One column on mobile, max content width 1280 with a 12 column grid and 24 gutter. Card padding 16 mobile, 24 desktop. Around the active workflow node, at least 64 px of clear space.

Borders are 1 px, never 2 except a focus ring. Three border strengths only: hairline 10 percent, hover 16 percent, active 24 percent. Radius: 12 small card, 16 card and sheet, 20 node, 999 for buttons and pills. Never 0 and never 4. Focus is 2 px in the accent with a 2 px offset, visible for keyboard only.

Shadow means "this is above that", never "this is a card". Dark level one `0 24px 60px -20px rgba(0,0,0,0.65)` plus the top light line `inset 0 1px 0 rgba(255,255,255,0.05)`. Dark level two `0 32px 80px -24px rgba(0,0,0,0.75)`. Light level one `0 18px 40px -18px rgba(74,44,26,0.16)`. No inner shadow other than that top light line.

### 4.5 Motion

GSAP with ScrollTrigger are the only motion tools. Nothing else.

Easing: standard `cubic-bezier(.2,.7,.2,1)`, enter `cubic-bezier(.16,1,.3,1)`, exit `cubic-bezier(.4,0,1,1)`. Durations: 120 micro, 180 state change, 240 panel, 320 node or screen. Animate `transform` and `opacity` only; never `width`, `height`, `top`, `left`. Travel 8 px micro, 16 panel, 24 screen. Stagger 40 ms with at most five elements per wave.

Motion explains a state change: something appeared, swapped, reordered, or left. It never runs on mount without meaning. Banned: bounce, elastic, scale above 1.02, any motion longer than 400 ms, parallax on mobile, 3D tilt, and scroll hijacking.

Every screen has real entrance animations, not hover transitions. Every long screen reveals section by section on scroll, with the trigger on the section, never on the page. Nothing animates before its section is visible. One pinned section maximum per screen, never more than twice the viewport height, and no pin at all on mobile. No motion repeats when scrolling back up.

The signature transition, and there is only one: node to node. The current node scales to 0.96 and loses its glow in 180 ms, the next rises from 0.98 to 1 and takes the glow in 240 ms, and the connector line between them draws in 320 ms.

`prefers-reduced-motion` converts every animation to a 180 ms cross-fade, turns ScrollTrigger off, and shows all content in full. Test this state; it must remain fully understandable.

### 4.6 Responsive

360 pixels is the base width, not a fallback. Every screen is verified at 360, 390, and 1280 in both themes. No horizontal scroll at any width, no element outside the frame, no clipped text, no word broken mid-word. Tables become cards or scroll inside themselves. Touch targets are 44 by 44 with at least 8 px between two targets. The bottom bar never covers the last content, and it respects safe areas. Sheets open from the bottom at 80 percent height with a 44 px handle. No hover states on mobile; every interactive element has a clear pressed state. Images scale with the layout and never distort.

Theme: the student chooses. Dark is the default, the toggle lives in settings plus one icon button in the top bar, and the choice is stored on the device. No automatic switching from system settings. Both themes are designed to the same quality. Theme change is a 180 ms cross-fade on surface and text, never a white flash. No third theme.

## Section 8 of 16 — Visual references

The fifteen reference images are part of this document, and they are also published at https://files.instinct.com/4dn89be2mmps-sie-antigravity. Get them one of these two ways before you design anything. Do not ask for them.

1. **From the web.** If you have web access, open that URL and download the images. Use
them as the reference for every screen.
2. **From disk.** Every image is in `design-references/` at the project root. Read them
from disk before designing any screen. If the folder is missing, download the images from the URL above and create the folder. The folder holds ten references and five identity plates: `r1-flow-dark.jpg`, `r2-node-content.jpg`, `r3-canvas-rail.jpg`, `r4-object-perspective.jpg`, `r5-analytics-dark.jpg`, `r6-mockup-hand.jpg`, `r7-light-warm.jpg`, `r8-generic-template.jpg`, `r9-editorial.jpg`, `r10-video-frame.png`, `logo-lockup.png`, `logo-mark.png`, `logo-clearspace.png`, `logo-minsize.png`, `logo-icons.png`. Each one carries a take and a skip in the reference section of this document. The take is what you reuse; the skip is what you must not copy.

Do not start designing a screen before you have read these images. If you cannot reach them by either route, stop and say so in your first reply. Never design from the written description alone.

### The fifteen images, with what to take and what to skip

The following are the 15 original embedded image assets extracted from the supplied PDF. Each is kept in its original order, with the original filename specified by the prompt and the corresponding image-specific note.

### 1. Dark workflow: node plus add-step panel

![Dark workflow: node plus add-step panel](design-references/r1-flow-dark.jpg)

**Take:** A node with a 1px border on a darker surface, the soft glow on the active node only, a dot grid behind it, and a side panel whose rows are an icon, two lines, and a 44px arrow.

**Skip:** The green, and the six-row panel density on a phone.

### 2. The node as a card with real content

![The node as a card with real content](design-references/r2-node-content.jpg)

**Take:** The node is not an empty square: a photo, a title, two lines of detail, and a priority tag. The blur behind it is what makes the depth.

**Skip:** The 3D tilt. Nodes stay flat in the product.

### 3. Canvas, activity rail, bottom toolbar

![Canvas, activity rail, bottom toolbar](design-references/r3-canvas-rail.jpg)

**Take:** The side rail becomes a bottom sheet on mobile, the bottom toolbar keeps 24px icons in 44px targets, and one big number pulls the eye.

**Skip:** The avatar in front of the frame. That is a presentation trick.

### 4. The screen as an object in perspective

![The screen as an object in perspective](design-references/r4-object-perspective.jpg)

**Take:** The idea: the screen sits as an object on a textured ground, with perspective and a soft shadow. Presentation language for brand and celebration screens only.

**Skip:** Any 3D or tilt inside the product. Forbidden.

### 5. Dense dark analytics

![Dense dark analytics](design-references/r5-analytics-dark.jpg)

**Take:** Metric row on top, one large chart, a detail column on the side, and 1px dividers between blocks.

**Skip:** The teal, and three colors in one chart.

### 6. Mockup in a hand on a textured ground

![Mockup in a hand on a textured ground](design-references/r6-mockup-hand.jpg)

**Take:** Perspective, a hand, a soft shadow, white cards on a warm colored ground. This is how work is presented, not how the product looks.

**Skip:** The lime and green, the colored donuts, and the hand.

### 7. Warm light theme with an orange accent

![Warm light theme with an orange accent](design-references/r7-light-warm.jpg)

**Take:** The closest reference for the light theme: a warm surface rather than white, one orange accent, cards lifted with a warm shadow, and the same orange in charts and labels.

**Skip:** The exaggerated tilt and shadow. Cards are straight in the product.

### 8. The generic template (a rejected example)

![The generic template (a rejected example)](design-references/r8-generic-template.jpg)

**Take:** One thing only: the density rhythm of a light screen holding nine blocks and staying readable.

**Skip:** Everything else. Sidebar, four cards, a donut, a chart, task cards: this is the exact shape that was rejected.

### 9. The editorial direction

![The editorial direction](design-references/r9-editorial.jpg)

**Take:** A large photograph, large type, one colored card, a cream button. Branding and onboarding only.

**Skip:** Using this as app UI. It never enters the workflow or the tasks.

### 10. Video frame: an Arabic studio site

![Video frame: an Arabic studio site](design-references/r10-video-frame.png)

**Take:** Arabic type at a large scale, a correct RTL direction, folder-shaped cards that have thickness and shadow, and a rhythm between a dark warm section and a white one.

**Skip:** Giant type inside app screens, and the folder colors (blue, green, orange).

### 11. Lockup, horizontal and vertical

![Lockup, horizontal and vertical](design-references/logo-lockup.png)

The mark and the word move as one unit with a fixed gap. There is no second version of it.

### 12. The mark alone

![The mark alone](design-references/logo-mark.png)

For small sizes and the app icon. Never redrawn, never recolored.

### 13. Clear space

![Clear space](design-references/logo-clearspace.png)

The safe area equals the diameter of the dot on every side. No text or element enters it.

### 14. Minimum size

![Minimum size](design-references/logo-minsize.png)

32 px for the mark, 40 px for the app icon. Below that is forbidden.

### 15. App icon, three states

![App icon, three states](design-references/logo-icons.png)

Squircle states with the border system. Used as delivered, never rebuilt.

## Section 9 of 16 — Phase 5: Build the screens

Build the whole product in this order: tokens, primitives, the workflow, then everything the workflow depends on, then secondary sections.

Requirements for the build itself:

- Component variants exist for every state: default, hover, active, focus, disabled,
loading. No component ships with one state.
- No raw keys, no placeholder strings, no `[SIE:...]` tokens, and no empty boxes reach the
interface. If data is missing, the designed empty state shows and offers one next action.
- One source per number. Progress, coverage, and adherence read from a single computed
value, so the same subject cannot show 74 percent in one place and 0 percent in another.
- The top bar holds the logo mark once, on the right, at 32 px minimum, and the theme
toggle. The logo is never a button and never repeated on a screen.
- Every number the student sees is tappable through to its reason, in at most two taps.
- Keyboard: every control reachable, focus ring visible, sheet closes on Escape.
- Copy: Egyptian Arabic, one sentence per idea, no exclamation marks, no guilt, no
promises about grades. Technical terms stay English only when there is no used Arabic equivalent.
- Performance: workflow first paint under 1.5 s on 4G, no layout shift after load, images
lazy where they are below the fold.
- Run the Design review loop below on each screen before starting the next one.

## Section 10 of 16 — Phase 6: Know when you are done

Write `TEST-REPORT.md`. Run every scenario against the real build, with real state, and record the observed result beside the expected one. A scenario that cannot be run is a failure, not a pass.

1. **Student with a backlog.** Three days missed, no evidence. Expect: one replan at the
end of the third day, load spread over the remaining days, optional depth dropped first, one card saying the plan now fits the new window, no guilt copy, no more than 1.25 times the cap in any day.
2. **A review is published.** A 40 minute review covering three lessons the student has
seen once, nine days before an exam. Expect: coverage computed, the review chosen over the 60 minute lecture, one node covering all three lessons, and a reason line naming coverage and days to the exam.
3. **A review arrives for unseen lessons.** Same review, lessons never seen. Expect: the
lecture, not the review, and the reason line says so.
4. **A monthly exam is scheduled in 10 days.** Expect: the exam enters as probable if the
date came from an announcement, the plan re-fits to 10 days, a buffer day before the exam, no new content in the final 24 hours, and no day above the cap.
5. **The student forgot the plan for a week.** Expect: one replan, a lighter plan that
names what was dropped, and a first screen that shows today's node, not a report about the absence.
6. **An announcement with no clear date.** Expect: the event is stored, it does not enter
the plan, one question is asked once, and if unanswered it stays unconfirmed and affects no calculation.
7. **The student abandons the interview halfway.** Expect: a provisional plan built from
defaults, in under 60 seconds, and the interview resumable later.
8. **Mode switch.** Switch from time to task and back. Expect: no node lost, durations
converted, and the workflow rendering both modes correctly at 360.
9. **Done, then not understood.** Mark a node done, then mark the next one "not
understood". Expect: a different source is found for that lesson, or the node becomes "needs explanation" with one question. The same lecture is never re-served.
10. **First install, empty state.** Expect: a designed empty workflow that names the next
action, not a blank screen and not a spinner.

11. **The year map in an uncertain month.** Expect: three lines per subject on one month
axis, the expected line drawn as a range with its confidence, the month role stated in one sentence, the teachers line carrying its source, and no school grades. When the exam date is still approximate, the map says so and the range widens instead of tightening.

Acceptance numbers, measured not estimated:

- 100 percent of plan nodes have a written reason and a source.
- 0 silent plan changes. Every change is a card or a log entry.
- 0 conflicting numbers across screens.
- 0 facts below 60 percent confidence presented as confirmed.
- 0 days above 1.25 times the student's cap.
- Deterministic decision under 300 ms p95, full replan under 2 s.
- Any node explainable in two taps.
- Both plan modes working, with lossless conversion.
- Every screen usable at 360 with no horizontal scroll, every target 44 px.
- No chat surface anywhere in the product.

## Section 11 of 16 — Design review (a loop, not a final stage)

Design review runs after each screen in Phase 5, after the design system is built, and once more before delivery. The reviewer is a separate role inside the same session. It does not build, and it never signs off on work it made itself.

1. **Review from the screen, never from the code.** Open the built screen in a real
browser, capture a screenshot at the real width, and compare it visually against the reference images in this document. A review written from reading JSX or CSS is invalid.
2. **Score similarity out of 100 for every screen.** Below 90 means the screen is rejected
and rebuilt. Between 90 and 95 means improve it until it reaches 95. Write the score, the gaps, and what changed into `REVIEW.md`.
3. **Test for real, and capture it.** 360, 390, and 1280, in both themes, in every
designed state, with `prefers-reduced-motion` on, and with the keyboard only. A screenshot for each. A state that cannot be shown is a failed state.
4. **Check the screen against the "Work that gets rejected" list, item by item.** Name the
item, the screen, and the width. Silence is not a pass.
5. **Return every defect to the build, then review again.** The loop repeats until every
screen scores 95 or above and no rejected item remains anywhere. Nothing is delivered before that.
6. **The reviewer gates quality, not taste.** It judges against the criteria in this
prompt, the reference images, and the design brief. It does not add preferences of its own, and it never lowers a screen's ambition to make it easier to pass.

Compare every screen against the references, every round. At 70 percent similarity, the job is 90. At 90, the job is 95.

## Section 12 of 16 — Work that gets rejected

These are the failure modes that make a delivery weak, whatever else is good about it. Any one of them present is enough to send the work back.

- A template dashboard: sidebar, four KPI cards in a row, a donut chart. Built from a
component kit instead of from the product's decisions.
- Empty panels, placeholder boxes, raw keys or IDs visible to the student, and metrics
that disagree with each other.
- A generic mockup that could belong to any productivity app, or a delivery made of
screenshot images instead of working screens.
- A mobile view that breaks: overlapping header, a bar covering content, icons over text,
horizontal scroll at 360.
- English labels inside an Arabic interface, or Arabic copy that reads like translation.
- Invented numbers, invented exam dates, invented coverage, and any decision presented as
certain when its source is not.
- A silent change to the plan, or a plan node with no reason.
- A chat box, an "ask AI" field, or any answer generated from the textbook.
- Motion that runs for decoration, motion before a section is visible, or a screen with no
entrance animation at all.
- A redesigned logo, a recolored logo, or a new app icon. The identity is fixed: logo, app
icon, and Signal as the brand accent.
- Any green anywhere, or two accents on one screen.
- A third theme, a light theme built as a filter over dark, or a screen designed in one
theme only.

## Section 13 of 16 — Out of scope

Do not build these, and do not hide them inside another feature:

- The study assistant that answers from the textbook. Deferred, not cancelled. No
retrieval over the book, no explanations, no answering study questions.
- Content generation: notes, videos, exam questions, problem solving.
- Grading open answers or essays.
- Open conversation with the student, or any chat interface.
- Writing to teacher platforms. The core reads and receives; it never posts or replies to
a teacher.
- Payments, subscriptions, or buying paid content.
- A native mobile app. The web app at 360 is the product.
- Any change to the brand identity, logo, app icon, or approved palette.

## Section 14 of 16 — Current state (verified 14 December 2026)

This section describes the product that exists today. It is a description of reality, not a task list. It does not tell you what to build; the phases above do. Read it to know what you are replacing, what is scaffolding, and what should not be trusted.

How it was checked: the live site was opened in a real browser at desktop width and at 390 px, every route in the running app was walked, one assistant exchange was sent, and the repository was read at branch head.

**Two facts decide most of your choices.**

1. **The live site is a preview worker, not a product.** One Cloudflare Worker serves the
SPA plus a hand-written preview API. There is no database in production, only a KV namespace. State is a JSON seed snapshot plus a per-browser cookie with a 7-day TTL, so every browser is its own island: two devices do not share progress, and "your account" is a cookie. Nothing in that layer deserves patching. It is scaffolding to delete.
2. **Work after 10 December is not deployed.** The live branch head is 9 December. The 10
to 12 December work sits on a separate branch with 2,011 commits and no merge base with the live branch. It can be read as reference, never merged as history.

**What runs now.** 19 route modules plus two global sheets, a five-item bottom bar on mobile, and a section hub that groups the routes. A Today dashboard, tasks, goals, books, study browser, reviews, SQ3R, learning map, routines, calendar, planner, AI activity, reminders, assistant, analytics, onboarding, and settings.

**What is visibly broken.** Review search crashes the page with an error boundary. The assistant is not a model call: it is a fixed template over session state, it leaks raw keys like `[SIE:...]` into sentences, it does not render markdown, it mixes Arabic and Latin numerals, and it creates a new empty conversation on every visit. The planner states a reason for a plan change that the calendar does not support. One task carries two different titles. At 390 px there is no horizontal overflow, but the fixed bottom bar covers the task search field and the first task row, and type drops to 11 px in places. On desktop the study subject chips wrap three plus one.

**What exists in the repository but is not deployed.** A Node/Express + tRPC + Drizzle + MySQL server with 13 migrations and about 66 test files. An `server/ai` layer with an orchestrator, providers (deterministic local fallback, OpenRouter, NVIDIA, Gemini video, a gateway), a planning engine, an operational assistant that produces proposals with approve, reject, and expire, teacher content monitoring over public YouTube updates, and textbook retrieval. Routers for orchestration, approvals, integrations, guardian, notes, and diagnostics. No live screen uses any of it. Treat it as prior art: read it, do not assume it runs, and do not inherit its shape by default.

**The client stack today.** React 19, Vite, TypeScript, wouter, Tailwind v4 with Radix, TanStack Query with a tRPC client, framer-motion plus GSAP, three.js with five scenes (hero, study orb, planner flow, curriculum progress, ambient), recharts. Styling is spread across 14 layered CSS files.

**What a rebuild replaces.** The preview worker, the seed snapshot, and the demo credentials. The template assistant. The 14-file CSS pile, in favor of one token system. Internal ids leaking to students. Duplicate task titles and duplicate lesson numbering. Shell-only screens with no engine behind them (routines, books, AI activity, reminders, review search). The five three.js scenes: keep at most one, and gate it on mobile.

**Not verified.** Whether any AI provider key is configured anywhere, and whether the Node backend ever ran against a real database. Do not assume either.

## Section 15 of 16 — How you work

Decide everything that is not listed as out of scope. When this prompt is silent, choose the option that serves the student's next action best, implement it, and log it in `DECISIONS.md` as one line: the decision, the alternative you rejected, and why. Do not stop to ask. Do not leave a decision implicit in the code.

Keep a running `DECISIONS.md` from Phase 1. It is a deliverable, and it is the record that lets someone else review your work without reading every file.

## Section 16 of 16 — Deliverables

- `answers.md`: every interview answer, in order.
- `PLAN.md`: the Phase 1 restatement and assumptions.
- `docs/core.md`: the core architecture, entities, events, decision rules, authority
levels.
- `docs/screens.md`: the derived screen list, each with its decision, states, accent, and
data.
- `DECISIONS.md`: every decision taken without being told.
- `TEST-REPORT.md`: each scenario, expected versus observed, and the acceptance numbers.
- `REVIEW.md`: per screen, the similarity score, the gaps found, the fixes made, and the
evidence screenshots.
- The working product: tokens, components, screens, both themes, all states, GSAP motion,
360 first.
- Seed data that lets every screen render meaningfully on first run, clearly marked as
seed data.

Start with Phase 0. Do not write product code until the interview is answered, the summary is confirmed, and `PLAN.md` exists.
