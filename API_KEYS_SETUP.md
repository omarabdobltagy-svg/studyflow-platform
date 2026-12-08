# StudyFlow Next-Gen — API Keys & Environment Setup Guide (Section 20.1)

This guide covers every backend credential and configuration variable used by StudyFlow Next-Gen in the **Antigravity Remote** runtime.

> [!CAUTION]
> **Security Rules — Never Violate:**
> - **Never paste API keys, database passwords, session secrets, or tokens into chat messages, issues, PRs, or git commits.**
> - **Never commit a real `.env` file.** Keep `.env` untracked locally or configure secrets through Antigravity **`Settings > Environment`**.
> - **Backend-only enforcement:** All credentials listed below are `backend_only` (read exclusively inside `server/`). Never prefix secret keys with `VITE_` or import `server/_core/env.ts` in client code.

---

## 1. How to Configure Secrets in Antigravity

1. Open Antigravity **`Settings > Environment`** for the project/workspace.
2. Add only the environment variables you need (using exact variable names from Section 2).
3. For local development against the temporary Docker MySQL 8 container (`studyflow-mysql`), pass `DATABASE_URL` and session secrets in your untracked `.env` or per-command environment (see [`ANTIGRAVITY_OPERATIONS.md`](./ANTIGRAVITY_OPERATIONS.md)).
4. Verify configuration **presence only** (never print values):

```bash
node -e "for (const k of ['DATABASE_URL','APP_SESSION_SECRET','JWT_SECRET','STUDYFLOW_ALLOW_EXTERNAL_AI','AI_API_KEY','NVIDIA_API_KEY','GEMINI_API_KEY','YOUTUBE_API_KEY','META_PAGE_ACCESS_TOKEN','STUDYFLOW_STORAGE_ENDPOINT','STUDYFLOW_STORAGE_BUCKET','BUILT_IN_FORGE_API_URL','OAUTH_SERVER_URL']) console.log(k, Boolean(process.env[k]?.trim()) ? 'SET' : 'MISSING')"
```

You can also inspect the programmatic readiness report in [`overrides/server/_core/credentialReadiness.ts`](./overrides/server/_core/credentialReadiness.ts) via `getCredentialReadinessReport()`, which inspects `Boolean(process.env[name]?.trim())` and never reads, logs, or returns secret values.

---

## 2. Complete Credential Reference Table

