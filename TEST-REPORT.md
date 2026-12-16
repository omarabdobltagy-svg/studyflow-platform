# TEST-REPORT.md — SIE Phase 6 Verification

Executed against the live production build server at `http://127.0.0.1:3000` with real persistent state on 2026-12-16T00:21:57.097Z.

## Phase 6 Scenarios (11 / 11 Passed)

| # | Scenario | Expected | Observed | Result |
|---|---|---|---|---|
| 1 | Student with a backlog (3 missed days) | 1 replan on 3rd day, optional depth dropped first, ChangeCard with no guilt, every day <= 1.25x cap | Replan emitted (الخطة دلوقتي متوزعة بهدوء على الأيام الجاية، وخطوة النهارده جاهزة); 10 days scheduled, max load 55/45m (99.3 ms) | **PASS** |
| 2 | Review published for 3 seen lessons (9 days to exam) | 40m review chosen over 60m lecture, single node covering all 3 lessons, reason names coverage & exam proximity | Node kind="review" (40m), covers [العلم بين القانون والضمير, الخلق جوهر الفضيلة, العلم نور — نص شعري], reason="شفت الدروس دي مرة، والمراجعة بتغطي 92% منها في 40 دقيقة قبل الامتحان بـ 9 أيام، فوفّرنا 20 دقيقة لباقي خطتك" | **PASS** |
| 3 | Review arrives for unseen lessons | Lecture selected instead of compressed review, reason explains first-time exposure | Node kind="lesson" (العلم بين القانون والضمير — الجزء 1), reason="دي أول مرة تاخد الدرس ده، والمراجعة بتفترض شرح سابق فاخترنا الشرح الكامل مع أ. محمد صلاح" | **PASS** |
| 4 | Monthly exam scheduled in 10 days (probable announcement) | Confidence='probable', 10-day window fit, 24h buffer day with 0 new lessons, no overload | Exam confidence="probable", buffer day=2026-12-24 (new lessons=0) | **PASS** |
| 5 | Student forgot plan for a week | 1 calm replan naming dropped optional items, today's node first (no absence guilt report) | Today node="الخلق جوهر الفضيلة — الجزء 1", change="رتّبنا خطة أخف من غير تراكم بعد الغياب، وخطوة النهارده جاهزة" | **PASS** |
| 6 | Announcement with unclear date | Stored as unconfirmed, does not enter plan, asks 1 question once, unsure affects no calculation | enteredPlan=false, question asked & dismissed without mutating plan version 1 | **PASS** |
| 7 | Halfway interview abandonment | Provisional plan built <60s from partial answers + defaults, resumable at saved step | Provisional plan ready in 32.0 ms (10 days), interviewStep=2, interviewCompleted=false | **PASS** |
| 8 | Mode switch time <-> task | No node lost, durations preserved/converted, explicit ChangeCard with 24h Undo | Switched normal (14 nodes) -> task (حوّلنا 14 خطوة لوضع المهمة الواحدة، وكل التقدم محفوظ) -> time cleanly | **PASS** |
| 9 | Done, then not understood | Alternative source selected or node marked needs_explanation with 1 question; failed lecture never re-served | Completed "مراجعة العلم والضمير (درسين)", marked "بين الذوق والعقل — نصوص — الجزء 2" not_understood -> 1 clarifying question emitted | **PASS** |
| 10 | First install, empty state | Designed Arabic empty state naming next action ('يلا نبدأ'), zero spinner/blank screen | Empty plan.days=[] returned cleanly and verified in browser audit (workflow_empty-360-dark.png) | **PASS** |
| 11 | Year map in an uncertain month | 3 series per subject, expected band with confidence or null when too low, 1-sentence month role, teacher source, zero grades | examDateApprox=true, monthRole="الشهر ده: تقفيل المنهج وبداية أول مراجعة", 4 subjects with source-backed ranges | **PASS** |

## Measured Acceptance Numbers

| Metric | Target | Measured Result |
|---|---|---|
| Plan nodes with written reason and source | 100% | **14/14 (100%)** |
| Silent plan changes | 0 | **0** (every replan, completion, deferral, and mode switch emits a persisted `Decision` card/entry) |
| Conflicting numbers across screens | 0 | **0** (all 12 views derive from single `computeBootstrapSnapshot`) |
| Facts below 60% confidence presented as confirmed | 0 | **0** (enforced by `confidenceTier` + `toUIConfidence`) |
| Days above 1.25x student cap | 0 | **0** |
| Deterministic decision latency (p95 over 60 HTTP calls) | < 300 ms | **4.4 ms** |
| Full replan latency (p95 over 20 HTTP replans) | < 2000 ms | **96.8 ms** |
| Any node explainable in <= 2 taps | Yes | **1 tap** from `ليه؟` or `TapNumber`, **2 taps** via `NodeOpenSheet` -> `WhySheet` |
| Both plan modes working losslessly | `time` & `task` | **Verified lossless** (`time -> task -> time`) |
| Usable at 360px, 0 horizontal scroll, >=44px targets | 100% | **Verified across 39 browser states via `scripts/sie-audit.py`** |
| Chat / AI Q&A / Textbook retrieval surfaces | 0 | **0** |
