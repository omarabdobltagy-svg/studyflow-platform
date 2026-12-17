import { STUDY_PLATFORMS, getStudyPlatform, normalizePlatformKeys, type PlatformKey } from "../shared/platforms";
import { ACCOUNT_REQUIRED_PLATFORM_HOSTS, isAccountRequiredPlatformHost } from "./platform-access";

/**
 * Platform connections: which teacher platforms the student connected, and one
 * shared number he can reuse across several of them.
 *
 * The hard rule this module exists under, after a real account block:
 *
 * 1. MEHWAR never reads a teacher platform from our servers. A platform that
 *    needs the student's own login is only ever opened from his phone, on his
 *    own network. A datacenter IP looks like a proxy or a VPN to those
 *    platforms, and the block lands on the student's school account.
 * 2. The password never leaves his device. Nothing here accepts, stores,
 *    returns or logs a password, and there is no column for one. What the
 *    worker keeps is the label, the masked identifier and which platforms share
 *    it: enough to say "connected" and to show him which number he used.
 * 3. A blocked read is reported plainly and is never retried automatically.
 *
 * Every query is scoped by accountId, so one student's rows are unreachable
 * through another student's session.
 */

export type PlatformIdentifierKind = "phone" | "email" | "text";

export interface PlatformCredentialRecord {
  id: string;
  accountId: string;
  label: string;
  identifierKind: PlatformIdentifierKind;
  /** The only form of the identifier that is stored or returned. */
  identifierMasked: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformConnectionRecord {
  accountId: string;
  platformKey: string;
  credentialId: string;
  connectedAt: string;
  updatedAt: string;
}

export interface PlatformStore {
  listCredentials(accountId: string): Promise<PlatformCredentialRecord[]>;
  getCredential(accountId: string, credentialId: string): Promise<PlatformCredentialRecord | null>;
  createCredential(record: PlatformCredentialRecord): Promise<void>;
  updateCredential(
    accountId: string,
    credentialId: string,
    patch: Partial<Pick<PlatformCredentialRecord, "label" | "identifierKind" | "identifierMasked" | "updatedAt">>,
  ): Promise<void>;
  deleteCredential(accountId: string, credentialId: string): Promise<void>;
  listConnections(accountId: string): Promise<PlatformConnectionRecord[]>;
  upsertConnection(record: PlatformConnectionRecord): Promise<void>;
  deleteConnection(accountId: string, platformKey: string): Promise<void>;
  /** Used when a credential is deleted: its platforms go back to "not connected". */
  deleteConnectionsForCredential(accountId: string, credentialId: string): Promise<void>;
}

export interface PlatformCredentialView {
  id: string;
  label: string;
  identifierKind: PlatformIdentifierKind;
  identifierMasked: string;
  /** The platforms that share this credential, which the screen shows plainly. */
  platformKeys: PlatformKey[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformView {
  key: PlatformKey;
  nameAr: string;
  teacherAr: string;
  subjectAr: string;
  siteUrl: string;
  connected: boolean;
  credentialId: string | null;
  credentialLabel: string | null;
  /** Where a read of this platform is allowed to happen. Always the device. */
  readFrom: "device";
  /** False when the app must not read this platform on its own. */
  autoRead: boolean;
}

export interface PlatformsSnapshot {
  platforms: PlatformView[];
  credentials: PlatformCredentialView[];
  /** Stated in every response so a client can never mistake where reads happen. */
  readPolicy: "device-only";
}

export interface PlatformsHttpRequest {
  method: string;
  /** Full path, e.g. /api/core/platforms/connect. */
  path: string;
  body: unknown;
  accountId: string;
  authSecret: string;
}

export interface PlatformsHttpResponse {
  status: number;
  body: unknown;
}

const MAX_LABEL = 60;
const MAX_IDENTIFIER = 160;

/**
 * A field the client must never send here. If one arrives it is ignored, and a
 * password-looking field is refused loudly rather than silently dropped, so a
 * future client cannot quietly start shipping passwords to the worker.
 */
const FORBIDDEN_FIELDS = ["secret", "password", "pass", "token", "cookie", "session"];

function findForbiddenField(body: Record<string, unknown>): string | null {
  for (const field of FORBIDDEN_FIELDS) {
    const value = body[field];
    if (typeof value === "string" && value.length > 0) return field;
  }
  return null;
}

export function classifyPlatformIdentifier(raw: string): { kind: PlatformIdentifierKind; normalized: string } {
  const trimmed = raw.trim();
  if (trimmed.includes("@")) return { kind: "email", normalized: trimmed.toLowerCase() };
  const compact = trimmed.replace(/[\s\-()]+/g, "");
  if (/^\+?\d{8,15}$/.test(compact)) return { kind: "phone", normalized: compact };
  return { kind: "text", normalized: trimmed };
}

/** The only form of the identifier that is stored or returned. Latin digits, never Arabic-Indic. */
export function maskPlatformIdentifier(normalized: string, kind: PlatformIdentifierKind): string {
  if (kind === "phone") {
    const digits = normalized.replace(/\D/g, "");
    if (digits.length <= 5) return `${digits.slice(0, 2)}•••`;
    return `${digits.slice(0, 3)}•••••${digits.slice(-2)}`;
  }
  if (kind === "email") {
    const at = normalized.indexOf("@");
    if (at <= 0) return `${normalized.slice(0, 2)}•••`;
    const local = normalized.slice(0, at);
    return `${local.slice(0, 2)}•••@${normalized.slice(at + 1)}`;
  }
  if (normalized.length <= 3) return `${normalized.slice(0, 1)}•••`;
  return `${normalized.slice(0, 2)}•••${normalized.slice(-1)}`;
}

function generateCredentialId(): string {
  const uuid =
    typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID().replace(/-/g, "")
      : Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  return `pc_${uuid.slice(0, 16)}`;
}

function sanitizeLabel(raw: unknown, fallback: string): string {
  const text = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, MAX_LABEL) : "";
  return text || fallback;
}

export async function buildPlatformsSnapshot(store: PlatformStore, accountId: string): Promise<PlatformsSnapshot> {
  const [credentials, connections] = await Promise.all([
    store.listCredentials(accountId),
    store.listConnections(accountId),
  ]);

  const byPlatform = new Map<string, PlatformConnectionRecord>();
  for (const connection of connections) byPlatform.set(connection.platformKey, connection);
  const labelById = new Map(credentials.map((credential) => [credential.id, credential.label]));

  const platforms: PlatformView[] = STUDY_PLATFORMS.map((platform) => {
    const connection = byPlatform.get(platform.key);
    const known = connection && labelById.has(connection.credentialId) ? connection : null;
    return {
      key: platform.key,
      nameAr: platform.nameAr,
      teacherAr: platform.teacherAr,
      subjectAr: platform.subjectAr,
      siteUrl: platform.siteUrl,
      connected: Boolean(known),
      credentialId: known ? known.credentialId : null,
      credentialLabel: known ? labelById.get(known.credentialId) ?? null : null,
      readFrom: "device",
      autoRead: platform.autoRead !== false,
    };
  });

  const credentialsView: PlatformCredentialView[] = credentials.map((credential) => ({
    id: credential.id,
    label: credential.label,
    identifierKind: credential.identifierKind,
    identifierMasked: credential.identifierMasked,
    platformKeys: normalizePlatformKeys(connections.filter((c) => c.credentialId === credential.id).map((c) => c.platformKey)),
    createdAt: credential.createdAt,
    updatedAt: credential.updatedAt,
  }));

  return { platforms, credentials: credentialsView, readPolicy: "device-only" };
}

interface IdentifierInput {
  kind: PlatformIdentifierKind;
  masked: string;
}

function readIdentifier(raw: unknown): { ok: true; value: IdentifierInput } | { ok: false; errorAr: string } {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return { ok: false, errorAr: "اكتب الرقم أو البريد اللي بتدخل بيه على المنصة" };
  if (text.length > MAX_IDENTIFIER) return { ok: false, errorAr: "الرقم أو البريد طويل زيادة" };
  const { kind, normalized } = classifyPlatformIdentifier(text);
  return { ok: true, value: { kind, masked: maskPlatformIdentifier(normalized, kind) } };
}

async function connectPlatform(store: PlatformStore, accountId: string, platformKey: PlatformKey, credentialId: string): Promise<void> {
  const now = new Date().toISOString();
  await store.upsertConnection({ accountId, platformKey, credentialId, connectedAt: now, updatedAt: now });
}

export async function handlePlatformsHttp(req: PlatformsHttpRequest, store: PlatformStore): Promise<PlatformsHttpResponse> {
  const path = req.path.replace(/^\/api\/core/, "");
  const method = req.method.toUpperCase();
  const accountId = req.accountId;
  const body = typeof req.body === "object" && req.body !== null ? (req.body as Record<string, unknown>) : {};

  const snapshot = () => buildPlatformsSnapshot(store, accountId);

  const forbidden = findForbiddenField(body);
  if (forbidden) {
    // A password or a session token reached the worker. Refuse it, and say why
    // in terms a client author can act on: the phone keeps the password.
    return {
      status: 400,
      body: {
        errorAr: "كلمة المرور مش بتتبعت للسيرفر خالص — بتتحفظ على جهازك بس. ابعت الاسم والرقم المختصر فقط.",
        field: forbidden,
      },
    };
  }

  // ---- what the student has, and what is still missing ----
  if (method === "GET" && path === "/platforms") {
    return { status: 200, body: { ...(await snapshot()), configured: true } };
  }

  // ---- one shared number, several platforms ----
  if (method === "POST" && path === "/credentials") {
    const identifier = readIdentifier(body.identifier);
    if (!identifier.ok) return { status: 400, body: { errorAr: identifier.errorAr } };

    const platformKeys = normalizePlatformKeys(body.platformKeys);
    const fallbackLabel = platformKeys.length === 1 ? getStudyPlatform(platformKeys[0])?.nameAr ?? "بياناتي" : "بيانات المنصات";
    const id = generateCredentialId();
    const now = new Date().toISOString();
    const record: PlatformCredentialRecord = {
      id,
      accountId,
      label: sanitizeLabel(body.label, fallbackLabel),
      identifierKind: identifier.value.kind,
      identifierMasked: identifier.value.masked,
      createdAt: now,
      updatedAt: now,
    };
    await store.createCredential(record);
    for (const key of platformKeys) await connectPlatform(store, accountId, key, record.id);

    return { status: 201, body: { ...(await snapshot()), credentialId: record.id, configured: true } };
  }

  if (method === "POST" && path === "/platforms/connect") {
    const platform = getStudyPlatform(body.platformKey);
    if (!platform) return { status: 400, body: { errorAr: "المنصة دي مش معروفة" } };

    let credentialId = typeof body.credentialId === "string" ? body.credentialId : "";
    if (credentialId) {
      const existing = await store.getCredential(accountId, credentialId);
      if (!existing) return { status: 404, body: { errorAr: "البيانات دي مش موجودة — اعمل واحدة جديدة" } };
    } else {
      const identifier = readIdentifier(body.identifier);
      if (!identifier.ok) return { status: 400, body: { errorAr: identifier.errorAr } };
      const id = generateCredentialId();
      const now = new Date().toISOString();
      await store.createCredential({
        id,
        accountId,
        label: sanitizeLabel(body.label, platform.nameAr),
        identifierKind: identifier.value.kind,
        identifierMasked: identifier.value.masked,
        createdAt: now,
        updatedAt: now,
      });
      credentialId = id;
    }

    await connectPlatform(store, accountId, platform.key, credentialId);
    return { status: 200, body: { ...(await snapshot()), configured: true } };
  }

  if (method === "POST" && path === "/platforms/disconnect") {
    const platform = getStudyPlatform(body.platformKey);
    if (!platform) return { status: 400, body: { errorAr: "المنصة دي مش معروفة" } };
    await store.deleteConnection(accountId, platform.key);
    return { status: 200, body: { ...(await snapshot()), configured: true } };
  }

  // ---- edit or remove one credential in one place ----
  const credentialMatch = path.match(/^\/credentials\/([A-Za-z0-9_-]{4,64})$/);
  if (credentialMatch) {
    const credentialId = credentialMatch[1]!;
    const existing = await store.getCredential(accountId, credentialId);
    if (!existing) return { status: 404, body: { errorAr: "البيانات دي مش موجودة" } };

    if (method === "PATCH" || method === "POST") {
      const patch: Parameters<PlatformStore["updateCredential"]>[2] = {};
      if (typeof body.label === "string" && body.label.trim()) patch.label = sanitizeLabel(body.label, existing.label);
      if (typeof body.identifier === "string" && body.identifier.trim()) {
        const identifier = readIdentifier(body.identifier);
        if (!identifier.ok) return { status: 400, body: { errorAr: identifier.errorAr } };
        patch.identifierKind = identifier.value.kind;
        patch.identifierMasked = identifier.value.masked;
      }
      if (!patch.label && !patch.identifierMasked) {
        return { status: 400, body: { errorAr: "مفيش حاجة تتعدل" } };
      }
      patch.updatedAt = new Date().toISOString();
      await store.updateCredential(accountId, credentialId, patch);
      return { status: 200, body: { ...(await snapshot()), configured: true } };
    }

    if (method === "DELETE") {
      await store.deleteConnectionsForCredential(accountId, credentialId);
      await store.deleteCredential(accountId, credentialId);
      return { status: 200, body: { ...(await snapshot()), configured: true } };
    }
  }

  return { status: 404, body: { errorAr: "مسار المنصات غير موجود" } };
}

export { ACCOUNT_REQUIRED_PLATFORM_HOSTS, isAccountRequiredPlatformHost };
