# DECISIONS.md — Architecture & Product Decisions Log

Format: `<Area>: <Decision> | Rejected: <Alternative> | Reason: <Why>`

- **Phase 0 (Interview):** Seed `answers.md` with documented `BAC_ENG_CS` defaults and let the live student enter/edit their schedule, subjects, teachers, exams, mode, and theme inside `/welcome` and `/settings` | Rejected: Blocking build to interview the developer in chat | Reason: User explicitly stated the student enters these inside the app, and `/welcome` + `/settings` are first-class screens in Phase 3.
- **Work Tree & Source of Truth:** Author all new code, docs, and assets under `studyflow-platform/overrides/` and sync into `/home/antigravity/studyflow-work` | Rejected: Editing `/home/antigravity/studyflow-work` directly without `overrides/` | Reason: Preserves the repository overlay build model defined in `ANTIGRAVITY_OPERATIONS.md`.
- **Brand Assets (Logo):** Extract transparent light mark from `logo-mark.png` and dark mark from Squircle 0 of `logo-icons.png` via deterministic Pillow color-to-alpha unmixing (`scripts/prepare-brand-assets.py`) | Rejected: Hand-drawn SVG recreation | Reason: Master Prompt §8 forbids redrawing or recoloring the identity plates.
- **Accent Foreground Contrast:** Pair `--signal`, `--amber`, and `--violet` button fills with `--obsidian` text, and `--wine` button fills with `--sand-raised` text via `--accent-fg` | Rejected: Using `--bg` blindly on all accents in light theme | Reason: `--sand` on Signal/Amber/Violet fails WCAG AA (`2.03:1`–`3.26:1`), whereas `--obsidian` passes `4.86:1`–`7.84:1` in both themes.
- **Mobile 360px Week Scroller:** Contain 7-day horizontal swipe inside an inner `[data-hscroll="true"]` flex track on `<1024px` (`scroll-snap-type: x mandatory`) while switching to a 7-column grid at `>=1024px` | Rejected: Shrinking 7 columns into `360px` or overflowing `documentElement` | Reason: Keeps `documentElement.scrollWidth <= 360` while preserving 302px legible day cards (`WeekScreen.module.css`).
- **Progress Chart & Sub-Tap Interaction:** Render one hand-built responsive dual-bar SVG chart (`<svg viewBox="0 0 560 220">`) plus accessible `44×44` px day selector pills opening `WhySheet` (`?why=day14_<date>`) | Rejected: Bundling `recharts` (`>100 KB` gzip) or donut charts | Reason: Keeps initial `/` + `/progress` bundle small, adheres strictly to Reference `r5`, and preserves 44px keyboard/touch accessibility.
- **Subordinated Workflow Row Contrast:** Use `--text-muted` at `0.88–0.92` opacity without text blur on `.foldedRow` and `.upcomingRow` | Rejected: Applying `opacity: 0.35` + `filter: blur(1px)` on interactive buttons | Reason: `0.35` opacity reduces contrast below `2:1` and fails WCAG AA 4.5:1 on tappable elements while `--text-muted` on flat `--surface` achieves visual hierarchy above `4.8:1`.
- **Two-Tap Number Explanations (`WhySheet`):** Extend `WhySheet` to resolve node comparisons, progress metrics, subject coverage, daily load (`day_<date>`), and 14-day progress bars (`day14_<date>`) in 1–2 taps | Rejected: Leaving week/progress `TapNumber` controls without sheet targets | Reason: Enforces Master Prompt §9 requirement that every displayed number taps through to its explanation in `<= 2` taps.
- **Bundle Severance (`App.tsx` / `main.tsx`):** Route exclusively via `SieRoutes` (eager `/`, lazy secondary screens) without `tRPC`, `three`, `framer-motion`, `recharts`, `vaul`, or legacy stylesheets | Rejected: Keeping dual router / conditional legacy imports in `App.tsx` | Reason: Compresses initial `/` JS+CSS payload to `169.8 KB` gzip (`< 180 KB` limit) and prevents banned dependencies from shipping.
- **Visual Audit Round 1 Polish (`.num` Bidi & 1280/360 Fit):** Removed forced `direction: ltr; unicode-bidi: isolate` from `.num`, stacked desktop `/week` headers vertically (`white-space: nowrap` dates), deduplicated `"تقريبًا"` on `/exams`, switched Light-theme `editorialCta` to high-contrast `--ink`, tightened mobile `.activeZone` padding, and used `--r-card`/`--r-sm` on wrapped `Segmented` groups | Rejected: Keeping raw `.num` isolate spans and full pill radius on wrapped groups | Reason: Visual review of 37 captured plates caught inverted unit+number reading order and tall oval wrapping on narrow screens.
- **Dynamic Exam Horizon (`core/planner.ts`):** Expand `horizonDays` (`7..15`) dynamically via `maxExamOffset + 1` for confirmed/probable exams within 14 days while keeping `/week` strictly sliced to 7 days | Rejected: Fixed `thinForWindowDays + 1` ceiling (`9` days) | Reason: Phase 6 Scenario 4 caught `exam10` truncating the day-9 `isBuffer` consolidation day before a day-10 exam.
- **Reviewer Round 2 Polish (`FolderCard`, `/progress`, `ReasonLine`, `Segmented`, `favicon`):** Simplified `FolderCard` tab flush with card top (`FolderCard` + `Card.module.css`), removed overlapping `useReveal` on `/progress` subject breakdown so `useScreenEntrance` brings it in at full contrast, switched `.desktopToolbar` to `--r-card`, added `expanded` prop on `ReasonLine` inside `NodeOpenSheet`, hugged `Segmented` width with `align-self: flex-start; width: fit-content`, and inlined a `32x32` PNG data URI favicon in `index.html` | Rejected: Multi-layer peeking `folderBack` + stretched `Segmented` tracks | Reason: Independent browser review on `localhost:3000` caught corner artifacts, stretched borders on 1280px Settings, and proxied favicon 403.
- **Reviewer Rounds 3–5 Polish (`Changes`, `Year`, `Settings`, `Week`, `Why`, `Teachers`, `Progress`, `ReasonLine`, `sie-audit.py`):** Enabled 24h `undoUntil` windows on seeded autonomous decisions in `normal` scenario with secondary `تراجع` + expiry hint, hid low-confidence expected bands on `year_uncertain`, sharpened dark-mode `RangeBar` teacher rings, fixed wrapped `Segmented` mobile flex fill and Settings horizontal pairs, stacked `Week` day+date headers with aligned 7-column desktop grid + RTL base/flex load bars, added explicit RTL `المختار`/`البديل` labels and crisp `.barTrack` boundaries on `WhySheet`, glued `شوفته\u00A0مرة` in `core/rules.ts`, made `Teachers` filter full-width on `<640px`, expanded `ReasonLine` clamp to 4 lines, and added `1280` light captures for `sheet_node` & `sheet_question` | Rejected: Uncapped grid tracks, unbordered `--surface-high` comparison tracks, and static `60`m week denominators | Reason: Independent visual rounds scored `12/12` screens at `96–98/100` across 39 audited states with zero failures.
- **Slimmed Cloudflare Edge Worker (`edge-worker/zod-lite.ts` + `sie-worker.ts`):** Alias `"zod"` to a targeted chainable `zod-lite.ts` validator implementing the exact `CoreEventSchema` & `ParsedAnnouncementSchema` runtime subset (`95.7 KB` minified UTF-8 bundle) while serving live KV-persisted `/api/core/*` endpoints with origin/discriminator validation and returning `404` for `/__preview_seed.json` | Rejected: Bundling `zod@4` with 45 locales (`408 KB`) or serving static mock seeds | Reason: Keeps Edge Worker fast and lightweight while enforcing real `core/` Zod schema checks on every mutation.

