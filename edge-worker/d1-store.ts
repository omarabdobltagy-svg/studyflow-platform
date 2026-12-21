import type { AuthAccountRecord, AuthAccountStore, AuthConsentInput } from "../core/auth";
import type { CoreStateStore } from "../core/http";
import type { CoreState } from "../core/types";
import { createScenarioState } from "../core/scenarios";

/**
 * D1 is the source of truth for accounts and for each signed-in student's plan.
 * KV stays as the guest scratchpad: a visitor who has not signed up yet still
 * gets a working demo, and their work is carried into their account when they
 * register (core/auth.ts already does that migration).
 */

interface D1Result<T> {
  results?: T[];
  success?: boolean;
}

interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Like {
  prepare(query: string): D1Prepared;
  batch(statements: D1Prepared[]): Promise<unknown[]>;
}

interface AccountRow {
  id: string;
  identifier_normalized: string;
  identifier_kind: string;
  display_name: string;
  password_salt_hex: string;
  password_hash_hex: string;
  created_at: string;
  updated_at: string;
  /* Added by 0008; a database that has not run it yet answers undefined, which
     is the same as "generation zero, never verified". */
  session_epoch?: number;
  email_verified_at?: string | null;
  recovery_email?: string | null;
  pending_email?: string | null;
  /* Added by 0011; undefined on a database that has not run it, which is the
     same as "not personal". */
  personal_scope?: number | null;
  /* Added by 0012: what he agreed to, and when the free fortnight ends. */
  terms_version?: string | null;
  terms_accepted_at?: string | null;
  guardian_consent_at?: string | null;
  guardian_phone?: string | null;
  trial_ends_at?: string | null;
  /* Added by 0013: 'active' | 'device_limit'. Undefined on a database that has
     not run it yet, which reads as "no trial recorded". */
  trial_status?: string | null;
  waitlist_track?: string | null;
  waitlist_since?: string | null;
}

function toRecord(row: AccountRow): AuthAccountRecord {
  return {
    id: row.id,
    identifierNormalized: row.identifier_normalized,
    identifierKind: row.identifier_kind === "phone" ? "phone" : "email",
    displayName: row.display_name,
    passwordSaltHex: row.password_salt_hex,
    passwordHashHex: row.password_hash_hex,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sessionEpoch: row.session_epoch ?? 0,
    emailVerifiedAt: row.email_verified_at ?? null,
    recoveryEmail: row.recovery_email ?? null,
    pendingEmail: row.pending_email ?? null,
    personalScope: Number(row.personal_scope ?? 0) === 1,
    termsVersion: row.terms_version ?? null,
    termsAcceptedAt: row.terms_accepted_at ?? null,
    guardianConsentAt: row.guardian_consent_at ?? null,
    guardianPhone: row.guardian_phone ?? null,
    trialEndsAt: row.trial_ends_at ?? null,
    trialStatus:
      row.trial_status === "active" || row.trial_status === "device_limit" ? row.trial_status : null,
    waitlistTrack: row.waitlist_track ?? null,
    waitlistSince: row.waitlist_since ?? null,
  };
}

export function createD1AccountStore(db: D1Like): AuthAccountStore {
  return {
    async findByIdentifier(normalized: string) {
      const row = await db
        .prepare("SELECT * FROM accounts WHERE identifier_normalized = ?1")
        .bind(normalized)
        .first<AccountRow>();
      return row ? toRecord(row) : null;
    },
    async findById(userId: string) {
      const row = await db.prepare("SELECT * FROM accounts WHERE id = ?1").bind(userId).first<AccountRow>();
      return row ? toRecord(row) : null;
    },
    async findByRecoveryEmail(normalized: string) {
      try {
        const row = await db
          .prepare("SELECT * FROM accounts WHERE recovery_email = ?1")
          .bind(normalized)
          .first<AccountRow>();
        return row ? toRecord(row) : null;
      } catch (error) {
        /* عمود مش موجود على قاعدة لسه ما شغّلتش 0009: ده «مفيش»، وردّه null
           صح. أي خطأ تاني (D1 وقع، استعلام غلط) بيتقال في اللوج — من غيره
           كان بيبان كأنه «مفيش حساب بالبريد ده»، والطالب يفضل يحاول من غير
           ما حد يعرف إن فيه عطل. */
        console.error("findByRecoveryEmail failed", error instanceof Error ? error.message : String(error));
        return null;
      }
    },
    async create(record: AuthAccountRecord) {
      await db
        .prepare(
          `INSERT INTO accounts
            (id, identifier_normalized, identifier_kind, display_name,
             password_salt_hex, password_hash_hex, created_at, updated_at,
             terms_version, terms_accepted_at, guardian_consent_at, guardian_phone, trial_ends_at,
             trial_status, waitlist_track, waitlist_since)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)`,
        )
        .bind(
          record.id,
          record.identifierNormalized,
          record.identifierKind,
          record.displayName,
          record.passwordSaltHex,
          record.passwordHashHex,
          record.createdAt,
          record.updatedAt,
          record.termsVersion ?? null,
          record.termsAcceptedAt ?? null,
          record.guardianConsentAt ?? null,
          record.guardianPhone ?? null,
          record.trialEndsAt ?? null,
          record.trialStatus ?? null,
          record.waitlistTrack ?? null,
          record.waitlistSince ?? null,
        )
        .run();
    },
    /* الموافقة اللي بتتاخد بعد التسجيل (حساب قديم أو نص اتغير). الحقول بتتكتب
       مع بعض في نفس الصف، عشان مايبقاش في حساب موافق على الشروط من غير إقرار
       ولي الأمر. */
    async recordConsent(userId: string, consent: AuthConsentInput) {
      await db
        .prepare(
          `UPDATE accounts
              SET terms_version = ?2, terms_accepted_at = ?3, guardian_consent_at = ?4,
                  guardian_phone = COALESCE(?5, guardian_phone), updated_at = ?3
            WHERE id = ?1`,
        )
        .bind(userId, consent.termsVersion, consent.acceptedAt, consent.guardianConsentAt, consent.guardianPhone)
        .run();
    },
  };
}

