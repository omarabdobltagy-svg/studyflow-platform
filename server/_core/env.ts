const DEV_ONLY_LOCAL_SESSION_SECRET = "studyflow-antigravity-dev-only-secret-change-in-prod";

export const LOCAL_SESSION_ISSUER = "studyflow-local";
export const LOCAL_SESSION_AUDIENCE = "studyflow-app";

export function getLocalSessionSecret(): string {
  const configured =
    process.env.APP_SESSION_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV !== "production" ? DEV_ONLY_LOCAL_SESSION_SECRET : "";
}

export const ENV = {
  get appId() { return process.env.VITE_APP_ID ?? ""; },
  get cookieSecret() { return process.env.JWT_SECRET ?? ""; },
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get oAuthServerUrl() { return process.env.OAUTH_SERVER_URL ?? ""; },
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get forgeApiUrl() { return process.env.BUILT_IN_FORGE_API_URL ?? ""; },
  get forgeApiKey() { return process.env.BUILT_IN_FORGE_API_KEY ?? ""; },
  get aiApiBaseUrl() { return process.env.AI_API_BASE_URL ?? "https://openrouter.ai/api/v1"; },
  get aiApiKey() { return process.env.AI_API_KEY ?? ""; },
  get aiModel() { return process.env.AI_MODEL ?? "openrouter/auto"; },
  get nvidiaApiBaseUrl() { return process.env.NVIDIA_API_BASE_URL ?? "https://integrate.api.nvidia.com/v1"; },
  get nvidiaApiKey() { return process.env.NVIDIA_API_KEY ?? ""; },
  get nvidiaModel() { return process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b"; },
  get storageEndpoint() { return process.env.STUDYFLOW_STORAGE_ENDPOINT ?? ""; },
  get storageBucket() { return process.env.STUDYFLOW_STORAGE_BUCKET ?? ""; },
  get youtubeApiKey() { return process.env.YOUTUBE_API_KEY ?? ""; },
  get geminiApiKey() { return process.env.GEMINI_API_KEY ?? ""; },
  get allowExternalAi() { return process.env.STUDYFLOW_ALLOW_EXTERNAL_AI !== "false"; },
};