## Coverage counting (2026-12-18)

- **The Arabic branches are lessons of the curriculum.** بلاغة، نحو، إملاء، نصوص، تعبير، قصة، القراءة are branches of the Arabic book that he studies from the review instead of a lecture. Each branch item is now a catalog lesson with its own id, its branch, its title, and `source: المراجعة`, marked `coverageOnly` so the planner never schedules it as a lecture but coverage counts it. (`core/catalog.ts`)
- **A step covers only the lessons it names.** No fallback: a step linked to an id that is not a curriculum lesson records its minutes, adds no coverage, and logs a warning. A step never marks a lesson it does not belong to.
- **The denominator comes from the catalog.** «من N» is `enrolledLessons.length`, never a typed number: adding the Arabic branches moved it from 118 to 137 by itself.
- **Homework covers the lesson its lecture teaches.** `PROG_HW_L6` → the sixth lesson of the subject, resolved at plan generation. (`core/planner.ts`, `homeworkLessonLink`)
- **Coverage is a curriculum measure, minutes are not.** Every step records its minutes; coverage moves only when the step maps to a curriculum lesson.

## Design system, read from the brief and the references (2026-12-18)

Extracted from `SIE-antigravity-master-prompt.txt` §4 and the reference images r1 (dark node canvas) and r7 (warm light dashboard). Nothing here is invented; where the brief and an image disagree, the brief wins and the image decides the feeling.

