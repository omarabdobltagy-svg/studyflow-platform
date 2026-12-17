import type { PlatformCredentialView, PlatformView } from "@core/platforms";

/**
 * The platform list, from the browser's side.
 *
 * The response never carries a password or a full number: a credential arrives
 * as a masked identifier and the keys of the platforms that share it. Everything
 * that writes goes to the worker, which owns the encryption.
 */

export interface PlatformsSnapshot {
  platforms: PlatformView[];
  credentials: PlatformCredentialView[];
  configured: boolean;
}

export class PlatformError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "PlatformError";
    this.status = status;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/core${path}`, {
      credentials: "include",
      headers: { "content-type": "application/json" },
      ...init,
    });
  } catch {
    throw new PlatformError("مش قادرين نوصل للسيرفر دلوقتي — جرّب تاني بعد شوية", 0);
  }
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new PlatformError("استجابة غير صالحة من السيرفر", res.status);
  }
  if (!res.ok) {
    const message =
      (typeof parsed.errorAr === "string" && parsed.errorAr) ||
      (typeof parsed.error === "string" && parsed.error) ||
      "حصل خطأ — جرّب تاني";
    throw new PlatformError(message, res.status);
  }
  return parsed as T;
}

export function fetchPlatforms(): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/platforms");
}

export function createCredential(input: {
  label?: string;
  identifier: string;
  secret: string;
  platformKeys?: string[];
}): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/credentials", { method: "POST", body: JSON.stringify(input) });
}

export function connectPlatform(input: {
  platformKey: string;
  credentialId?: string;
  label?: string;
  identifier?: string;
  secret?: string;
}): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/platforms/connect", { method: "POST", body: JSON.stringify(input) });
}

export function disconnectPlatform(platformKey: string): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/platforms/disconnect", { method: "POST", body: JSON.stringify({ platformKey }) });
}

export function updateCredential(
  credentialId: string,
  patch: { label?: string; identifier?: string; secret?: string },
): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>(`/credentials/${credentialId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function deleteCredential(credentialId: string): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>(`/credentials/${credentialId}`, { method: "DELETE" });
}

/**
 * The "connect your platforms" step is remembered on this device. The
 * connections themselves live on the server, so this only decides whether the
 * step is shown again on this phone.
 */
const STEP_KEY = "sie:platforms-step-done";

export function platformsStepDone(): boolean {
  try {
    return localStorage.getItem(STEP_KEY) === "1";
  } catch {
    return false;
  }
}

export function markPlatformsStepDone(): void {
  try {
    localStorage.setItem(STEP_KEY, "1");
  } catch {
    /* storage blocked: the step simply asks again next time */
  }
}
