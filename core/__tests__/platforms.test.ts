import { describe, expect, it } from "vitest";
import {
  buildPlatformsSnapshot,
  classifyPlatformIdentifier,
  handlePlatformsHttp,
  maskPlatformIdentifier,
  type PlatformConnectionRecord,
  type PlatformCredentialRecord,
  type PlatformStore,
} from "../platforms";
import { assertServerMayFetch, isAccountRequiredPlatformHost } from "../platform-access";

const ACCOUNT = "u_test_account";

function memoryStore() {
  const credentials = new Map<string, PlatformCredentialRecord>();
  const connections = new Map<string, PlatformConnectionRecord>();
  const key = (a: string, p: string) => `${a}::${p}`;
  const store: PlatformStore = {
    async listCredentials(accountId) {
      return [...credentials.values()].filter((row) => row.accountId === accountId);
    },
    async getCredential(accountId, credentialId) {
      const row = credentials.get(credentialId);
      return row && row.accountId === accountId ? row : null;
    },
    async createCredential(record) {
      credentials.set(record.id, record);
    },
    async updateCredential(accountId, credentialId, patch) {
      const row = credentials.get(credentialId);
      if (!row || row.accountId !== accountId) return;
      credentials.set(credentialId, { ...row, ...patch });
    },
    async deleteCredential(accountId, credentialId) {
      const row = credentials.get(credentialId);
      if (row && row.accountId === accountId) credentials.delete(credentialId);
    },
    async listConnections(accountId) {
      return [...connections.values()].filter((row) => row.accountId === accountId);
    },
    async upsertConnection(record) {
      connections.set(key(record.accountId, record.platformKey), record);
    },
    async deleteConnection(accountId, platformKey) {
      connections.delete(key(accountId, platformKey));
    },
    async deleteConnectionsForCredential(accountId, credentialId) {
      for (const [k, row] of connections) {
        if (row.accountId === accountId && row.credentialId === credentialId) connections.delete(k);
      }
    },
  };
  return { store, credentials, connections };
}

const request = (path: string, method: string, body: unknown = {}, accountId = ACCOUNT) => ({
  path: `/api/core${path}`,
  method,
  body,
  accountId,
  authSecret: "unused-by-this-module",
});

describe("platform read policy", () => {
  it("refuses a server-side read of an account-required platform", () => {
    expect(isAccountRequiredPlatformHost("https://bassthalk.com/userprofile/")).toBe(true);
    expect(isAccountRequiredPlatformHost("https://www.mrenglishawy.com/login")).toBe(true);
    expect(isAccountRequiredPlatformHost("https://gomaa-elsayed.com/years/2")).toBe(true);
    expect(isAccountRequiredPlatformHost("https://barmagthalk.pyramitech.com/")).toBe(true);
    expect(() => assertServerMayFetch("https://bassthalk.com/")).toThrow();
  });

  it("still allows public sources that are not a student's account", () => {
    expect(isAccountRequiredPlatformHost("https://www.youtube.com/feeds/videos.xml?channel_id=UC123")).toBe(false);
    expect(() => assertServerMayFetch("https://www.youtube.com/feeds/videos.xml?channel_id=UC123")).not.toThrow();
  });
});

describe("platform credentials", () => {
  it("keeps the number as a mask and never stores a password", async () => {
    const { store, credentials } = memoryStore();
    const res = await handlePlatformsHttp(
      request("/credentials", "POST", {
        identifier: "01012345678",
        label: "رقمي الأساسي",
        platformKeys: ["bassthalk", "englishawy"],
      }),
      store,
    );
    expect(res.status).toBe(201);

    const stored = [...credentials.values()][0]!;
    expect(stored.identifierMasked).toBe("010•••••78");
    expect(JSON.stringify(stored)).not.toContain("01012345678");
    expect(Object.keys(stored)).not.toContain("secretCipher");

    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("01012345678");
  });

  it("refuses a password that a client tries to send", async () => {
    const { store } = memoryStore();
    const res = await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "hunter2", platformKeys: ["bassthalk"] }),
      store,
    );
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
  });

  it("attaches one credential to several platforms and reports the sharing", async () => {
    const { store } = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", platformKeys: ["bassthalk", "englishawy"] }),
      store,
    );
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.platforms.filter((p) => p.connected).map((p) => p.key)).toEqual(["englishawy", "bassthalk"]);
    expect(snapshot.credentials[0]!.platformKeys).toEqual(["englishawy", "bassthalk"]);
    expect(snapshot.readPolicy).toBe("device-only");
    expect(snapshot.platforms.every((p) => p.readFrom === "device")).toBe(true);
  });

  it("connects to an existing credential, disconnects one platform, and keeps the rest", async () => {
    const { store } = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", platformKeys: ["bassthalk"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;

    const connected = await handlePlatformsHttp(
      request("/platforms/connect", "POST", { platformKey: "qaisar", credentialId }),
      store,
    );
    expect(connected.status).toBe(200);

    await handlePlatformsHttp(request("/platforms/disconnect", "POST", { platformKey: "bassthalk" }), store);
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.platforms.find((p) => p.key === "bassthalk")?.connected).toBe(false);
    expect(snapshot.platforms.find((p) => p.key === "qaisar")?.connected).toBe(true);
    expect(snapshot.credentials).toHaveLength(1);
  });

  it("deleting a credential disconnects every platform that shared it", async () => {
    const { store } = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", platformKeys: ["bassthalk", "qaisar"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;
    await handlePlatformsHttp(request(`/credentials/${credentialId}`, "DELETE"), store);
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.credentials).toHaveLength(0);
    expect(snapshot.platforms.every((p) => !p.connected)).toBe(true);
  });

  it("keeps one account's rows invisible to another", async () => {
    const { store, credentials } = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", platformKeys: ["bassthalk"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;
    const res = await handlePlatformsHttp(
      request(`/credentials/${credentialId}`, "DELETE", {}, "u_someone_else"),
      store,
    );
    expect(res.status).toBe(404);
    expect(credentials.has(credentialId)).toBe(true);
  });

  it("masks and classifies identifiers", () => {
    expect(maskPlatformIdentifier("01012345678", "phone")).toBe("010•••••78");
    expect(maskPlatformIdentifier("omar@example.com", "email")).toBe("om•••@example.com");
    expect(classifyPlatformIdentifier(" Omar@Example.com ").normalized).toBe("omar@example.com");
  });
});