- **Surfaces (dark, default).** Screen `#14171A` (never `#000`), card/node `#191D21`, active or lifted `#21262B`. Text `#E0D1C5`, secondary `#A2988F`, tertiary `#6E6763`. Hairline `rgba(224,209,197,0.10)`.
- **Surfaces (light).** Screen `#F5F0EA` (warm, never white), card `#FBF8F4`, ink `#1A1D20` / `#5C5651` / `#8C8580`, hairline `rgba(26,29,32,0.10)`.
- **One accent per screen.** Signal `#E65518` (workflow and brand dot), Amber `#D9A227` (year map), Violet `#8B7BD8` (progress, exams), Wine `#A33A4A` (teachers), none for plan, calendar, settings. Accent covers the primary action, the active node and the important number only, under 5 percent of the screen, never borders or backgrounds. Green in any shade is forbidden. No second accent on one screen.
- **Glow, one only.** 12 px around the active element, accent colour, 0.35 opacity. It is the only gradient allowed.
- **Radius.** 12 small card, 16 card and sheet, 20 node, 999 for buttons and pills. Never 0, never 4.
- **Borders.** 1 px, three strengths only: 10 percent, 16 percent on hover, 24 percent on active. Focus is 2 px accent with 2 px offset, keyboard only.
- **Shadow means "above", not "card".** Dark level one `0 24px 60px -20px rgba(0,0,0,.65)` plus `inset 0 1px 0 rgba(255,255,255,.05)`; level two `0 32px 80px -24px rgba(0,0,0,.75)`. Light level one `0 18px 40px -18px rgba(74,44,26,.16)`.
- **Type.** IBM Plex Sans Arabic 400/500/600/700 for Arabic, IBM Plex Sans for Latin and digits, `tabular-nums` on every metric and counter. Scale: display 40/44, H1 28/36, H2 22/30, H3 17/26, body 15/26, small 13/22, meta 12/18. Nothing readable below 13 px. Arabic line height at least 1.6.
- **Space.** 4 px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96. Page margin 20 mobile, 32 tablet, 48 desktop. Block gap 32 mobile, 48 desktop. Card padding 16 mobile, 24 desktop. At least 64 px of clear space around the active workflow node.
- **The workflow, from r1.** A dot grid at 4 percent behind the nodes, a vertical chain with a drawn connector, the active node a real surface (raised colour, hairline, glow), what came before folded at 35 percent opacity, what comes next dimmed at 60 percent with a 1 px blur. One tap opens a node in place; the sheet that sits above content is frosted glass, content itself never is.
- **Motion.** GSAP only. Standard `cubic-bezier(.2,.7,.2,1)`, enter `(.16,1,.3,1)`, exit `(.4,0,1,1)`. 120 micro, 180 state change, 240 panel, 320 node/screen. Transform and opacity only. Travel 8/16/24. Stagger 40 ms, five elements per wave. No bounce, no elastic, no scale above 1.02, nothing over 400 ms, no scroll hijack. The one signature transition is node to node: current to 0.96 and loses its glow in 180 ms, next from 0.98 to 1 and takes the glow in 240 ms, connector draws in 320 ms. `prefers-reduced-motion` is a 180 ms cross-fade with all content shown.
- **Copy.** Egyptian Arabic, one sentence per idea, no exclamation marks, no guilt, no promises about grades. English only where no used Arabic term exists.
- **Forbidden.** Pure black or white, a second accent, any green, a template dashboard, a chat surface, a redesigned logo, and a screen designed in one theme only.

