# StudyFlow Next-Gen — Environment Credentials Status Report (Section 20.3)

**Runtime Environment:** Antigravity Remote Linux VM (`node v22`, Docker `mysql:8.0`)  
**Inspection Method:** Non-revealing presence checks (`env | cut -d= -f1 | sort` and `getCredentialReadinessReport()`) — **no secret values were read or logged**.

---

## 1. Executive Summary

StudyFlow Next-Gen is designed to run **immediately and cleanly at zero external API cost** in Antigravity Remote. All core student study workflows, local authentication, curriculum state tracking, deterministic planning, operational diagnostics, public RSS monitoring, and academic diagram generation operate without any paid API keys.

External generative AI, video understanding, cloud S3 storage, and legacy Manus Forge integrations are **NOT CONFIGURED** in this container's environment and safely defer or fall back to built-in zero-cost alternatives.

---

## 2. What Works Immediately Without External Paid APIs

| Capability | Status in This Environment | Underlying Mechanism (Zero External Cost) |
|---|---|---|
| **MySQL 8 Database Persistence** | **READY (Local Dev/Test)** | Docker container `studyflow-mysql` (`mysql:8.0`) healthy on `127.0.0.1:3306` with `studyflow_dev` and `studyflow_test` (`26+` tables migrated). Classified as `TEMPORARY DEVELOPMENT ONLY` (see [`ANTIGRAVITY_OPERATIONS.md`](./ANTIGRAVITY_OPERATIONS.md)). |
| **Local StudyFlow Auth & Sessions** | **READY** | Username/phone + `scrypt` password hashing + HS256 `app_session_id` cookies via unified `getLocalSessionSecret()` across `env.ts`, `context.ts`, and `sdk.ts` (including `/library-attachments/:id/download`). |
| **7-State Curriculum & Lesson Progress** | **READY** | `not_started`, `in_progress`, `completed`, `blocked`, `awaiting_homework`, `awaiting_exam`, `confirmed_mastery` + Egyptian Baccalaureate / General Secondary catalog (`shared/sie-catalog.ts`, `shared/sie-lesson-state.ts`). |
| **Deterministic Task-Based Planner** | **READY** | Capacity-constrained scheduler (`server/plannerEngine.ts`), exam-first priority scoring, Cairo monthly exam calendar, and curriculum dependency ordering without calling paid LLMs. |
| **Operational Assistant Diagnostics & Approval Proposals** | **READY** | Context-grounded operational diagnostics, blocker reconciliation, and pending approval proposals (`aiApprovalProposals`) without external LLM billing. |
| **YouTube Public Atom RSS Feeds** | **READY** | Outbound polling of `youtube.com/feeds/videos.xml?channel_id=...` for teachers with mapped channel IDs requires **no** `YOUTUBE_API_KEY`. |
| **Official Education RSS & Portal Monitoring** | **READY** | Outbound monitoring of `moe.gov.eg/ar/`, `emis.gov.eg/`, and `cairo.gov.eg/ar/rss` (`server/official-education-monitor.ts`). |
| **Local Dev File Storage** | **READY** | Zero-cost local dev storage fallback without cloud S3/R2 keys (`STUDYFLOW_STORAGE_*`). |
| **Zero-Cost SVG / PNG Academic Diagram Generator** | **READY** | Generates clean study diagrams locally (`inline_svg` / `local_dev` assets) without Manus Forge (`GPT Image 2`). |
| **Authoritative Cairo Time Sync** | **READY** | `GET /api/system/time` anchored to `Africa/Cairo` (`server/network-time.ts`). |

---

## 3. Credential Status Inventory (Actual Container State)

> [!NOTE]
> The default interactive container shell does not globally export `DATABASE_URL`, `APP_SESSION_SECRET`, or `JWT_SECRET`; local dev/CI verification scripts pass `DATABASE_URL` and session secrets per command against `studyflow-mysql`, or you can set them in Antigravity `Settings > Environment`.

