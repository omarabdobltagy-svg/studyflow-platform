import type { AnalysisCache, CachedAnalysis } from "../core/aiCache";
import type { D1Like } from "./d1-store";

/**
 * The stored analysis lives in its own table, keyed by account and kind.
 *
 * Not inside the state payload: writing the state back from a background task
 * would race the request that is saving the student's own work, and the loser
 * of that race would silently drop a plan change. A separate row cannot touch
 * the state at all.
 */
export function createD1AnalysisCache(db: D1Like): AnalysisCache {
  return {
    async read<T>(userId: string, kind: string, fingerprint: string): Promise<CachedAnalysis<T> | null> {
      const row = await db
        .prepare("SELECT fingerprint, model, payload, generated_at FROM ai_analysis WHERE user_id = ?1 AND kind = ?2")
        .bind(userId, kind)
        .first<{ fingerprint: string; model: string | null; payload: string; generated_at: string }>();
      if (!row || row.fingerprint !== fingerprint) return null;
      try {
        return {
          fingerprint: row.fingerprint,
          model: row.model ?? "",
          generatedAt: row.generated_at,
          value: JSON.parse(row.payload) as T,
        };
      } catch {
        return null;
      }
    },
    async write<T>(userId: string, kind: string, entry: CachedAnalysis<T>): Promise<void> {
      await db
        .prepare(
          `INSERT INTO ai_analysis (user_id, kind, fingerprint, model, payload, generated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT(user_id, kind) DO UPDATE SET
             fingerprint = excluded.fingerprint,
             model = excluded.model,
             payload = excluded.payload,
             generated_at = excluded.generated_at`,
        )
        .bind(userId, kind, entry.fingerprint, entry.model, JSON.stringify(entry.value), entry.generatedAt)
        .run();
    },
  };
}
