import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Express, Request, Response } from "express";
import mysql from "mysql2/promise";
import { handleCoreHttp, type CoreStateStore } from "../core/http";
import type { CoreState } from "../core/types";

const COOKIE_NAME = "sie_sid";
const FALLBACK_DIR = path.resolve(process.cwd(), ".manus-logs");
const FALLBACK_FILE = path.join(FALLBACK_DIR, "sie-core-store.json");

let pool: mysql.Pool | null = null;
let tableReadyPromise: Promise<boolean> | null = null;
const memCache = new Map<string, CoreState>();

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) {
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

async function ensureMySqlTable(): Promise<boolean> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return false;
  if (tableReadyPromise) return tableReadyPromise;
  tableReadyPromise = (async () => {
    try {
      pool = mysql.createPool(url);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS sie_core_states (
          student_key VARCHAR(128) PRIMARY KEY,
          state_json LONGTEXT NOT NULL,
          version INT NOT NULL,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      return true;
    } catch (err) {
      console.warn("[SIE Core Store] MySQL unavailable, using persistent file fallback:", err instanceof Error ? err.message : String(err));
      pool = null;
      return false;
    }
  })();
  return tableReadyPromise;
}

function readFallbackFile(): Record<string, CoreState> {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) return {};
    const raw = fs.readFileSync(FALLBACK_FILE, "utf8");
    return JSON.parse(raw) as Record<string, CoreState>;
  } catch {
    return {};
  }
}

function writeFallbackFile(data: Record<string, CoreState>): void {
  try {
    if (!fs.existsSync(FALLBACK_DIR)) fs.mkdirSync(FALLBACK_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(data), "utf8");
  } catch {
    /* ignore fallback disk error */
  }
}

const expressStore: CoreStateStore = {
  async load(studentKey: string): Promise<CoreState | null> {
    if (memCache.has(studentKey)) {
      return structuredClone(memCache.get(studentKey)!);
    }
    const dbOk = await ensureMySqlTable();
    if (dbOk && pool) {
      try {
        const [rows] = await pool.query<mysql.RowDataPacket[]>(
          "SELECT state_json FROM sie_core_states WHERE student_key = ? LIMIT 1",
          [studentKey],
        );
        if (rows.length > 0 && typeof rows[0].state_json === "string") {
          const parsed = JSON.parse(rows[0].state_json) as CoreState;
          memCache.set(studentKey, parsed);
          return structuredClone(parsed);
        }
      } catch (err) {
        console.warn("[SIE Core Store] MySQL read failed:", err instanceof Error ? err.message : String(err));
      }
    }
    const fb = readFallbackFile();
    if (fb[studentKey]) {
      memCache.set(studentKey, fb[studentKey]);
      return structuredClone(fb[studentKey]);
    }
    return null;
  },

  async save(studentKey: string, state: CoreState): Promise<void> {
    memCache.set(studentKey, structuredClone(state));
    const dbOk = await ensureMySqlTable();
    if (dbOk && pool) {
      try {
        await pool.query(
          `INSERT INTO sie_core_states (student_key, state_json, version)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE state_json = VALUES(state_json), version = VALUES(version)`,
          [studentKey, JSON.stringify(state), state.currentPlan.version],
        );
        return;
      } catch (err) {
        console.warn("[SIE Core Store] MySQL write failed, saving to fallback:", err instanceof Error ? err.message : String(err));
      }
    }
    const fb = readFallbackFile();
    fb[studentKey] = state;
    writeFallbackFile(fb);
  },
};

export function registerSieCoreRoutes(app: Express): void {
  app.use("/api/core", async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    let sid = cookies[COOKIE_NAME];
    let createdCookie = false;
    if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
      sid = crypto.randomUUID();
      createdCookie = true;
    }
    if (createdCookie) {
      const forwardedProto = req.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
      const isSecure = req.secure || forwardedProto === "https";
      res.cookie(COOKIE_NAME, sid, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: isSecure,
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
    }

    // Isolate QA scenarios safely when ?scenario= is specified cleanly per scenario key
    const scenarioParam = typeof req.query.scenario === "string" ? req.query.scenario : undefined;
    const storeKey = scenarioParam ? `${sid}::sc::${scenarioParam}` : sid;

    const queryRecord: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.query)) {
      queryRecord[k] = typeof v === "string" ? v : undefined;
    }

    const result = await handleCoreHttp(
      {
        method: req.method,
        path: `/api/core${req.path === "/" ? "" : req.path}`,
        query: queryRecord,
        body: req.body,
        studentKey: storeKey,
      },
      expressStore,
    );

    res.setHeader("Cache-Control", "no-store");
    return res.status(result.status).json(result.body);
  });
}