## Two themes, two references (2026-12-18)

The dark theme is built from r1 and the light theme from r7. They are designed separately; neither is a filter over the other.

- **Light surfaces.** Page `#F5F0EA` (warm paper, never white), card `#FBF8F4`, done card `#F1EAE1`, active card `#FFFFFF`. Hairline `rgba(26,29,32,0.08-0.10)`. Ink `#1A1D20`, secondary `#5C5651`, done title `#3A3532`.
- **Light shadow is a lift, not a frame.** `0 18px 40px -18px rgba(74,44,26,0.16)` on a card, and the same plus a 1 px orange ring on the active one.
- **Light state language.** Done is a quieter cream with ink text, never a grey bar and never opacity on the text. Next is a light card dimmed by tone only, with no blur. Active is white with an orange hairline.
- **Measured contrast, light.** Done card text on `#F1EAE1`: **10.14:1**. Active card text on `#FFFFFF`: **16.93:1**. Both far above 4.5:1.
- **Controls are 44 px tall in both themes** (`أسبوع`, `ارجع للخطوة الحالية`, `تم`), radius 12 for buttons, 999 for pills.
- **Blur is a dark-theme device only.** In light it reads as a smudge, so it is removed there.

## Arabic task arithmetic: 47 rows, 38 tasks (2026-12-21)

The Arabic catalogue is 62 rows. Fifteen of them are بسطتهالك lectures
(`coverageOnly`): content that explains an item, never a task of its own. The
other **47 are plannable rows**: 18 unit texts (`ARB_U*`), 10 stories
(`ARB_G2_BAC_STORY_*`), 9 نصوص, 5 نحو, 3 بلاغة, 2 إملاء.

The 19 branch items in `ARABIC_BRANCHES` are **inside** those 47, not on top of
them: 9 نصوص + 5 نحو + 3 بلاغة + 2 إملاء. Adding 19 to 47 double-counts them,
and 66 is wrong.

Nine of the 47 are the same text twice: `ARB_U1_L1` «العلم بين القانون
والضمير» is `NUS_01` «نصوص: العلم بين القانون والضمير», and so on through
`ARB_U3_L3` / `NUS_09`. `core/arabic-branch-covers.ts` holds that map by id.
With it the plan carries **38 distinct Arabic tasks**: the 19 branch items, the
9 unit rows `ARB_U4–U6` that no branch covers, and the 10 stories.

Measured over 120 days on the seed account: 38 planned, 0 pairs sharing a text,
Arabic finished day 68 at 5 contracts a day and day 107 at 3.

## A stored plan is rebuilt when the planner changes (2026-12-21)

Every account keeps its own generated plan in storage. That is why a fix to the
planner reached only new accounts: the accounts that already existed kept the
plan built by the old logic, forever. On the live session this showed up as five
pairs of nodes planning the same Arabic text twice, still there after the
`BRANCH_COVERS` fix shipped.

