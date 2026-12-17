import { LOGIN_WINDOW_MS, type LoginAttemptRecord, type LoginThrottleStore } from "../core/auth";
import type { PlatformConnectionRecord, PlatformCredentialRecord, PlatformStore } from "../core/platforms";
import type { D1Like } from "./d1-store";

/**
 * Platform credentials in D1, encrypted.
 *
 * This store only ever moves ciphertext and the masked identifier. The plain
 * secret is handled in core/platforms.ts, sealed before it gets here, and is
 * never written to a column, a log line or a response.
 */

interface CredentialRow {
  id: string;
  account_id: string;
  label: string;
  identifier_kind: string;
  identifier_masked: string;
  identifier_cipher: string;
  secret_cipher: string;
  iv: string;
  created_at: string;
  updated_at: string;
}

interface ConnectionRow {
  account_id: string;
  platform_key: string;
  credential_id: string;
  connected_at: string;
  updated_at: string;
}

function toCredential(row: CredentialRow): PlatformCredentialRecord {
  return {
    id: row.id,
    accountId: row.account_id,
    label: row.label,
    identifierKind:
      row.identifier_kind === "phone" ? "phone" : row.identifier_kind === "email" ? "email" : "text",
    identifierMasked: row.identifier_masked,
    identifierCipher: row.identifier_cipher,
    secretCipher: row.secret_cipher,
    iv: row.iv,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createD1PlatformStore(db: D1Like): PlatformStore {
  return {
    async listCredentials(accountId: string) {
      const rows = await db
        .prepare("SELECT * FROM platform_credentials WHERE account_id = ?1 ORDER BY created_at ASC")
        .bind(accountId)
        .all<CredentialRow>();
      return (rows.results ?? []).map(toCredential);
    },
    async getCredential(accountId: string, credentialId: string) {
      const row = await db
        .prepare("SELECT * FROM platform_credentials WHERE account_id = ?1 AND id = ?2")
        .bind(accountId, credentialId)
        .first<CredentialRow>();
      return row ? toCredential(row) : null;
    },
    async createCredential(record: PlatformCredentialRecord) {
      await db
        .prepare(
          `INSERT INTO platform_credentials
            (id, account_id, label, identifier_kind, identifier_masked,
             identifier_cipher, secret_cipher, iv, created_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
        )
        .bind(
          record.id,
          record.accountId,
          record.label,
          record.identifierKind,
          record.identifierMasked,
          record.identifierCipher,
          record.secretCipher,
          record.iv,
          record.createdAt,
          record.updatedAt,
        )
        .run();
    },
    async updateCredential(accountId, credentialId, patch) {
      const sets: string[] = [];
      const values: unknown[] = [];
      const push = (column: string, value: unknown) => {
        values.push(value);
        sets.push(`${column} = ?${values.length}`);
      };
      if (patch.label !== undefined) push("label", patch.label);
      if (patch.identifierKind !== undefined) push("identifier_kind", patch.identifierKind);
      if (patch.identifierMasked !== undefined) push("identifier_masked", patch.identifierMasked);
      if (patch.identifierCipher !== undefined) push("identifier_cipher", patch.identifierCipher);
      if (patch.secretCipher !== undefined) push("secret_cipher", patch.secretCipher);
      if (patch.iv !== undefined) push("iv", patch.iv);
      push("updated_at", patch.updatedAt ?? new Date().toISOString());
      values.push(accountId, credentialId);
      await db
        .prepare(
          `UPDATE platform_credentials SET ${sets.join(", ")} WHERE account_id = ?${values.length - 1} AND id = ?${values.length}`,
        )
        .bind(...values)
        .run();
    },
    async deleteCredential(accountId: string, credentialId: string) {
      await db
        .prepare("DELETE FROM platform_credentials WHERE account_id = ?1 AND id = ?2")
        .bind(accountId, credentialId)
        .run();
    },
    async listConnections(accountId: string) {
      const rows = await db
        .prepare("SELECT * FROM platform_connections WHERE account_id = ?1")
        .bind(accountId)
        .all<ConnectionRow>();
      return (rows.results ?? []).map(
        (row): PlatformConnectionRecord => ({
          accountId: row.account_id,
          platformKey: row.platform_key,
          credentialId: row.credential_id,
          connectedAt: row.connected_at,
          updatedAt: row.updated_at,
        }),
      );
    },
    async upsertConnection(record: PlatformConnectionRecord) {
      await db
        .prepare(
          `INSERT INTO platform_connections (account_id, platform_key, credential_id, connected_at, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT(account_id, platform_key) DO UPDATE SET
             credential_id = excluded.credential_id,
             connected_at = excluded.connected_at,
             updated_at = excluded.updated_at`,
        )
        .bind(record.accountId, record.platformKey, record.credentialId, record.connectedAt, record.updatedAt)
        .run();
    },
    async deleteConnection(accountId: string, platformKey: string) {
      await db
        .prepare("DELETE FROM platform_connections WHERE account_id = ?1 AND platform_key = ?2")
        .bind(accountId, platformKey)
        .run();
    },
    async deleteConnectionsForCredential(accountId: string, credentialId: string) {
      await db
        .prepare("DELETE FROM platform_connections WHERE account_id = ?1 AND credential_id = ?2")
        .bind(accountId, credentialId)
        .run();
    },
  };
}

/**
 * Wrong-password counters in D1, so a lockout is not forgotten when the isolate
 * that counted the failures is recycled.
 */
export function createD1LoginThrottle(db: D1Like): LoginThrottleStore {
  const read = async (key: string): Promise<LoginAttemptRecord> => {
    const row = await db
      .prepare("SELECT failures, window_start_ms FROM auth_login_attempts WHERE identifier_key = ?1")
      .bind(key)
      .first<{ failures: number; window_start_ms: number }>();
    return row ? { failures: row.failures, windowStartMs: row.window_start_ms } : { failures: 0, windowStartMs: 0 };
  };

  return {
    status: read,
    async fail(key: string) {
      const now = Date.now();
      const previous = await read(key);
      const withinWindow = previous.windowStartMs > 0 && now - previous.windowStartMs < LOGIN_WINDOW_MS;
      const next: LoginAttemptRecord = withinWindow
        ? { failures: previous.failures + 1, windowStartMs: previous.windowStartMs }
        : { failures: 1, windowStartMs: now };
      await db
        .prepare(
          `INSERT INTO auth_login_attempts (identifier_key, failures, window_start_ms, updated_at)
           VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(identifier_key) DO UPDATE SET
             failures = excluded.failures,
             window_start_ms = excluded.window_start_ms,
             updated_at = excluded.updated_at`,
        )
        .bind(key, next.failures, next.windowStartMs, new Date(now).toISOString())
        .run();
      return next;
    },
    async reset(key: string) {
      await db.prepare("DELETE FROM auth_login_attempts WHERE identifier_key = ?1").bind(key).run();
    },
  };
}
