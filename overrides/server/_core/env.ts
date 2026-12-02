export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  // Text, chat and planning use NVIDIA first, then Gemini, then OpenRouter when
  // the corresponding API key is configured. Gemini video analysis has its own path.
  geminiApiBaseUrl: process.env.GEMINI_API_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-3.8-flash",
  // Prefer explicit OpenRouter configuration; preserve existing generic OpenAI-compatible settings.
  openrouterApiBaseUrl: process.env.OPENROUTER_API_BASE_URL ?? process.env.AI_API_BASE_URL ?? "https://openrouter.ai/api/v1",
  openrouterApiKey: process.env.OPENROUTER_API_KEY ?? process.env.AI_API_KEY ?? "",
  openrouterModel: process.env.OPENROUTER_MODEL ?? process.env.AI_MODEL ?? "openrouter/free",
  // Legacy aliases remain aligned with the active final fallback provider.
  aiApiBaseUrl: process.env.OPENROUTER_API_BASE_URL ?? process.env.AI_API_BASE_URL ?? "https://openrouter.ai/api/v1",
  aiApiKey: process.env.OPENROUTER_API_KEY ?? process.env.AI_API_KEY ?? "",
  aiModel: process.env.OPENROUTER_MODEL ?? process.env.AI_MODEL ?? "openrouter/free",
  nvidiaApiBaseUrl: process.env.NVIDIA_API_BASE_URL ?? "https://integrate.api.nvidia.com/v1",
  nvidiaApiKey: process.env.NVIDIA_API_KEY ?? "",
  nvidiaModel: process.env.NVIDIA_MODEL ?? "nvidia/nemotron-3.5-lightning-30b-a3b",
};
