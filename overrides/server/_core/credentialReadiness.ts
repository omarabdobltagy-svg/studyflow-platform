import { ENV, getLocalSessionSecret } from "./env";

export type CredentialScope = "backend_only";

export type CredentialRequirementLevel =
  | "required"
  | "required_in_production"
  | "optional"
  | "retired";

export type CredentialReadinessItem = {
  envVar: string;
  provider: string;
  purpose: string;
  module: string;
  required: boolean;
  requirementLevel: CredentialRequirementLevel;
  configured: boolean;
  hasDefaultValue: boolean;
  effectiveConfigured: boolean;
  isSensitiveSecret: boolean;
  freeOptionExists: boolean;
  mayGenerateCharges: boolean;
  scope: CredentialScope;
  antigravityMethod: string;
  verifyCommand: string;
  blockedWhenMissing: string;
  zeroCostAlternative: string;
  notes?: string;
};

export type CredentialCapabilityStatus = {
  id: string;
  label: string;
  status: "ready" | "ready_zero_cost_fallback" | "not_configured" | "retired";
  missingEnvVars: string[];
  summary: string;
};

export type CredentialReadinessReport = {
  runtime: "antigravity_remote";
  checkedAt: string;
  nodeEnv: string;
  allowExternalAi: boolean;
  items: CredentialReadinessItem[];
  capabilities: CredentialCapabilityStatus[];
  summary: {
    total: number;
    configuredCount: number;
    missingCount: number;
    requiredMissing: string[];
  };
};

type CredentialSpec = {
  envVar: string;
  provider: string;
  purpose: string;
  module: string;
  requirementLevel: CredentialRequirementLevel;
  isRequiredNow?: () => boolean;
  hasDefaultValue?: boolean;
  effectiveConfigured?: () => boolean;
  isSensitiveSecret: boolean;
  freeOptionExists: boolean;
  mayGenerateCharges: boolean;
  antigravityMethod: string;
  blockedWhenMissing: string;
  zeroCostAlternative: string;
  notes?: string;
};

/**
 * Inspects presence ONLY (`Boolean(process.env[name]?.trim())`).
 * Never reads, stores, hashes, logs, or returns any secret value.
 */
function hasConfiguredEnv(envVar: string): boolean {
  const value = process.env[envVar];
  return typeof value === "string" && value.trim().length > 0;
}

function makeVerifyCommand(envVar: string): string {
  return `node -e "console.log(Boolean(process.env.${envVar}?.trim()) ? 'SET' : 'MISSING')"`;
}

const ANTIGRAVITY_ENV_METHOD =
  "Configure in Antigravity Settings > Environment (or local untracked .env for dev); never paste secrets into chat or git commits.";

