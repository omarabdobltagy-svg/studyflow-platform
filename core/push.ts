/**
 * Web Push, written here instead of pulled from a library.
 *
 * The Worker has WebCrypto and no node_modules it can rely on at runtime, and a
 * reminder the phone cannot receive is not a reminder. Two pieces make it work:
 *
 *   1. VAPID (RFC 8292) proves to the push service that this Worker is the one
 *      application allowed to send to that subscription. It is a signed JWT
 *      whose public half is baked into the subscription request.
 *   2. aes128gcm (RFC 8291) keeps the text private from the push service itself:
 *      the payload is encrypted with a key derived from the browser's own public
 *      key, so Google's or Mozilla's servers only forward bytes they cannot read.
 *
 * Nothing here knows about plans or copy. It takes a string and a subscription
 * and reports what the push service said.
 */

/**
 * TS 5.9 types a plain Uint8Array as Uint8Array<ArrayBufferLike>, which WebCrypto
 * and fetch refuse as a BufferSource. Everything in this file is ArrayBuffer
 * backed, so the alias says so once instead of casting at every call.
 */
type Bytes = Uint8Array<ArrayBuffer>;

export interface PushSubscriptionRecord {
  endpoint: string;
  /** The browser's public key, base64url, 65-byte uncompressed P-256 point. */
  p256dh: string;
  /** The browser's shared auth secret, base64url, 16 bytes. */
  auth: string;
}

export interface VapidConfig {
  /** base64url public key, 65-byte uncompressed point. Ships to the client. */
  publicKey: string;
  /** The private half as a JWK, kept as a Worker secret. */
  privateJwk: JsonWebKey;
  /** "mailto:…" the push service can use to reach the sender. */
  subject: string;
}

export interface PushResult {
  /** HTTP status from the push service. 201/200 means it took the message. */
  status: number;
  /** True when the subscription is dead and should be deleted. */
  gone: boolean;
  detail?: string;
}

const encoder = new TextEncoder();

export function b64urlToBytes(value: string): Bytes {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.length % 4 === 0 ? normalized : normalized + "=".repeat(4 - (normalized.length % 4));
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function bytesToB64url(bytes: Bytes | Uint8Array): string {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 1) raw += String.fromCharCode(bytes[i]);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatBytes(...parts: Bytes[]): Bytes {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function uint32(value: number): Bytes {
  return new Uint8Array([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

/** RFC 5869 with SHA-256. salt and info are the parts that differ per use. */
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const base = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    base,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** The aes128gcm body: header (salt, record size, key id) then one record. */
export async function encryptPushPayload(
  payload: Bytes,
  p256dh: string,
  auth: string,
): Promise<Bytes> {
  const uaPublic = b64urlToBytes(p256dh);
  const authSecret = b64urlToBytes(auth);

  const asKeys = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const asPublicRaw: Bytes = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret: Bytes = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256),
  );

  const keyInfo = concatBytes(encoder.encode("WebPush: info\0"), uaPublic, asPublicRaw);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);

  const salt: Bytes = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // 0x02 is the last-record delimiter of RFC 8188.
  const plaintext = concatBytes(payload, new Uint8Array([2]));
  const ciphertext: Bytes = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plaintext),
  );

  const recordSize = 4096;
  const header = concatBytes(salt, uint32(recordSize), new Uint8Array([asPublicRaw.length]), asPublicRaw);
  return concatBytes(header, ciphertext);
}

/** ES256 over the VAPID claims. The signature is raw r||s, which is what WebCrypto returns. */
export async function vapidAuthorization(endpoint: string, config: VapidConfig, nowMs = Date.now()): Promise<string> {
  const audience = new URL(endpoint).origin;
  const header = bytesToB64url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(
    encoder.encode(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(nowMs / 1000) + 12 * 60 * 60,
        sub: config.subject,
      }),
    ),
  );
  const signingInput = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    { ...config.privateJwk, kty: "EC", crv: "P-256" },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(signingInput)),
  );
  return `vapid t=${signingInput}.${bytesToB64url(signature)}, k=${config.publicKey}`;
}

/**
 * Send one message. A 404 or 410 is the push service saying this subscription
 * will never work again; the caller deletes it instead of retrying forever.
 */
export async function sendWebPush(
  config: VapidConfig,
  subscription: PushSubscriptionRecord,
  message: unknown,
): Promise<PushResult> {
  const payload = encoder.encode(JSON.stringify(message));
  const body = await encryptPushPayload(payload, subscription.p256dh, subscription.auth);
  const authorization = await vapidAuthorization(subscription.endpoint, config);
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      authorization,
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: "86400",
      urgency: "normal",
    },
    body,
  });
  let detail: string | undefined;
  if (response.status >= 400) {
    detail = (await response.text().catch(() => "")).slice(0, 200);
  }
  return {
    status: response.status,
    gone: response.status === 404 || response.status === 410,
    detail,
  };
}

/** Reads the three Worker values into a config, or null when push is not set up. */
export function readVapidConfig(env: {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
}): VapidConfig | null {
  const publicKey = (env.VAPID_PUBLIC_KEY || "").trim();
  const rawPrivate = (env.VAPID_PRIVATE_JWK || "").trim();
  if (!publicKey || !rawPrivate) return null;
  try {
    const privateJwk = JSON.parse(rawPrivate) as JsonWebKey;
    if (!privateJwk || !privateJwk.d || !privateJwk.x || !privateJwk.y) return null;
    return { publicKey, privateJwk, subject: (env.VAPID_SUBJECT || "https://mehwar-omar.studyflow-omar.workers.dev").trim() };
  } catch (_) {
    return null;
  }
}
