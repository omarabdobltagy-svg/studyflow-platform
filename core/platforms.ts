import { STUDY_PLATFORMS, getStudyPlatform, isPlatformKey, normalizePlatformKeys, type PlatformKey } from "../shared/platforms";

/**
 * Platform credentials: one number and one password, reused across the teacher
 * platforms the student studies on.
 *
 * Rules this module keeps, and why:
 * - The secret never leaves the worker. It is encrypted at rest with AES-GCM
 *   under a key derived from the worker's own AUTH_SECRET, and no response ever
 *   carries it back. The client sees a masked identifier and a status, which is
 *   all a screen needs to say "connected" or "not connected".
 * - Nothing here logs a body, a secret or a ciphertext.
 * - A credential belongs to exactly one account. Every query is scoped by
 *   accountId, so one student's row can never be read through another's session.
 * - One credential may be attached to several platforms; that is the whole
 *   point of the shared number and password.
 */

export type PlatformIdentifierKind = "phone" | "email" | "text";

export interface PlatformCredentialRecord {
  id: string;
  accountId: string;
  label: string;
  identifierKind: PlatformIdentifierKind;
  /** Safe to display, and the only form of the identifier the API returns. */
  identifierMasked: string;
  /** AES-GCM ciphertext, base64. Never returned. */
  identifierCipher: string;
  /** AES-GCM ciphertext, base64. Never returned. */
  secretCipher: string;
  /** The single IV both ciphertexts were sealed with. */
  iv: string;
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
    patch: Partial<Pick<PlatformCredentialRecord, "label" | "identifierKind" | "identifierMasked" | "identifierCipher" | "secretCipher" | "iv" | "updatedAt">>,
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
}

export interface PlatformsSnapshot {
  platforms: PlatformView[];
  credentials: PlatformCredentialView[];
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

const enc = new TextEncoder();
const dec = new TextDecoder();

const KEY_SALT = "sie-platform-credential-salt-v1";
const KEY_INFO = "sie-platform-credential-aes-gcm-v1";

const MAX_LABEL = 60;
const MAX_IDENTIFIER = 160;
const MIN_SECRET = 4;
const MAX_SECRET = 200;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * One AES-GCM key per worker secret. HKDF means the raw AUTH_SECRET is never
 * used as an encryption key itself, and rotating AUTH_SECRET retires every
 * stored credential at once instead of leaving them readable.
 */
async function deriveCredentialKey(authSecret: string): Promise<CryptoKey> {
  const base = await globalThis.crypto.subtle.importKey("raw", enc.encode(authSecret), "HKDF", false, ["deriveKey"]);
  return globalThis.crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode(KEY_SALT), info: enc.encode(KEY_INFO) },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function additionalData(accountId: string, credentialId: string, field: "identifier" | "secret"): Uint8Array<ArrayBuffer> {
  // Binding the ciphertext to the account, the row and the field means a copied
  // ciphertext cannot be replayed onto another row or swapped between fields.
  return enc.encode(`${accountId}|${credentialId}|${field}`);
}

export async function sealPlatformValue(params: {
  authSecret: string;
  accountId: string;
  credentialId: string;
  field: "identifier" | "secret";
  plaintext: string;
  iv?: Uint8Array<ArrayBuffer>;
}): Promise<{ cipher: string; iv: string }> {
  const key = await deriveCredentialKey(params.authSecret);
  const iv = params.iv ?? globalThis.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(params.accountId, params.credentialId, params.field) },
    key,
    enc.encode(params.plaintext),
  );
  return { cipher: bytesToBase64(new Uint8Array(cipher)), iv: bytesToBase64(iv) };
}

export async function openPlatformValue(params: {
  authSecret: string;
  accountId: string;
  credentialId: string;
  field: "identifier" | "secret";
  cipher: string;
  iv: string;
}): Promise<string | null> {
  try {
    const key = await deriveCredentialKey(params.authSecret);
    const plain = await globalThis.crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToBytes(params.iv),
        additionalData: additionalData(params.accountId, params.credentialId, params.field),
      },
      key,
      base64ToBytes(params.cipher),
    );
    return dec.decode(plain);
  } catch {
    // A wrong secret, a rotated AUTH_SECRET or a tampered row all land here.
    return null;
  }
}

export function classifyPlatformIdentifier(raw: string): { kind: PlatformIdentifierKind; normalized: string } {
  const trimmed = raw.trim();
  if (trimmed.includes("@")) return { kind: "email", normalized: trimmed.toLowerCase() };
  const compact = trimmed.replace(/[\s\-()]+/g, "");
  if (/^\+?\d{8,15}$/.test(compact)) return { kind: "phone", normalized: compact };
  return { kind: "text", normalized: trimmed };
}

/** The only form of the identifier any response carries. Latin digits, never Arabic-Indic. */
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
      : bytesToBase64(globalThis.crypto.getRandomValues(new Uint8Array(8))).replace(/[^a-zA-Z0-9]/g, "");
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

  return { platforms, credentials: credentialsView };
}

interface CredentialInput {
  label?: unknown;
  identifier?: unknown;
  secret?: unknown;
}

