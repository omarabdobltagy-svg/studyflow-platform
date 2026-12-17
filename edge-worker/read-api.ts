/**
 * The read-only door: a token that lets ChatGPT ask about this student's plan
 * and nothing else.
 *
 * Rules this file keeps:
 *   - Read only. There is no POST, PUT or DELETE under /api/v1.
 *   - One student per token. The token decides whose data is answered; a request
 *     can never name another user.
 *   - The token is stored as a SHA-256 hash. Nobody, including us, can read it
 *     back from the database. It is shown once, when it is made.
 *   - Revoking is one row update, and it takes effect on the next request.
 */

import { createD1StateStore, type D1Like } from "./d1-store";
import { CATALOG_LESSONS, CATALOG_SUBJECTS } from "../core/catalog";
import { completionClaim } from "../core/engine";
import type { CoreState } from "../core/types";

export interface ReadEnv {
  DB?: D1Like;
}

const TOKEN_PREFIX = "mhr_";
const TOKEN_DAYS = 90;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, content-type",
      "access-control-allow-methods": "GET, OPTIONS",
    },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function ensureReadTokenTable(db: D1Like): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS read_tokens (
         token_hash TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         created_at TEXT NOT NULL,
         expires_at TEXT NOT NULL,
         revoked_at TEXT
       )`,
    )
    .run();
}

/** A new token, its hash, and when it dies. The plain token is returned once. */
export function mintToken(): { token: string; hashInput: string; expiresAt: string } {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const token = TOKEN_PREFIX + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const expiresAt = new Date(Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return { token, hashInput: token, expiresAt };
}

export async function createToken(env: ReadEnv, userId: string): Promise<{ token: string; expiresAt: string }> {
  if (!env.DB) throw new Error("no database");
  await ensureReadTokenTable(env.DB);
  const { token, hashInput, expiresAt } = mintToken();
  const hash = await sha256Hex(hashInput);
  await env.DB.prepare(
    "INSERT INTO read_tokens (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)",
  )
    .bind(hash, userId, new Date().toISOString(), expiresAt)
    .run();
  return { token, expiresAt };
}

export async function revokeTokens(env: ReadEnv, userId: string): Promise<number> {
  if (!env.DB) return 0;
  await ensureReadTokenTable(env.DB);
  const res = (await env.DB.prepare(
    "UPDATE read_tokens SET revoked_at = ?2 WHERE user_id = ?1 AND revoked_at IS NULL",
  )
    .bind(userId, new Date().toISOString())
    .run()) as { meta?: { changes?: number } };
  return res?.meta?.changes ?? 0;
}

export async function tokenStatus(env: ReadEnv, userId: string): Promise<{ active: number; expiresAt: string | null }> {
  if (!env.DB) return { active: 0, expiresAt: null };
  await ensureReadTokenTable(env.DB);
  const rows = await env.DB.prepare(
    "SELECT expires_at FROM read_tokens WHERE user_id = ?1 AND revoked_at IS NULL AND expires_at > ?2",
  )
    .bind(userId, new Date().toISOString())
    .all<{ expires_at: string }>();
  const list = rows.results ?? [];
  return { active: list.length, expiresAt: list[0]?.expires_at ?? null };
}

/** Whose token is this, if it is still alive? Null means 401. */
async function resolveToken(env: ReadEnv, authorization: string | null): Promise<string | null> {
  if (!env.DB) return null;
  const header = (authorization || "").trim();
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  const hash = await sha256Hex(match[1].trim());
  await ensureReadTokenTable(env.DB);
  const row = await env.DB.prepare(
    "SELECT user_id FROM read_tokens WHERE token_hash = ?1 AND revoked_at IS NULL AND expires_at > ?2",
  )
    .bind(hash, new Date().toISOString())
    .first<{ user_id: string }>();
  return row?.user_id ?? null;
}

/** One student's real position, counted from his own state. */
async function positionOf(env: ReadEnv, userId: string, state: CoreState) {
  const enrolled = new Set(state.student.enrolledSubjectIds);
  let covered = 0;
  let total = 0;
  const subjects: Array<{ subject: string; covered: number; total: number }> = [];
  for (const subject of CATALOG_SUBJECTS) {
    if (!enrolled.has(subject.id)) continue;
    const lessons = CATALOG_LESSONS.filter((lesson) => lesson.subjectId === subject.id);
    let subCovered = 0;
    for (const lesson of lessons) {
      if (completionClaim(state.lessonStates[lesson.id]) !== "none") subCovered += 1;
    }
    covered += subCovered;
    total += lessons.length;
    subjects.push({ subject: subject.nameAr, covered: subCovered, total: lessons.length });
  }
  return { covered, total, subjects };
}

const OPENAPI = {
  openapi: "3.1.0",
  info: {
    title: "مِحور — قراءة",
    version: "1.0.0",
    description:
      "قراءة فقط لخطة الطالب وتقدمه. كل طلب بيقرأ بيانات صاحب التوكن وبس، ومفيش أي كتابة أو حذف.",
  },
  servers: [{ url: "https://studyflow-nextgen.studyflow-omar.workers.dev" }],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", description: "توكن القراءة من إعدادات مِحور" },
    },
  },
  paths: {
    "/api/v1/me": {
      get: {
        operationId: "getMe",
        summary: "مين الطالب، وفين هو في المنهج",
        responses: { "200": { description: "بيانات الطالب" }, "401": { description: "توكن غلط أو منتهي" } },
      },
    },
    "/api/v1/plan": {
      get: {
        operationId: "getPlan",
        summary: "خطة الأيام الجاية",
        parameters: [
          { name: "days", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 14 } },
        ],
        responses: { "200": { description: "أيام الخطة" }, "401": { description: "توكن غلط أو منتهي" } },
      },
    },
    "/api/v1/exams": {
      get: {
        operationId: "getExams",
        summary: "الامتحانات المعروفة وتواريخها",
        responses: { "200": { description: "الامتحانات" }, "401": { description: "توكن غلط أو منتهي" } },
      },
    },
  },
};

/**
 * Everything under /api/v1 plus the spec. Returns null when the path is not
 * ours, so the worker can fall through to the app.
 */
export async function handleReadApi(request: Request, env: ReadEnv, url: URL): Promise<Response | null> {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-methods": "GET, OPTIONS",
      },
    });
  }
  if (url.pathname === "/api/openapi.json") return json(OPENAPI);
  if (!url.pathname.startsWith("/api/v1")) return null;

  if (request.method !== "GET") {
    return json({ error: "read-only: GET only" }, 405);
  }

  const userId = await resolveToken(env, request.headers.get("authorization"));
  if (!userId) {
    return json({ error: "unauthorized", hintAr: "التوكن غلط أو انتهت صلاحيته — اعمل واحد جديد من إعدادات مِحور" }, 401);
  }
  if (!env.DB) return json({ error: "no database" }, 503);

  const store = createD1StateStore(env.DB);
  const state = await store.load(`user:${userId}`);
  if (!state) return json({ error: "no plan yet for this account" }, 404);

  if (url.pathname === "/api/v1/me") {
    const position = await positionOf(env, userId, state);
    return json({
      name: state.student.displayName ?? null,
      subjects: state.student.enrolledSubjectIds,
      position,
      planMode: state.currentPlan.mode,
      today: state.todayIso,
    });
  }

  if (url.pathname === "/api/v1/plan") {
    const raw = Number(url.searchParams.get("days") ?? "7");
    const days = Number.isFinite(raw) ? Math.min(14, Math.max(1, Math.round(raw))) : 7;
    return json({
      planMode: state.currentPlan.mode,
      days: state.currentPlan.days.slice(0, days).map((day) => ({
        date: day.date,
        nodes: day.nodes.map((node) => ({
          id: node.id,
          title: node.title,
          subject: node.subjectName,
          status: node.status,
          estimateMinutes: node.estimatedMinutes,
          started: Boolean(node.linkedLessonIds.some((id) => state.lessonStates[id]?.started)),
          startedPercent:
            node.linkedLessonIds.map((id) => state.lessonStates[id]?.startedPercent).find((v) => typeof v === "number") ??
            null,
        })),
      })),
    });
  }

  if (url.pathname === "/api/v1/exams") {
    return json({
      exams: state.exams.map((exam) => ({
        id: exam.id,
        subject: exam.subjectName ?? exam.subjectId,
        date: exam.date ?? null,
        confidence: exam.confidence,
      })),
    });
  }

  return json({ error: "not found" }, 404);
}
