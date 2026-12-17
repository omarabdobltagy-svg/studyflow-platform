import { describe, expect, it } from "vitest";
import {
  buildPlatformsSnapshot,
  classifyPlatformIdentifier,
  handlePlatformsHttp,
  maskPlatformIdentifier,
  openPlatformValue,
  sealPlatformValue,
  type PlatformConnectionRecord,
  type PlatformCredentialRecord,
  type PlatformStore,
} from "../platforms";

const SECRET = "test-auth-secret-for-credentials";

function memoryStore(): PlatformStore & { credentials: Map<string, PlatformCredentialRecord>; connections: Map<string, PlatformConnectionRecord> } {
  const credentials = new Map<string, PlatformCredentialRecord>();
  const connections = new Map<string, PlatformConnectionRecord>();
  const connKey = (accountId: string, platformKey: string) => `${accountId}::${platformKey}`;
  return {
    credentials,
    connections,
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
      connections.set(connKey(record.accountId, record.platformKey), record);
    },
    async deleteConnection(accountId, platformKey) {
      connections.delete(connKey(accountId, platformKey));
    },
    async deleteConnectionsForCredential(accountId, credentialId) {
      for (const [key, row] of connections) {
        if (row.accountId === accountId && row.credentialId === credentialId) connections.delete(key);
      }
    },
  };
}

const ACCOUNT = "u_test_account";

function request(path: string, method: string, body: unknown = {}) {
  return { path: `/api/core${path}`, method, body, accountId: ACCOUNT, authSecret: SECRET };
}

describe("platform credential encryption", () => {
  it("round-trips a value and refuses a ciphertext from another row", async () => {
    const sealed = await sealPlatformValue({
      authSecret: SECRET,
      accountId: ACCOUNT,
      credentialId: "pc_one",
      field: "secret",
      plaintext: "hunter2-not-real",
    });
    const opened = await openPlatformValue({
      authSecret: SECRET,
      accountId: ACCOUNT,
      credentialId: "pc_one",
      field: "secret",
      cipher: sealed.cipher,
      iv: sealed.iv,
    });
    expect(opened).toBe("hunter2-not-real");

    const moved = await openPlatformValue({
      authSecret: SECRET,
      accountId: ACCOUNT,
      credentialId: "pc_two",
      field: "secret",
      cipher: sealed.cipher,
      iv: sealed.iv,
    });
    expect(moved).toBeNull();

    const otherSecret = await openPlatformValue({
      authSecret: "another-secret",
      accountId: ACCOUNT,
      credentialId: "pc_one",
      field: "secret",
      cipher: sealed.cipher,
      iv: sealed.iv,
    });
    expect(otherSecret).toBeNull();
  });

  it("masks identifiers instead of returning them", () => {
    expect(maskPlatformIdentifier("01012345678", "phone")).toBe("010•••••78");
    expect(maskPlatformIdentifier("omar@example.com", "email")).toBe("om•••@example.com");
    expect(maskPlatformIdentifier("omarbuilder", "text")).toBe("om•••r");
  });

  it("classifies a phone, an email and a plain username", () => {
    expect(classifyPlatformIdentifier("01012345678").kind).toBe("phone");
    expect(classifyPlatformIdentifier(" Omar@Example.com ").normalized).toBe("omar@example.com");
    expect(classifyPlatformIdentifier("omar_2010").kind).toBe("text");
  });
});