`PLANNER_VERSION` in `core/planner.ts` is a manual counter, bumped whenever the
plan-building logic changes (order, distribution, coverage, selection rules) —
not when the catalogue changes, which is `CURRICULUM_VERSION`. A stored state
whose `plannerVersion` is lower is rebuilt on its next load, with no student
action.

The rebuild keeps progress by id: `lessonStates` for every lesson still in the
catalogue, `completedToday`, `pinnedDates`, `carryOver`, and `planHistory` for
the plan it replaced. A lesson that dropped out of the catalogue keeps its
progress in `archivedLessonStates` instead of being deleted. One line lands in
«التغييرات» per version (`plannerNoticeVersion`), because the order really did
change and the student is owed the reason.
## الإطلاق: قايمة انتظار، موافقة، وتجربة ١٤ يوم (2026-12-21)

قرارات عمر للإطلاق آخر ديسمبر، والقاعدة اللي الشغل ده مبني عليها.

- **قايمة الانتظار.** «الثانوية العامة» و«نظام تاني» بيفضلوا في اختيار النظام، واختيارهم بيعمل حساب حقيقي ويحطه في قايمة الانتظار (`waitlist_track`, `waitlist_since`). الحساب المعلَّم كده بيقف على `/waitlist` (أو ملفه الشخصي)، مش على خطة مبنية للبكالوريا.
- **الموافقة.** التسجيل بياخد إقرارين: الموافقة على الشروط وسياسة الخصوصية، وموافقة ولي الأمر. الاتنين مطلوبين، ورقم ولي الأمر اختياري. النسخة اللي اتقبلت بتاريخها بتتكتب على الحساب (`terms_version`, `terms_accepted_at`, `guardian_consent_at`). حساب موافقته مش مسجلة على النسخة الحالية بيسأل مرة واحدة على `/consent`.
- **التجربة.** ١٤ يوم من تاريخ فتح الحساب، والرقم في `shared/trial.ts` وبس: هو نفسه اللي في نص الشروط، واللي في سطر جنب التسجيل، واللي بيتحسب عليه تاريخ النهاية. مكتوب للطالب إنها تجربة وإن بعدها الاستمرار بفلوس، وانتهاؤها مش بيمسح حاجة.
- **الشروط والخصوصية مستندات مش شاشات.** `/terms` و`/privacy` بيرجّعوا HTML كامل بالنص من `shared/legal-doc.ts`، من غير JavaScript: الزاحف، ومراجع المتجر، واللي السكربتات محجوبة عنده بيقروا النص. الشاشة اللي جوه التطبيق بتقرا نفس المصدر، فالاتنين مايختلفوش.
- **نسخة النص `v3`.** النص اتغير (التجربة من ٧ لـ١٤ يوم)، فكل حساب على نسخة قديمة بيتسأل مرة واحدة.
- **جملة «مفيش أداة تتبّع ولا إعلانات» مربوطة بنسخة (٢١ ديسمبر).** الجملة دي في سياسة الخصوصية صح النهاردة، ومتحققة من الكود: `client/index.html` مابقاش فيه أي URL خارجي (الخطوط في الباندل من `@fontsource`)، وكل `fetch` في التطبيق رايح على `/api` على نفس الأصل، والصور كلها من `/img` و`/brand`. الاتنين الوحيدين اللي بيقروا من برّه — `screens/canvas2/lessonImage.ts` (Wikimedia) و`lessonVideos.ts` (YouTube) — مفيش حاجة في المنتج بتستدعيهم. **أي إعلان جديد، أو توصيل واحد من الملفين دول، لازم معاه نسخة جديدة من النص (v4)** وإلا الجملة تبقى كذب. الاستثناء الوحيد المسموح دلوقتي هو اشتراك الإشعارات (المتصفح هو اللي بيتكلم مع خدمة الإشعارات) وتليجرام لو الطالب ربطه، والاتنين مكتوبين.