function readCredentialInput(body: Record<string, unknown>): { ok: true; label: string | null; identifier: string; secret: string } | { ok: false; errorAr: string } {
  const identifierRaw = typeof body.identifier === "string" ? body.identifier.trim() : "";
  const secretRaw = typeof body.secret === "string" ? body.secret : "";
  if (!identifierRaw) return { ok: false, errorAr: "اكتب الرقم أو البريد اللي بتدخل بيه على المنصة" };
  if (identifierRaw.length > MAX_IDENTIFIER) return { ok: false, errorAr: "الرقم أو البريد طويل زيادة" };
  if (secretRaw.length < MIN_SECRET) return { ok: false, errorAr: "كلمة المرور قصيرة — اكتبها كاملة" };
  if (secretRaw.length > MAX_SECRET) return { ok: false, errorAr: "كلمة المرور طويلة زيادة عن اللازم" };
  const label = typeof body.label === "string" ? sanitizeLabel(body.label, "") : "";
  return { ok: true, label: label || null, identifier: identifierRaw, secret: secretRaw };
}

async function createCredential(
  store: PlatformStore,
  authSecret: string,
  accountId: string,
  input: { label: string; identifier: string; secret: string },
): Promise<PlatformCredentialRecord> {
  const id = generateCredentialId();
  const now = new Date().toISOString();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const { kind, normalized } = classifyPlatformIdentifier(input.identifier);
  const identifierSealed = await sealPlatformValue({ authSecret, accountId, credentialId: id, field: "identifier", plaintext: normalized, iv });
  const secretSealed = await sealPlatformValue({ authSecret, accountId, credentialId: id, field: "secret", plaintext: input.secret, iv });
  const record: PlatformCredentialRecord = {
    id,
    accountId,
    label: sanitizeLabel(input.label, "بياناتي"),
    identifierKind: kind,
    identifierMasked: maskPlatformIdentifier(normalized, kind),
    identifierCipher: identifierSealed.cipher,
    secretCipher: secretSealed.cipher,
    iv: secretSealed.iv,
    createdAt: now,
    updatedAt: now,
  };
  await store.createCredential(record);
  return record;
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

  // ---- what the student has, and what is still missing ----
  if (method === "GET" && path === "/platforms") {
    return { status: 200, body: { ...(await snapshot()), configured: true } };
  }

  // ---- one credential, several platforms ----
  if (method === "POST" && path === "/credentials") {
    const input = readCredentialInput(body);
    if (!input.ok) return { status: 400, body: { errorAr: input.errorAr } };

    const platformKeys = normalizePlatformKeys(body.platformKeys);
    const fallbackLabel = platformKeys.length === 1 ? getStudyPlatform(platformKeys[0])?.nameAr ?? "بياناتي" : "بيانات المنصات";
    const credential = await createCredential(store, req.authSecret, accountId, {
      label: input.label ?? fallbackLabel,
      identifier: input.identifier,
      secret: input.secret,
    });
    for (const key of platformKeys) await connectPlatform(store, accountId, key, credential.id);

    return { status: 201, body: { ...(await snapshot()), credentialId: credential.id, configured: true } };
  }

  if (method === "POST" && path === "/platforms/connect") {
    const platform = getStudyPlatform(body.platformKey);
    if (!platform) return { status: 400, body: { errorAr: "المنصة دي مش معروفة" } };

    let credentialId = typeof body.credentialId === "string" ? body.credentialId : "";
    if (credentialId) {
      const existing = await store.getCredential(accountId, credentialId);
      if (!existing) return { status: 404, body: { errorAr: "البيانات دي مش موجودة — اعمل واحدة جديدة" } };
    } else {
      const input = readCredentialInput(body);
      if (!input.ok) return { status: 400, body: { errorAr: input.errorAr } };
      const created = await createCredential(store, req.authSecret, accountId, {
        label: input.label ?? platform.nameAr,
        identifier: input.identifier,
        secret: input.secret,
      });
      credentialId = created.id;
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

      const identifierRaw = typeof body.identifier === "string" ? body.identifier.trim() : "";
      const secretRaw = typeof body.secret === "string" ? body.secret : "";
      if (!identifierRaw && !secretRaw && !patch.label) {
        return { status: 400, body: { errorAr: "مفيش حاجة تتعدل" } };
      }
      if (identifierRaw && identifierRaw.length > MAX_IDENTIFIER) {
        return { status: 400, body: { errorAr: "الرقم أو البريد طويل زيادة" } };
      }
      if (secretRaw && (secretRaw.length < MIN_SECRET || secretRaw.length > MAX_SECRET)) {
        return { status: 400, body: { errorAr: "كلمة المرور مش مظبوطة — راجع طولها" } };
      }

      if (identifierRaw || secretRaw) {
        const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
        if (identifierRaw) {
          const { kind, normalized } = classifyPlatformIdentifier(identifierRaw);
          const sealed = await sealPlatformValue({ authSecret: req.authSecret, accountId, credentialId, field: "identifier", plaintext: normalized, iv });
          patch.identifierCipher = sealed.cipher;
          patch.identifierKind = kind;
          patch.identifierMasked = maskPlatformIdentifier(normalized, kind);
        }
        if (secretRaw) {
          const sealed = await sealPlatformValue({ authSecret: req.authSecret, accountId, credentialId, field: "secret", plaintext: secretRaw, iv });
          patch.secretCipher = sealed.cipher;
          patch.iv = sealed.iv;
        }
        // Both ciphertexts share one IV: re-sealing only the identifier would
        // leave the two halves under different IVs, so re-seal the secret too.
        if (identifierRaw && !secretRaw) {
          const plainSecret = await openPlatformValue({
            authSecret: req.authSecret,
            accountId,
            credentialId,
            field: "secret",
            cipher: existing.secretCipher,
            iv: existing.iv,
          });
          if (plainSecret) {
            const sealed = await sealPlatformValue({ authSecret: req.authSecret, accountId, credentialId, field: "secret", plaintext: plainSecret, iv });
            patch.secretCipher = sealed.cipher;
            patch.iv = sealed.iv;
          }
        }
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

export { isPlatformKey };
