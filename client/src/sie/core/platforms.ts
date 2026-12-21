import { isOwnedByCurrentAccount, ownerStamp } from "./deviceOwner";
import { PLATFORM_READ_STATE_KEY } from "./deviceKeys";
import type { PlatformCredentialView, PlatformView } from "@core/platforms";
import {
  PLATFORM_READ_MAX_ATTEMPTS,
  platformReadMessageAr,
  type PlatformReadOutcome,
  type PlatformReadState,
} from "@core/platform-access";

/**
 * The platform list, from the browser's side.
 *
 * The response carries a label, a masked number and which platforms share it.
 * It never carries a password: the password stays in the device vault
 * (core/deviceVault.ts) and is never part of a request body.
 */

export interface PlatformsSnapshot {
  platforms: PlatformView[];
  credentials: PlatformCredentialView[];
  configured: boolean;
  readPolicy?: "device-only";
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

/** Sends the label, the number (the worker keeps only a mask) and the platforms to link. */
export function createCredential(input: {
  label?: string;
  identifier: string;
  platformKeys?: string[];
}): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/credentials", { method: "POST", body: JSON.stringify(input) });
}

export function connectPlatform(input: {
  platformKey: string;
  credentialId?: string;
  label?: string;
  identifier?: string;
}): Promise<PlatformsSnapshot> {
  // Built field by field on purpose: a password that ever lands in this object
  // must not travel, and the worker refuses one anyway.
  const payload: Record<string, string> = { platformKey: input.platformKey };
  if (input.credentialId) payload.credentialId = input.credentialId;
  if (input.identifier) payload.identifier = input.identifier;
  if (input.label) payload.label = input.label;
  return call<PlatformsSnapshot>("/platforms/connect", { method: "POST", body: JSON.stringify(payload) });
}

export function disconnectPlatform(platformKey: string): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>("/platforms/disconnect", { method: "POST", body: JSON.stringify({ platformKey }) });
}

export function updateCredential(
  credentialId: string,
  patch: { label?: string; identifier?: string },
): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>(`/credentials/${credentialId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function deleteCredential(credentialId: string): Promise<PlatformsSnapshot> {
  return call<PlatformsSnapshot>(`/credentials/${credentialId}`, { method: "DELETE" });
}

/**
 * The onboarding step is remembered on this device. The connections themselves
 * live on the server, so this only decides whether the step is shown again on
 * this phone.
 */
const STEP_KEY = "sie:platforms-step-done";

export function platformsStepDone(): boolean {
  try {
    const raw = localStorage.getItem(STEP_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { done?: boolean; owner?: string | null };
    /* The step is done for the student who did it, not for the next account on
       the same phone. An old "1" belongs to nobody and asks again. */
    if (!isOwnedByCurrentAccount(parsed.owner)) {
      localStorage.removeItem(STEP_KEY);
      return false;
    }
    return parsed.done === true;
  } catch {
    return false;
  }
}

export function markPlatformsStepDone(): void {
  try {
    localStorage.setItem(STEP_KEY, JSON.stringify({ done: true, owner: ownerStamp() }));
  } catch {
    /* storage blocked: the step simply asks again next time */
  }
}

/**
 * Where a read of a platform happens: on this device, on his network, once.
 *
 * Opening the platform here is the whole read path. There is no server-side
 * fetch to fall back on: a datacenter IP looks like a proxy or a VPN to these
 * platforms, and that is what got a student's Arabic platform account blocked.
 */
/* المفتاح من core/deviceKeys: الخروج بيمسحه مع باقي بيانات الطالب. */
const READ_STATE_KEY = PLATFORM_READ_STATE_KEY;

type ReadStateMap = Record<string, PlatformReadState>;

type OwnedReadStateMap = ReadStateMap & { owner?: string | null };

function readStates(): ReadStateMap {
  try {
    const raw = localStorage.getItem(READ_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as OwnedReadStateMap;
    /* What a platform showed is that student's own reading; another account on
       this phone starts with nothing read. */
    if (!isOwnedByCurrentAccount(parsed.owner)) {
      localStorage.removeItem(READ_STATE_KEY);
      return {};
    }
    const states: OwnedReadStateMap = { ...parsed };
    delete states.owner;
    return states as ReadStateMap;
  } catch {
    return {};
  }
}

function writeStates(states: ReadStateMap): void {
  try {
    localStorage.setItem(READ_STATE_KEY, JSON.stringify({ ...states, owner: ownerStamp() }));
  } catch {
    /* ignore storage error */
  }
}

export function getPlatformReadState(platformKey: string): PlatformReadState | null {
  return readStates()[platformKey] ?? null;
}

export function recordPlatformRead(platformKey: string, outcome: PlatformReadOutcome): PlatformReadState {
  const state: PlatformReadState = {
    platformKey,
    outcome,
    messageAr: platformReadMessageAr(outcome),
    at: new Date().toISOString(),
  };
  const states = readStates();
  states[platformKey] = state;
  writeStates(states);
  return state;
}

export function clearPlatformReadState(platformKey: string): void {
  const states = readStates();
  if (!(platformKey in states)) return;
  delete states[platformKey];
  writeStates(states);
}

/**
 * Opens the platform on this device, once. It returns the attempt it made, and
 * it never schedules a second one: a blocked platform stays blocked until the
 * student decides to try again himself.
 */
export function openPlatformOnDevice(platform: { key: string; siteUrl: string }): PlatformReadState {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return recordPlatformRead(platform.key, "offline");
  }
  try {
    window.open(platform.siteUrl, "_blank", "noopener,noreferrer");
    return recordPlatformRead(platform.key, "ok");
  } catch {
    return recordPlatformRead(platform.key, "unknown");
  }
}

/** What the student tapped when the platform itself said it blocked him. */
export function reportPlatformBlocked(platformKey: string): PlatformReadState {
  return recordPlatformRead(platformKey, "blocked");
}

export { PLATFORM_READ_MAX_ATTEMPTS };
export type { PlatformReadState, PlatformReadOutcome };
