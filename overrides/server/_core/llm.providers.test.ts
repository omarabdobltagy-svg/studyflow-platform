import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./env", () => ({
  ENV: {
    geminiApiBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    geminiApiKey: "gemini-test-key",
    geminiModel: "gemini-3.8-flash",
    openrouterApiBaseUrl: "https://openrouter.ai/api/v1",
    openrouterApiKey: "openrouter-test-key",
    openrouterModel: "openrouter/free",
    aiApiBaseUrl: "https://openrouter.ai/api/v1",
    aiApiKey: "openrouter-test-key",
    aiModel: "openrouter/free",
    nvidiaApiBaseUrl: "https://integrate.api.nvidia.com/v1",
    nvidiaApiKey: "nvidia-test-key",
    nvidiaModel: "nvidia/test",
  },
}));

import { invokeLLM, invokeLLMStream, invokeOpenRouterLLM } from "./llm";

const response = (content: string, finishReason = "stop") => new Response(JSON.stringify({
  id: "test", created: 1, model: "test-model",
  choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: finishReason }],
  usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
}), { status: 200, headers: { "content-type": "application/json" } });

const requestDetails = (call: unknown[]) => {
  const [url, init] = call as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown> };
};

beforeEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Gemini-first provider routing", () => {
  it("uses Gemini Flash first and keeps a valid response without calling OpenRouter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("Gemini primary response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const first = requestDetails(fetchMock.mock.calls[0]);
    expect(first.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(new Headers(first.init.headers).get("authorization")).toBe("Bearer gemini-test-key");
    expect(first.body.model).toBe("gemini-3.8-flash");
    expect(first.body.response_format).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.choices[0].message.content).toBe("Gemini primary response");
  });

  it("fails over to the OpenRouter free-model router when Gemini credentials are rejected", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(response("OpenRouter fallback response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const primary = requestDetails(fetchMock.mock.calls[0]);
    const fallback = requestDetails(fetchMock.mock.calls[1]);
    expect(primary.url).toContain("generativelanguage.googleapis.com");
    expect(fallback.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(fallback.init.headers).get("authorization")).toBe("Bearer openrouter-test-key");
    expect(fallback.body.model).toBe("openrouter/free");
    expect(result.choices[0].message.content).toBe("OpenRouter fallback response");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("routes provider 429 responses to the next provider without retrying exhausted quotas", async () => {
    const rateLimited = (message: string) => new Response(JSON.stringify({ error: { message } }), {
      status: 429, headers: { "content-type": "application/json" },
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(rateLimited("Gemini request limit reached"))
      .mockResolvedValueOnce(rateLimited("OpenRouter free model daily limit reached"))
      .mockResolvedValueOnce(response("NVIDIA quota failover response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "build a study plan" }] });
    const requests = fetchMock.mock.calls.map(requestDetails);
    expect(requests.map(request => request.url)).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      "https://openrouter.ai/api/v1/chat/completions",
      "https://integrate.api.nvidia.com/v1/chat/completions",
    ]);
    expect(requests[2].body.response_format).toBeUndefined();
    expect(result.choices[0].message.content).toBe("NVIDIA quota failover response");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("preserves Gemini and OpenRouter quota errors when the NVIDIA fallback times out", async () => {
    const rateLimited = (message: string) => new Response(JSON.stringify({ error: { message } }), {
      status: 429, headers: { "content-type": "application/json" },
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(rateLimited("Gemini exceeded your current quota"))
      .mockResolvedValueOnce(rateLimited("OpenRouter free-models-per-day quota exhausted"))
      .mockRejectedValueOnce(new DOMException("NVIDIA request timed out", "TimeoutError"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(invokeLLM({ messages: [{ role: "user", content: "build a study plan" }] }))
      .rejects.toThrow(/Gemini invoke failed: 429.*OpenRouter invoke failed: 429.*NVIDIA.*timed out after 75000ms/i);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("fails over when Gemini returns an empty or truncated response", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(response("", "length")).mockResolvedValueOnce(response("Recovered response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    expect(requestDetails(fetchMock.mock.calls[0]).body.model).toBe("gemini-3.8-flash");
    expect(requestDetails(fetchMock.mock.calls[1]).body.model).toBe("openrouter/free");
    expect(result.choices[0].message.content).toBe("Recovered response");
  });

  it("falls through Gemini and OpenRouter failures to the configured NVIDIA provider", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "invalid OpenRouter key" } }), { status: 401, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(response("NVIDIA recovered response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "build a study plan" }] });
    const gemini = requestDetails(fetchMock.mock.calls[0]);
    const openrouter = requestDetails(fetchMock.mock.calls[1]);
    const nvidia = requestDetails(fetchMock.mock.calls[2]);
    expect(gemini.url).toContain("generativelanguage.googleapis.com");
    expect(openrouter.url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(nvidia.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(new Headers(nvidia.init.headers).get("authorization")).toBe("Bearer nvidia-test-key");
    expect(nvidia.body.model).toBe("nvidia/test");
    expect(nvidia.body.chat_template_kwargs).toEqual({
      enable_thinking: false,
      force_nonempty_content: true,
    });
    expect(nvidia.body.reasoning_effort).toBe("none");
    expect(nvidia.body.response_format).toBeUndefined();
    expect(result.choices[0].message.content).toBe("NVIDIA recovered response");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not append a second streaming provider after OpenRouter has emitted tokens", async () => {
    let streamPulls = 0;
    const streamBody = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (streamPulls++ === 0) {
          const payload = {
            id: "stream",
            model: "openrouter/free",
            choices: [{ delta: { content: "partial" }, finish_reason: null }],
          };
          controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify(payload) + "\n\n"));
          return;
        }
        controller.error(new Error("upstream disconnected"));
      },
    });
    const streamResponse = new Response(streamBody, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "unauthorized" } }), { status: 401, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(streamResponse);
    vi.stubGlobal("fetch", fetchMock);
    const tokens: string[] = [];
    await expect(invokeLLMStream({ messages: [{ role: "user", content: "hello" }] }, token => tokens.push(token)))
      .rejects.toThrow(/upstream disconnected/);
    expect(tokens.join("")).toBe("partial");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("allows explicit OpenRouter calls for a structured-output validation retry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("{\"valid\":true}"));
    vi.stubGlobal("fetch", fetchMock);
    await invokeOpenRouterLLM({ model: "ignored-caller-model", response_format: { type: "json_object" }, messages: [{ role: "user", content: "Return JSON" }] });
    const request = requestDetails(fetchMock.mock.calls[0]);
    expect(request.body.model).toBe("openrouter/free");
    expect(request.body.response_format).toEqual({ type: "json_object" });
  });
});