| Provider | Env Var Name | Purpose | Module | Required / Optional | Free Option | Charge Risk | Scope | Antigravity Setup Method | Presence Check Command |
|---|---|---|---|---|---|---|---|---|---|
| **MySQL 8** (`studyflow-mysql` or Managed MySQL) | `DATABASE_URL` | Primary relational DB connection string | Core DB (`server/db.ts`, `drizzle/schema.ts`) | **Required** | Yes — local Docker `mysql:8.0` (`studyflow_dev` / `studyflow_test`) | None locally; managed DB may bill | `backend_only` | `Settings > Environment` or local untracked `.env` | `node -e "console.log(Boolean(process.env.DATABASE_URL?.trim()) ? 'SET' : 'MISSING')"` |
| **StudyFlow Auth** | `APP_SESSION_SECRET` | Signs & verifies HS256 `app_session_id` cookies (`studyflow-local`) | Auth & Sessions (`env.ts`, `context.ts`, `sdk.ts`, `routers.ts`) | **Required in prod** (dev fallback in non-prod) | Yes — `openssl rand -hex 32` | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.APP_SESSION_SECRET?.trim()) ? 'SET' : 'MISSING')"` |
| **StudyFlow Fallback / Legacy OAuth** | `JWT_SECRET` | Fallback for `getLocalSessionSecret()` when `APP_SESSION_SECRET` is empty; legacy Manus OAuth/cron | Session Fallback & Cron (`env.ts`, `sdk.ts`) | **Required in prod if `APP_SESSION_SECRET` unset** | Yes — `openssl rand -hex 32` | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.JWT_SECRET?.trim()) ? 'SET' : 'MISSING')"` |
| **Legacy Owner Migration** | `APP_LOGIN_USERNAME` / `APP_LOGIN_PASSWORD` | One-time migration of former single-owner user row | DB Migration (`scripts/migrate-local-auth.mjs`) | Optional (one-time) | Yes | None | `backend_only` | Local one-time migration env only | `node -e "console.log(Boolean(process.env.APP_LOGIN_USERNAME?.trim()) ? 'SET' : 'MISSING')"` |
| **StudyFlow AI Policy Gate** | `STUDYFLOW_ALLOW_EXTERNAL_AI` | Master switch (`false` disables external LLM calls; default `true`) | AI Policy (`server/_core/env.ts`) | Optional | Yes | Prevents accidental API spend when `false` | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.STUDYFLOW_ALLOW_EXTERNAL_AI?.trim()) ? 'SET' : 'MISSING')"` |
| **OpenRouter / OpenAI-Compatible** | `AI_API_KEY` | Primary LLM for generative planning & assistant chat | Planner & Assistant (`llm.ts`, `llmFallback.ts`) | Optional | Limited `:free` OpenRouter models + local deterministic engine | **Yes — usage-billed** on paid models | `backend_only` | `Settings > Environment` (OpenRouter API Keys) | `node -e "console.log(Boolean(process.env.AI_API_KEY?.trim()) ? 'SET' : 'MISSING')"` |
| **OpenRouter / OpenAI-Compatible** | `AI_API_BASE_URL` | Chat completions API base URL | Planner & Assistant (`env.ts`, `llm.ts`) | Optional (default `https://openrouter.ai/api/v1`) | Yes | None by itself | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.AI_API_BASE_URL?.trim()) ? 'SET' : 'MISSING')"` |
| **OpenRouter / OpenAI-Compatible** | `AI_MODEL` | Primary model ID | Planner & Assistant (`env.ts`, `llm.ts`) | Optional (default `openrouter/auto`) | Yes (free-tier model IDs) | Depends on selected model | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.AI_MODEL?.trim()) ? 'SET' : 'MISSING')"` |
| **NVIDIA NIM** | `NVIDIA_API_KEY` | Secondary fallback LLM when primary lacks key/credits or returns truncated JSON | AI Fallback (`llm.ts`, `llmFallback.ts`) | Optional | Free NVIDIA Developer trial tier (rate/credit-capped) | **Yes** beyond free developer credits | `backend_only` | `Settings > Environment` (NVIDIA NGC / build.nvidia.com) | `node -e "console.log(Boolean(process.env.NVIDIA_API_KEY?.trim()) ? 'SET' : 'MISSING')"` |
| **NVIDIA NIM** | `NVIDIA_API_BASE_URL` | Base URL for NVIDIA NIM endpoint | AI Fallback (`env.ts`, `llm.ts`) | Optional (default `https://integrate.api.nvidia.com/v1`) | Yes | None by itself | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.NVIDIA_API_BASE_URL?.trim()) ? 'SET' : 'MISSING')"` |
| **NVIDIA NIM** | `NVIDIA_MODEL` | Fallback model ID | AI Fallback (`env.ts`, `llm.ts`) | Optional (default `nvidia/nemotron-3-ultra-550b-a55b`) | Yes | Depends on NIM credits | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.NVIDIA_MODEL?.trim()) ? 'SET' : 'MISSING')"` |
| **Google Gemini Developer API** | `GEMINI_API_KEY` | Extracts timestamped curriculum topics & teacher instructions from public YouTube videos | Video Analysis (`teacher-video-analysis.ts`) | Optional | Google AI Studio free tier (strict RPM/TPM limits) | **Yes** when Google Cloud Billing is linked (see Section 3) | `backend_only` | `Settings > Environment` (Google AI Studio API key) | `node -e "console.log(Boolean(process.env.GEMINI_API_KEY?.trim()) ? 'SET' : 'MISSING')"` |
| **Google Gemini Developer API** | `GEMINI_VIDEO_MODEL` | Gemini model ID for Interactions API video analysis | Video Analysis (`teacher-video-analysis.ts`) | Optional (default `gemini-3.8-flash`) | Yes | Depends on tier | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.GEMINI_VIDEO_MODEL?.trim()) ? 'SET' : 'MISSING')"` |
| **YouTube Data API v3** | `YOUTUBE_API_KEY` | Live teacher review search & `@handle` channel ID resolution | Teacher Search & Monitor (`youtube-search.ts`, `teacher-content-monitor.ts`) | Optional | Yes — 10,000 free quota units/day; public Atom RSS needs no key | No (capped at daily quota unless increased) | `backend_only` | `Settings > Environment` (Google Cloud Console API key restricted to YouTube Data API v3) | `node -e "console.log(Boolean(process.env.YOUTUBE_API_KEY?.trim()) ? 'SET' : 'MISSING')"` |
| **YouTube WebSub (PubSubHubbub)** | `STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN` | Hub challenge verification token on `GET /webhooks/youtube` | WebSub (`youtube-websub.ts`, `index.ts`) | Optional | Yes — self-generated random token | None | `backend_only` | `Settings > Environment` (requires HTTPS `STUDYFLOW_PUBLIC_URL`) | `node -e "console.log(Boolean(process.env.STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN?.trim()) ? 'SET' : 'MISSING')"` |
| **YouTube WebSub (PubSubHubbub)** | `STUDYFLOW_YOUTUBE_WEBHOOK_SECRET` | HMAC-SHA1 signature secret (>=24 chars) for `POST /webhooks/youtube` | WebSub (`youtube-websub.ts`, `index.ts`) | Optional | Yes — `openssl rand -hex 24` | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.STUDYFLOW_YOUTUBE_WEBHOOK_SECRET?.trim()) ? 'SET' : 'MISSING')"` |
| **StudyFlow Public Origin** | `STUDYFLOW_PUBLIC_URL` | Public HTTPS origin for WebSub callback URLs (replaces `RAILWAY_PUBLIC_DOMAIN`) | WebSub Sync (`server/_core/index.ts`) | Optional | Yes | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.STUDYFLOW_PUBLIC_URL?.trim()) ? 'SET' : 'MISSING')"` |
| **Meta / Facebook Graph API** | `META_PAGE_ACCESS_TOKEN` (or `FACEBOOK_PAGE_ACCESS_TOKEN`) | Reads teacher public posts from configured Facebook Pages | Teacher FB Monitor (`teacher-content-monitor.ts`) | Optional | Yes (Meta Developer app/page token) | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean((process.env.META_PAGE_ACCESS_TOKEN||process.env.FACEBOOK_PAGE_ACCESS_TOKEN)?.trim()) ? 'SET' : 'MISSING')"` |
| **Meta / Facebook Graph API** | `STUDYFLOW_TEACHER_FACEBOOK_PAGES` / `META_GRAPH_API_VERSION` | JSON map `{"TEACHER_ID":"PAGE_ID"}` & Graph version (default `v27.0`) | Teacher FB Monitor (`teacher-content-monitor.ts`) | Optional | Yes | None | `backend_only` | `Settings > Environment` | `node -e "console.log(Boolean(process.env.STUDYFLOW_TEACHER_FACEBOOK_PAGES?.trim()) ? 'SET' : 'MISSING')"` |
| **S3-Compatible Object Storage** | `STUDYFLOW_STORAGE_ENDPOINT`, `STUDYFLOW_STORAGE_BUCKET`, `STUDYFLOW_STORAGE_REGION`, `STUDYFLOW_STORAGE_ACCESS_KEY_ID`, `STUDYFLOW_STORAGE_SECRET_ACCESS_KEY` (+ optional `STUDYFLOW_STORAGE_URL_STYLE`) | Cloud object storage for PDF/image attachments & image workspace assets (all 5 required together) | Storage (`server/storage.ts`, `storageProxy.ts`) | Optional | Cloud R2/S3 free tiers + local dev disk fallback | **Yes** beyond free cloud tier | `backend_only` | `Settings > Environment` | `node -e "for (const k of ['STUDYFLOW_STORAGE_ENDPOINT','STUDYFLOW_STORAGE_BUCKET','STUDYFLOW_STORAGE_REGION','STUDYFLOW_STORAGE_ACCESS_KEY_ID','STUDYFLOW_STORAGE_SECRET_ACCESS_KEY']) console.log(k, Boolean(process.env[k]?.trim()) ? 'SET' : 'MISSING')"` |
| **Legacy Manus Forge (Retired)** | `BUILT_IN_FORGE_API_URL`, `BUILT_IN_FORGE_API_KEY` | Legacy Manus Forge storage proxy, GPT Image 2 raster gen, Heartbeat cron, Data API | Legacy Forge Adapters (`_core/imageGeneration.ts`, `heartbeat.ts`, etc.) | **Retired / Optional** | No | Legacy platform only | `backend_only` | Leave unset in Antigravity | `node -e "console.log(Boolean(process.env.BUILT_IN_FORGE_API_KEY?.trim()) ? 'SET' : 'MISSING')"` |
| **Legacy Manus OAuth (Retired)** | `OAUTH_SERVER_URL`, `VITE_APP_ID` | Legacy external Manus OAuth & Vite Manus runtime plugin gate | Legacy OAuth (`_core/sdk.ts`, `vite.config.ts`) | **Retired / Optional** | No | Legacy platform only | `backend_only` (`VITE_APP_ID` public) | Leave unset in Antigravity | `node -e "console.log(Boolean(process.env.OAUTH_SERVER_URL?.trim()) ? 'SET' : 'MISSING')"` |