describe("platform connections", () => {
  it("attaches one credential to several platforms and reports the sharing", async () => {
    const store = memoryStore();
    const created = await handlePlatformsHttp(
      request("/credentials", "POST", {
        identifier: "01012345678",
        secret: "same-password",
        label: "رقمي الأساسي",
        platformKeys: ["bassthalk", "englishawy"],
      }),
      store,
    );
    expect(created.status).toBe(201);

    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    const connected = snapshot.platforms.filter((p) => p.connected).map((p) => p.key);
    expect(connected).toEqual(["englishawy", "bassthalk"]);
    expect(snapshot.credentials).toHaveLength(1);
    expect(snapshot.credentials[0]!.platformKeys).toEqual(["englishawy", "bassthalk"]);
    expect(snapshot.credentials[0]!.identifierMasked).toBe("010•••••78");

    // The response never carries the password, and never carries the full number.
    const serialized = JSON.stringify(created.body);
    expect(serialized).not.toContain("same-password");
    expect(serialized).not.toContain("01012345678");
  });

  it("connects a platform to an existing credential instead of retyping it", async () => {
    const store = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "pw-1234", platformKeys: ["bassthalk"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;

    const res = await handlePlatformsHttp(
      request("/platforms/connect", "POST", { platformKey: "qaisar", credentialId }),
      store,
    );
    expect(res.status).toBe(200);
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.platforms.find((p) => p.key === "qaisar")?.connected).toBe(true);
    expect(snapshot.credentials).toHaveLength(1);
  });

  it("disconnects one platform and leaves the credential alone", async () => {
    const store = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "pw-1234", platformKeys: ["bassthalk", "englishawy"] }),
      store,
    );
    const res = await handlePlatformsHttp(request("/platforms/disconnect", "POST", { platformKey: "bassthalk" }), store);
    expect(res.status).toBe(200);
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.platforms.find((p) => p.key === "bassthalk")?.connected).toBe(false);
    expect(snapshot.platforms.find((p) => p.key === "englishawy")?.connected).toBe(true);
    expect(snapshot.credentials).toHaveLength(1);
  });

  it("deleting a credential disconnects every platform that shared it", async () => {
    const store = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "pw-1234", platformKeys: ["bassthalk", "qaisar"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;
    const res = await handlePlatformsHttp(request(`/credentials/${credentialId}`, "DELETE"), store);
    expect(res.status).toBe(200);
    const snapshot = await buildPlatformsSnapshot(store, ACCOUNT);
    expect(snapshot.credentials).toHaveLength(0);
    expect(snapshot.platforms.every((p) => !p.connected)).toBe(true);
  });

  it("edits the password in one place without ever echoing it", async () => {
    const store = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "old-password", platformKeys: ["bassthalk"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;
    const before = store.credentials.get(credentialId)!;

    const res = await handlePlatformsHttp(
      request(`/credentials/${credentialId}`, "PATCH", { secret: "new-password", label: "بيانات الترم" }),
      store,
    );
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("new-password");

    const after = store.credentials.get(credentialId)!;
    expect(after.secretCipher).not.toBe(before.secretCipher);
    expect(after.label).toBe("بيانات الترم");
    const opened = await openPlatformValue({
      authSecret: SECRET,
      accountId: ACCOUNT,
      credentialId,
      field: "secret",
      cipher: after.secretCipher,
      iv: after.iv,
    });
    expect(opened).toBe("new-password");
  });

  it("keeps one account's credentials invisible to another", async () => {
    const store = memoryStore();
    await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "pw-1234", platformKeys: ["bassthalk"] }),
      store,
    );
    const credentialId = (await buildPlatformsSnapshot(store, ACCOUNT)).credentials[0]!.id;
    const otherAccount = {
      path: `/api/core/credentials/${credentialId}`,
      method: "DELETE",
      body: {},
      accountId: "u_someone_else",
      authSecret: SECRET,
    };
    const res = await handlePlatformsHttp(otherAccount, store);
    expect(res.status).toBe(404);
    expect(store.credentials.has(credentialId)).toBe(true);
  });

  it("rejects an unknown platform and an empty password", async () => {
    const store = memoryStore();
    const unknown = await handlePlatformsHttp(request("/platforms/connect", "POST", { platformKey: "not-a-platform" }), store);
    expect(unknown.status).toBe(400);

    const empty = await handlePlatformsHttp(
      request("/credentials", "POST", { identifier: "01012345678", secret: "", platformKeys: ["bassthalk"] }),
      store,
    );
    expect(empty.status).toBe(400);
  });
});
