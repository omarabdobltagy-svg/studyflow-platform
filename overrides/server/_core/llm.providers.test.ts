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

const rateLimited = (message: string) => new Response(JSON.stringify({ error: { message } }), {
  status: 429, headers: { "content-type": "application/json" },
});
const unauthorized = (message: string) => new Response(JSON.stringify({ error: { message } }), {
  status: 401, headers: { "content-type": "application/json" },
});

const requestDetails = (call: unknown[]) => {
  const [url, init] = call as [string, RequestInit];
  return { url, init, body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown> };
};

beforeEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("NVIDIA-first provider routing", () => {
  it("uses NVIDIA Nemotron as the primary model without touching secondary providers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("NVIDIA primary response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const first = requestDetails(fetchMock.mock.calls[0]);
    expect(first.url).toBe("https://integrate.api.nvidia.com/v1/chat/completions");
    expect(new Headers(first.init.headers).get("authorization")).toBe("Bearer nvidia-test-key");
    expect(first.body.model).toBe("nvidia/test");
    expect(first.body.response_format).toBeUndefined();
    expect(first.body.reasoning_effort).toBe("medium");
    expect(first.body.reasoning_budget).toBe(2_048);
    expect(first.body.chat_template_kwargs).toEqual({ enable_thinking: true, medium_effort: true, force_nonempty_content: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.choices[0].message.content).toBe("NVIDIA primary response");
  });

  it("uses Gemini only as the first secondary route when NVIDIA is unavailable", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(unauthorized("NVIDIA key rejected"))
      .mockResolvedValueOnce(response("Gemini secondary response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    const primary = requestDetails(fetchMock.mock.calls[0]);
    const secondary = requestDetails(fetchMock.mock.calls[1]);
    expect(primary.url).toContain("integrate.api.nvidia.com");
    expect(secondary.url).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(new Headers(secondary.init.headers).get("authorization")).toBe("Bearer gemini-test-key");
    expect(secondary.body.model).toBe("gemini-3.8-flash");
    expect(result.choices[0].message.content).toBe("Gemini secondary response");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("routes quota failures through NVIDIA, Gemini, then OpenRouter without retrying 429 responses", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(rateLimited("NVIDIA request limit reached"))
      .mockResolvedValueOnce(rateLimited("Gemini request quota exhausted"))
      .mockResolvedValueOnce(response("OpenRouter secondary recovery"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "build a study plan" }] });
    const requests = fetchMock.mock.calls.map(requestDetails);
    expect(requests.map(request => request.url)).toEqual([
      "https://integrate.api.nvidia.com/v1/chat/completions",
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      "https://openrouter.ai/api/v1/chat/completions",
    ]);
    expect(requests[2].body.model).toBe("openrouter/free");
    expect(result.choices[0].message.content).toBe("OpenRouter secondary recovery");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("preserves primary and secondary provider failures when all configured routes fail", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(rateLimited("NVIDIA primary quota"))
      .mockResolvedValueOnce(rateLimited("Gemini secondary quota"))
      .mockResolvedValueOnce(rateLimited("OpenRouter secondary quota"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(invokeLLM({ messages: [{ role: "user", content: "build a study plan" }] }))
      .rejects.toThrow(/NVIDIA primary failed.*Gemini.*429.*OpenRouter.*429/i);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("moves to Gemini when NVIDIA returns an empty or truncated response", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response("", "length"))
      .mockResolvedValueOnce(response("Gemini recovered response"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await invokeLLM({ messages: [{ role: "user", content: "hello" }] });
    expect(requestDetails(fetchMock.mock.calls[0]).body.model).toBe("nvidia/test");
    expect(requestDetails(fetchMock.mock.calls[1]).body.model).toBe("gemini-3.8-flash");
    expect(result.choices[0].message.content).toBe("Gemini recovered response");
  });

  it("does not append a secondary answer after NVIDIA streaming has emitted tokens", async () => {
    let streamPulls = 0;
    const streamBody = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (streamPulls++ === 0) {
          const payload = {
            id: "stream",
            model: "nvidia/test",
            choices: [{ delta: { content: "partial" }, finish_reason: null }],
          };
          controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify(payload) + "\n\n"));
          return;
        }
        controller.error(new Error("upstream disconnected"));
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(streamBody, {
      status: 200, headers: { "content-type": "text/event-stream" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const tokens: string[] = [];
    await expect(invokeLLMStream({ messages: [{ role: "user", content: "hello" }] }, token => tokens.push(token)))
      .rejects.toThrow(/upstream disconnected/);
    expect(tokens.join("")).toBe("partial");
    expect(requestDetails(fetchMock.mock.calls[0]).body.model).toBe("nvidia/test");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses Gemini streaming only when NVIDIA fails before emitting output", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(rateLimited("NVIDIA primary quota reached"))
      .mockResolvedValueOnce(response("Gemini stream recovery"));
    vi.stubGlobal("fetch", fetchMock);
    const tokens: string[] = [];
    const result = await invokeLLMStream({ messages: [{ role: "user", content: "hello" }] }, token => tokens.push(token));
    expect(requestDetails(fetchMock.mock.calls[0]).body.model).toBe("nvidia/test");
    expect(requestDetails(fetchMock.mock.calls[1]).body.model).toBe("gemini-3.8-flash");
    expect(tokens.join("")).toBe("Gemini stream recovery");
    expect(result.choices[0].message.content).toBe("Gemini stream recovery");
  });

  it("retains explicit OpenRouter calls for targeted secondary retries", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response("{\"valid\":true}"));
    vi.stubGlobal("fetch", fetchMock);
    await invokeOpenRouterLLM({ model: "ignored-caller-model", response_format: { type: "json_object" }, messages: [{ role: "user", content: "Return JSON" }] });
    const request = requestDetails(fetchMock.mock.calls[0]);
    expect(request.body.model).toBe("openrouter/free");
    expect(request.body.response_format).toEqual({ type: "json_object" });
  });
});