const CREDENTIAL_SPECS: readonly CredentialSpec[] = [
  {
    envVar: "DATABASE_URL",
    provider: "MySQL 8 (Local Docker studyflow-mysql or Managed MySQL)",
    purpose: "Primary relational persistence for users, curriculum progress, tasks, plans, AI logs, and attachments metadata.",
    module: "Core Database Persistence (server/db.ts, drizzle/schema.ts)",
    requirementLevel: "required",
    isRequiredNow: () => true,
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod:
      "Set in Antigravity Settings > Environment or local dev command env pointing to studyflow-mysql (studyflow_dev / studyflow_test).",
    blockedWhenMissing:
      "All database-backed routes, local auth, tasks, plans, and DB Vitest integration tests cannot connect.",
    zeroCostAlternative:
      "Local Docker MySQL 8 container (`studyflow-mysql` on 127.0.0.1:3306 with `studyflow_dev` & `studyflow_test`) — zero cost, temporary development persistence.",
  },
  {
    envVar: "APP_SESSION_SECRET",
    provider: "StudyFlow Local Auth (HS256 Session Signing)",
    purpose: "Signs and verifies StudyFlow local `app_session_id` HttpOnly session cookies.",
    module: "Local Auth & Sessions (server/_core/env.ts, context.ts, sdk.ts, routers.ts)",
    requirementLevel: "required_in_production",
    isRequiredNow: () => process.env.NODE_ENV === "production" && !hasConfiguredEnv("JWT_SECRET"),
    hasDefaultValue: true,
    effectiveConfigured: () => Boolean(getLocalSessionSecret()),
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Production session signing/verification fails when both APP_SESSION_SECRET and JWT_SECRET are unset.",
    zeroCostAlternative:
      "Generate a free local random secret (`openssl rand -hex 32`); non-production environments fall back via `getLocalSessionSecret()`.",
  },
  {
    envVar: "JWT_SECRET",
    provider: "StudyFlow Session Fallback & Legacy OAuth/Cron JWT",
    purpose: "Fallback local session secret when APP_SESSION_SECRET is unset; primary secret for legacy Manus OAuth/cron JWT verification.",
    module: "Session Auth Fallback & Legacy Cron (server/_core/env.ts, sdk.ts)",
    requirementLevel: "required_in_production",
    isRequiredNow: () => process.env.NODE_ENV === "production" && !hasConfiguredEnv("APP_SESSION_SECRET"),
    hasDefaultValue: true,
    effectiveConfigured: () => Boolean(getLocalSessionSecret()),
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Legacy Manus OAuth/cron JWT verification returns null; local session fallback to JWT_SECRET is unavailable.",
    zeroCostAlternative:
      "Use APP_SESSION_SECRET for local StudyFlow auth; in non-prod `getLocalSessionSecret()` uses the dev fallback secret.",
  },
  {
    envVar: "STUDYFLOW_ALLOW_EXTERNAL_AI",
    provider: "StudyFlow Runtime Policy Guard",
    purpose: "Master toggle (`true` by default; `false` disables outbound paid LLM calls and forces deterministic local mode).",
    module: "AI Policy Gate (server/_core/env.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `true` when omitted.",
    zeroCostAlternative: "Set to `false` to enforce strict zero-cost offline deterministic operation.",
  },
  {
    envVar: "AI_API_KEY",
    provider: "OpenRouter / OpenAI-compatible LLM API",
    purpose: "Primary LLM provider for generative study planning and open-ended academic assistant chat.",
    module: "Smart Planner & Academic Assistant (server/_core/llm.ts, llmFallback.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Paid/external primary LLM planning & generative chat responses are deferred (switches to NVIDIA if configured, or deterministic fallback).",
    zeroCostAlternative:
      "Deterministic task-based planner engine (`plannerEngine.ts`), operational diagnostics & approval proposals, and optional free-tier OpenRouter models.",
  },
  {
    envVar: "AI_API_BASE_URL",
    provider: "OpenRouter / OpenAI-compatible LLM API",
    purpose: "Base URL for primary OpenAI-compatible chat completions endpoint.",
    module: "Smart Planner & Academic Assistant (server/_core/env.ts, llm.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `https://openrouter.ai/api/v1`.",
    zeroCostAlternative: "Built-in default (`https://openrouter.ai/api/v1`) or local OpenAI-compatible runtime URL.",
  },
  {
    envVar: "AI_MODEL",
    provider: "OpenRouter / OpenAI-compatible LLM API",
    purpose: "Model identifier sent to the primary LLM provider.",
    module: "Smart Planner & Academic Assistant (server/_core/env.ts, llm.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `openrouter/auto`.",
    zeroCostAlternative: "Built-in default (`openrouter/auto`) or deterministic local engine without an API key.",
  },
  {
    envVar: "NVIDIA_API_KEY",
    provider: "NVIDIA NIM (integrate.api.nvidia.com)",
    purpose: "Secondary fallback LLM provider used when primary provider lacks credits/key or returns empty/truncated output.",
    module: "AI Fallback Engine (server/_core/llm.ts, llmFallback.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "NVIDIA NIM fallback LLM path is inactive when primary AI_API_KEY is missing or exhausted.",
    zeroCostAlternative:
      "Free NVIDIA developer trial tier (rate/credit-limited) or StudyFlow's zero-cost deterministic planner & diagnostic engine.",
  },
  {
    envVar: "NVIDIA_API_BASE_URL",
    provider: "NVIDIA NIM",
    purpose: "Base URL for NVIDIA NIM OpenAI-compatible endpoint.",
    module: "AI Fallback Engine (server/_core/env.ts, llm.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `https://integrate.api.nvidia.com/v1`.",
    zeroCostAlternative: "Built-in default (`https://integrate.api.nvidia.com/v1`).",
  },
  {
    envVar: "NVIDIA_MODEL",
    provider: "NVIDIA NIM",
    purpose: "Model identifier for NVIDIA NIM fallback completions.",
    module: "AI Fallback Engine (server/_core/env.ts, llm.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `nvidia/nemotron-3-ultra-550b-a55b`.",
    zeroCostAlternative: "Built-in default (`nvidia/nemotron-3-ultra-550b-a55b`).",
  },
  {
    envVar: "GEMINI_API_KEY",
    provider: "Google Gemini Developer API (Google AI Studio / Cloud Billing)",
    purpose: "Analyzes public teacher YouTube videos via Gemini Interactions API into timestamped curriculum topics & teacher instructions.",
    module: "Teacher Video Understanding (server/teacher-video-analysis.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Automated Gemini video topic extraction and timestamped lecture breakdown are paused (`isTeacherVideoAnalysisConfigured() === false`).",
    zeroCostAlternative:
      "Public YouTube Atom RSS video discovery, teacher title/description review matching (`teacher-review-description.ts`), and manual checkpoint logging work at zero cost.",
    notes:
      "Consumer Google AI Pro subscriptions do NOT automatically include free StudyFlow Gemini API billing; API calls require a Google AI Studio key (rate-limited free tier) or billed Google Cloud project.",
  },
  {
    envVar: "GEMINI_VIDEO_MODEL",
    provider: "Google Gemini Developer API",
    purpose: "Gemini model identifier used for teacher video analysis.",
    module: "Teacher Video Understanding (server/teacher-video-analysis.ts)",
    requirementLevel: "optional",
    hasDefaultValue: true,
    effectiveConfigured: () => true,
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Not blocked; defaults to `gemini-3.8-flash`.",
    zeroCostAlternative: "Built-in default (`gemini-3.8-flash`).",
  },
  {
    envVar: "YOUTUBE_API_KEY",
    provider: "Google YouTube Data API v3",
    purpose: "Searches YouTube teacher review videos and resolves unmapped YouTube handles/channels.",
    module: "Teacher Search & Monitoring (server/youtube-search.ts, teacher-content-monitor.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Live YouTube Data API search (`searchYoutubeVideos`) and automatic `@handle` resolution for teachers without mapped channel IDs are unavailable.",
    zeroCostAlternative:
      "Public YouTube Atom RSS feeds (`youtube.com/feeds/videos.xml?channel_id=...`) and curated `YOUTUBE_CHANNEL_IDS` map work completely free without any API key.",
  },
  {
    envVar: "STUDYFLOW_YOUTUBE_WEBHOOK_VERIFY_TOKEN",
    provider: "YouTube WebSub (PubSubHubbub)",
    purpose: "Verifies hub challenge callbacks on `GET /webhooks/youtube`.",
    module: "Teacher Real-Time Push (server/youtube-websub.ts, _core/index.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Real-time YouTube WebSub push subscriptions are skipped; falls back automatically to periodic RSS polling.",
    zeroCostAlternative:
      "Periodic YouTube Atom RSS polling works at zero cost and requires no public HTTPS callback.",
  },
  {
    envVar: "STUDYFLOW_YOUTUBE_WEBHOOK_SECRET",
    provider: "YouTube WebSub (PubSubHubbub)",
    purpose: "HMAC-SHA1 signing secret (>= 24 characters) validating `x-hub-signature` on `POST /webhooks/youtube`.",
    module: "Teacher Real-Time Push (server/youtube-websub.ts, _core/index.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Real-time WebSub push callbacks remain disabled until a >=24 char secret and HTTPS `STUDYFLOW_PUBLIC_URL` are configured.",
    zeroCostAlternative:
      "Periodic YouTube Atom RSS polling works at zero cost without webhook registration.",
  },
  {
    envVar: "STUDYFLOW_PUBLIC_URL",
    provider: "StudyFlow Public HTTPS Origin",
    purpose: "Public HTTPS base URL for YouTube WebSub callback URLs (replaces retired `RAILWAY_PUBLIC_DOMAIN`).",
    module: "Teacher Real-Time Push (server/_core/index.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Outbound WebSub callback registration is disabled (local/private Antigravity sessions cannot receive public hub callbacks).",
    zeroCostAlternative: "Periodic YouTube Atom RSS polling and MOE/Cairo RSS polling operate outbound without a public callback.",
  },
  {
    envVar: "META_PAGE_ACCESS_TOKEN",
    provider: "Meta / Facebook Graph API",
    purpose: "Reads public teacher announcement feeds from configured Facebook Pages (`STUDYFLOW_TEACHER_FACEBOOK_PAGES`).",
    module: "Teacher Facebook Pages Monitor (server/teacher-content-monitor.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Facebook Page feed polling is skipped (unless `FACEBOOK_PAGE_ACCESS_TOKEN` alias is set).",
    zeroCostAlternative:
      "YouTube public Atom RSS, official education RSS (`moe.gov.eg`, `emis.gov.eg`, `cairo.gov.eg/ar/rss`), and manual teacher updates work free.",
  },
  {
    envVar: "FACEBOOK_PAGE_ACCESS_TOKEN",
    provider: "Meta / Facebook Graph API (Legacy Alias)",
    purpose: "Fallback alias for `META_PAGE_ACCESS_TOKEN` used by Facebook Page feed monitor.",
    module: "Teacher Facebook Pages Monitor (server/teacher-content-monitor.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Facebook Page feed polling is skipped unless `META_PAGE_ACCESS_TOKEN` is set.",
    zeroCostAlternative: "Use YouTube public Atom RSS and official education RSS feeds at zero cost.",
  },
  {
    envVar: "STUDYFLOW_STORAGE_ENDPOINT",
    provider: "S3-Compatible Object Storage (Cloudflare R2 / AWS S3 / MinIO HTTPS)",
    purpose: "HTTPS endpoint for cloud storage of PDF/image library attachments and image workspace assets.",
    module: "Library Attachments & Storage (server/storage.ts, _core/storageProxy.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing:
      "Cloud S3 attachment upload/presigned download is disabled (all 5 `STUDYFLOW_STORAGE_*` vars are required together for S3 mode).",
    zeroCostAlternative:
      "Local dev file storage fallback and zero-cost SVG/PNG academic diagram generation (`inline_svg` / `local_dev`) require zero cloud credentials.",
  },
  {
    envVar: "STUDYFLOW_STORAGE_BUCKET",
    provider: "S3-Compatible Object Storage",
    purpose: "Bucket name for StudyFlow attachments and image assets.",
    module: "Library Attachments & Storage (server/storage.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Cloud S3 storage cannot target a bucket.",
    zeroCostAlternative: "Local dev disk fallback and zero-cost SVG/PNG diagram generator.",
  },
  {
    envVar: "STUDYFLOW_STORAGE_REGION",
    provider: "S3-Compatible Object Storage",
    purpose: "S3 region identifier (e.g. `auto` for R2 or `us-east-1`), required alongside the other 4 `STUDYFLOW_STORAGE_*` variables.",
    module: "Library Attachments & Storage (server/storage.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: false,
    freeOptionExists: true,
    mayGenerateCharges: false,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Cloud S3 client refuses partial S3 configuration without region.",
    zeroCostAlternative: "Local dev disk fallback and zero-cost SVG/PNG diagram generator.",
  },
  {
    envVar: "STUDYFLOW_STORAGE_ACCESS_KEY_ID",
    provider: "S3-Compatible Object Storage",
    purpose: "Access key ID for S3-compatible object storage.",
    module: "Library Attachments & Storage (server/storage.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Authenticated cloud S3 uploads/downloads are unavailable.",
    zeroCostAlternative: "Local dev disk fallback and zero-cost SVG/PNG diagram generator.",
  },
  {
    envVar: "STUDYFLOW_STORAGE_SECRET_ACCESS_KEY",
    provider: "S3-Compatible Object Storage",
    purpose: "Secret access key for S3-compatible object storage.",
    module: "Library Attachments & Storage (server/storage.ts)",
    requirementLevel: "optional",
    isSensitiveSecret: true,
    freeOptionExists: true,
    mayGenerateCharges: true,
    antigravityMethod: ANTIGRAVITY_ENV_METHOD,
    blockedWhenMissing: "Authenticated cloud S3 uploads/downloads are unavailable.",
    zeroCostAlternative: "Local dev disk fallback and zero-cost SVG/PNG diagram generator.",
  },
  {
    envVar: "BUILT_IN_FORGE_API_URL",
    provider: "Legacy Manus Forge Platform (Retired for Antigravity)",
    purpose: "Legacy Manus Forge endpoint for raster image generation, Forge storage proxy, Heartbeat cron, Data API, Whisper, and Maps.",
    module: "Legacy Manus/Forge Adapters (server/_core/imageGeneration.ts, heartbeat.ts, storage.ts, notification.ts, dataApi.ts, voiceTranscription.ts, map.ts)",
    requirementLevel: "retired",
    isSensitiveSecret: false,
    freeOptionExists: false,
    mayGenerateCharges: false,
    antigravityMethod: "Not needed in Antigravity; leave unset unless migrating legacy Manus Forge workflows.",
    blockedWhenMissing:
      "Legacy Manus Forge raster image generation (`GPT Image 2`), Manus Heartbeat external cron, Forge storage proxy, and Manus notifications are inactive.",
    zeroCostAlternative:
      "Zero-cost SVG/PNG academic diagram generator, local dev file storage, in-app planner/reminders, and local StudyFlow auth.",
  },
  {
    envVar: "BUILT_IN_FORGE_API_KEY",
    provider: "Legacy Manus Forge Platform (Retired for Antigravity)",
    purpose: "Legacy Bearer API key authenticating requests to `BUILT_IN_FORGE_API_URL`.",
    module: "Legacy Manus/Forge Adapters (server/_core/imageGeneration.ts, heartbeat.ts, storage.ts, notification.ts, dataApi.ts, voiceTranscription.ts, map.ts)",
    requirementLevel: "retired",
    isSensitiveSecret: true,
    freeOptionExists: false,
    mayGenerateCharges: false,
    antigravityMethod: "Not needed in Antigravity; leave unset.",
    blockedWhenMissing:
      "Legacy Forge raster image generation, Manus Heartbeat cron API, and Forge storage signing remain disabled.",
    zeroCostAlternative:
      "Zero-cost SVG/PNG academic diagram generator, local dev file storage, and local StudyFlow auth.",
  },
  {
    envVar: "OAUTH_SERVER_URL",
    provider: "Legacy Manus OAuth Server (Retired for Antigravity)",
    purpose: "Legacy Manus external OAuth portal URL; also gates `vite-plugin-manus-runtime` in Vite dev/build.",
    module: "Legacy Manus OAuth & Vite Plugin Gate (server/_core/sdk.ts, vite.config.ts)",
    requirementLevel: "retired",
    isSensitiveSecret: false,
    freeOptionExists: false,
    mayGenerateCharges: false,
    antigravityMethod: "Leave unset in Antigravity; local username/phone + scrypt password auth is primary.",
    blockedWhenMissing:
      "External Manus OAuth `/api/oauth/callback` login is disabled (intended for standalone Antigravity operation).",
    zeroCostAlternative:
      "Local StudyFlow accounts (`auth.register` / `auth.login`) using scrypt password hashing and local HS256 JWT cookies.",
  },
];