| Env Var | Provider / Service | Current Status | Notes |
|---|---|---|---|
| `DATABASE_URL` | Local Docker `studyflow-mysql` (`127.0.0.1:3306`) | **SET per-command / Not in default shell env** | `studyflow-mysql` is running & healthy with `studyflow_dev` and `studyflow_test`. |
| `APP_SESSION_SECRET` | StudyFlow Local HS256 Sessions | **NOT SET in default shell env** | Non-production dev fallback active via `getLocalSessionSecret()`; set explicitly for production. |
| `JWT_SECRET` | Session Fallback & Legacy Cron/OAuth | **NOT SET in default shell env** | Passed explicitly in CI/test verification (`sync-and-verify.sh`). |
| `AI_API_KEY` | OpenRouter / OpenAI-compatible LLM | **NOT CONFIGURED** | Usage-billed; omitted intentionally to avoid unexpected charges. |
| `NVIDIA_API_KEY` | NVIDIA NIM Fallback LLM | **NOT CONFIGURED** | Free developer tier limited/usage-billed. |
| `GEMINI_API_KEY` | Google Gemini Developer API (Video Analysis) | **NOT CONFIGURED** | Rate-limited free tier / usage-billed via Google AI Studio & Google Cloud Billing. |
| `YOUTUBE_API_KEY` | YouTube Data API v3 | **NOT CONFIGURED** | Optional; free 10,000 units/day quota when added. |
| `STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN` / `STUDYFLOW_YOUTUBE_WEBHOOK_SECRET` / `STUDYFLOW_PUBLIC_URL` | YouTube WebSub Push | **NOT CONFIGURED** | Requires a public HTTPS URL; periodic RSS polling handles updates locally. |
| `META_PAGE_ACCESS_TOKEN` / `FACEBOOK_PAGE_ACCESS_TOKEN` | Meta / Facebook Graph API | **NOT CONFIGURED** | Optional teacher Facebook Page monitor disabled. |
| `STUDYFLOW_STORAGE_ENDPOINT`, `STUDYFLOW_STORAGE_BUCKET`, `STUDYFLOW_STORAGE_REGION`, `STUDYFLOW_STORAGE_ACCESS_KEY_ID`, `STUDYFLOW_STORAGE_SECRET_ACCESS_KEY` | S3-Compatible Cloud Storage | **NOT CONFIGURED** | Cloud S3 uploads/presigned downloads disabled; local dev fallback active. |
| `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY` | Legacy Manus Forge (GPT Image 2 / Cron / Storage) | **NOT CONFIGURED (Retired)** | Retired in Antigravity; replaced by zero-cost SVG/PNG diagrams & local storage. |
| `OAUTH_SERVER_URL` | Legacy Manus OAuth | **NOT CONFIGURED (Retired)** | Retired in Antigravity; local auth is active and Vite Manus plugin is gated off. |

---

## 4. Blocked or Deferred Capabilities vs. Zero-Cost Alternatives

| Missing Credential | Blocked / Deferred Capability | Active Zero-Cost Alternative in StudyFlow |
|---|---|---|
| `AI_API_KEY` & `NVIDIA_API_KEY` | Open-ended generative LLM chat replies and LLM-authored study plan prose | Deterministic task-based planner (`plannerEngine.ts`), structured curriculum prioritization, and operational assistant diagnostics / approval proposals |
| `GEMINI_API_KEY` | Automated Gemini Interactions video topic segmentation & timestamp extraction from YouTube lectures | Public YouTube Atom RSS discovery, video title/description matching (`teacher-review-description.ts`), and manual student checkpoint updates |
| `YOUTUBE_API_KEY` | Live YouTube Data API v3 video search (`teachers.research`) & automatic `@handle` channel lookup | Curated teacher channel map + free public YouTube Atom RSS feeds |
| `META_PAGE_ACCESS_TOKEN` / `FACEBOOK_PAGE_ACCESS_TOKEN` | Automated Facebook Page feed polling for teacher announcements | Public YouTube RSS + official MOE/Cairo RSS + manual announcement logging |
| `STUDYFLOW_STORAGE_*` | Cloud S3/R2 durable remote object storage | Local dev file storage fallback & inline SVG/PNG academic diagrams |
| `BUILT_IN_FORGE_API_*` | Legacy Manus Forge `GPT Image 2` raster generation, Manus Heartbeat cron, and Forge storage signing | Zero-cost SVG/PNG academic diagram generator, local dev storage, and local in-app planner/reminders |
| `OAUTH_SERVER_URL` | Legacy Manus OAuth portal sign-in | Local phone/username + `scrypt` password registration and login (`auth.register` / `auth.login`) |

---

## 5. Consumer Subscription Clarification (Important)

> [!IMPORTANT]
> **Google AI Pro (and similar consumer plans such as ChatGPT Plus or Claude Pro) do NOT automatically provide free StudyFlow API billing.**
>
> - StudyFlow's Gemini video integration (`server/teacher-video-analysis.ts`) uses the **Gemini Developer API** (`GEMINI_API_KEY`), which is billed/quota-enforced separately from consumer Google AI Pro subscriptions through **Google AI Studio** and **Google Cloud Billing**.
> - If you create a `GEMINI_API_KEY` without Cloud Billing, only the rate-limited free tier is available; linking billing incurs pay-as-you-go API charges.
> - Keeping `AI_API_KEY`, `NVIDIA_API_KEY`, and `GEMINI_API_KEY` unset (or setting `STUDYFLOW_ALLOW_EXTERNAL_AI=false`) guarantees **$0 external API charges**.
