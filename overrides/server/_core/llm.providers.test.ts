import { beforeEach, describe, expect, it, vi } from "vitest";

const mockEnv = vi.hoisted(() => ({
  nvidiaApiBaseUrl: "https://integrate.api.nvidia.com/v1",
  nvidiaApiKey: "nvidia-test-key",
  nvidiaModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
  geminiApiBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  geminiApiKey: "gemini-test-key",
  geminiModel: "gemini-3.8-flash",
  openrouterApiBaseUrl: "https://openrouter.ai/api/v1",
  openrouterApiKey: "openrouter-test-key",
  openrouterModel: "openrouter/free",
}));

vi.mock("./env", () => ({ ENV: mockEnv }));

import { ENV } from "./env";
import { invokeLLM, invokeLLMStream } from "./llm";

const response = (content: string, model = "test-model") =>
  new Response(JSON.stringify({
    id: "test",
    created: 1,
    model,
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
  }), { status: 200, headers: { "content-type": "application/json" } });

const details = (call: unknown[]) => {
  const [url, init] = call as [string, RequestInit];
  return {
    url,
    init,
    body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>,
  };
};

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.assign(ENV, {
    nvidiaApiBaseUrl: "https://integrate.api.nvidia.com/v1",
    nvidiaApiKey: "nvidia-test-key",
    nvidiaModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
    geminiApiBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    geminiApiKey: "gemini-test-key",
    geminiModel: "gemini-3.8-flash",
    openrouterApiBaseUrl: "https://openrouter.ai/api/v1",
    openrouterApiKey: "openrouter-test-key",
    openrouterModel: "openrouter/free",
  });
});

describe("StudyFlow AI provider routing", () => {
  it("uses NVIDIA Nemotron as the primary provider", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("NVIDIA response"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer nvidia-test-key");
    expect(req.body.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
    expect(req.body.temperature).toBe(0.2);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.choices[0].message.content).toBe("NVIDIA response");
  });

  it("falls back to Gemini with its own model after NVIDIA rejects the request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401 }))
      .mockResolvedValueOnce(response("Gemini response", "gemini-3.8-flash"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({
      messages: [{ role: "user", content: "hello" }],
      response_format: { type: "json_object" },
      chat_template_kwargs: { enable_thinking: false },
    });

    const first = details(fetchMock.mock.calls[0]);
    const second = details(fetchMock.mock.calls[1]);
    expect(first.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(second.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(new Headers(second.init.headers).get("authorization")).toBe("Bearer gemini-test-key");
    expect(second.body.model).toBe("gemini-3.8-flash");
    expect(second.body.response_format).toEqual({ type: "json_object" });
    expect(second.body.chat_template_kwargs).toBeUndefined();
    expect(result.choices[0].message.content).toBe("Gemini response");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("skips an invalid primary model and routes the next plan attempt directly to Gemini", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("Gemini alternate plan", "gemini-3.8-flash"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({
      messages: [{ role: "user", content: "return a structured plan" }],
      excludeModels: ["nvidia/nemotron-3.5-lightning-30b-a3b"],
    });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer gemini-test-key");
    expect(req.body.model).toBe("gemini-3.8-flash");
    expect(req.body.excludeModels).toBeUndefined();
    expect(result.providerModel).toBe("gemini-3.8-flash");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("skips both rejected models and routes the plan retry to OpenRouter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("OpenRouter alternate plan", "openrouter/free"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({
      messages: [{ role: "user", content: "return a structured plan" }],
      excludeModels: ["nvidia/nemotron-3.5-lightning-30b-a3b", "gemini-3.8-flash"],
    });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer openrouter-test-key");
    expect(req.body.model).toBe("openrouter/free");
    expect(req.body.excludeModels).toBeUndefined();
    expect(result.providerModel).toBe("openrouter/free");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("uses OpenRouter when NVIDIA and Gemini are not configured", async () => {
    ENV.nvidiaApiKey = "";
    ENV.geminiApiKey = "";
    const fetchMock = vi.fn().mockResolvedValue(response("OpenRouter response", "openrouter/free"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer openrouter-test-key");
    expect(req.body.model).toBe("openrouter/free");
    expect(result.choices[0].message.content).toBe("OpenRouter response");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("falls through Gemini to OpenRouter if the second provider also fails", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("nvidia unavailable", { status: 401 }))
      .mockResolvedValueOnce(new Response("gemini unavailable", { status: 401 }))
      .mockResolvedValueOnce(response("OpenRouter final response", "openrouter/free"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const third = details(fetchMock.mock.calls[2]);

    expect(third.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(third.init.headers).get("authorization")).toBe("Bearer openrouter-test-key");
    expect(third.body.model).toBe("openrouter/free");
    expect(result.choices[0].message.content).toBe("OpenRouter final response");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("uses the existing custom AI_API_BASE_URL and AI_MODEL for the final fallback", async () => {
    ENV.nvidiaApiKey = "";
    ENV.geminiApiKey = "";
    ENV.openrouterApiKey = "legacy-openai-compatible-key";
    ENV.openrouterApiBaseUrl = "https://legacy-ai.example/v1";
    ENV.openrouterModel = "legacy-compatible-model";
    const fetchMock = vi.fn().mockResolvedValue(response("Legacy provider response", "legacy-compatible-model"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.url).toBe("https://legacy-ai.example/v1/chat/completions");
    expect(new Headers(req.init.headers).get("authorization")).toBe("Bearer legacy-openai-compatible-key");
    expect(req.body.model).toBe("legacy-compatible-model");
    expect(result.choices[0].message.content).toBe("Legacy provider response");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns a clear configuration error when no provider key exists", async () => {
    ENV.nvidiaApiKey = "";
    ENV.geminiApiKey = "";
    ENV.openrouterApiKey = "";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(invokeLLM({ messages: [{ role: "user", content: "hello" }] }))
      .rejects.toThrow(/No LLM provider is configured/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes NVIDIA-specific JSON and reasoning options to the primary provider", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("{\"ok\":true}"));
    vi.stubGlobal("fetch", fetchMock);

    await invokeLLM({
      messages: [{ role: "user", content: "return JSON" }],
      response_format: { type: "json_object" },
      chat_template_kwargs: { enable_thinking: false },
    });
    const req = details(fetchMock.mock.calls[0]);

    expect(req.body.response_format).toEqual({ type: "json_object" });
    expect(req.body.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  it("falls back during streaming only when the primary fails before emitting a token", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401 }))
      .mockResolvedValueOnce(response("Gemini streamed answer", "gemini-3.8-flash"));
    vi.stubGlobal("fetch", fetchMock);

    const tokens: string[] = [];
    const result = await invokeLLMStream(
      { messages: [{ role: "user", content: "hello" }] },
      token => tokens.push(token),
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(tokens.join("")).toBe("Gemini streamed answer");
    expect(result.choices[0].message.content).toBe("Gemini streamed answer");
  });

  it("does not splice a second provider after the primary has emitted partial output", async () => {
    let count = 0;
    const streamBody = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (count++ === 0) {
          const payload = {
            id: "s",
            model: "nvidia/nemotron-3.5-lightning-30b-a3b",
            choices: [{ delta: { content: "partial" }, finish_reason: null }],
          };
          controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify(payload) + "\n\n"));
          return;
        }
        controller.error(new Error("upstream disconnected"));
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(streamBody, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const tokens: string[] = [];
    await expect(invokeLLMStream(
      { messages: [{ role: "user", content: "hello" }] },
      token => tokens.push(token),
    )).rejects.toThrow(/upstream disconnected/);

    expect(tokens.join("")).toBe("partial");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