export function getCredentialReadinessReport(): CredentialReadinessReport {
  const allowExternalAi = ENV.allowExternalAi;

  const items: CredentialReadinessItem[] = CREDENTIAL_SPECS.map(spec => {
    const configured = hasConfiguredEnv(spec.envVar);
    const hasDefaultValue = Boolean(spec.hasDefaultValue);
    const effectiveConfigured = spec.effectiveConfigured ? spec.effectiveConfigured() : configured;
    const required = spec.isRequiredNow ? spec.isRequiredNow() : false;

    return {
      envVar: spec.envVar,
      provider: spec.provider,
      purpose: spec.purpose,
      module: spec.module,
      required,
      requirementLevel: spec.requirementLevel,
      configured,
      hasDefaultValue,
      effectiveConfigured,
      isSensitiveSecret: spec.isSensitiveSecret,
      freeOptionExists: spec.freeOptionExists,
      mayGenerateCharges: spec.mayGenerateCharges,
      scope: "backend_only",
      antigravityMethod: spec.antigravityMethod,
      verifyCommand: makeVerifyCommand(spec.envVar),
      blockedWhenMissing: spec.blockedWhenMissing,
      zeroCostAlternative: spec.zeroCostAlternative,
      ...(spec.notes ? { notes: spec.notes } : {}),
    };
  });

  const byVar = new Map(items.map(item => [item.envVar, item]));
  const isSet = (name: string) => Boolean(byVar.get(name)?.configured);

  const s3Vars = [
    "STUDYFLOW_STORAGE_ENDPOINT",
    "STUDYFLOW_STORAGE_BUCKET",
    "STUDYFLOW_STORAGE_REGION",
    "STUDYFLOW_STORAGE_ACCESS_KEY_ID",
    "STUDYFLOW_STORAGE_SECRET_ACCESS_KEY",
  ];
  const missingS3Vars = s3Vars.filter(v => !isSet(v));

  const capabilities: CredentialCapabilityStatus[] = [
    {
      id: "database",
      label: "Local MySQL 8 Core Persistence",
      status: isSet("DATABASE_URL") ? "ready" : "not_configured",
      missingEnvVars: isSet("DATABASE_URL") ? [] : ["DATABASE_URL"],
      summary: isSet("DATABASE_URL")
        ? "DATABASE_URL is set for MySQL 8 persistence."
        : "DATABASE_URL is not currently exported in process.env; pass local Docker studyflow-mysql URL (`studyflow_dev` / `studyflow_test`).",
    },
    {
      id: "local_auth",
      label: "Local StudyFlow Auth & Sessions",
      status:
        isSet("APP_SESSION_SECRET") || isSet("JWT_SECRET")
          ? "ready"
          : process.env.NODE_ENV !== "production"
            ? "ready_zero_cost_fallback"
            : "not_configured",
      missingEnvVars: [
        ...(isSet("APP_SESSION_SECRET") ? [] : ["APP_SESSION_SECRET"]),
        ...(isSet("JWT_SECRET") ? [] : ["JWT_SECRET"]),
      ],
      summary:
        isSet("APP_SESSION_SECRET") || isSet("JWT_SECRET")
          ? "Local HS256 session signing secret is configured."
          : process.env.NODE_ENV !== "production"
            ? "Using non-production dev session fallback via getLocalSessionSecret(); configure APP_SESSION_SECRET for production."
            : "Production requires APP_SESSION_SECRET (or JWT_SECRET).",
    },
    {
      id: "primary_ai",
      label: "Primary Generative AI (OpenRouter / OpenAI-compatible)",
      status:
        allowExternalAi && isSet("AI_API_KEY")
          ? "ready"
          : "ready_zero_cost_fallback",
      missingEnvVars: isSet("AI_API_KEY") ? [] : ["AI_API_KEY"],
      summary:
        !allowExternalAi
          ? "External AI disabled via STUDYFLOW_ALLOW_EXTERNAL_AI=false; running deterministic zero-cost engine."
          : isSet("AI_API_KEY")
            ? "Primary OpenRouter/OpenAI-compatible AI key is configured."
            : "AI_API_KEY is not configured; StudyFlow falls back to the deterministic task-based planner & diagnostic assistant.",
    },
    {
      id: "nvidia_fallback_ai",
      label: "NVIDIA NIM Fallback AI",
      status: allowExternalAi && isSet("NVIDIA_API_KEY") ? "ready" : "not_configured",
      missingEnvVars: isSet("NVIDIA_API_KEY") ? [] : ["NVIDIA_API_KEY"],
      summary:
        allowExternalAi && isSet("NVIDIA_API_KEY")
          ? "NVIDIA NIM fallback key is configured."
          : "NVIDIA_API_KEY is not configured; fallback LLM calls are unavailable without cost-bearing credentials.",
    },
    {
      id: "gemini_video_analysis",
      label: "Google Gemini Teacher Video Understanding",
      status: allowExternalAi && isSet("GEMINI_API_KEY") ? "ready" : "not_configured",
      missingEnvVars: isSet("GEMINI_API_KEY") ? [] : ["GEMINI_API_KEY"],
      summary:
        allowExternalAi && isSet("GEMINI_API_KEY")
          ? "GEMINI_API_KEY is configured for YouTube teacher video analysis."
          : "GEMINI_API_KEY is not configured; timestamped Gemini video analysis is paused (consumer Google AI Pro does not cover API usage).",
    },
    {
      id: "youtube_monitoring",
      label: "YouTube Teacher Feed & Search Monitoring",
      status: isSet("YOUTUBE_API_KEY") ? "ready" : "ready_zero_cost_fallback",
      missingEnvVars: isSet("YOUTUBE_API_KEY") ? [] : ["YOUTUBE_API_KEY"],
      summary: isSet("YOUTUBE_API_KEY")
        ? "YouTube Data API v3 search & channel handle resolution are enabled alongside free Atom RSS."
        : "YOUTUBE_API_KEY is not configured; free public YouTube Atom RSS feeds and curated teacher channels still work.",
    },
    {
      id: "facebook_monitoring",
      label: "Meta / Facebook Teacher Pages Monitor",
      status:
        isSet("META_PAGE_ACCESS_TOKEN") || isSet("FACEBOOK_PAGE_ACCESS_TOKEN")
          ? "ready"
          : "not_configured",
      missingEnvVars:
        isSet("META_PAGE_ACCESS_TOKEN") || isSet("FACEBOOK_PAGE_ACCESS_TOKEN")
          ? []
          : ["META_PAGE_ACCESS_TOKEN"],
      summary:
        isSet("META_PAGE_ACCESS_TOKEN") || isSet("FACEBOOK_PAGE_ACCESS_TOKEN")
          ? "Facebook Graph API page token is configured."
          : "Facebook page monitoring is disabled until META_PAGE_ACCESS_TOKEN (or FACEBOOK_PAGE_ACCESS_TOKEN) is configured.",
    },
    {
      id: "object_storage",
      label: "Object Storage & Academic Visuals",
      status: missingS3Vars.length === 0 ? "ready" : "ready_zero_cost_fallback",
      missingEnvVars: missingS3Vars,
      summary:
        missingS3Vars.length === 0
          ? "Cloud S3-compatible object storage is configured."
          : "Cloud S3 credentials are not configured; local dev storage fallback & zero-cost SVG/PNG academic diagram generator remain available.",
    },
    {
      id: "legacy_forge_oauth",
      label: "Legacy Manus Forge / OAuth Services",
      status:
        isSet("BUILT_IN_FORGE_API_URL") && isSet("BUILT_IN_FORGE_API_KEY")
          ? "ready"
          : "retired",
      missingEnvVars: [
        ...(isSet("BUILT_IN_FORGE_API_URL") ? [] : ["BUILT_IN_FORGE_API_URL"]),
        ...(isSet("BUILT_IN_FORGE_API_KEY") ? [] : ["BUILT_IN_FORGE_API_KEY"]),
        ...(isSet("OAUTH_SERVER_URL") ? [] : ["OAUTH_SERVER_URL"]),
      ],
      summary:
        "Retired Manus Forge/OAuth integrations (external GPT Image 2, Heartbeat cron, Forge storage, Manus OAuth) are replaced by local Antigravity services.",
    },
  ];

  const configuredCount = items.filter(item => item.configured).length;
  const requiredMissing = items.filter(item => item.required && !item.configured).map(item => item.envVar);

  return {
    runtime: "antigravity_remote",
    checkedAt: new Date().toISOString(),
    nodeEnv: process.env.NODE_ENV || "development",
    allowExternalAi,
    items,
    capabilities,
    summary: {
      total: items.length,
      configuredCount,
      missingCount: items.length - configuredCount,
      requiredMissing,
    },
  };
}