/* One answer per account per isolate: the column changes only when someone
   means it to, and this is read on every load. */
const personalScopeCache = new Map<string, boolean>();

export function createD1StateStore(db: D1Like): CoreStateStore {
  async function personalScopeFor(userId: string): Promise<boolean> {
    const cached = personalScopeCache.get(userId);
    if (cached !== undefined) return cached;
    try {
      const row = await db
        .prepare("SELECT personal_scope FROM accounts WHERE id = ?1")
        .bind(userId)
        .first<{ personal_scope: number | null }>();
      const value = Number(row?.personal_scope ?? 0) === 1;
      personalScopeCache.set(userId, value);
      return value;
    } catch (error) {
      /* نفس القاعدة: عمود ناقص معناها «مش شخصي»، لكن خطأ حقيقي بيتقال في
         اللوج بدل ما يتحوّل بصمت لـ«مش شخصي» (وده بيغيّر اللي الطالب بيشوفه). */
      console.error("personalScopeFor failed", error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  async function saveState(studentKey: string, state: CoreState): Promise<void> {
    await db
      .prepare(
        `INSERT INTO states (student_key, payload, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(student_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      )
      .bind(studentKey, JSON.stringify(state), new Date().toISOString())
      .run();
  }

  return {
    async load(studentKey: string): Promise<CoreState | null> {
      const row = await db
        .prepare("SELECT payload FROM states WHERE student_key = ?1")
        .bind(studentKey)
        .first<{ payload: string }>();
      if (!row?.payload) return null;
      try {
        const state = JSON.parse(row.payload) as CoreState;
        /* The plan needs to know whether this account's own book is its to use.
           That fact lives on the account row, so it is read here and copied onto
           the student the planner reads. A state saved before this existed
           simply carries no answer, which reads as "not personal". */
        if (state.student && studentKey.startsWith("user:")) {
          state.student.personalScope = await personalScopeFor(studentKey.slice("user:".length));
        }
        /* `isSeed` is not a student setting: it means "this is the demo state".
           A real account inherited it from a guest draft before 21 Dec, and it
           carried Omar's book positions and exclusions into someone else's plan.
           Corrected here, once, and logged with the account and the time.
           `personalScope` is deliberately untouched: it comes from the account
           row above, so the account it belongs to keeps its own positions. */
        if (state.isSeed === true && studentKey.startsWith("user:")) {
          state.isSeed = false;
          /* The stored plan was built with the demo rules; blank the curriculum
             stamp so the next read rebuilds it for a real student. */
          state.curriculumVersion = "";
          await saveState(studentKey, state);
          console.log(
            JSON.stringify({ event: "state.isSeed.corrected", studentKey, at: new Date().toISOString() }),
          );
        }
        return state;
      } catch {
        return null;
      }
    },
    save: saveState,
    async clear(studentKey: string): Promise<void> {
      await db.prepare("DELETE FROM states WHERE student_key = ?1").bind(studentKey).run();
    },
  };
}

/**
 * KV remains the guest scratchpad, with the in-isolate cache as a last resort.
 *
 * The key carries a schema version. Bumping it orphans every entry written by
 * an older build instead of deleting anything: the stale snapshot is simply
 * never looked up again and ages out on its own TTL. v2 -> v3 because the
 * stored programme titles baked a count into the string.
 */
export function createGuestStateStore(
  kv:
    | {
        get(key: string): Promise<string | null>;
        put(key: string, value: string): Promise<void>;
        /* Real KV namespaces can delete; the narrow test doubles cannot. */
        delete?(key: string): Promise<void>;
      }
    | undefined,
  isolateCache: Map<string, CoreState>,
): CoreStateStore {
  return {
    async load(studentKey: string): Promise<CoreState | null> {
      if (kv) {
        try {
          const raw = await kv.get(`sie:v4:${studentKey}`);
          if (raw) {
            const parsed = JSON.parse(raw) as CoreState;
            isolateCache.set(studentKey, parsed);
            return structuredClone(parsed);
          }
        } catch {
          /* fall through to the isolate cache */
        }
      }
      if (isolateCache.has(studentKey)) return structuredClone(isolateCache.get(studentKey)!);
      return null;
    },
    async save(studentKey: string, state: CoreState): Promise<void> {
      isolateCache.set(studentKey, structuredClone(state));
      if (kv) {
        try {
          await kv.put(`sie:v4:${studentKey}`, JSON.stringify(state));
        } catch {
          /* a transient KV error must not lose the in-isolate copy */
        }
      }
    },
    /* Both copies go: the isolate cache answers before KV does, so a clear
       that only touched KV would still hand the old draft back. */
    async clear(studentKey: string): Promise<void> {
      isolateCache.delete(studentKey);
      if (!kv) return;
      try {
        if (kv.delete) {
          await kv.delete(`sie:v4:${studentKey}`);
          return;
        }
        /* A KV binding without delete: overwrite instead of leaving the old
           draft for the next cold start to find. */
        await kv.put(`sie:v4:${studentKey}`, JSON.stringify(createScenarioState("empty")));
      } catch {
        /* the stored copy ages out with its own TTL */
      }
    },
  };
}

/**
 * Everything an account owns, in the order that leaves nothing reachable.
 *
 * The account row goes last: until it is gone the student can still sign in,
 * so a run that fails halfway leaves a working account with some empty tables
 * rather than a student locked out of a half-deleted one. Tables a deployment
 * has not migrated yet are skipped, not fatal.
 */
export async function deleteAccountData(
  db: D1Like,
  userId: string,
  identifierNormalized: string,
): Promise<void> {
  const userKey = `user:${userId}`;
  const owned: { sql: string; value: string }[] = [
    { sql: "DELETE FROM states WHERE student_key = ?1", value: userKey },
    { sql: "DELETE FROM platform_connections WHERE account_id = ?1", value: userId },
    { sql: "DELETE FROM platform_credentials WHERE account_id = ?1", value: userId },
    { sql: "DELETE FROM push_subscriptions WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM read_tokens WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM telegram_links WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM telegram_chats WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM ai_analysis WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM auth_login_attempts WHERE identifier_key = ?1", value: `login:${identifierNormalized}` },
    /* الصفوف اللي كانت بتفضل بعد الحذف. مش محتوى، بس كل واحد فيها بيقول حاجة
       عن حساب مش موجود: بريده في طلب تأكيد، أو توكّن استرجاع لسه صالح، أو
       عدّاد مكالمات الموديل، أو سطر في سجل الأخطاء. «بياناته بتتمسح» مايصحّش
       تبقى غير صح. */
    { sql: "DELETE FROM ai_rate WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM password_resets WHERE account_id = ?1", value: userId },
    { sql: "DELETE FROM email_verifications WHERE account_id = ?1", value: userId },
    { sql: "DELETE FROM error_log WHERE user_id = ?1", value: userId },
    /* جداول ولي الأمر. `guardian_phones` فيها رقم تليفون أب أو أم، والطالب
       قاصر: حساب «اتمسح» ورقم ولي أمره لسه في القاعدة مش حذف. */
    { sql: "DELETE FROM guardian_phones WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM guardian_prefs WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM guardian_chats WHERE user_id = ?1", value: userId },
    { sql: "DELETE FROM student_chats WHERE user_id = ?1", value: userId },
    /* صف التجربة على الجهاز بيفضل (من غيره نفس الجهاز ياخد تجربة جديدة كل مرة)،
       بس بصمة المتصفح اللي فيه بتتشال: اللي بيفضل هو مفتاح الجهاز ومعرّف حساب
       محذوف، من غير حاجة تدل على صاحبه. */
    { sql: "UPDATE device_trials SET ua_hint = NULL WHERE account_id = ?1", value: userId },
  ];
  for (const statement of owned) {
    try {
      await db.prepare(statement.sql).bind(statement.value).run();
    } catch {
      /* not migrated here yet: nothing of the student's lives in it */
    }
  }
  /* This one must land: it is what makes the account unreachable. */
  await db.prepare("DELETE FROM accounts WHERE id = ?1").bind(userId).run();
}
