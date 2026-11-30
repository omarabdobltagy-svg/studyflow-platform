import { describe, expect, it } from "vitest";
import {
  ASSISTANT_VOICE_MAX_BYTES,
  createAssistantVoiceDataUrl,
} from "./assistant-voice";

describe("assistant voice payload validation", () => {
  it("wraps bounded base64 bytes in a local data URL", () => {
    const payload = Buffer.from([1, 2, 3, 4]).toString("base64");
    expect(createAssistantVoiceDataUrl(payload, "audio/webm"))
      .toBe(`data:audio/webm;base64,${payload}`);
  });

  it("rejects unsupported MIME types", () => {
    expect(() => createAssistantVoiceDataUrl("AQID", "text/plain")).toThrow(/MIME/);
  });

  it("rejects malformed and non-canonical base64", () => {
    expect(() => createAssistantVoiceDataUrl("not base64", "audio/webm")).toThrow(/base64/);
    expect(() => createAssistantVoiceDataUrl("AR==", "audio/webm")).toThrow(/canonical/);
  });

  it("rejects empty payloads", () => {
    expect(() => createAssistantVoiceDataUrl("AAAA", "audio/webm")).not.toThrow();
    expect(() => createAssistantVoiceDataUrl("====", "audio/webm")).toThrow();
  });

  it("rejects audio larger than the hard byte limit", () => {
    const oversized = Buffer.alloc(ASSISTANT_VOICE_MAX_BYTES + 1).toString("base64");
    expect(() => createAssistantVoiceDataUrl(oversized, "audio/webm")).toThrow(/too large/);
  });
});
