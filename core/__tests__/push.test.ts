/**
 * The reminder is only real if a browser can read what the Worker sent.
 *
 * This test does the browser's half of RFC 8291: it makes a subscription key,
 * encrypts a message with the Worker's code, then derives the same keys the
 * browser would derive and decrypts. If the two halves ever drift, this fails
 * here instead of failing silently on a student's phone.
 */

import { describe, expect, it } from "vitest";
import { b64urlToBytes, bytesToB64url, encryptPushPayload, vapidAuthorization } from "../push";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

describe("push payload", () => {
  it("decrypts with the browser's keys and nothing else", async () => {
    const ua = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ])) as CryptoKeyPair;
    const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const message = { title: "مِحور", body: "خطة النهاردة: ٤ عناصر" };

    const body = await encryptPushPayload(
      encoder.encode(JSON.stringify(message)),
      bytesToB64url(uaPublic),
      bytesToB64url(auth),
    );

    // The browser reads the header the same way a push client does.
    const salt = body.slice(0, 16);
    const keyIdLength = body[20];
    const asPublic = body.slice(21, 21 + keyIdLength);
    const ciphertext = body.slice(21 + keyIdLength);

    const asKey = await crypto.subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const shared = new Uint8Array(
      await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256),
    );
    const ikm = await hkdf(auth, shared, concatBytes(encoder.encode("WebPush: info\0"), uaPublic, asPublic), 32);
    const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
    const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
    const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, aes, ciphertext));

    expect(plain[plain.length - 1]).toBe(2);
    expect(JSON.parse(decoder.decode(plain.slice(0, plain.length - 1)))).toEqual(message);
    expect(keyIdLength).toBe(65);
  });
});

describe("vapid header", () => {
  it("signs claims the push service can verify with the public key", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const publicKey = bytesToB64url(publicRaw);

    const header = await vapidAuthorization("https://push.example/send/1", {
      publicKey,
      privateJwk: jwk,
      subject: "https://mehwar-omar.studyflow-omar.workers.dev",
    });

    const token = header.replace(/^vapid t=/, "").split(", k=")[0];
    const [head, claims, signature] = token.split(".");
    const verified = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      b64urlToBytes(signature),
      encoder.encode(`${head}.${claims}`),
    );
    expect(verified).toBe(true);
    expect(JSON.parse(decoder.decode(b64urlToBytes(claims)))).toMatchObject({
      aud: "https://push.example",
      sub: "https://mehwar-omar.studyflow-omar.workers.dev",
    });
    expect(header.endsWith(`k=${publicKey}`)).toBe(true);
  });
});
