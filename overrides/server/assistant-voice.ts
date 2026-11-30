export const ASSISTANT_VOICE_MAX_BYTES = 4 * 1024 * 1024;
export const ASSISTANT_VOICE_MIME_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
] as const;

/**
 * Build a data URL only from bounded, canonical base64 audio.
 * Accepting bytes rather than a user-supplied URL prevents server-side request forgery.
 */
export function createAssistantVoiceDataUrl(audioBase64: string, mimeType: string): string {
  if (!(ASSISTANT_VOICE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    throw new Error("Unsupported assistant audio MIME type.");
  }
  if (audioBase64.length < 4 || audioBase64.length > 5_600_000 || audioBase64.length % 4 !== 0) {
    throw new Error("Invalid assistant audio payload length.");
  }
  const paddingLength = audioBase64.endsWith("==") ? 2 : audioBase64.endsWith("=") ? 1 : 0;
  const decodedByteLength = (audioBase64.length / 4) * 3 - paddingLength;
  if (!Number.isSafeInteger(decodedByteLength) || decodedByteLength <= 0 || decodedByteLength > ASSISTANT_VOICE_MAX_BYTES) {
    throw new Error("Assistant audio payload is empty or too large.");
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(audioBase64)) {
    throw new Error("Assistant audio payload is not valid base64.");
  }

  const audio = Buffer.from(audioBase64, "base64");
  if (audio.length === 0 || audio.length > ASSISTANT_VOICE_MAX_BYTES) {
    throw new Error("Assistant audio payload is empty or too large.");
  }
  if (audio.toString("base64") !== audioBase64) {
    throw new Error("Assistant audio payload is not canonical base64.");
  }

  return `data:${mimeType};base64,${audioBase64}`;
}