---

## 3. Important Billing Distinction: Consumer AI Subscriptions vs. Developer APIs

- **Google AI Pro / Gemini Advanced (consumer subscription) does NOT include `GEMINI_API_KEY` API quota or billing.**
  - Consumer web plans cover the Gemini web/mobile interface only.
  - StudyFlow's backend video analysis (`server/teacher-video-analysis.ts`) calls `generativelanguage.googleapis.com` using a **Gemini Developer API key** (`GEMINI_API_KEY`) created in Google AI Studio.
  - Unbilled Google AI Studio keys operate on the **free tier** with strict rate limits; linking a Google Cloud Billing account enables **pay-as-you-go** charges per token/video minute.
- **OpenRouter (`AI_API_KEY`) & NVIDIA NIM (`NVIDIA_API_KEY`)**:
  - Consumer subscriptions (e.g., ChatGPT Plus, Claude Pro) do not provide API keys for OpenRouter or NVIDIA NIM.
  - StudyFlow runs cleanly at **$0 external cost** without any of `AI_API_KEY`, `NVIDIA_API_KEY`, or `GEMINI_API_KEY` by using its deterministic planner, operational assistant diagnostics, public YouTube Atom RSS, official education RSS, local dev storage, and zero-cost SVG/PNG academic diagram generator.

---

## 4. Generating Safe Local Secrets

For `APP_SESSION_SECRET`, `JWT_SECRET`, or `STUDYFLOW_YOUTUBE_WEBHOOK_SECRET`, generate cryptographically random values locally in your terminal (without echoing them into shared logs) or inside your password manager before saving them in **`Settings > Environment`**:

```bash
# Example command to generate a 32-byte (64-hex-char) secret locally:
openssl rand -hex 32
```
